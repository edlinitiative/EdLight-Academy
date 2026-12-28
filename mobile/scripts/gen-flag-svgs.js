const fs=require('fs');
const src=fs.readFileSync(process.env.HOME+'/EdLight-Academy-sim/mobile/src/data/triviaData.ts','utf8');
const flags=[...src.matchAll(/flag:\s*"([^"]+)"/g)].map(m=>m[1]);
const iso=e=>[...e].map(c=>c.codePointAt(0)).filter(c=>c>=0x1F1E6&&c<=0x1F1FF).map(c=>String.fromCharCode(c-0x1F1E6+65)).join('');
const codes=[...new Set(flags.map(iso))].filter(c=>c.length===2).sort();
const out={};const missing=[];
for(const c of codes){const f=`x/package/3x2/${c}.svg`;if(!fs.existsSync(f)){missing.push(c);continue;}
 let s=fs.readFileSync(f,'utf8').replace(/<\?xml[^>]*>/,'').replace(/<!--[\s\S]*?-->/g,'').replace(/\s+/g,' ').replace(/> </g,'><').trim(); out[c]=s;}
const body=Object.entries(out).map(([k,v])=>`  ${k}: ${JSON.stringify(v)},`).join('\n');
const ts=`/**
 * Flag artwork for the trivia flag questions (generated — do not edit by hand).
 *
 * Source: country-flag-icons 1.6.20 (MIT, © Nikolay Kuchumov), the 3x2 SVG
 * set, trimmed to the ${Object.keys(out).length} countries that appear in data/triviaData.ts.
 * Bundled so flags render offline; regenerate from the package when the
 * country list changes.
 */
export const FLAG_SVGS: Record<string, string> = {
${body}
};
`;
fs.writeFileSync('flagSvgs.ts',ts);
console.log('codes',codes.length,'written',Object.keys(out).length,'missing',missing.join(','),'bytes',Buffer.byteLength(ts));
