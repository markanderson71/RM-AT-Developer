// Bulk-approve the draft manual's pending chunks for Chris (architecture §6.8, added 2026-12-24).
//
// Mark, 12/24: "i want to mark all as approved by chris" — Chris has endorsed the draft, so the per-section review in
// the Progress tab is skipped. Each chunk is approved as chris (the reviewer the chunk names) and carries
// metadata.approval_note saying it was a bulk approval by Mark on Chris's say-so, so the record never claims he
// clicked it. Embedding happens here, one chunk at a time, exactly as in the approval view.
//
//   node scripts/approve-manual.mjs --dry            count what would be approved, touch nothing
//   node scripts/approve-manual.mjs                  approve every pending chunk of the file
//   node scripts/approve-manual.mjs --only 4b,1c     limit to chapters
//
// Needs SUPABASE_URL / SUPABASE_SERVICE_KEY and EMBEDDING_API_KEY. Undo: set approved = false (and embedding = null)
// on the chunks whose metadata.approval_note starts "bulk" — they then fall out of retrieval.
import 'dotenv/config';
import { listPending, approveChunk } from '../lib/store.js';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const FILE = opt('file', 'alpine-technical-manual-draft-2026-10-31.md');
const ONLY = opt('only', null)?.split(',').map((x) => x.trim());
const DRY = args.includes('--dry');
const NOTE = `bulk-approved by mark on chris's say-so (${new Date().toISOString().slice(0, 10)}); not reviewed chunk by chunk in the app`;

const pending = (await listPending({ source: 'psia_doc', author: 'chris' }))
  .filter((c) => c.metadata?.file === FILE && (!ONLY || ONLY.includes(c.metadata?.chapter_id)));
console.log(`${pending.length} pending draft chunks under ${FILE}${ONLY ? ` (only ${ONLY.join(', ')})` : ''}${DRY ? ' — DRY RUN' : ''}`);
if (DRY || !pending.length) process.exit(0);

let ok = 0; const failed = [];
for (const c of pending) {
  try { await approveChunk(c.id, { actor: 'chris', note: NOTE }); ok++; }
  catch (e) { failed.push(`${c.id.slice(0, 8)} ${e.message}`); }
  if ((ok + failed.length) % 25 === 0) console.log(`  ${ok + failed.length} / ${pending.length}`);
}
console.log(`approved ${ok}${failed.length ? ` · ${failed.length} failed:\n  ${failed.join('\n  ')}` : ''}`);
const left = (await listPending({ source: 'psia_doc', author: 'chris' })).filter((c) => c.metadata?.file === FILE).length;
console.log(`check: ${left} still pending under ${FILE}`);
