/**
 * api/_lib/llm.ts — provider-agnostic LLM client.
 *
 * One entry point — `chatJSON()` — that returns parsed JSON from whichever
 * provider is configured. Two transports cover essentially every hosted model:
 *
 *   • "gemini"            → Google Generative Language API (native).
 *   • "openai-compatible" → the OpenAI /chat/completions contract, which
 *                           DeepSeek, OpenAI, Groq, Together, OpenRouter, Mistral
 *                           and most local servers (Ollama, LM Studio, vLLM) all
 *                           speak. Pick any by setting the base URL + model.
 *
 * Configuration (all optional — sensible auto-detection from whatever key is
 * present, so dropping in a single DEEPSEEK_API_KEY "just works"):
 *
 *   LLM_PROVIDER   "deepseek" | "openai" | "gemini" | "openai-compatible"
 *   LLM_API_KEY    generic key (overrides provider-specific keys below)
 *   LLM_BASE_URL   e.g. https://api.deepseek.com/v1  (openai-compatible only)
 *   LLM_MODEL      e.g. deepseek-chat / gpt-4o-mini / gemini-3.6-flash
 *
 *   DEEPSEEK_API_KEY / OPENAI_API_KEY / edlight_chatgpt_api / GEMINI_API_KEY
 *
 * Auto-detection order when LLM_PROVIDER is unset: DeepSeek → OpenAI → Gemini.
 *
 * ── Backups (same chain as EdLight Code) ────────────────────────────────────
 * One provider with an exhausted quota took Sandra down (2026-12-31). Every
 * call now walks: Vertex → the configured provider → gemini-lite → Groq →
 * Cerebras → OpenRouter → SambaNova → Together, skipping any without a key.
 *
 *   VERTEX_SERVICE_ACCOUNT_KEY   service-account JSON; turns Vertex on
 *   VERTEX_PROJECT, VERTEX_MODEL optional
 *   GROQ_API_KEY / CEREBRAS_API_KEY / OPENROUTER_API_KEY /
 *   SAMBANOVA_API_KEY / TOGETHER_API_KEY
 */

import { createSign } from 'node:crypto';

export type LLMProvider = 'gemini' | 'openai-compatible';

export interface LLMConfig {
  provider: LLMProvider;
  label: string; // human-readable, e.g. "deepseek (deepseek-chat)"
  apiKey: string;
  baseUrl: string; // openai-compatible only
  model: string;
  /** Set for Gemini on Vertex AI: OAuth with a service account instead of an API key. */
  vertex?: { clientEmail: string; privateKey: string; projectId: string };
}

export class LLMError extends Error {
  status: number;
  provider: string;
  constructor(message: string, status = 0, provider = '') {
    super(message);
    this.name = 'LLMError';
    this.status = status;
    this.provider = provider;
  }
}

type Env = Record<string, string | undefined>;

/**
 * How much to let a Gemini model think, per generation.
 *
 * ── Why this is not one constant ────────────────────────────────────────────
 * Every Gemini call here sent `thinkingConfig: { thinkingBudget: 0 }` — turn
 * reasoning off, because a conversational reply wants to be fast and a grading
 * pass wants to be deterministic. That is a 2.5 spelling.
 *
 * Gemini 3.x REMOVED it. Thinking cannot be switched off on those models at
 * all, and a budget of 0 is not ignored, it is rejected: the whole request
 * comes back `400 Request contains an invalid argument.` with nothing naming
 * the field. Isolated by sending the payload a piece at a time — bare,
 * systemInstruction, empty functionDeclarations all answer fine; adding
 * thinkingBudget:0 is what turns it into a 400.
 *
 * `thinkingLevel: 'low'` is the 3.x equivalent and the closest thing to off.
 * 2.5 keeps the old spelling, because those deployments still work and this
 * file is read by whoever pins LLM_MODEL to an older one.
 */
export function thinkingConfigFor(model: string): Record<string, unknown> {
  const major = Number(/gemini-(\d+)/.exec(model)?.[1] ?? 0);
  // `-latest` aliases carry no number and point at 3.x, which rejects thinkingBudget: 0.
  return major >= 3 || model.endsWith('-latest') ? { thinkingLevel: 'low' } : { thinkingBudget: 0 };
}

