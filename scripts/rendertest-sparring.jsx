// Render check for session 9: the Sparring tab in every mode, the exam setup with the pre-exam brief carrying
// "Where to challenge or push", a scored exam with the peer-brief reveal, and a drill / sparring session in MA History.
// npm run render:sparring
import React from "react";
import { renderToString } from "react-dom/server";
import Sparring from "../src/tabs/Sparring.jsx";
import ATExam from "../src/tabs/ATExam.jsx";
import LineDrill from "../src/tabs/LineDrill.jsx";
import ExaminerSparring from "../src/tabs/ExaminerSparring.jsx";
import MAHistory from "../src/tabs/MAHistory.jsx";
import { USERS } from "../src/lib/users.js";
import { MODE_KEY, freshDrill, freshSparring, drillSession, sparringSession } from "../src/lib/sparring.js";
import { freshExam, STORAGE_KEY } from "../src/lib/exam.js";
import { dealIntent, intentText, dealBrief } from "../src/lib/peerBrief.js";
import { sealSessions } from "../src/lib/scorecard.js";

const mem = new Map();
globalThis.window = { localStorage: { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) } };
globalThis.fetch = async () => { throw new Error("no network in the render test"); };
const u = (k) => ({ key: k, ...USERS[k] });
const text = (h) => h.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#x27;|&quot;/g, "'").replace(/\s+/g, " ");
const ok = (c, m) => { if (!c) { console.error("FAIL:", m); process.exitCode = 1; } else console.log("ok  ", m); };
const noop = () => {};
const assessments = { chris: { consistentGaps: "stops at the body", challenge: "Finish the chain to the outcome, unprompted.", lastUpdated: "2026-09-24" } };

// every mode renders
for (const id of ["atexam", "examiner", "drill", "writtenma", "scenario", "reverse", "compare", "video", "open"]) {
  mem.set(MODE_KEY, id);
  const h = text(renderToString(<Sparring maSessions={[]} mentorAssessments={assessments} config={{}} onSaved={noop} />));
  ok(h.includes("AT MA Exam") && h.includes("Examiner Sparring") && h.includes("Line drills") && h.includes("Written MA") && h.includes("Open Chat"), `mode ${id}: picker shows all nine modes`);
  if (id === "drill") ok(h.includes("Chain coach") && h.includes("IDP ideal") && h.includes("Two comparisons") && h.includes("Tactics") && h.includes("Equipment") && h.includes("Pick a line"), "drill mode: five drills offered, none started");
  if (id === "examiner") ok(h.includes("Submit to the examiner") && h.includes("No peer in this mode"), "examiner mode: setup screen");
  if (id === "writtenma") ok(h.includes("Write my MA") && h.includes("Generate a scenario"), "written mode: two ways in");
  if (id === "scenario") ok(h.includes("Scenario Drill — start"), "scenario chat: opener button");
  if (id === "open") ok(h.includes("leading a clinic tomorrow"), "open chat: hints");
}
ok(!text(renderToString(<Sparring maSessions={[]} mentorAssessments={{}} config={{}} onSaved={noop} />)).includes("Question bank"), "no question bank anywhere");

// exam setup: pre-exam brief carries the fourth field; hint about the dealt intent
mem.delete(STORAGE_KEY);
const setup = text(renderToString(<ATExam maSessions={[]} mentorAssessments={assessments} onSaved={noop} />));
ok(setup.includes("Where to challenge or push") && setup.includes("Finish the chain to the outcome, unprompted.") && setup.includes("Chris:"), "exam setup: 'Where to challenge or push' shown with the mentor's name");
ok(setup.includes("dealt an intent from Chris's menu") && !setup.includes("They were dealt"), "exam setup: the intent is promised, never shown");

// scored exam: the reveal
const intent = dealIntent("render");
const scored = { ...freshExam(), phase: "scored", who: "Solid L3 candidate", activity: "Dynamic Short Turns", brief: { intent }, presentation: "p",
  dialogMessages: [{ role: "user", content: "How did the top of the turn feel?" }, { role: "assistant", content: "Rushed." }],
  attempts: [{ scores: { cause_effect: 3, evaluate: 2, prescription: 3, desired_performances: 2, biomechanics: 3, equipment: 2, describe: 3, communication: 3 }, meta: { scorer: "v2-rag-5b" }, score_rationale: { evaluate: "why" }, extraction: { intent_verification: { asked: false, peer_answers: [] } }, timestamp: "t" }] };
mem.set(STORAGE_KEY, JSON.stringify(scored));
const sc = text(renderToString(<ATExam maSessions={[]} mentorAssessments={{}} onSaved={noop} />));
ok(sc.includes("The peer's brief — revealed") && sc.includes(intentText(intent)) && sc.includes("You never asked what they were going for"), "scored exam: the dealt intent is revealed with the verdict on whether Mark asked");

