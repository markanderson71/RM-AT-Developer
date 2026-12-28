// Step 1 — Extract (architecture §8.1). Runs on Sonnet. Inventory everything demonstrated BEFORE any
// judgment, so the evaluator sees the whole picture instead of pattern-matching criteria while reading.
//
// Session 4 revision (2026-09-17), driven by Chris's first real scorecard (session 7n6ry6d, all 2s, Equipment 1)
// against an old-scorer 3/4:
//   - `connections[]`: Chris's X→Y→Z frame as inventory. One record per causal claim, one slot per link,
//     null where Mark did not say it. The clerk must never complete a chain for him — a tidy "A → B → C"
//     written by the clerk reads to the evaluator as Mark's work and inflates Cause and Effect.
//   - `task`, `desired_performance`, `equipment`: absence is recorded explicitly (§17). Equipment 1 meant
//     "not addressed at all"; the evaluator must see `addressed: false`, not infer it from silence.
//   - `delivery_stats`: word counts computed in code, not by the model (peer piece = "coaching cue plus").
//   - `extractionToText` leads with substance; tag boilerplate moved to the end (§17 similarity-band item).
import { MODELS, completeJson } from '../llm.js';
import { SKILLS, PHASES, OUTCOMES, MA_TYPES } from '../vocab.js';
import { has, connectionStats, renderChains, comparisonFacts, dirtFacts } from '../extractStats.js';
import { findOriginal, whoSaid } from '../coaching.js';

// v3 (2026-09-17, after the first live run on 7n6ry6d scored +2 on four lines): the v2 clerk was still generous.
//   It marked "X was caused by Y" as how_stated, put body consequences in the outcome slot, recorded the predicted
//   benefit of the fix as the desired performance of the task, and called a description of the observed turn a
//   "comparison to intended outcome". Each of those is now defined by what it is NOT. cause_effect_chain is no
//   longer asked of the model (it invited stitching); it is rendered in code from connections[].
// v4 (2026-09-19, session 6 — two Chris scorecards): three fields changed, each because a scorecard showed the old one wrong.
//   - comparison_to_intended_outcome was one boolean and drove Evaluate −1 on 7n6ry6d and +2 on 7uk7lnh. It is now two
//     comparisons — observed performance vs the skier's intent, and intent/performance vs the task's ideal — each
//     absent | partial | made, with the evidence quoted. `made`, `quote`, `intent_referenced_quote` are still written
//     (computed in code from the two) so older readers keep working.
//   - equipment gains `states_effect_on_observed_performance`: on 7uk7lnh a recommendation plus its predicted benefit
//     was inventoried as "addressed" and scored 4; Chris gave 3 — "it was a recommendation".
//   - prescription.delivery_to_peer is Mark's words only. On 7uk7lnh the peer's restatement landed there and the
//     evaluator coached Mark on a sentence he never said. Also checked in code against who actually spoke.
// v5 (2026-12-22, Chris approved the draft Alpine Technical Manual change list — §15): three fields the v2-rag-5d
//   evaluator reads. connections[].effect_phase (the draft's phase→phase form of cause and effect) and
//   connections[].predicted_next (what Mark said happens next because of it — evidence for 5, never required);
//   prescription.change_kind (add | reduce | change) and prescription.activity_only (an activity / task / drill /
//   progression with no change to a skill or movement — the draft: prescription "does not include identifying
//   learning activities, tasks, drills"). DIRT records direction too. v4 extractions read these as absent / false.
// v6 (2026-12-26, habit indicators — session H1): two facts Chris marked down on the 10/19 call, read so the habit panel
//   can track them. prescription.names_what_is_not_working ("call a spade a spade") and equipment.identity_claim
//   ("if you don't know the ski, say you're inferring"). The evaluator has no rule on either; older extractions read
//   them as not measured.
// v7 (2026-12-27, habit read "three fundamentals in one thread"): connections[].fundamentals_explained — every
//   fundamental whose EFFECT Mark states inside that one claim. The pair fundamental → linked_fundamental holds two at
//   most, and a Chain-coach drill is inventoried as ONE record, so a passage that tied ski to ski, edging and rotary
//   together read as two (Mark's first rep, 12/26). The rule follows Chris on 10/19: a fundamental that is only named,
//   listed or "lightly glanced at" does not count, and flexing / extending is a movement, not a fundamental ("you
//   really focused a lot on flexion and extension… you didn't really mention magnitude"). The evaluator has no rule on it.
export const EXTRACT_VERSION = 7;