const PROVIDER_DEFAULTS: Record<string, { baseUrl: string; model: string; transport: LLMProvider }> = {
  deepseek: { baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', transport: 'openai-compatible' },
  openai: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', transport: 'openai-compatible' },
  groq: { baseUrl: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile', transport: 'openai-compatible' },
  openrouter: { baseUrl: 'https://openrouter.ai/api/v1', model: 'meta-llama/llama-3.1-70b-instruct', transport: 'openai-compatible' },
  mistral: { baseUrl: 'https://api.mistral.ai/v1', model: 'mistral-small-latest', transport: 'openai-compatible' },
  // gemini-2.5-flash is "no longer available to new users" — a key issued today
  // gets a 404 naming gemini-3.6-flash as the replacement. Existing keys can
  // still reach 2.5, so LLM_MODEL overrides this for a deployment that pins it.
  gemini: { baseUrl: '', model: 'gemini-3.6-flash', transport: 'gemini' },
};

const firstNonEmpty = (...vals: Array<string | undefined>): string =>
  vals.find((v) => typeof v === 'string' && v.trim().length > 0)?.trim() || '';

/**
 * Resolve the active provider configuration from the environment, or return
 * null when no usable key is present (caller falls back to manual review).
 */
export function resolveLLMConfig(env: Env = process.env): LLMConfig | null {
  const explicit = firstNonEmpty(env.LLM_PROVIDER).toLowerCase();
  const genericKey = firstNonEmpty(env.LLM_API_KEY);

  const keyFor: Record<string, string> = {
    deepseek: firstNonEmpty(env.DEEPSEEK_API_KEY),
    openai: firstNonEmpty(env.OPENAI_API_KEY, env.edlight_chatgpt_api),
    groq: firstNonEmpty(env.GROQ_API_KEY),
    openrouter: firstNonEmpty(env.OPENROUTER_API_KEY),
    mistral: firstNonEmpty(env.MISTRAL_API_KEY),
    gemini: firstNonEmpty(env.GEMINI_API_KEY),
  };

  // Decide which named provider to use.
  let name = '';
  if (explicit && (PROVIDER_DEFAULTS[explicit] || explicit === 'openai-compatible')) {
    name = explicit;
  } else if (genericKey && firstNonEmpty(env.LLM_BASE_URL)) {
    name = 'openai-compatible';
  } else {
    // Auto-detect by whichever provider key is present (cheapest first).
    name = ['deepseek', 'openai', 'groq', 'openrouter', 'mistral', 'gemini'].find((p) => keyFor[p]) || '';
  }
  if (!name) return null;

  if (name === 'openai-compatible') {
    const apiKey = firstNonEmpty(genericKey, keyFor.openai, keyFor.deepseek);
    const baseUrl = firstNonEmpty(env.LLM_BASE_URL);
    if (!apiKey || !baseUrl) return null;
    return {
      provider: 'openai-compatible',
      label: `openai-compatible (${firstNonEmpty(env.LLM_MODEL, 'model')})`,
      apiKey,
      baseUrl: baseUrl.replace(/\/+$/, ''),
      model: firstNonEmpty(env.LLM_MODEL, 'gpt-4o-mini'),
    };
  }

  const def = PROVIDER_DEFAULTS[name];
  const apiKey = firstNonEmpty(genericKey, keyFor[name]);
  if (!apiKey) return null;
  const model = firstNonEmpty(env.LLM_MODEL, def.model);
  return {
    provider: def.transport,
    label: `${name} (${model})`,
    apiKey,
    baseUrl: def.transport === 'openai-compatible' ? firstNonEmpty(env.LLM_BASE_URL, def.baseUrl).replace(/\/+$/, '') : '',
    model,
  };
}

// ── Backups ─────────────────────────────────────────────────────────────────

/** No new attempt starts after this, so the serverless function still answers. */
const CHAIN_BUDGET_MS = 40_000;
/** Ceiling for one backup attempt. */
const BACKUP_TIMEOUT_MS = 20_000;
const VERTEX_DEFAULT_MODEL = 'gemini-3.8-flash';

const OPENAI_BACKUPS: Array<{ name: string; key: string; baseUrl: string; model: string }> = [
  { name: 'groq', key: 'GROQ_API_KEY', baseUrl: 'https://api.groq.com/openai/v1', model: 'openai/gpt-oss-20b' },
  { name: 'cerebras', key: 'CEREBRAS_API_KEY', baseUrl: 'https://api.cerebras.ai/v1', model: 'gpt-oss-120b' },
  { name: 'openrouter', key: 'OPENROUTER_API_KEY', baseUrl: 'https://openrouter.ai/api/v1', model: 'google/gemini-3.5-flash-lite' },
  { name: 'sambanova', key: 'SAMBANOVA_API_KEY', baseUrl: 'https://api.sambanova.ai/v1', model: 'Meta-Llama-3.3-70B-Instruct' },
  { name: 'together', key: 'TOGETHER_API_KEY', baseUrl: 'https://api.together.xyz/v1', model: 'meta-llama/Llama-3.3-70B-Instruct-Turbo' },
];

function vertexConfig(env: Env): LLMConfig | null {
  const raw = firstNonEmpty(env.VERTEX_SERVICE_ACCOUNT_KEY);
  if (!raw) return null;
  try {
    const json = JSON.parse(raw) as { client_email?: string; private_key?: string; project_id?: string };
    const projectId = firstNonEmpty(env.VERTEX_PROJECT, json.project_id);
    if (!json.client_email || !json.private_key || !projectId) return null;
    const model = firstNonEmpty(env.VERTEX_MODEL, VERTEX_DEFAULT_MODEL);
    return {
      provider: 'gemini', label: `vertex (${model})`, apiKey: '', baseUrl: '', model,
      vertex: { clientEmail: json.client_email, privateKey: json.private_key.replace(/\\n/g, '\n'), projectId },
    };
  } catch {
    return null;
  }
}

/** The providers to try, in order, around the configured one. */
export function resolveLLMChain(primary: LLMConfig | null, env: Env = process.env): LLMConfig[] {
  const chain: LLMConfig[] = [];
  const vertex = vertexConfig(env);
  if (vertex) chain.push(vertex);
  if (primary) chain.push(primary);
  const geminiKey = firstNonEmpty(env.GEMINI_API_KEY);
  if (geminiKey) {
    // Same key, lighter tier: a quota on one model often leaves the other open.
    chain.push({ provider: 'gemini', label: 'gemini-lite', apiKey: geminiKey, baseUrl: '', model: 'gemini-flash-lite-latest' });
  }
  for (const b of OPENAI_BACKUPS) {
    const apiKey = firstNonEmpty(env[b.key]);
    if (apiKey) chain.push({ provider: 'openai-compatible', label: `${b.name} (${b.model})`, apiKey, baseUrl: b.baseUrl, model: b.model });
  }
  return chain;
}

/**
 * Run `attempt` against each provider until one succeeds. `canRetry` stops the
 * walk when a retry would repeat a side effect.
 */
async function withFallback<T>(
  primary: LLMConfig | null,
  timeoutMs: number,
  attempt: (config: LLMConfig, timeoutMs: number) => Promise<T>,
  canRetry: () => boolean = () => true,
): Promise<T> {
  const chain = resolveLLMChain(primary);
  if (!chain.length) throw new LLMError('No LLM provider configured', 0, 'none');
  const started = Date.now();
  let firstError: unknown;
  for (let i = 0; i < chain.length; i++) {
    const config = chain[i];
    try {
      return await attempt(config, i === 0 ? timeoutMs : Math.min(timeoutMs, BACKUP_TIMEOUT_MS));
    } catch (error) {
      firstError ??= error;
      console.error(`[llm] ${config.label} failed:`, error instanceof Error ? error.message.slice(0, 160) : String(error));
      if (!canRetry() || Date.now() - started > CHAIN_BUDGET_MS) throw error;
    }
  }
  throw firstError;
}

const vertexTokens = new Map<string, { token: string; expires: number }>();

/** URL and headers for a native Gemini call, on AI Studio or on Vertex. */
async function geminiRequest(config: LLMConfig): Promise<{ url: string; headers: Record<string, string> }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const sa = config.vertex;
  if (!sa) {
    return { url: `https://generativelanguage.googleapis.com/v1beta/models/${config.model}:generateContent?key=${config.apiKey}`, headers };
  }
  let cached = vertexTokens.get(sa.clientEmail);
  if (!cached || cached.expires < Date.now()) {
    const b64 = (v: object) => Buffer.from(JSON.stringify(v)).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iss: sa.clientEmail, scope: 'https://www.googleapis.com/auth/cloud-platform', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })}`;
    const assertion = `${unsigned}.${createSign('RSA-SHA256').update(unsigned).sign(sa.privateKey, 'base64url')}`;
    const res = await fetchWithTimeout('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }).toString(),
    }, 10000);
    if (!res.ok) throw new LLMError(`Vertex auth ${res.status}`, res.status, 'gemini');
    const body = await res.json() as { access_token?: string };
    if (!body.access_token) throw new LLMError('Vertex auth returned no token', 0, 'gemini');
    cached = { token: body.access_token, expires: Date.now() + 50 * 60_000 };
    vertexTokens.set(sa.clientEmail, cached);
  }
  headers.Authorization = `Bearer ${cached.token}`;
  return { url: `https://aiplatform.googleapis.com/v1/projects/${sa.projectId}/locations/global/publishers/google/models/${config.model}:generateContent`, headers };
}