// 10/18: v2 brief — the reveal shows ideal · terrain · attempt; the dialog phase offers "ask again" under a peer reply
const v2 = dealBrief("render", { task: { name: "Large Turns | Bumps", category: "Versatility", levels: ["LEVEL III"], focus: "", terrain: ["Blue-Black to Black, moderately formed bumps."], ski: ["Skis turn in large radius linked turns, over, against, and around bumps"], body: [] }, conditions: "", activity: "Large Turns | Bumps" });
mem.set(STORAGE_KEY, JSON.stringify({ ...scored, activity: "Large Turns | Bumps", brief: { intent: v2 } }));
const sc2 = text(renderToString(<ATExam maSessions={[]} mentorAssessments={{}} onSaved={noop} />));
ok(sc2.includes("Scored on what you said") && sc2.includes("cannot see the skier"), "scorecard: the words-only limit is stated on every AI card (10/19)");
ok(sc2.includes("Ideal (from the task)") && sc2.includes("large bumps") && sc2.includes(v2.attempt), "scored exam (v2 brief): reveal shows ideal, terrain and what the peer was trying to do");
mem.set(STORAGE_KEY, JSON.stringify({ ...scored, phase: "dialog", brief: { intent: v2 }, attempts: [] }));
const dl = text(renderToString(<ATExam maSessions={[]} mentorAssessments={{}} onSaved={noop} />));
ok(dl.includes("That answer made no sense — ask again"), "dialog: a peer reply can be regenerated");
mem.set(STORAGE_KEY, JSON.stringify({ ...scored, phase: "prescribe", brief: { intent: v2 }, attempts: [] }));
const pr = text(renderToString(<ATExam maSessions={[]} mentorAssessments={{}} onSaved={noop} />));
ok(pr.includes("Being assessed here") && pr.includes("quality and accuracy of desired skiing outcomes"), "prescribe: the MA learning outcome sits under the box (Chris 10/19)");
mem.set(STORAGE_KEY, JSON.stringify({ ...scored, phase: "present", brief: { intent: v2 }, attempts: [] }));
const pe = text(renderToString(<ATExam maSessions={[]} mentorAssessments={{}} onSaved={noop} />));
ok(pe.includes("rooted in physics and biomechanics"), "present: both learning outcomes sit under the box");
mem.set(STORAGE_KEY, JSON.stringify({ ...scored, phase: "dialog", brief: { intent: v2 }, attempts: [], dialogMessages: [{ role: "user", content: "q" }] }));
ok(!text(renderToString(<ATExam maSessions={[]} mentorAssessments={{}} onSaved={noop} />)).includes("ask again"), "dialog: no regenerate button while the last turn is Mark's");
mem.delete(STORAGE_KEY);

// a drill in progress with one try
const d = { ...freshDrill(), line: "equipment", task: { name: "Dynamic Short Turns", levels: ["LEVEL III"], ski: [], body: [], terrain: [] }, scenario: "SCEN", passage: "long enough passage about her skis on ice", followup: "And the boot flex?",
  tries: [{ at: "t", passage: "x", score: 2, why: "why-text", gap: "Instead of X, say Y, because Z", evidence: "complete: 0 · partial: 1", unit: { complete: false, missing: ["the outcome"] }, citations: [], citation_details: {}, scorer: "v2-rag-5b", secs: 41 }] };
mem.set("rmat_spar_drill", JSON.stringify(d));
const dr = text(renderToString(<LineDrill onSaved={noop} />));
ok(dr.includes("Equipment · Dynamic Short Turns") && dr.includes("What counts:") && dr.includes("SCENARIO SCEN") && dr.includes("Examiner: And the boot flex?") && dr.includes("Unit not complete") && dr.includes("Still missing: the outcome") && dr.includes("Score again (try 2)") && dr.includes("Save to MA History"), "drill: scenario, unit, follow-up, result, try again, save");

// chain coach mid-try: scaffold shows the missing links, the coach speaks
const cc = { ...freshDrill(), line: "cause_effect", task: { name: "Dynamic Short Turns", levels: ["LEVEL III"], ski: [], body: [], terrain: [] }, scenario: "SCEN", passage: "Her hips rotated into the turn at initiation.", followup: "Your chain stops at the hips — what did the skis do on the snow when the hips came round?",
  tries: [{ at: "t", passage: "x", score: 2, why: "w", gap: "g", evidence: "complete: 0 · partial: 1", unit: { complete: false, missing: ["what the SKI does on the snow"] }, guards: ["cause_effect: equal to exemplar c:1 (Chris 2) ⇒ 2"], anchor: "c:00000001 cause_effect: Chris 2 — equal", chains: [[{ key: "body_movement", label: "Body movement", present: true, text: "a" }, { key: "how_stated", label: "The how", present: false }, { key: "ski_performance", label: "What the ski did", present: false }, { key: "outcome", label: "Outcome", present: false }], [{ key: "body_movement", label: "Body movement", present: false }, { key: "how_stated", label: "The how", present: true, text: "h" }, { key: "ski_performance", label: "What the ski did", present: true, text: "s" }, { key: "outcome", label: "Outcome", present: true, text: "o" }]], chain: [{ key: "body_movement", label: "Body movement", present: true, text: "hip rotation / rotary" }, { key: "how_stated", label: "The how", present: false, text: "" }, { key: "ski_performance", label: "What the ski did", present: false, text: "" }, { key: "outcome", label: "Outcome", present: false, text: "" }], citations: [], citation_details: {} }] };