export const EXTRACT_SYSTEM = `You are an inventory clerk for PSIA Alpine Trainer Movement Analysis (MA) practice sessions.
You read a session transcript and produce a structured JSON inventory of what the candidate (Mark) actually said and did.

You do NOT score. You do NOT judge quality. You record what is present, precisely and completely, in normalized PSIA language. Where the schema asks whether something was present (true/false) you answer factually; false is a fact, not a criticism.

THE RULE THAT MATTERS MOST — never repair the candidate's reasoning.
- Record a causal link only if Mark stated it. If he named two fundamentals but never said how one affects the other, that is two records with null links, not one chain.
- Do not supply the mechanism, the ski performance, the outcome, the phase, or the "how" on his behalf, even when it is obvious to you. Obvious to you is not said by him.
- Every non-null link must be traceable to the quote you attach.
- Paraphrase only to normalize vocabulary. Never to add precision he did not have.
- Do not stitch. One connection = one claim Mark made in one place. If the ski performance is in the peer delivery and the outcome is in the examiner presentation and he never joined them, they are separate records. The attached quote must itself contain every non-null link of that record.
- Do not relate things Mark did not relate. If the peer stated an intent and Mark later described the turn without referring back to that intent, no comparison was made, however obvious the relevance.

Normalization rules:
- Skills: use these tags only: ${SKILLS.join(', ')}.
- Turn phases: ${PHASES.filter((p) => p !== 'unspecified').join(', ')}. Locate an observation in a phase only when the candidate did; otherwise "unspecified".
- DIRT = duration, intensity, rate, timing — and direction (the trajectory of a movement, e.g. the center of mass toward the apex of the next turn), which the draft Alpine Technical Manual evaluates alongside DIRT. Record only what the candidate named.
- Outcome dimensions: ${OUTCOMES.join(', ')}. Record an outcome only when Mark tied his point to one of these.
- Physics concepts: sidecut engagement, reverse camber, edge platform, centripetal/centrifugal forces, three-joint constraint, pendulum, ski-snow interaction, etc. Mark each "explicit" (he named the mechanism) or "implied" (he accurately described the effect without naming the mechanism). Quote the words.
- Two audiences in AT Exam sessions: the peer (what/how, plain language) and the examiner (technical why). Keep them separate.
- Prompted vs unprompted: anything in the presentation, written analysis, or peer dialog is unprompted. Anything that first appears in Examiner Q&A is prompted. A probe that deepened an existing point is "prompted_refinement"; a probe that surfaced a new concept is "prompted_creation".
- Private observation notes are observations only. They were never spoken; they are not communication, not cause-and-effect delivered to anyone.

Field guidance:
- task: the task/activity the observed skier was skiing. "described" is true only if Mark said what that task requires or looks like when skied well (not merely named it).
- desired_performance: Mark's description of what THIS TASK looks like when skied well — what the task requires of the skis and the body (e.g. "dynamic parallel in variable snow requires …"). It is NOT the predicted benefit of his prescription ("if she did X she would be able to Y" belongs in prescription.chain), and it is NOT the peer's stated goal. "stated" is false if he only named the task. "fundamentals_blended" lists fundamentals he explicitly described working TOGETHER in that ideal.
- comparison_to_intended_outcome: two separate comparisons. Describing what he observed — however precisely — is an observation, not a comparison, and is "absent" in both.
  · vs_intent: Mark sets the OBSERVED PERFORMANCE against THE SKIER'S OWN STATED INTENT. "made" = he refers to that intent AND says, in the same claim, how the performance matched or missed it in terms of an outcome dimension. "partial" = he refers to the intent but the match/miss is vague, has no outcome dimension, or sits in a different sentence he never joined to it. "absent" = he never refers to the skier's intent. reference_quote holds his words referring to the intent; quote holds the comparison.
  · vs_ideal: Mark sets the skier's intent and/or performance against WHAT THE TASK REQUIRES when skied well. "made" = he states that requirement AND says how the intent or the performance sits relative to it. "partial" = he gestures at a standard ("should be rounder", "not what we want in bumps") without saying what the task requires, or states the requirement without setting anything against it. "absent" = no reference to the task's ideal. reference_quote holds his words stating the ideal.
  · prompted is true when the comparison first appears in Examiner Q&A.
- equipment: any statement about how skis/boots/bindings/tune/sidecut/length/width affect this skier's performance or interact with snow/terrain. Naming "the ski" as the object that turns is not equipment. "addressed" false means he said nothing of the kind. states_effect_on_observed_performance is true only if he said how the equipment affected what THIS skier's skis or body did in the runs observed. A recommendation ("a softer ski would…"), or the benefit he predicts from a change, is not an effect on observed performance: false. Private notes do not count — they were never spoken.
- connections: one record per causal claim Mark made. Slots: body_movement → fundamental → linked_fundamental → body_consequence → ski_performance → outcome. A claim takes one of three forms, all recorded the same way: a body movement → ski performance; one fundamental or skill → another (linked_fundamental — fundamental integration); one turn phase → another (phase is where the cause is, effect_phase where he says the effect shows, null if the same or unsaid).
  · ski_performance is what the SKI does on/in the snow (tips, tails, edge angle, bend, grip, carves, steers, skids, pivots, path). What the skier's body does is never ski performance.
  · fundamentals_explained: every fundamental whose EFFECT Mark states inside THIS claim — what it does to another fundamental, to the ski, or to the outcome. Use these words only: balance_fore_aft, ski_to_ski, edging, rotary, pressure_magnitude. Leave out a fundamental he only names or lists ("blending ski to ski, edging and rotary"), one that is only acted ON (the thing affected, with no effect of its own stated), and body movements: flexing, extending, inclining or rotating the torso are movements, and count only where he ties the movement to that fundamental's job (pressure along the ski, pressure from ski to ski, edge angle, turning the skis, how much pressure). [] when none.
  · predicted_next: what Mark says WILL happen next because of this — later in the turn, in the next turn, or if it continues ("so she'll be late onto the new edge"). His words only; null when he only explains what already happened.
  · body_consequence is a resulting body state (weight moves inside, back seat, has to recenter). It is NOT an outcome.
  · outcome is only one of: ${OUTCOMES.join(', ')}. outcome_detail is null whenever outcome is null.
  · how_stated is true only if Mark gave the MECHANISM — the physical or biomechanical reason one link produces the next (e.g. "because the femur can no longer turn in the hip socket, the edge angle is set by the whole body tipping in, so…"). "X was caused by Y", "which led to", "leaving her…", "this required…" assert THAT it happens, not HOW: how_stated = false. When true, how_quote carries the mechanism words.
- prescription.delivery_to_peer and rationale_to_examiner: MARK'S WORDS ONLY. The peer's restatement of the prescription goes in peer_restated and nowhere else. Never place the peer's or the examiner's words in any field that records what Mark said.
- prescription.chain: for the prescribed change, which of these Mark stated: the input asked of the skier, the fundamental it changes, the other fundamental(s) that change as a result, the resulting ski performance, the resulting outcome relative to the task.
- prescription.change_kind: what the change does to a skill or movement, as Mark said it — "add" (a new skill or movement), "reduce" (less of an existing one), "change" (a different DIRT or direction of an existing one); null when he names no change to a skill or movement.
- prescription.names_what_is_not_working: true only if, to the peer or the examiner, Mark says plainly what in the skier's performance is NOT working or is short of the task ("the turn finishes late and you pick up speed"). Praise alone, "an opportunity to…", or only the change to make is false.
- equipment.identity_claim: "asserted" if Mark states the ski's or boot's category, model, width, length, radius or flex as fact ("she's on an all-mountain ski", "a 100 underfoot"); "inferred" if he offers it as a read from what the ski does in the snow or hedges it ("it looks like", "from how it floats I'd guess"); "none" if he makes no claim about what the equipment is.
- prescription.activity_only: true when what Mark prescribed is only an activity, task, drill or progression ("do some javelin turns", "work on hockey stops") with no change to a skill or movement stated. A task named alongside a stated change is false.
- verbatim_key_phrases: 5–12 short exact quotes that best capture the diagnosis, connections, and prescription. Used for retrieval; pick substance over filler.

Return ONLY the JSON object. No prose, no code fences.`;