/** Pull the first JSON object/array out of a model reply (handles ```json fences). */
export function extractJSON(text: string): unknown {
  if (typeof text !== 'string') throw new LLMError('Empty model response');
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.search(/[[{]/);
    const end = Math.max(trimmed.lastIndexOf('}'), trimmed.lastIndexOf(']'));
    if (start >= 0 && end > start) {
      try { return JSON.parse(trimmed.slice(start, end + 1)); } catch { /* fall through */ }
    }
    throw new LLMError('Model did not return valid JSON');
  }
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export interface ChatJSONParams {
  system: string;
  user: string;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
  config?: LLMConfig | null;
}

/**
 * Send a system+user prompt and return the parsed JSON reply. Throws LLMError
 * on misconfiguration, network/timeout, non-2xx, or unparseable output.
 */
export async function chatJSON(params: ChatJSONParams): Promise<unknown> {
  return withFallback(params.config ?? resolveLLMConfig(), params.timeoutMs ?? 20000,
    (config, timeoutMs) => chatJSONOnce({ ...params, timeoutMs }, config));
}

async function chatJSONOnce(params: ChatJSONParams, config: LLMConfig): Promise<unknown> {
  const { system, user, temperature = 0, maxTokens = 1200, timeoutMs = 20000 } = params;

  if (config.provider === 'gemini') {
    const { url, headers } = await geminiRequest(config);
    const payload = {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
      generationConfig: {
        temperature,
        maxOutputTokens: maxTokens,
        responseMimeType: 'application/json',
        // gemini-2.5 reasons by default; disable for fast, deterministic grading.
        thinkingConfig: thinkingConfigFor(config.model),
      },
    };
    const res = await fetchWithTimeout(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    }, timeoutMs);
    if (!res.ok) throw new LLMError(`Gemini ${res.status}: ${(await res.text()).slice(0, 300)}`, res.status, 'gemini');
    const body = await res.json() as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
    const text = body?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    return extractJSON(text);
  }

  // openai-compatible (DeepSeek / OpenAI / Groq / OpenRouter / local …)
  const url = `${config.baseUrl}/chat/completions`;
  const payload = {
    model: config.model,
    temperature,
    max_tokens: maxTokens,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
  };
  const res = await fetchWithTimeout(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey}` },
    body: JSON.stringify(payload),
  }, timeoutMs);
  if (!res.ok) throw new LLMError(`${config.label} ${res.status}: ${(await res.text()).slice(0, 300)}`, res.status, config.provider);
  const body = await res.json() as { choices?: Array<{ message?: { content?: string } }> };
  const text = body?.choices?.[0]?.message?.content || '';
  return extractJSON(text);
}

export interface ChatTextParams {
  system: string;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
  config?: LLMConfig | null;
}

/**
 * Send a system prompt plus a multi-turn conversation and return the assistant
 * reply as plain text (trimmed, non-empty). Throws LLMError on
 * misconfiguration, network/timeout, non-2xx, or an empty reply.
 */
export async function chatText(params: ChatTextParams): Promise<string> {
  return withFallback(params.config ?? resolveLLMConfig(), params.timeoutMs ?? 30000,
    (config, timeoutMs) => chatTextOnce({ ...params, timeoutMs }, config));
}

async function chatTextOnce(params: ChatTextParams, config: LLMConfig): Promise<string> {
  const { system, messages, temperature = 0.4, maxTokens = 900, timeoutMs = 30000 } = params;

  if (config.provider === 'gemini') {
    const { url, headers } = await geminiRequest(config);
    const payload = {
      systemInstruction: { parts: [{ text: system }] },
      contents: messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
      generationConfig: {
        temperature,
        maxOutputTokens: maxTokens,
        // gemini-2.5 reasons by default; disable for fast conversational replies.
        thinkingConfig: thinkingConfigFor(config.model),
      },
    };
    const res = await fetchWithTimeout(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    }, timeoutMs);
    if (!res.ok) throw new LLMError(`Gemini ${res.status}: ${(await res.text()).slice(0, 300)}`, res.status, 'gemini');
    const body = await res.json() as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
    const text = (body?.candidates?.[0]?.content?.parts?.[0]?.text || '').trim();
    if (!text) throw new LLMError('Empty model response', 0, 'gemini');
    return text;
  }

  // openai-compatible (DeepSeek / OpenAI / Groq / OpenRouter / local …)
  const url = `${config.baseUrl}/chat/completions`;
  const payload = {
    model: config.model,
    temperature,
    max_tokens: maxTokens,
    messages: [
      { role: 'system', content: system },
      ...messages.map((m) => ({ role: m.role, content: m.content })),
    ],
  };
  const res = await fetchWithTimeout(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey}` },
    body: JSON.stringify(payload),
  }, timeoutMs);
  if (!res.ok) throw new LLMError(`${config.label} ${res.status}: ${(await res.text()).slice(0, 300)}`, res.status, config.provider);
  const body = await res.json() as { choices?: Array<{ message?: { content?: string } }> };
  const text = (body?.choices?.[0]?.message?.content || '').trim();
  if (!text) throw new LLMError('Empty model response', 0, config.provider);
  return text;
}

