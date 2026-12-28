// Offline checks for the assembler and result normalization. No network, no keys.  npm run test:score
import assert from 'node:assert/strict';
import { assemble, BUDGET, estTokens } from '../lib/assembler.js';
import { normalizeResult } from '../lib/score.js';
import { extractionToText } from '../lib/prompts/extract.js';
import { parseSummary, hasFullScores } from '../lib/parseSummary.js';
import { EVALUATE_SYSTEM } from '../lib/prompts/evaluate.js';
import { completeJson, stripOverlap, withDeadline, remainingMs, parseJsonLenient, stitchJson } from '../lib/llm.js';

const id = (n) => `${String(n).padStart(8, '0')}-0000-0000-0000-000000000000`;
const mk = (n, o) => ({ id: id(n), text: o.text || `chunk ${n} `.repeat(40), source: 'psia_doc', source_ref: `x#${n}`, criteria: ['general'], skills: [], type: 'principle', author: 'psia', date: null, approved: true, metadata: {}, similarity: 0.5 - n / 1000, ...o });
const defs = Array.from({ length: 9 }, (_, i) => mk(100 + i, { type: 'definition', source_ref: `at-ma-tu-assessment-form-2026.md#${i < 2 ? 'Instructor Decisions & Behavior › ' : 'MA › '}${i}` }));
const chris = [
  mk(1, { author: 'chris', source: 'chris_comment', source_ref: 'session:abc', date: '2026-09-17' }),
  mk(2, { author: 'chris', source: 'chris_comment', source_ref: 'session:SELF', date: '2026-09-17', metadata: { session_id: 'SELF' } }),
  mk(3, { author: 'chris', source: 'mentor_assessment', source_ref: 'mentor_assessment:chris', date: '2026-04-25' }),
];
const psia = Array.from({ length: 40 }, (_, i) => mk(200 + i, { text: 'p '.repeat(3000) }));   // ~1.6K tok each → must be capped
const calls = [];
const store = {
  getBySourceRefPrefix: async () => defs,
  searchByEmbedding: async (_e, o) => { calls.push(o); assert.notEqual(o.includeUnapproved, true); if (o.sources?.includes('chris_score') && o.types?.length === 1) return []; if (o.authors) return chris; return [...psia, defs[3]]; },
};
const x = { ma_type: 'at_exam', skills_referenced: ['edging', 'bogus'], observations: [], verbatim_key_phrases: ['tails break away'], equipment: { addressed: false } };

const a = await assemble(x, { sessionId: 'ma_SELF', deps: { embedQuery: async () => [0], store } });
assert.equal(a.manifest.counts.definitions, 7, 'Instructor Decisions lines excluded from definitions');
assert.equal(a.manifest.counts.chris, 2, 'self chunk excluded');
assert.ok(!a.context.includes('[c:00000002]'), 'self chunk not in context');
assert.ok(a.manifest.tokens.psia <= BUDGET.psia_max, 'psia capped');
assert.ok(a.manifest.tokens.total <= BUDGET.total, 'within total budget');
assert.ok(a.manifest.counts.psia > 0 && a.manifest.counts.psia < 40);
assert.ok(!Object.values(a.manifest.chunks).some((c) => c.slot === 'psia' && c.source_ref.startsWith('at-ma-tu')), 'definitions not duplicated in psia slot');
assert.deepEqual(calls.find((c) => c.sources?.includes('psia_doc')).skills, ['edging'], 'skill filter uses valid tags only');
assert.equal(calls.find((c) => c.authors)?.skills, undefined, 'Chris slot skips the skill filter');
assert.ok(!calls.find((c) => c.sources?.includes('mentor_assessment')).types.includes('exemplar'), 'exemplars are excluded from the Chris slot in the query');
assert.ok(calls.findIndex((c) => c.authors) < calls.findIndex((c) => c.sources?.includes('psia_doc')), 'Chris slot filled before PSIA');
assert.ok(a.context.indexOf('CHRIS') < a.context.indexOf('PSIA REFERENCE'));
const b = await assemble(x, { sessionId: 'SELF', includeSelf: true, deps: { embedQuery: async () => [0], store } });
assert.equal(b.manifest.counts.chris, 3);
assert.ok(extractionToText(x).startsWith('Key phrases'), 'substance first'); assert.ok(extractionToText(x).endsWith('MA type: at_exam'), 'tags last');
assert.ok(estTokens(EVALUATE_SYSTEM) <= BUDGET.template, 'template within its slot');