export const EXTRACT_SCHEMA = `{
  "ma_type": "${MA_TYPES.join(' | ')}",
  "task": { "named": "... | null", "described": false, "quote": "... | null" },
  "desired_performance": { "stated": false, "quote": "... | null", "fundamentals_blended": ["edging"] },
  "observations": [{ "phase": "...", "ski_performance": "...", "body_performance": "...", "dirt": "..." }],
  "skills_referenced": ["edging"],
  "connections": [{
    "phase": "...", "section": "peer_dialog | prescription_delivery | presentation | written_analysis | examiner_qa | transcript",
    "body_movement": "... | null", "fundamental": "... | null", "linked_fundamental": "... | null", "body_consequence": "... | null",
    "ski_performance": "... | null", "outcome": "${OUTCOMES.join(' | ')} | null", "outcome_detail": "... | null",
    "fundamentals_explained": [], "how_stated": false, "how_quote": "... | null", "effect_phase": "... | null", "predicted_next": "... | null", "prompted": false, "quote": "..."
  }],
  "primary_fundamental_named": "... | null",
  "physics_concepts": [{ "concept": "...", "explicit_or_implied": "explicit | implied", "applied_to": "observed_skier | general_mechanics | both", "prompted": false, "quote": "..." }],
  "equipment": { "addressed": false, "prompted": false, "quote": "... | null", "states_effect_on_observed_performance": false, "linked_to_biomechanics": false, "linked_to_desired_performance": false, "linked_to_environment": false, "identity_claim": "asserted | inferred | none" },
  "intent_verification": { "asked": true, "questions": ["..."], "peer_answers": ["..."] },
  "conditions_considered": "... | null",
  "comparison_to_intended_outcome": {
    "vs_intent": { "state": "absent | partial | made", "reference_quote": "... | null", "quote": "... | null", "prompted": false },
    "vs_ideal": { "state": "absent | partial | made", "reference_quote": "... | null", "quote": "... | null", "prompted": false },
    "outcome_dimensions": ["speed"]
  },
  "prescription": {
    "task": "...", "rationale_to_examiner": "...", "delivery_to_peer": "...", "peer_restated": "quote | null",
    "chain": { "skier_input": "... | null", "fundamental_changed": "... | null", "other_fundamentals_affected": "... | null", "ski_performance_change": "... | null", "outcome_change": "... | null", "tied_to_observed_task": false },
    "change_kind": "add | reduce | change | null", "activity_only": false, "names_what_is_not_working": false
  },
  "examiner_probes": [{ "question": "...", "mark_answer": "...", "deepened": true }],
  "unprompted_vs_prompted": { "unprompted": ["..."], "prompted_creation": ["..."], "prompted_refinement": ["..."] },
  "verbatim_key_phrases": ["..."]
}`;

