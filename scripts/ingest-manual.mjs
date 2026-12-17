// Draft Alpine Technical Manual → pending psia_doc chunks for Chris (architecture §6.8).
//
//   node scripts/ingest-manual.mjs --dry                 chunk with Sonnet, write manual-preview.json, touch nothing
//   node scripts/ingest-manual.mjs                       chunk and insert PENDING (no embedding — unretrievable)
//   node scripts/ingest-manual.mjs --replace             first delete this file's still-pending chunks (approved ones stay)
//   node scripts/ingest-manual.mjs --only 4b,1c          limit to chapters (ids from the ## headings)
//   node scripts/ingest-manual.mjs --file <name.md> --date 2026-10-31
//
// Needs ANTHROPIC_API_KEY (Sonnet) and, unless --dry, SUPABASE_URL / SUPABASE_SERVICE_KEY. No Voyage key: nothing is
// embedded until Chris approves. No endpoint on purpose — the function count stays 12 (§17).
import 'dotenv/config';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chunkDraftManual } from '../lib/ingest/manual.js';

const args = process.argv.slice(2);
const flag = (n) => args.includes(`--${n}`);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const FILE = opt('file', 'alpine-technical-manual-draft-2026-10-31.md');
const DATE = opt('date', (FILE.match(/(\d{4}-\d{2}-\d{2})/) || [])[1]);
const ONLY = opt('only', null)?.split(',').map((x) => x.trim());
const DRY = flag('dry');
if (!DATE) { console.error('--date YYYY-MM-DD required (not in the file name)'); process.exit(1); }

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const text = readFileSync(join(root, 'reference-pending', FILE), 'utf8');
console.log(`reference-pending/${FILE} (draft ${DATE})${ONLY ? ` — only ${ONLY.join(', ')}` : ''}${DRY ? ' — DRY RUN' : ''}`);

const chunks = await chunkDraftManual({ file: FILE, text, draftDate: DATE, only: ONLY });
const by = (k) => chunks.reduce((a, c) => ({ ...a, [k(c)]: (a[k(c)] || 0) + 1 }), {});
console.log(`\n${chunks.length} chunks · by type ${JSON.stringify(by((c) => c.type))}`);
console.log(`by chapter ${JSON.stringify(by((c) => c.metadata.chapter_id))}`);

if (DRY) {
  writeFileSync(join(root, 'manual-preview.json'), JSON.stringify(chunks, null, 2));
  console.log('wrote manual-preview.json — read it before the real run; a dry run is a preview, not a record (§6.2).');
  process.exit(0);
}

const store = await import('../lib/store.js');
if (flag('replace')) console.log(`replaced: deleted ${await store.deletePendingByRefPrefix('psia_doc', `${FILE}#`)} pending chunk(s) of this file`);
let inserted = 0, skipped = 0;
for (let i = 0; i < chunks.length; i += 40) {            // batches keep the dedupe query's source_ref list short
  const r = await store.insertPending(chunks.slice(i, i + 40));
  inserted += r.inserted; skipped += r.skipped;
}
console.log(`inserted ${inserted} pending · skipped ${skipped} already there`);
const pending = await store.listPending({ source: 'psia_doc', author: 'chris' });
const mine = pending.filter((c) => c.metadata?.file === FILE);
const retrievable = mine.filter((c) => c.approved).length;
console.log(`check: ${mine.length} pending for chris under ${FILE}# · ${retrievable} approved (must be 0 until he approves)`);