const raw = {
  scores: { cause_effect: '3', evaluate: 2, prescription: 9, desired_performances: 2, biomechanics: 2, equipment: 3, describe: 3, communication: 3 },
  score_rationale: { cause_effect: 'r' }, citations: { cause_effect: ['c:00000001', '[c:deadbeef]', 'c:00000001'], equipment: [] },
  did_well: ['a'], opportunity: ['b'], key_learning: 'k',
};
const n = normalizeResult(raw, { extraction: x, chunkIndex: a.chunkIndex });
assert.equal(n.scores.cause_effect, 3); assert.equal(n.scores.prescription, 6, 'clamped');
assert.equal(n.scores.equipment, 1, 'equipment guard'); assert.equal(n.quality.guards_applied.length, 1);
assert.deepEqual(n.citations.cause_effect, ['c:00000001']); assert.equal(n.quality.citations_invalid, 1);
assert.ok(n.citation_details['c:00000001'].author === 'chris');
assert.deepEqual(n.section_averages, { ma: 3.67, tu: 1.67 }); assert.equal(n.meets_standards, false);
assert.throws(() => normalizeResult({ scores: { cause_effect: 3 } }, { extraction: x, chunkIndex: {} }), /no score for/);
// §8.3 backward compatibility: the old parser and its full-scores check accept the new summary as stored in the Sheet.
assert.deepEqual(n.quality.ladder_skipped.length, 6, 'missing ladder rungs are flagged');
const stored = parseSummary(JSON.stringify(JSON.stringify(n)));
assert.ok(hasFullScores(stored), 'legacy hasFullScores passes'); assert.equal(stored.key_learning, 'k');