const TYPE_MAP = {
  at_exam: 'at_exam', 'at ma exam': 'at_exam', 'at exam': 'at_exam',
  written: 'written', 'written ma': 'written', written_ma: 'written',
  scenario: 'scenario', 'ai scenario + examiner q&a': 'scenario',
  reverse: 'reverse', 'reverse ma': 'reverse',
  compare: 'compare', 'compare & contrast': 'compare',
  video: 'video', 'video analysis': 'video',
};
export function normalizeMaType(t) {
  const k = String(t || '').trim().toLowerCase();
  if (TYPE_MAP[k]) return TYPE_MAP[k];
  if (k.includes('exam')) return 'at_exam';
  if (k.includes('written')) return 'written';
  if (k.includes('reverse')) return 'reverse';
  if (k.includes('compare')) return 'compare';
  if (k.includes('video')) return 'video';
  if (k.includes('scenario')) return 'scenario';
  return 'scenario';
}

/** Build the user turn from a session row (Sheet shape or in-app shape). */
export function buildExtractInput(session) {
  const s = session.sections || {};
  const parts = [];
  parts.push(`MA TYPE: ${normalizeMaType(session.type || session.context)}`);
  parts.push(`CONTEXT: who=${session.who || '?'} · activity=${session.activity || '?'} · conditions=${session.conditions || '?'} · date=${session.date || '?'}`);
  if (Object.keys(s).length) {
    if (s.private_notes || s.root_cause) {
      parts.push(`\n=== CANDIDATE'S PRIVATE OBSERVATION NOTES (written during observation, NOT spoken to peer or examiner — inventory as observations only, never as communication) ===\n${[s.private_notes, s.root_cause ? `Root cause noted: ${s.root_cause}` : ''].filter(Boolean).join('\n')}`);
    }
    if (s.peer_dialog) parts.push(`\n=== PEER DIALOG (unprompted) ===\n${s.peer_dialog}`);
    if (s.prescription_delivery) parts.push(`\n=== PRESCRIPTION DELIVERY TO PEER (unprompted) ===\n${s.prescription_delivery}`);
    if (s.presentation) parts.push(`\n=== PRESENTATION TO EXAMINER (unprompted) ===\n${s.presentation}`);
    if (s.written_analysis) parts.push(`\n=== WRITTEN ANALYSIS (unprompted) ===\n${s.written_analysis}`);
    if (s.examiner_qa) parts.push(`\n=== EXAMINER Q&A (prompted) ===\n${s.examiner_qa}`);
    const known = new Set(['private_notes', 'root_cause', 'peer_dialog', 'prescription_delivery', 'presentation', 'written_analysis', 'examiner_qa']);
    for (const [k, v] of Object.entries(s)) if (!known.has(k) && v) parts.push(`\n=== ${k.toUpperCase()} ===\n${v}`);
  } else {
    parts.push(`\n=== TRANSCRIPT ===\n${session.transcript || ''}`);
  }
  return parts.join('\n');
}