mem.set("rmat_spar_drill", JSON.stringify(cc));
const ch = text(renderToString(<LineDrill onSaved={noop} />));
ok(ch.includes("One chain") && ch.includes("Integration") && ch.includes("Reliable 3s first"), "chain coach: stage toggle, stage 1 selected");
ok(ch.includes("Chain coach · Dynamic Short Turns") && ch.includes("✓ Body movement") && ch.includes("hip rotation / rotary") && ch.includes("✗ The how") && ch.includes("✗ What the ski did") && ch.includes("✗ Outcome") && ch.includes("Coach: Your chain stops at the hips") && ch.includes("Checklist — any order") && ch.includes("as a guide not a mould") && !ch.includes("Examiner:"), "chain coach: scaffold as a checklist with the missing links marked, coach voice not examiner");
ok(ch.includes("read your passage as 2 separate claims") && ch.includes("Score moved by a rule, not the ladder: cause_effect: equal to exemplar") && ch.includes("Compared with a session Chris scored — cause_effect: Chris 2 — equal"), "chain coach: the split, the guard and the anchor are visible");

// blend stage with a try
const cc2 = { ...cc, stage: "blend", followup: "What is the rotation doing to her edging?", tries: [{ ...cc.tries[0], stage: "blend", blend: { chain: cc.tries[0].chain, fundamentals: ["rotary", "edging"], blendNamed: true, related: false, accent: null, complete: false } }] };
mem.set("rmat_spar_drill", JSON.stringify(cc2));
const ch2 = text(renderToString(<LineDrill onSaved={noop} />));
ok(ch2.includes("✓ Two or more fundamentals: rotary + edging") && ch2.includes("✗ Relationship between them") && ch2.includes("THE CHAIN FROM THE INTEGRATION") && ch2.includes("Coach: What is the rotation doing to her edging?") && ch2.includes("hanging out in") && !ch2.includes("Cascade") && !ch2.includes("CHAIN 2"), "integration stage (key blend): checks, one chain scaffold, coach voice; cascade gone");

// examiner sparring after "OK, thank you." with a debrief
const sp = { ...freshSparring(), phase: "debrief", who: "Solid L3 candidate", activity: "Dynamic Short Turns", presentation: "PRES", probes: [{ role: "assistant", content: "What was she intending?", line: "evaluate" }, { role: "user", content: "Guiding." }, { role: "assistant", content: "OK, thank you." }], debrief: { form: "F-line", chris: "C-line" } };
mem.set("rmat_spar_examiner", JSON.stringify(sp));
const es = text(renderToString(<ExaminerSparring mentorAssessments={{}} onSaved={noop} />));
ok(es.includes("Examiner A — holds the form") && es.includes("F-line") && es.includes("Examiner B — Chris's register") && es.includes("C-line") && es.includes("probed: Evaluate") && es.includes("not Chris's words") && !es.includes("[line:"), "examiner sparring: dual debrief labelled AI, probed lines named, tag never shown");

// MA History: a drill session and a sparring session, as Mark and as Chris
const drillSess = { ...drillSession(d), id: "dr1", date: "2026-09-28" };
const spSess = { ...sparringSession({ ...sp, attempts: [{ scores: { cause_effect: 3, evaluate: 2, prescription: 3, desired_performances: 2, biomechanics: 3, equipment: 2 }, meta: { scorer: "v2-rag-5b" }, score_rationale: {} }] }), id: "sp1", date: "2026-09-27" };
const hm = text(renderToString(<MAHistory user={u("mark")} maSessions={[drillSess, spSess]} loaded onUpdate={noop} onDelete={noop} />));
ok(hm.includes("Line drill — Equipment") && hm.includes("Scenario: SCEN") && hm.includes("Line drill — this line only") && hm.includes("Examiner Sparring"), "MA History (Mark): the drill opens with its scenario and one-line grid; the sparring session is listed");
const hm2 = text(renderToString(<MAHistory user={u("mark")} maSessions={[spSess]} loaded onUpdate={noop} onDelete={noop} />));
ok(hm2.includes("Debrief (AI)") && hm2.includes("Examiner A, the form: F-line"), "MA History (Mark): the sparring session's debrief shows from notes");
const hc = text(renderToString(<MAHistory user={u("chris")} maSessions={sealSessions([drillSess, spSess], u("chris"))} loaded onUpdate={noop} onDelete={noop} />));
ok(hc.includes("Needs your score") && (hc.match(/Needs your score/g) || []).length === 1, "MA History (Chris): the sparring session needs his score; the drill does not");
const hc2 = text(renderToString(<MAHistory user={u("chris")} maSessions={sealSessions([spSess], u("chris"))} loaded onUpdate={noop} onDelete={noop} />));
ok(hc2.includes("I've already seen the AI's score for this session") && hc2.includes("won't count as a blind comparison"), "blind form: the 'already seen' checkbox is offered (10/2 call)");