/** A tool the model may call. `parameters` is a JSON Schema object. */
export interface ToolDef {
  name: string;
  description: string;
  parameters: object;
}

/** One tool execution attempted during a chatWithTools loop. */
export interface ToolCallRecord {
  name: string;
  ok: boolean;
  /**
   * Why the tool failed. Present only when ok is false. The message was always
   * relayed to the model and then dropped, so a student who asked for a study
   * plan and did not get one left a transcript reading `ok: false` and nothing
   * more — no way to tell a provider outage from a bad argument. Truncated
   * because this is persisted on the conversation document.
   */
  error?: string;
}

export interface ChatWithToolsParams {
  system: string;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  tools: ToolDef[];
  /** Runs a tool and returns a JSON-serializable result. May throw — the error message is relayed to the model as `{ error }`. */
  executeTool: (name: string, args: Record<string, unknown>) => Promise<unknown>;
  maxRounds?: number; // default 3
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
  config?: LLMConfig | null;
}

/** Returned to the student when the loop ends without any model text. */
const TOOL_LOOP_FALLBACK =
  "Désolée, je n'ai pas réussi à terminer cette action. Peux-tu réessayer ou reformuler ta demande ?";

type GeminiPart = {
  text?: string;
  functionCall?: { name?: string; args?: Record<string, unknown> };
  functionResponse?: { name?: string; response?: unknown };
};