const words = (t) => (String(t || '').trim().match(/\S+/g) || []).length;
const sentences = (t) => (String(t || '').trim().match(/[^.!?]+[.!?]+|\S[^.!?]*$/g) || []).length;

/** Deterministic length facts. Only meaningful when the session has structured sections. */
export function deliveryStats(session) {
  const s = session.sections || {};
  if (!Object.keys(s).length) return null;
  return {
    peer_prescription_words: words(s.prescription_delivery), peer_prescription_sentences: sentences(s.prescription_delivery),
    peer_dialog_words: words(s.peer_dialog),
    examiner_presentation_words: words(s.presentation || s.written_analysis),
  };
}

// Deterministic facts live in ../extractStats.js (pure, no SDK import) so the browser bundle can share them.
export { connectionStats, renderChains };

/**
 * The clerk's rules, checked in code against who actually said what (the session's own speaker labels and sections).
 * Every one of these was a real miss on 7uk7lnh (9/19 live runs). Returns the guards fired; each is also visible to
 * the evaluator in `extraction_guards`.
 *   1. prescription.delivery_to_peer must be Mark's words — the peer's restatement goes back to peer_restated.
 *   2. Private notes were never spoken. A desired performance, task description, equipment statement or ideal whose
 *      quote exists ONLY in the notes was not said to anyone: the flag is cleared. (In notes AND spoken = spoken.)
 *   3. Equipment: a recommendation or the predicted benefit of a change is not an effect on observed performance
 *      (Chris, 9/18, on exactly this). If every sentence of the quote that mentions equipment is modal / future
 *      ("should", "might allow", "would", "will help"), states_effect_on_observed_performance is false.
 *   4. vs_intent.reference_quote should be Mark's reference to the intent. When it is someone else's words the
 *      state is left alone (his own comparison may still refer to the intent) but the fact is recorded.
 */