// ── session 6: extract v4 facts, speaker guard, exemplar bookkeeping ──
const { comparisonFacts } = await import('../lib/extractStats.js');
const { speakerGuard, EXTRACT_VERSION, EXTRACT_SCHEMA } = await import('../lib/prompts/extract.js');
assert.equal(EXTRACT_VERSION, 7); assert.ok(EXTRACT_SCHEMA.includes('fundamentals_explained')); assert.ok(EXTRACT_SCHEMA.includes('names_what_is_not_working') && EXTRACT_SCHEMA.includes('identity_claim')); assert.ok(EXTRACT_SCHEMA.includes('vs_ideal') && EXTRACT_SCHEMA.includes('states_effect_on_observed_performance'));
// ── v5 / v2-rag-5d (2026-12-22): the draft-ATM rules Chris approved ──
assert.ok(['effect_phase', 'predicted_next', 'change_kind', 'activity_only'].every((k) => EXTRACT_SCHEMA.includes(k)), 'v5 fields in the schema');
{
  const { EVALUATE_SYSTEM: E, EVALUATE_VERSION: V } = await import('../lib/prompts/evaluate.js');
  assert.equal(V, 'v2-rag-5d');
  assert.ok(/fundamental integration/.test(E) && /phase_to_phase/.test(E), 'C&E: three forms, integration named');
  assert.ok(/predicted_next\) is depth: evidence for a 5, never required for a 4/.test(E), 'predicting the next effect: a 5, never required for a 4');
  assert.ok(/guided, brushed, steered, carved, skidded/.test(E), 'steered joins the ski actions (guided/brushed kept)');
  assert.ok(/its DIRT or its direction/.test(E), 'direction alongside DIRT, still not the bar');
  assert.ok(/activity_only\) is partial however well delivered/.test(E) && /add, reduce or change/.test(E), 'drill-only prescription is partial');
  assert.ok(/blended relationship/.test(E), "the form's own words stay on desired performances");
  const { dirtTerms, connectionStats: cs } = await import('../lib/extractStats.js');
  assert.deepEqual(dirtTerms('hips toward the apex of the next turn'), ['toward the apex']);
  assert.deepEqual(dirtTerms('the direction of travel down the hill'), [], 'a bare "direction" of travel is not a qualifier');
  const st = cs({ connections: [
    { phase: 'initiation', effect_phase: 'finish', body_movement: 'late tipping', ski_performance: 'tails skid', outcome: 'speed', how_stated: true, how_quote: 'because', predicted_next: 'late onto the new edge' },
    { phase: 'shaping', effect_phase: 'shaping', fundamental: 'rotary', linked_fundamental: 'edging' },
  ] });
  assert.equal(st.phase_to_phase, 1); assert.equal(st.predicts_next, 1); assert.equal(st.fundamental_to_fundamental, 1); assert.equal(st.complete, 1);
}
const cf = comparisonFacts({ vs_intent: { state: 'made', reference_quote: 'you wanted a guided ski', quote: 'you wanted guided; the top was pivoted' }, vs_ideal: { state: 'made', quote: 'should be rounder' }, outcome_dimensions: ['turn_shape'] });
assert.equal(cf.vs_intent.state, 'made'); assert.equal(cf.vs_ideal.state, 'partial', '"made" without the ideal quoted is partial'); assert.equal(cf.made, true); assert.equal(cf.both_made, false);
assert.equal(cf.intent_referenced_quote, 'you wanted a guided ski', 'v3 fields still written');
assert.equal(comparisonFacts({ made: true, intent_referenced_quote: 'r', quote: 'q' }).vs_intent.state, 'made', 'a stored v3 comparison is lifted');
assert.equal(comparisonFacts(null).made, false); assert.equal(comparisonFacts({ vs_ideal: { state: 'bogus' } }).vs_ideal.state, 'absent');
const sess = { sections: { prescription_delivery: 'Mark: Keep your zipper facing the fall line and steer both feet from the top of the turn.\nPeer: So focus on initiating with a guided ski from the top of the turn.' } };
const gx = { prescription: { delivery_to_peer: 'Focus on initiating with a guided ski from the top of the turn', peer_restated: null } };
assert.equal(speakerGuard(gx, sess).length, 1); assert.equal(gx.prescription.delivery_to_peer, null); assert.ok(gx.prescription.peer_restated.startsWith('Focus on'), "the peer's words go back where they belong");
const gy = { prescription: { delivery_to_peer: 'Keep your zipper facing the fall line and steer both feet from the top of the turn.' } };
assert.equal(speakerGuard(gy, sess).length, 0, "Mark's own words are left alone");
// evidence guards, on the real 7uk7lnh quotes from the failed v2-rag-3 live run (9/19)
const { evidenceGuards } = await import('../lib/prompts/extract.js');
const { whoSaid } = await import('../lib/coaching.js');
const ideal = 'Turn shape is symetrical above and below the fall line and rounded, corridor is consitant through out the run and speed in the turn is relatively similiar at the top and bottom of the turn and the skier COM has a consistant fall line orientation.';
const eqQ = "the skier should reexamine their boot selection. The skier has the ability to hyperflex their ankles as forces build. The longer length of the skier's tibia and femur are also a contributing factors. A more rigid cuff or boot fit might allow the skier to have better fore/aft control. This will help the skier be more centered by having the boot better support the skier as they move their center of mass in terrain with higher forces.";
const peerIntent = 'I wanted the skis to pivot and release cleanly through each trough so I could stay stacked and control speed down the fall line.';
const bumps = (where) => ({ sections: { private_notes: where === 'notes' ? ideal : 'short note', peer_dialog: `Mark: What were you going for?\nPeer: ${peerIntent}`, presentation: `${where === 'spoken' ? `${ideal} ` : ''}the skier struggled to maintain a corridor and a symmetrical turn shape, and speed control largely depended on the top of the bump. ${eqQ}` } });
const inv = () => ({ desired_performance: { stated: true, quote: ideal }, task: { described: true, quote: ideal }, equipment: { addressed: true, quote: eqQ, states_effect_on_observed_performance: true },
  comparison_to_intended_outcome: { vs_intent: { state: 'made', reference_quote: peerIntent, quote: 'the skier struggled to maintain a corridor' }, vs_ideal: { state: 'made', reference_quote: ideal, quote: 'the skier struggled to maintain a corridor and a symmetrical turn shape' } } });
