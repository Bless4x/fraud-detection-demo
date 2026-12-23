// Scores every exported row with the browser code (src/model.js) and prints JSON.
// Called by scripts/check_parity.py; can also be run on its own: node scripts/parity.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { logit, score, rowToTx, isBlocked } from '../src/model.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const model = JSON.parse(readFileSync(join(root, 'public/data/model.json'), 'utf8'));
const sample = JSON.parse(readFileSync(join(root, 'public/data/sample.json'), 'utf8'));

const out = sample.rows.map((r) => {
  const tx = rowToTx(sample.columns, r);
  const s = score(model, tx);
  return { row: tx.row, logit: logit(model, tx), score: s, blocked: isBlocked(s, model.threshold) };
});
process.stdout.write(JSON.stringify(out));