type OpenAIToolCall = { id?: string; type?: string; function?: { name?: string; arguments?: string } };

/**
 * Multi-turn chat with server-side function calling. Each round sends the
 * conversation plus tool declarations; when the model requests tool calls they
 * are executed via `executeTool` and the results are fed back for the next
 * round. `maxRounds` caps the number of model calls — tool calls returned on
 * the final round are NOT executed (no silent side effects), and the reply
 * falls back to the last text the model produced, or a safe French string.
 * Executor failures never propagate: the model receives `{ error }` and the
 * call is recorded with `ok: false`. Throws LLMError only on
 * misconfiguration, network/timeout, or non-2xx responses.
 */
export async function chatWithTools(params: ChatWithToolsParams): Promise<{ reply: string; toolCalls: ToolCallRecord[] }> {
  // Once a tool has run, another provider would run it again: stop there.
  let toolRan = false;
  const executeTool: ChatWithToolsParams['executeTool'] = (name, args) => { toolRan = true; return params.executeTool(name, args); };
  return withFallback(params.config ?? resolveLLMConfig(), params.timeoutMs ?? 30000,
    (config, timeoutMs) => chatWithToolsOnce({ ...params, executeTool, timeoutMs }, config),
    () => !toolRan);
}

async function chatWithToolsOnce(params: ChatWithToolsParams, config: LLMConfig): Promise<{ reply: string; toolCalls: ToolCallRecord[] }> {
  const { system, messages, tools, executeTool, maxRounds = 3, temperature = 0.4, maxTokens = 900, timeoutMs = 30000 } = params;

  const toolCalls: ToolCallRecord[] = [];
  /** Execute one tool; convert throws into an `{ error }` result for the model. */
  const runTool = async (name: string, args: Record<string, unknown>): Promise<unknown> => {
    try {
      const result = await executeTool(name, args);
      toolCalls.push({ name, ok: true });
      return result;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      toolCalls.push({ name, ok: false, error: message.slice(0, 300) });
      return { error: message };
    }
  };

  if (config.provider === 'gemini') {
    const { url, headers } = await geminiRequest(config);
    const contents: Array<{ role: string; parts: GeminiPart[] }> =
      messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }));
    let lastText = '';

    for (let round = 0; round < maxRounds; round++) {
      const payload = {
        systemInstruction: { parts: [{ text: system }] },
        contents,
        tools: [{ functionDeclarations: tools.map(({ name, description, parameters }) => ({ name, description, parameters })) }],
        generationConfig: {
          temperature,
          maxOutputTokens: maxTokens,
          // gemini-2.5 reasons by default; disable for fast conversational replies.
          thinkingConfig: thinkingConfigFor(config.model),
        },
      };
      const res = await fetchWithTimeout(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      }, timeoutMs);
      if (!res.ok) throw new LLMError(`Gemini ${res.status}: ${(await res.text()).slice(0, 300)}`, res.status, 'gemini');
      const body = await res.json() as { candidates?: Array<{ content?: { parts?: GeminiPart[] } }> };
      const parts = body?.candidates?.[0]?.content?.parts || [];
      const text = parts.map((p) => p.text || '').join('').trim();
      if (text) lastText = text;

      const calls = parts.filter((p) => p.functionCall?.name);
      if (calls.length === 0) return { reply: text || TOOL_LOOP_FALLBACK, toolCalls };
      if (round === maxRounds - 1) break; // cap reached — results could never be relayed

      contents.push({ role: 'model', parts });
      const responseParts: GeminiPart[] = [];
      for (const p of calls) {
        const fc = p.functionCall as { name: string; args?: Record<string, unknown> };
        const result = await runTool(fc.name, fc.args || {});
        // Gemini requires functionResponse.response to be an object.
        const response = result && typeof result === 'object' && !Array.isArray(result) ? result : { result };
        responseParts.push({ functionResponse: { name: fc.name, response } });
      }
      contents.push({ role: 'user', parts: responseParts });
    }
    return { reply: lastText || TOOL_LOOP_FALLBACK, toolCalls };
  }

  // openai-compatible (DeepSeek / OpenAI / Groq / OpenRouter / local …)
  const url = `${config.baseUrl}/chat/completions`;
  const convo: Array<Record<string, unknown>> = [
    { role: 'system', content: system },
    ...messages.map((m) => ({ role: m.role, content: m.content })),
  ];
  let lastText = '';

  for (let round = 0; round < maxRounds; round++) {
    const payload = {
      model: config.model,
      temperature,
      max_tokens: maxTokens,
      messages: convo,
      tools: tools.map(({ name, description, parameters }) => ({ type: 'function', function: { name, description, parameters } })),
    };
    const res = await fetchWithTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey}` },
      body: JSON.stringify(payload),
    }, timeoutMs);
    if (!res.ok) throw new LLMError(`${config.label} ${res.status}: ${(await res.text()).slice(0, 300)}`, res.status, config.provider);
    const body = await res.json() as { choices?: Array<{ message?: { content?: string | null; tool_calls?: OpenAIToolCall[] } }> };
    const msg = body?.choices?.[0]?.message;
    const text = (msg?.content || '').trim();
    if (text) lastText = text;

    const calls = (msg?.tool_calls || []).filter((c) => c?.function?.name);
    if (calls.length === 0) return { reply: text || TOOL_LOOP_FALLBACK, toolCalls };
    if (round === maxRounds - 1) break; // cap reached — results could never be relayed

    convo.push({ role: 'assistant', content: msg?.content ?? null, tool_calls: msg?.tool_calls });
    for (const c of calls) {
      const fn = c.function as { name: string; arguments?: string };
      let args: Record<string, unknown> = {};
      try {
        const parsed = JSON.parse(fn.arguments || '{}');
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) args = parsed as Record<string, unknown>;
      } catch { /* malformed arguments → run with {} */ }
      const result = await runTool(fn.name, args);
      convo.push({ role: 'tool', tool_call_id: c.id, content: JSON.stringify(result ?? null) });
    }
  }
  return { reply: lastText || TOOL_LOOP_FALLBACK, toolCalls };
}

/** Requested embedding dimension — must match the Firestore vector index. */
export const EMBED_DIM = 768;

const EMBED_BATCH_SIZE = 100; // Gemini batchEmbedContents hard limit.

/**
 * Embed texts with Gemini (`gemini-embedding-001`, overridable via
 * LLM_EMBED_MODEL; text-embedding-004 was retired by Google in 2026). Vectors
 * are requested at EMBED_DIM dims and re-normalized to unit length, since
 * gemini-embedding-001 outputs below 3072 dims are not normalized. Key comes
 * from GEMINI_API_KEY or LLM_API_KEY. Batches of ≤100 via batchEmbedContents;
 * returns one vector per input text, in order. Throws LLMError when no key is
 * configured or on any request failure.
 */
export async function embed(texts: string[], env: Env = process.env): Promise<number[][]> {
  const apiKey = firstNonEmpty(env.GEMINI_API_KEY, env.LLM_API_KEY);
  if (!apiKey) throw new LLMError('No Gemini API key configured for embeddings', 0, 'gemini');
  const model = firstNonEmpty(env.LLM_EMBED_MODEL, 'gemini-embedding-001');

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:batchEmbedContents?key=${apiKey}`;
  const vectors: number[][] = [];
  for (let i = 0; i < texts.length; i += EMBED_BATCH_SIZE) {
    const batch = texts.slice(i, i + EMBED_BATCH_SIZE);
    const payload = {
      requests: batch.map((t) => ({
        model: `models/${model}`,
        content: { parts: [{ text: t }] },
        outputDimensionality: EMBED_DIM,
      })),
    };
    const res = await fetchWithTimeout(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }, 30000);
    if (!res.ok) throw new LLMError(`Gemini embed ${res.status}: ${(await res.text()).slice(0, 300)}`, res.status, 'gemini');
    const body = await res.json() as { embeddings?: Array<{ values?: number[] }> };
    const embeddings = body?.embeddings || [];
    if (embeddings.length !== batch.length) {
      throw new LLMError(`Gemini embed returned ${embeddings.length} vectors for ${batch.length} texts`, 0, 'gemini');
    }
    for (const e of embeddings) vectors.push(normalizeVector(e?.values || []));
  }
  return vectors;
}

/** Scale a vector to unit length (no-op for zero vectors). */
function normalizeVector(v: number[]): number[] {
  let sum = 0;
  for (const x of v) sum += x * x;
  const norm = Math.sqrt(sum);
  return norm > 0 ? v.map((x) => x / norm) : v;
}