const xn = inv(); const gn = evidenceGuards(xn, bumps('notes')); const cn = comparisonFacts(xn.comparison_to_intended_outcome);
assert.equal(xn.desired_performance.stated, false, 'an ideal that exists only in private notes was never stated'); assert.equal(xn.task.described, false);
assert.equal(cn.vs_ideal.state, 'partial', 'a comparison to an ideal he never said out loud is partial'); assert.equal(cn.both_made, false);
assert.equal(xn.equipment.states_effect_on_observed_performance, false, 'should / might allow / will help = recommendation, not an effect (Chris, 9/18)'); assert.equal(xn.equipment.addressed, true);
assert.equal(cn.vs_intent.state, 'made'); assert.equal(cn.vs_intent.reference_is_marks_words, false, "the peer's words as the reference are flagged, not punished"); assert.equal(gn.length, 5);
const xs = inv(); evidenceGuards(xs, bumps('spoken'));
assert.equal(xs.desired_performance.stated, true, 'in the notes AND spoken = spoken'); assert.equal(comparisonFacts(xs.comparison_to_intended_outcome).both_made, true);
const eff = { equipment: { addressed: true, states_effect_on_observed_performance: true, quote: 'Her boots are too soft, so the cuff collapsed in every trough and her hips dropped behind her feet.' } };
evidenceGuards(eff, { sections: { presentation: eff.equipment.quote } }); assert.equal(eff.equipment.states_effect_on_observed_performance, true, 'a stated effect on what she did is left alone');
assert.equal(whoSaid(peerIntent, bumps('notes')).by, 'other'); assert.equal(whoSaid(ideal, bumps('notes')).by, 'notes'); assert.equal(whoSaid(ideal, bumps('spoken')).by, 'mark_spoken');
const { EVALUATE_SYSTEM: ES } = await import('../lib/prompts/evaluate.js');
assert.ok(/bounds the rung, never sets it/.test(ES) && !/closest in evidence/.test(ES));

const idx = { ...a.chunkIndex, '0000aaaa': { id: '0000aaaa-x', slot: 'exemplars', source: 'chris_score', author: 'chris', date: '2026-09-18', type: 'exemplar', source_ref: 'session:7uk7lnh', title: 't', text: 'EXEMPLAR …' } };
const ne = normalizeResult({ ...raw, citations: { ...raw.citations, evaluate: ['c:0000aaaa'] }, exemplar_anchor: { evaluate: 'c:0000aaaa Evaluate: Chris 2 — equal' } }, { extraction: x, chunkIndex: idx });
assert.deepEqual(ne.quality.exemplars_in_context, ['c:0000aaaa']); assert.deepEqual(ne.quality.exemplars_cited, ['c:0000aaaa']); assert.equal(ne.quality.exemplar_lines_anchored, 1);
assert.equal(ne.citation_details['c:0000aaaa'].type, 'exemplar');
assert.deepEqual(n.quality.exemplars_cited, [], 'no exemplars in context → none cited, no error');

