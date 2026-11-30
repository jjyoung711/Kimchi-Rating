// Dev helper used during the initial research pass: pulls the TSV report text
// out of a saved research transcript (JSONL) and writes it as a raw source file.
// Usage: node extract-agent-report.mjs <transcript.jsonl> <out.tsv>
import fs from 'node:fs';
const [, , inFile, outFile] = process.argv;
const lines = fs.readFileSync(inFile, 'utf8').split('\n').filter(Boolean);
let best = '';
for (const l of lines) {
  let o; try { o = JSON.parse(l); } catch { continue; }
  const msg = o.message; if (!msg || msg.role !== 'assistant') continue;
  const parts = Array.isArray(msg.content) ? msg.content : [];
  for (const p of parts) {
    let t = '';
    if (p.type === 'text') t = p.text;
    if (p.type === 'tool_use' && p.input) t = p.input.report || p.input.result || p.input.message || p.input.text || '';
    if (typeof t === 'string' && /(^|\n)(SOURCE|FAILED)\t/.test(t) && t.length > best.length) best = t;
  }
}
if (!best) { console.error('no report found in', inFile); process.exit(1); }
const start = best.search(/(^|\n)(SOURCE|FAILED)\t/);
fs.writeFileSync(outFile, best.slice(start).replace(/^\n/, '').replace(/```/g, '').trim() + '\n');
console.log(outFile, best.split('\n').length, 'lines');
