// Offline: habit indicators (session H1) — each read on fixture extractions, streaks, score-by-habit, reps from sessions.
import assert from 'node:assert/strict';
import { HABITS, HABIT, measureHabits, fundKeys, interacting, habitRun, scoreByHabit } from '../lib/habits.js';
import { EXTRACT_SCHEMA } from '../lib/prompts/extract.js';
import { habitReps, habitFocus } from '../src/lib/progress.js';

let n = 0; const ok = (name, fn) => { fn(); n++; console.log(`  ok  ${name}`); };
const chain = (o) => ({ phase: 'shaping', prompted: false, how_stated: false, ...o });
// 10/19-like: two fundamentals linked, ski reached, no outcome with how; equipment asserted; soft prescription.
const two = {
  connections: [chain({ fundamental: 'rotary', linked_fundamental: 'edging', ski_performance: 'tails skid', outcome: 'speed' }), chain({ fundamental: 'ski-to-ski pressure', body_movement: 'late transfer' })],
  comparison_to_intended_outcome: { vs_intent: { state: 'made', reference_quote: 'a round turn', quote: 'it was not round' }, vs_ideal: { state: 'absent' }, outcome_dimensions: ['turn_shape'] },
  prescription: { chain: { skier_input: 'open the knees', fundamental_changed: 'rotary', other_fundamentals_affected: 'edging', ski_performance_change: null, outcome_change: 'consistent shape' }, activity_only: false, names_what_is_not_working: false },
  equipment: { addressed: true, states_effect_on_observed_performance: false, linked_to_environment: true, identity_claim: 'asserted' },
  desired_performance: { stated: true, fundamentals_blended: ['edging', 'rotary', 'pressure'] },
  delivery_stats: { peer_prescription_words: 196 },
};
// What Chris asks for.
const three = {
  connections: [chain({ fundamental: 'rotary', linked_fundamental: 'edging and ski-to-ski pressure', ski_performance: 'the ski is steered', outcome: 'turn_shape', how_stated: true, how_quote: 'because the edge is released' })],
  comparison_to_intended_outcome: { vs_intent: { state: 'made', reference_quote: 'a', quote: 'b' }, vs_ideal: { state: 'made', reference_quote: 'c', quote: 'd' }, outcome_dimensions: ['speed'] },
  prescription: { chain: { fundamental_changed: 'edging', other_fundamentals_affected: 'rotary', ski_performance_change: 'the ski bends earlier', outcome_change: 'rounder turn' }, activity_only: false, names_what_is_not_working: true },
  equipment: { addressed: true, states_effect_on_observed_performance: true, linked_to_environment: true, identity_claim: 'inferred' },
  desired_performance: { stated: true, fundamentals_blended: ['edging'] },
};

