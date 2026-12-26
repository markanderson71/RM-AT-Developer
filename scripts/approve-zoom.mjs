// Bulk-approve one call's pending statements on the mentor's behalf (added 2026-12-26).
//
// Mark, 12/26: "approve all the feedback of his 45 statements" — the 46 pending items from Chris's 10/19 call had sat
// unapproved since 10/20, so the scorer was not using his most recent feedback, and Mark does not want to add to
// Chris's load a month before the exam. This is an exception to "only the author approves" (§6.2), taken by Mark as
// the owner: each chunk is approved under its author's name and carries metadata.approval_note saying Mark approved it
// without the mentor reviewing it, so the record never claims he did. Checked before the run: none hedged, none
// flagged for a doubtful speaker.
//
//   node scripts/approve-zoom.mjs --ref zoom:2026-10-19 --dry     count, touch nothing
//   node scripts/approve-zoom.mjs --ref zoom:2026-10-19           approve (embeds each one — needs EMBEDDING_API_KEY)
//   --include-flagged   also approve items marked hedged or check-speaker (skipped and listed by default)
//
// Undo: set approved = false and embedding = null where metadata->>'approval_note' like 'bulk-approved by mark%'.
import 'dotenv/config';
import { listPending, approveChunk } from '../lib/store.js';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d; };
const REF = opt('ref', null);
const DRY = args.includes('--dry'), FLAGGED = args.includes('--include-flagged');
if (!REF || !/^zoom:\d{4}-\d{2}-\d{2}/.test(REF)) { console.error('--ref zoom:YYYY-MM-DD required'); process.exit(1); }
const NOTE = `bulk-approved by mark (${new Date().toISOString().slice(0, 10)}); not reviewed by the mentor in the app`;

const pending = await listPending({ source: 'chris_zoom', sourceRef: REF });
const flagged = (c) => c.metadata?.hedged === true || (c.metadata?.attribution?.check && String(c.metadata.attribution.check) !== 'false');
const todo = pending.filter((c) => FLAGGED || !flagged(c));
const held = pending.filter((c) => !FLAGGED && flagged(c));
console.log(`${pending.length} pending under ${REF} · ${todo.length} to approve · ${held.length} held back (hedged or doubtful speaker)${DRY ? ' — DRY RUN' : ''}`);
for (const c of held) console.log(`  held ${c.id.slice(0, 8)} ${c.metadata?.timestamp || ''} ${String(c.text).slice(0, 90)}`);
if (DRY || !todo.length) process.exit(0);

let ok = 0; const failed = [];
for (const c of todo) {
  try { await approveChunk(c.id, { actor: c.author, note: NOTE }); ok++; }
  catch (e) { failed.push(`${c.id.slice(0, 8)} ${e.message}`); }
  if ((ok + failed.length) % 10 === 0) console.log(`  ${ok + failed.length} / ${todo.length}`);
}
console.log(`approved ${ok}${failed.length ? ` · ${failed.length} failed:\n  ${failed.join('\n  ')}` : ''}`);
console.log(`check: ${(await listPending({ source: 'chris_zoom', sourceRef: REF })).length} still pending under ${REF}`);