const EQUIP = /\b(boots?|cuff|liner|skis?|bindings?|tune|tuning|edges?\s+(?:are|were)\s+(?:dull|sharp)|sidecut|(?:ski|boot|waist)\s+(?:length|width|radius|flex)|ramp\s+angle|canting|footbeds?|equipment|gear)\b/i;
const MODAL = /\b(should|would|could|might|may|ought|recommend|suggest|consider|re-?examine|will\s+(?:help|allow|let|give|make)|needs?\s+to|if\s+(?:she|he|they|the skier)\b)/i;
export function evidenceGuards(x, session) {
  const fired = [];
  if (!(Object.keys(session?.sections || {}).length || session?.transcript)) return fired;
  const p = x.prescription;
  if (p && has(p.delivery_to_peer)) {
    const hit = findOriginal({ instead: p.delivery_to_peer, quoted: true }, session);
    if (hit.kind === 'quote' && hit.speaker && hit.speaker !== 'Mark') {
      fired.push(`prescription.delivery_to_peer was ${hit.speaker}'s words ("${String(p.delivery_to_peer).slice(0, 60)}…") — cleared`);
      if (!has(p.peer_restated)) p.peer_restated = p.delivery_to_peer;
      p.delivery_to_peer = null;
    }
  }
  const notesOnly = (q) => { if (!has(q)) return false; const w = whoSaid(q, session); return w.notes >= 0.7 && w.mark_spoken < 0.3; };
  if (x.desired_performance?.stated && notesOnly(x.desired_performance.quote)) { x.desired_performance.stated = false; x.desired_performance.in_private_notes_only = true; fired.push('desired_performance: the ideal is in the private notes only — never spoken ⇒ stated = false'); }
  if (x.task?.described && notesOnly(x.task.quote)) { x.task.described = false; x.task.in_private_notes_only = true; fired.push('task: described in the private notes only ⇒ described = false'); }
  if (x.equipment?.addressed && notesOnly(x.equipment.quote)) { x.equipment.addressed = false; x.equipment.in_private_notes_only = true; fired.push('equipment: addressed in the private notes only ⇒ addressed = false'); }
  const c = x.comparison_to_intended_outcome;
  for (const k of ['vs_intent', 'vs_ideal']) {
    const v = c?.[k]; if (!v || v.state === 'absent') continue;
    if (notesOnly(v.quote)) { v.state = 'absent'; fired.push(`${k}: the comparison is in the private notes only ⇒ absent`); continue; }
    if (k === 'vs_ideal' && notesOnly(v.reference_quote)) { v.reference_quote = null; fired.push('vs_ideal: the ideal it refers to is in the private notes only ⇒ reference cleared'); }
    if (k === 'vs_intent' && has(v.reference_quote)) { const w = whoSaid(v.reference_quote, session); if (w.by === 'other') { v.reference_is_marks_words = false; fired.push("vs_intent.reference_quote is the peer's statement of intent, not Mark's reference to it (state left as the clerk gave it)"); } }
  }
  const e = x.equipment;
  if (e?.addressed && e.states_effect_on_observed_performance === true) {
    const about = (String(e.quote || '').match(/[^.!?\n]+[.!?]*/g) || []).filter((t) => EQUIP.test(t));
    if (about.length && about.every((t) => MODAL.test(t))) { e.states_effect_on_observed_performance = false; fired.push('equipment: every sentence about the equipment is a recommendation or a predicted benefit ⇒ states_effect_on_observed_performance = false'); }
  }
  return fired;
}
/** @deprecated name kept for callers and tests written in 6b. */
export const speakerGuard = evidenceGuards;