console.log('selftest-habits');
ok('every indicator has Chris\'s words, a dated call, a rule and at least one form line', () => {
  for (const h of HABITS) { assert.ok(h.tip.quote.length > 8 && /^\d+\/\d+$/.test(h.tip.when) && h.how && h.lines.length, h.key); assert.ok(['habit', 'strength', 'refine'].includes(h.kind)); }
  assert.equal(new Set(HABITS.map((h) => h.key)).size, HABITS.length);
});
ok('fundamentals are counted by what they are, not how they are worded', () => {
  assert.deepEqual([...fundKeys('tipping the skis', 'angulation')], ['edging']);
  assert.deepEqual([...fundKeys('steering with the legs and ski-to-ski pressure')].sort(), ['rotary', 'ski_to_ski']);
  assert.deepEqual([...fundKeys('pressure')], ['pressure']);
  assert.deepEqual([...fundKeys('pressure', 'outside ski')], ['ski_to_ski'], 'a bare "pressure" is not a second fundamental beside ski to ski');
});
ok('three fundamentals: two linked + one only named is NO; three linked is YES', () => {
  const a = measureHabits(two).three_fundamentals, b = measureHabits(three).three_fundamentals;
  assert.equal(a.state, 'no'); assert.match(a.detail, /^2 in one thread: .*also named, not joined to it: ski to ski/);
  assert.equal(b.state, 'yes'); assert.equal(interacting(three).linked.size, 3);
  // the 10/19 shape, in the clerk's own tags: three fundamentals linked, but in pairs that never join, and one pair only under questioning
  const c = (section, f, l, prompted = false) => ({ section, fundamental: f, linked_fundamental: l, prompted });
  const oct19 = { connections: [c('presentation', 'pressure', 'ski_to_ski'), c('presentation', 'balance_fore_aft', 'edging'), c('prescription_delivery', 'edging', 'balance_fore_aft'), c('examiner_qa', 'edging', 'rotary', true)] };
  const r = measureHabits(oct19).three_fundamentals;
  assert.equal(r.state, 'no', 'Chris, 10/19: "you\'re only speaking to two"'); assert.match(r.detail, /^2 in one thread/);
  // joined: A affects B, B affects C, same section; a bare "pressure" beside ski to ski is not a third
  assert.equal(measureHabits({ connections: [c('presentation', 'balance_fore_aft', 'rotary'), c('presentation', 'rotary', 'edging')] }).three_fundamentals.state, 'yes');
  assert.equal(measureHabits({ connections: [c('presentation', 'ski_to_ski', 'pressure'), c('presentation', 'pressure', 'rotary')] }).three_fundamentals.state, 'no');
  // extract v7: one claim can carry three (a Chain-coach drill is ONE record) — but only those whose effect is stated
  const one = (list) => ({ connections: [{ section: 'presentation', prompted: false, fundamental: 'edging', linked_fundamental: 'pressure', fundamentals_explained: list }] });
  assert.equal(measureHabits(one(['ski_to_ski', 'edging', 'rotary'])).three_fundamentals.state, 'yes', "Mark's 12/26 rep");
  assert.equal(measureHabits(one(['balance_fore_aft', 'edging'])).three_fundamentals.state, 'no', 'the 10/19 chain: aft → cannot tip → cannot guide; rotary is only acted on');
  assert.equal(measureHabits(one([])).three_fundamentals.state, 'no');
  assert.deepEqual([...fundKeys('rapid extension of both knees', 'flexion')], [], 'flexing and extending are movements, not magnitude of pressure');
  assert.deepEqual([...fundKeys('pressure_magnitude')], ['magnitude']);
  assert.deepEqual([...fundKeys('upper_lower_separation')], ['rotary']); assert.deepEqual([...fundKeys('balance_lateral')], ['ski_to_ski']);
});
ok('the other reads: full chain, both comparisons, change not task, names the gap, equipment ×2, strengths', () => {
  const a = measureHabits(two), b = measureHabits(three);
  assert.equal(a.full_chain.state, 'no'); assert.match(a.full_chain.detail, /the how/); assert.equal(b.full_chain.state, 'yes');
  assert.equal(a.both_comparisons.state, 'no'); assert.equal(b.both_comparisons.state, 'yes');
  assert.equal(a.change_not_task.state, 'no'); assert.match(a.change_not_task.detail, /what the ski does differently/); assert.equal(b.change_not_task.state, 'yes');
  assert.equal(measureHabits({ prescription: { chain: {}, activity_only: true } }).change_not_task.detail, 'an activity or drill, no change stated');
  assert.equal(measureHabits({ prescription: { chain: { ski_performance_change: 'x', outcome_change: 'y' } } }).change_not_task.state, 'na', 'pre-v5: the chain summary alone is not trusted');
  assert.equal(a.names_gap.state, 'no'); assert.equal(b.names_gap.state, 'yes');
  assert.equal(a.equipment_effect.state, 'no'); assert.equal(b.equipment_effect.state, 'yes');
  assert.equal(a.equipment_inferred.state, 'no'); assert.equal(b.equipment_inferred.state, 'yes');
  assert.equal(a.dp_blend.state, 'yes'); assert.equal(b.dp_blend.state, 'no');
  assert.equal(a.reaches_ski.state, 'yes');
  assert.equal(a.peer_brief.state, 'na'); assert.equal(a.peer_brief.value, 196, 'length is tracked, never judged');
});
ok('older extractions: the two v6 reads are not measured, never a no; an empty extraction is all na', () => {
  const old = JSON.parse(JSON.stringify(two)); delete old.prescription.names_what_is_not_working; delete old.equipment.identity_claim;
  assert.equal(measureHabits(old).names_gap.state, 'na'); assert.equal(measureHabits(old).equipment_inferred.state, 'na');
  assert.ok(Object.values(measureHabits({})).every((s) => s.state === 'na'));
  assert.ok(EXTRACT_SCHEMA.includes('names_what_is_not_working') && EXTRACT_SCHEMA.includes('identity_claim'));
});
ok('a one-line drill reads only the habits behind that line', () => {
  assert.deepEqual(Object.keys(measureHabits(three, { line: 'equipment' })).sort(), ['equipment_effect', 'equipment_inferred']);
  assert.ok('three_fundamentals' in measureHabits(three, { line: 'cause_effect' }));
});
const rep = (state, ce, chris, kind = 'session') => ({ kind, states: { three_fundamentals: { state } }, lines: { cause_effect: ce, prescription: ce }, mentor: chris == null ? {} : { cause_effect: chris } });
ok('streak counts clean reps from the newest back; na neither breaks nor extends it; 10 retires', () => {
  const r = habitRun([rep('yes'), rep('no'), rep('yes'), rep('na'), rep('yes')], 'three_fundamentals');
  assert.deepEqual([r.measured, r.clean, r.streak, r.retired, r.last], [4, 3, 2, false, 'yes']);
  assert.equal(habitRun(Array.from({ length: 10 }, () => rep('yes')), 'three_fundamentals').retired, true);
  assert.equal(habitRun([rep('yes'), rep('no')], 'three_fundamentals').streak, 0);
});
ok('score by habit: full sessions only, AI and Chris apart, counts returned', () => {
  const s = scoreByHabit([rep('no', 2, 2), rep('no', 2, null), rep('yes', 3, 3), rep('yes', 4, null), rep('yes', 5, null, 'drill')], 'three_fundamentals');
  const ce = s.find((x) => x.line === 'cause_effect');
  assert.deepEqual(ce.ai, { with: 3.5, nWith: 2, without: 2, nWithout: 2 });
  assert.deepEqual(ce.chris, { with: 3, nWith: 1, without: 2, nWithout: 1 });
});
ok('reps from sessions: extraction read, drill habits read, shed extraction listed, mentor sealed out; focus falls back', () => {
  const scores = { cause_effect: 2, evaluate: 2, prescription: 3, desired_performances: 3, biomechanics: 3, equipment: 2 };
  const full = { id: 'a', date: '2026-10-19', activity: 'Bumps', summary: JSON.stringify({ scores, meta: { scorer: 'v2-rag-5c' }, extraction: two }), mentorFeedback: [] };
  const shed = { id: 'b', date: '2026-10-20', activity: 'Short turns', summary: JSON.stringify({ scores, meta: { scorer: 'v2-rag-5c' } }), mentorFeedback: [] };
  const drill = { id: 'c', date: '2026-12-26', type: 'drill', summary: JSON.stringify({ drill: 'cause_effect', scores: { cause_effect: 3 }, habits: measureHabits(three, { line: 'cause_effect' }), meta: { drill: true } }), mentorFeedback: [] };
  const { reps, unread } = habitReps([drill, shed, full], { key: 'mark', role: 'candidate' });
  assert.deepEqual(reps.map((r) => [r.id, r.kind, r.states.three_fundamentals.state]), [['a', 'session', 'no'], ['c', 'drill', 'yes']]);
  assert.deepEqual(unread.map((u) => u.id), ['b']);
  // a shed session Chris scored is read from the copy kept with his exemplar (ids with or without the ma_ prefix)
  const again = habitReps([{ ...shed, id: 'ma_b' }], { key: 'mark', role: 'candidate' }, { b: { states: measureHabits(three), extract_version: 4 } });
  assert.deepEqual([again.reps.length, again.unread.length, again.reps[0].states.full_chain.state], [1, 0, 'yes']);
  assert.equal(habitReps([full], { key: 'chris', role: 'mentor' }).reps.length, 0, 'an unscored mentor sees nothing derived from a sealed session');
  assert.equal(habitFocus({ _HABIT_FOCUS: 'names_gap' }), 'names_gap'); assert.equal(habitFocus({ _HABIT_FOCUS: 'nope' }), 'full_chain');
  assert.ok(HABIT.three_fundamentals);
});
console.log(`${n} groups passed`);
