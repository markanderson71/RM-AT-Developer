// Offline: draft-manual ingest (§6.8) — parsing, chunk shape (pending, reviewer, never Chris-authored), review order,
// reviewer approval rule, approval-view grouping. Chunker stubbed; no keys, no network.
import { readFileSync, existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import { parseManualMd, chunkDraftManual, toDraftChunk, REVIEW_ORDER, sectionRef } from '../lib/ingest/manual.js';
import { reviewerOf, normalizeChunk } from '../lib/store.js';
import { groupPending } from '../src/lib/progress.js';

const FILE = 'alpine-technical-manual-draft-2026-10-31.md';
// The real draft is not in git (public repo, unpublished text — §6.8). Without it, the content checks are skipped and
// the shape checks run on a fixture with the same heading format.
const PATH = new URL(`../reference-pending/${FILE}`, import.meta.url);
const REAL = existsSync(PATH);
const para = (t) => `${t} ${'lorem ipsum dolor sit amet '.repeat(4)}`.trim();
const FIXTURE = ['# fixture', ...['1a', '1b', '1c', '2a', '2b', '2c', '3a', '3b', '4b', '5a', '5b'].flatMap((id, i) => [
  `## ${id} Part › Chapter ${id} › ${id === '1c' ? 'Fundamental Integration' : `Section ${id}`} (p. ${20 + i * 9})`, '', para(`First ${id}.`), '', para(`Second ${id}.`), '']),
].join('\n');
const text = REAL ? readFileSync(PATH, 'utf8') : FIXTURE;
let n = 0; const ok = (name, fn, { real = false } = {}) => { if (real && !REAL) { console.log(`  skip ${name} (draft not on this machine)`); return; } fn(); n++; console.log(`  ok  ${name}`); };

console.log('selftest-manual');
const sections = parseManualMd(text);

ok('sections parse: every chapter in REVIEW_ORDER present, front matter / teaching / certification links absent', () => {
  const ids = new Set(sections.map((s) => s.id));
  for (const id of REVIEW_ORDER) assert.ok(ids.has(id), `missing ${id}`);
  assert.ok(!ids.has('0') && !ids.has('4a'));
  assert.ok(!sections.some((s) => /Certification/.test(s.section)));
  assert.ok(sections.every((s) => s.page >= 14 && s.page <= 125 && s.body.length > 60));
}, { real: true });

ok('text is clean: no unmapped ligatures, no editorial brackets, no page footers', () => {
  assert.ok(!/\(cid:\d+\)/.test(text));
  assert.ok(!/\[[^\]]*\]/.test(text), 'a [bracket] survived');
  assert.ok(!/©\s*PSIA-AASI/.test(text));
  assert.match(text, /Fundamental Integration/);
  assert.match(text, /direction/i);
  assert.ok(!/\b(direc on|pa erns|rela onship|instruc on)\b/i.test(text), 'ligature gap left a split word');
}, { real: true });

ok('the MA chapter carries the process the scorer leans on (cause-and-effect forms, DIRT + direction, add/reduce/change)', () => {
  const ev = sections.find((s) => s.id === '4b' && s.section === 'Evaluation').body;
  assert.match(ev, /One skill can cause an effect in another skill/);
  assert.match(ev, /An action in one phase of a turn/);
  assert.match(ev, /Direction – The trajectory of a movement/);
  const rx = sections.find((s) => s.id === '4b' && s.section === 'Prescription').body;
  assert.match(rx, /does not include\s+identifying learning activities/);
  assert.match(rx, /Add – Learn a new skill/);
}, { real: true });

const stub = async (title, piece) => piece.split(/\n\s*\n/).filter((p) => p.trim().length > 40).slice(0, 3).map((p, i) => ({ title: `${title} ${i}`, text: p, type: i ? 'principle' : 'not-a-type', criteria: ['cause_effect', 'bogus'], skills: ['edging', 'nope'] }));
const chunks = await chunkDraftManual({ file: FILE, text, draftDate: '2026-10-31', chunker: stub, log: () => {} });