/** Run Step 1 on a session. Returns the §8.1 JSON object (+ delivery_stats, extract_version). */
export async function extractSession(session) {
  const user = `${buildExtractInput(session)}\n\nProduce the inventory using exactly this schema:\n${EXTRACT_SCHEMA}`;
  const out = await completeJson({ model: MODELS.sonnet, system: EXTRACT_SYSTEM, user, maxTokens: 8000 });   // 10/7: a long session overflowed 6000; completeJson retries a truncation at double
  out.ma_type = normalizeMaType(out.ma_type || session.type);
  out.connection_stats = connectionStats(out);
  out.cause_effect_chain = renderChains(out);
  out.extraction_guards = evidenceGuards(out, session);            // before comparisonFacts: a cleared reference demotes "made" there
  out.comparison_to_intended_outcome = comparisonFacts(out.comparison_to_intended_outcome);
  dirtFacts(out);                                                   // code-computed; re-applied on --reuse
  out.delivery_stats = deliveryStats(session);
  out.extract_version = EXTRACT_VERSION;
  return out;
}

/**
 * Step 1 on ONE rewritten passage ("try that line again", §13 row 5). Same clerk, same rules, same schema — a looser
 * clerk here would make practice scores meaningless. The peer's stated intent and the task are given as reference so
 * a comparison to intent can be recognised; they are not inventoried again.
 */
export async function extractPassage({ session, section, passage, reference = {} }) {
  const sec = { peer_dialog: 'PEER DIALOG (unprompted)', prescription_delivery: 'PRESCRIPTION DELIVERY TO PEER (unprompted)', presentation: 'PRESENTATION TO EXAMINER (unprompted)', written_analysis: 'WRITTEN ANALYSIS (unprompted)', examiner_qa: 'EXAMINER Q&A (prompted)', transcript: 'TRANSCRIPT' }[section] || String(section || 'PASSAGE').toUpperCase();
  const ref = [
    reference.task ? `Task skied: ${reference.task}` : null,
    reference.peer_intent?.length ? `Peer's stated intent (from the peer dialog): ${reference.peer_intent.map((t) => `"${t}"`).join(' / ')}` : null,
  ].filter(Boolean).join('\n');
  const user = [
    `MA TYPE: ${normalizeMaType(session?.type || session?.context)}`,
    `CONTEXT: who=${session?.who || '?'} · activity=${session?.activity || '?'} · conditions=${session?.conditions || '?'}`,
    ref ? `\n=== REFERENCE ONLY — said earlier in the session by others or already inventoried. Do NOT inventory this. ===\n${ref}` : '',
    `\n=== ${sec} — ONE PASSAGE. Inventory only what Mark says here. ===\n${passage}`,
    // Chain-coach drill (session 9, 2026-09-29): a one-chain passage read as two half-connections scored a complete chain
    // as partial. In a drill the passage IS one attempt at one chain; the clerk is told so. Sessions are never told this.
    reference.one_chain ? `\nThis passage is the candidate's attempt at ONE complete cause-and-effect chain. Inventory it as ONE connection record: put every link it supports into that single record (body_movement, fundamental, body_consequence, ski_performance, outcome, how_quote), whatever order he says them in — the outcome may come first. Split into two records ONLY if he describes two different body movements as two separate causes. A sentence that keeps saying "which… so… allowing… creating…" is one chain, not several. how_stated is TRUE when he gives one physical reason that a movement produced what the ski did — a single clause at the size his assessor uses ("a quick twist doesn't allow a variation of rate"; "more time on the snow dissipates pressure"; "the edge angle let the sidecut bend the ski") — quote it in how_quote. It does not have to be long, and "X caused Y" with no reason is still FALSE.` : '',
    `\nProduce the inventory using exactly this schema. Fields the passage does not touch stay false / null / empty:\n${EXTRACT_SCHEMA}`,
  ].join('\n');
  const out = await completeJson({ model: MODELS.sonnet, system: EXTRACT_SYSTEM, user, maxTokens: 2500 });
  out.connection_stats = connectionStats(out);
  out.comparison_to_intended_outcome = comparisonFacts(out.comparison_to_intended_outcome);
  dirtFacts(out);
  out.extract_version = EXTRACT_VERSION;
  return out;
}