// ── v2-rag-5: the exemplar bound is enforced in code, on Chris's number as stored, never on volume or on the evaluator's arithmetic ──
{
  const { exemplarBound, normalizeLine } = await import('../lib/score.js');
  const bidx = { ...idx,
    '0000aaaa': { ...idx['0000aaaa'], scores: { cause_effect: 2, evaluate: 2, prescription: 3, desired_performances: 2, biomechanics: 3, equipment: 3 } },
    '0000bbbb': { id: '0000bbbb-x', slot: 'exemplars', source: 'chris_score', author: 'chris', date: '2026-09-23', type: 'exemplar', source_ref: 'session:sjm4bip', title: 't', text: 'EX2', scores: { cause_effect: 3, evaluate: 2, prescription: 2, desired_performances: 3, biomechanics: 2, equipment: 2 } },
    '0000cccc': { id: '0000cccc-x', slot: 'chris', source: 'chris_zoom', author: 'chris', date: '2026-09-24', type: 'principle', source_ref: 'zoom:2026-09-24', title: null, text: 'not an exemplar' },
  };
  // the 7uk7lnh Evaluate case: "comparable or slightly stronger" against a both_made line Chris scored 2, then 3 — equal is a ceiling
  let b = exemplarBound('evaluate', 3, [{ exemplar: 'c:0000aaaa', chris: 2, relation: 'equal', difference: 'none' }], bidx);
  assert.equal(b.score, 2); assert.match(b.guard, /equal to exemplar c:0000aaaa \(Chris 2\) ⇒ 2/);
  // weaker clamps too; stronger never lowers, and never raises (no floor in code)
  assert.equal(exemplarBound('evaluate', 3, [{ exemplar: 'c:0000aaaa', relation: 'weaker' }], bidx).score, 2);
  assert.equal(exemplarBound('evaluate', 3, [{ exemplar: 'c:0000aaaa', relation: 'stronger', difference: 'complete where exemplar had none' }], bidx).score, 3);
  assert.equal(exemplarBound('evaluate', 1, [{ exemplar: 'c:0000aaaa', relation: 'stronger' }], bidx).score, 1, 'no floor');
  // the ceiling is the LOWEST equal/weaker exemplar's number, per line, read from the exemplar — a misreported chris value is ignored
  b = exemplarBound('cause_effect', 3, [{ exemplar: 'c:0000bbbb', chris: 3, relation: 'equal' }, { exemplar: 'c:0000aaaa', chris: 5, relation: 'equal' }], bidx);
  assert.equal(b.score, 2); assert.equal(b.bounds[1].chris, 2); assert.equal(b.bounds[1].stated_chris, 5);
  // a non-exemplar id, an unknown id, or a garbage relation is recorded invalid and bounds nothing
  b = exemplarBound('prescription', 4, [{ exemplar: 'c:0000cccc', relation: 'equal' }, { exemplar: 'c:deadbeef', relation: 'weaker' }, { exemplar: 'c:0000aaaa', relation: 'about the same' }], bidx);
  assert.equal(b.score, 4); assert.deepEqual(b.bounds.map((x) => x.valid), [false, false, false]);
  // under-scores are untouched: the three lines where the baseline scored below Chris all had equal/weaker anchors and scores already ≤ N
  assert.equal(exemplarBound('biomechanics', 2, [{ exemplar: 'c:0000aaaa', relation: 'equal' }, { exemplar: 'c:0000bbbb', relation: 'weaker' }], bidx).score, 2);
  // wired into normalizeResult and normalizeLine, logged as a guard, section averages recomputed after the clamp
  const nr = normalizeResult({ ...raw, exemplar_bounds: { evaluate: [{ exemplar: 'c:0000aaaa', chris: 2, relation: 'equal', difference: 'none' }] } }, { extraction: x, chunkIndex: bidx });
  assert.equal(nr.scores.evaluate, Math.min(raw.scores.evaluate, 2)); assert.equal(nr.exemplar_bounds.evaluate.length, 1);
  if (raw.scores.evaluate > 2) { assert.ok(nr.quality.guards_applied.some((g) => /^evaluate: model gave/.test(g))); assert.equal(nr.section_averages.ma, Math.round(((nr.scores.cause_effect + 2 + nr.scores.prescription) / 3) * 100) / 100); }
  const nl = normalizeLine({ scores: { evaluate: 3 }, citations: { evaluate: [] }, justifications: { evaluate: { 2: 'a', 3: 'b', 4: 'c' } }, exemplar_bounds: { evaluate: [{ exemplar: 'c:0000bbbb', relation: 'equal' }] } }, { line: 'evaluate', extraction: x, chunkIndex: bidx });
  assert.equal(nl.score, 2); assert.equal(nl.exemplar_bounds[0].chris, 2);
  assert.ok(/volume is not depth/.test(ES) && /"comparable" is equal/.test(ES) && /exemplar_bounds/.test(ES));
}