ok('every chunk is pending, PSIA-authored, reviewed by chris, dated, tagged inside the vocabulary', () => {
  assert.ok(chunks.length > (REAL ? 50 : 10));
  for (const c of chunks) {
    assert.equal(c.approved, false); assert.equal(c.author, 'psia'); assert.equal(c.source, 'psia_doc');
    assert.equal(c.metadata.reviewer, 'chris'); assert.equal(c.metadata.version, 'draft'); assert.equal(c.date, '2026-10-31');
    assert.ok(c.source_ref.startsWith(`${FILE}#`));
    const n2 = normalizeChunk(c);                           // throws on a bad type / source
    assert.equal(n2.approved, false, 'normalizeChunk must not flip a psia_doc to approved');
    assert.ok(!c.criteria.includes('bogus') && !c.skills.includes('nope'));
  }
  assert.ok(chunks.some((c) => c.type === 'definition'), 'unknown type falls back to definition');
});

ok('author is never chris: draft text must not enter the privileged Chris slot (§7.3)', () => {
  assert.ok(chunks.every((c) => c.author !== 'chris'));
});

ok('chapter tags: 2c → l3_vs_at + desired_performances; 3a/3b → biomechanics; 5a/5b → equipment', () => {
  for (const c of chunks.filter((x) => x.metadata.chapter_id === '2c')) { assert.ok(c.skills.includes('l3_vs_at')); assert.ok(c.criteria.includes('desired_performances')); }
  for (const c of chunks.filter((x) => ['3a', '3b'].includes(x.metadata.chapter_id))) assert.ok(c.criteria.includes('biomechanics'));
  for (const c of chunks.filter((x) => ['5a', '5b'].includes(x.metadata.chapter_id))) assert.ok(c.criteria.includes('equipment'));
});

ok('reviewer rule: a draft chunk is approved by its reviewer; a Zoom chunk by its author', () => {
  assert.equal(reviewerOf(chunks[0]), 'chris');
  assert.equal(reviewerOf({ author: 'chris', metadata: {} }), 'chris');
  assert.equal(reviewerOf({ author: 'gates' }), 'gates');
  assert.equal(reviewerOf({ author: 'psia', metadata: {} }), 'psia');   // an approved-on-ingest PSIA chunk has no reviewer
});

ok('approval view: calls first (newest first), then manual sections in review order, document order inside', () => {
  const asPending = (c, i) => ({ id: `d${i}`, source_ref: c.source_ref, call_title: c.metadata.call_title, date: c.date, doc: true, group_order: c.metadata.group_order, page: c.metadata.page, reviewer: 'chris', author: 'psia', timestamp: c.metadata.timestamp, sec: c.metadata.sec });
  const zoom = [{ id: 'z1', source_ref: 'zoom:2026-09-18', author: 'chris', timestamp: '10:16' }, { id: 'z2', source_ref: 'zoom:2026-10-17', author: 'chris', timestamp: '01:00' }];
  const groups = groupPending([...chunks.map(asPending).reverse(), ...zoom]);
  assert.deepEqual(groups.slice(0, 2).map((g) => g.ref), ['zoom:2026-10-17', 'zoom:2026-09-18']);
  const docOrder = [...new Set(groups.filter((g) => g.doc).map((g) => g.items[0] && chunks.find((c) => c.source_ref === g.ref).metadata.chapter_id))];
  assert.deepEqual(docOrder, REVIEW_ORDER.filter((id) => docOrder.includes(id)));
  assert.equal(docOrder[0], '4b');
});

ok('sectionRef is stable (re-ingest with --replace finds the same refs)', () => {
  const s = sections.find((x) => x.id === '1c' && x.section === 'Fundamental Integration');
  assert.equal(sectionRef(FILE, s), `${FILE}#1c ${s.chapter} › Fundamental Integration`);
  assert.equal(toDraftChunk({ text: 'x'.repeat(50) }, { file: FILE, section: s, seq: 0, draftDate: '2026-10-31' }).metadata.timestamp, `p. ${s.page}`);
  if (REAL) assert.equal(s.page, 23);
});

console.log(`${n} groups passed${REAL ? '' : ' (fixture — put the draft in reference-pending/ for the content checks)'} · ${sections.length} sections · ${chunks.length} stub chunks`);