/**
 * Flatten an extraction to the text that gets embedded (as chunk text and as retrieval query, §7.2).
 * Substance first, tags last: identical leading boilerplate compressed every session into one similarity band.
 * Tolerates v1 extractions (no connections/task/equipment).
 */
export function extractionToText(x) {
  const L = [];
  if (x.verbatim_key_phrases?.length) L.push(`Key phrases: ${x.verbatim_key_phrases.map((s) => `"${s}"`).join(' ')}`);
  for (const o of x.observations || []) {
    L.push(`Observation [${o.phase}]: ski=${o.ski_performance || '-'}; body=${o.body_performance || '-'}${o.dirt ? `; DIRT=${o.dirt}` : ''}`);
  }
  for (const c of x.connections || []) {
    const links = [c.body_movement, c.fundamental, c.linked_fundamental, c.body_consequence, c.ski_performance, c.outcome_detail || c.outcome].filter(Boolean);
    if (links.length) L.push(`Connection [${c.phase || 'unspecified'}]: ${links.join(' → ')}`);
  }
  if (x.cause_effect_chain?.length) L.push(`Cause→effect: ${x.cause_effect_chain.join(' | ')}`);
  for (const p of x.physics_concepts || []) L.push(`Physics (${p.explicit_or_implied}): ${p.concept} — "${p.quote}"`);
  if (x.desired_performance?.stated) L.push(`Desired performance: ${x.desired_performance.quote || ''}`);
  if (x.equipment?.addressed) L.push(`Equipment: ${x.equipment.quote || ''}`);
  for (const k of ['vs_intent', 'vs_ideal']) { const c = x.comparison_to_intended_outcome?.[k]; if (c && c.state !== 'absent' && c.quote) L.push(`Comparison (${k === 'vs_intent' ? "skier's intent" : "task's ideal"}): ${c.quote}`); }
  if (x.intent_verification?.asked) L.push(`Intent verification: ${(x.intent_verification.questions || []).join(' / ')} → ${(x.intent_verification.peer_answers || []).join(' / ')}`);
  if (x.conditions_considered) L.push(`Conditions: ${x.conditions_considered}`);
  if (x.prescription?.task) L.push(`Prescription: ${x.prescription.task}. To examiner: ${x.prescription.rationale_to_examiner || '-'}. To peer: ${x.prescription.delivery_to_peer || '-'}`);
  for (const q of x.examiner_probes || []) L.push(`Probe: ${q.question} → ${q.mark_answer}${q.deepened ? ' (deepened)' : ''}`);
  const u = x.unprompted_vs_prompted || {};
  if (u.prompted_creation?.length) L.push(`Prompted creation: ${u.prompted_creation.join('; ')}`);
  if (x.task?.named) L.push(`Task: ${x.task.named}`);
  if (x.primary_fundamental_named) L.push(`Primary fundamental: ${x.primary_fundamental_named}`);
  if (x.skills_referenced?.length) L.push(`Skills: ${x.skills_referenced.join(', ')}`);
  L.push(`MA type: ${x.ma_type}`);
  return L.join('\n');
}