// ── 7c: DIRT vs adjective (Chris on a5v6zxm DP 2 vs sjm4bip DP 3, relayed by Mark) — deterministic, logged ──
{
  const { dirtFacts, dirtTerms } = await import('../lib/extractStats.js');
  const sj = 'the skier would need to blend turning the skis with lower legs under a stable upper body while using leg tipping to manage edge angles to guide the ski, blending and varying the rate of extension and flexion of the ankle, knee, and hip.';
  const a5 = 'the skier actively recenters on the ski through all phases of the turn as the skis meet terrain resistance, using active extension and flexion of the ankle, knee, and hip. Additionally, the turn would be shaped above and below the fall line, with the skier guiding the ski through most of the turn using leg rotation while keeping the pelvis stable.';
  assert.deepEqual(dirtTerms(sj), ['varying', 'rate'], 'sjm4bip: varying the RATE');
  assert.deepEqual(dirtTerms('active extension and flexion, strong edging, good balance, proper timing'), ['timing'], 'adjectives never count; a DIRT noun does');
  const fa = dirtFacts({ desired_performance: { stated: true, quote: a5, fundamentals_blended: ['rotary'] }, prescription: { delivery_to_peer: 'Try flexing your ankles more gradually as you enter the turn.', rationale_to_examiner: null } });
  assert.equal(fa.desired_performance.dirt_qualified, true, 'a5v6zxm says "through all phases" — a DIRT phrase (duration); the adjective "active" is not what qualified it');
  assert.deepEqual(fa.desired_performance.dirt_terms, ['through all phases']);
  assert.equal(fa.prescription.dirt_qualified, true); assert.deepEqual(fa.prescription.dirt_terms, ['gradually']);
  assert.equal(dirtFacts({ desired_performance: { stated: false, quote: null } }).desired_performance.dirt_qualified, false);
  assert.equal(dirtFacts(null), null); assert.deepEqual(dirtFacts({}), {});
}

