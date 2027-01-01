import { chatText, chatWithTools, resolveLLMChain, resolveLLMConfig } from '../_lib/llm';

const realFetch = global.fetch;
const realEnv = { ...process.env };
// The test environment (jsdom) has no Response: only what llm.ts reads.
const reply = (status: number, body: unknown) => ({ ok: status < 300, status, json: async () => body, text: async () => String(body) });
const quota = () => reply(429, 'quota');
const gemini = (parts: object[]) => reply(200, { candidates: [{ content: { parts } }] });
const openai = (content: string) => reply(200, { choices: [{ message: { content } }] });

beforeEach(() => {
  for (const k of Object.keys(process.env)) if (/_API_KEY$|^LLM_|^VERTEX_/.test(k)) delete process.env[k];
  process.env.LLM_PROVIDER = 'gemini'; // as in production
  process.env.GEMINI_API_KEY = 'g';
  process.env.GROQ_API_KEY = 'q';
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { global.fetch = realFetch; process.env = { ...realEnv }; jest.restoreAllMocks(); });

const ask = () => chatText({ system: 's', messages: [{ role: 'user', content: 'hey' }] });

it('tries Gemini first, then a lighter Gemini, then Groq', () => {
  expect(resolveLLMChain(resolveLLMConfig()).map((c) => c.label)).toEqual([
    'gemini (gemini-3.6-flash)', 'gemini-lite', 'groq (openai/gpt-oss-20b)',
  ]);
});

it('answers from a backup when the Gemini quota is exhausted', async () => {
  const urls: string[] = [];
  global.fetch = jest.fn(async (url: string) => { urls.push(url); return url.includes('groq') ? openai('Salut !') : quota(); }) as unknown as typeof fetch;
  await expect(ask()).resolves.toBe('Salut !');
  expect(urls).toHaveLength(3);
});

it('does not call a backup when Gemini answers', async () => {
  global.fetch = jest.fn(async () => gemini([{ text: 'Bonjour' }])) as unknown as typeof fetch;
  await expect(ask()).resolves.toBe('Bonjour');
  expect(global.fetch).toHaveBeenCalledTimes(1);
});

it('never repeats a tool that already ran', async () => {
  let calls = 0;
  global.fetch = jest.fn(async () => (++calls === 1 ? gemini([{ functionCall: { name: 'plan', args: {} } }]) : quota())) as unknown as typeof fetch;
  const executeTool = jest.fn(async () => ({ ok: true }));
  await expect(chatWithTools({
    system: 's', messages: [{ role: 'user', content: 'plan' }],
    tools: [{ name: 'plan', description: 'd', parameters: { type: 'object', properties: {} } }], executeTool,
  })).rejects.toThrow('429');
  expect(executeTool).toHaveBeenCalledTimes(1);
  expect(calls).toBe(2);
});

it('sends a -latest alias the 3.x thinking setting', () => {
  expect(require('../_lib/llm').thinkingConfigFor('gemini-flash-lite-latest')).toEqual({ thinkingLevel: 'low' });
});