// ── completeJson and a response cut off at max_tokens (10/7: "Expected ',' or ']' after array element … position 22980",
//    then a 200 with no body when the doubled-budget retry outlived Vercel's 300 s) ──
{
  const fake = (script) => { const calls = []; return { calls, messages: { stream: (req) => { calls.push(req); const r = script[calls.length - 1]; return { abort() {}, finalMessage: async () => ({ stop_reason: r.stop, content: [{ type: 'text', text: r.text }], usage: { output_tokens: 1 } }) }; } } }; };
  // truncated first → the model is asked to CONTINUE from the cut, the halves are stitched, same budget (never doubled)
  let c = fake([{ stop: 'max_tokens', text: '{"a":[1,2,' }, { stop: 'end_turn', text: '3],"b":"x"}' }]);
  assert.deepEqual(await completeJson({ model: 'm', system: 's', user: 'u', maxTokens: 6000, _client: c }), { a: [1, 2, 3], b: 'x' });
  assert.equal(c.calls.length, 2); assert.equal(c.calls[1].max_tokens, 6000); assert.match(c.calls[1].messages[0].content, /Continue from EXACTLY that point/);
  // a continuation that re-emits the tail of the cut, or opens a fence, is stitched cleanly
  c = fake([{ stop: 'max_tokens', text: '{"a":[1,2,' }, { stop: 'end_turn', text: '```json\n[1,2,3],"b":"x"}' }]);
  assert.deepEqual(await completeJson({ model: 'm', system: 's', user: 'u', maxTokens: 6000, _client: c }), { a: [1, 2, 3], b: 'x' });
  assert.equal(stripOverlap('{"a":[1,2,', '1,2,3]}'), '3]}'); assert.equal(stripOverlap('{"a":[1,2,', '3]}'), '3]}');
  // still truncated after the continuation → an explained 422, not a JSON parse error
  c = fake([{ stop: 'max_tokens', text: '{' }, { stop: 'max_tokens', text: '"a":[' }]);
  await assert.rejects(() => completeJson({ model: 'm', system: 's', user: 'u', maxTokens: 6000, _client: c }), (e) => e.status === 422 && /did not fit/.test(e.message));
  // 10/7 third report: a COMPLETE response with one syntax slip, identical on every attempt at temperature 0 — repaired, no retry
  for (const bad of ['{"a":["x" "y"]}', '{"a":["he said "tip" more","z"]}', '{"a":["x",],}']) {
    c = fake([{ stop: 'end_turn', text: bad }]);
    const v = await completeJson({ model: 'm', system: 's', user: 'u', maxTokens: 6000, _client: c });
    assert.equal(c.calls.length, 1, bad); assert.ok(Array.isArray(v.a) && v.a.length >= 1, bad);
  }
  assert.deepEqual(parseJsonLenient('```json\n{"a":["he said "tip" more"]}\n```'), { value: { a: ['he said "tip" more'] }, repaired: true });
  assert.deepEqual(parseJsonLenient('{"a":1}'), { value: { a: 1 }, repaired: false });
  // a truncated response is never repaired — it is continued (a repair would silently drop the rest of the inventory)
  c = fake([{ stop: 'max_tokens', text: '{"a":["x","y"' }, { stop: 'end_turn', text: ',"z"],"b":1}' }]);
  assert.deepEqual(await completeJson({ model: 'm', system: 's', user: 'u', maxTokens: 6000, _client: c }), { a: ['x', 'y', 'z'], b: 1 });
  assert.equal(c.calls.length, 2);
  // a continuation that restarts at the beginning of the line it was cut on is joined at that line
  const headL = '{\n  "a": [\n    "x",\n    "long phrase that was cut he';
  assert.deepEqual(stitchJson(headL, '    "long phrase that was cut here",\n    "z"\n  ]\n}'), { a: ['x', 'long phrase that was cut here', 'z'] });
  // not repairable → one retry that shows the slip, off temperature 0, and the result is parsed leniently too
  c = fake([{ stop: 'end_turn', text: 'no json here at all' }, { stop: 'end_turn', text: '{"a":[1,2]}' }]);
  assert.deepEqual(await completeJson({ model: 'm', system: 's', user: 'u', maxTokens: 6000, _client: c }), { a: [1, 2] });
  assert.equal(c.calls[1].max_tokens, 6000); assert.equal(c.calls[1].temperature, 0.3); assert.match(c.calls[1].messages[0].content, /could not be parsed as JSON/);
  // the endpoint's deadline: no retry starts when it cannot finish; the per-call budget never outlives the deadline
  c = fake([{ stop: 'max_tokens', text: '{' }, { stop: 'end_turn', text: '}' }]);
  await assert.rejects(() => withDeadline(20_000, () => completeJson({ model: 'm', system: 's', user: 'u', maxTokens: 6000, _client: c })), (e) => e.status === 422 && /no time left/.test(e.message));
  assert.equal(c.calls.length, 1);
  assert.equal(remainingMs(), Infinity); await withDeadline(5000, async () => { assert.ok(remainingMs() <= 5000 && remainingMs() > 4000); });
  console.log('ok   completeJson: a cut-off response is continued and stitched (never regenerated bigger); retries respect the endpoint deadline');
}

console.log('selftest-score: all checks passed');
