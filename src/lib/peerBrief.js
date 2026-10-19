// Peer brief. v1 (§17 "Peer brief — Chris's design", 9/24 46:23–47:33): ONE outcome + ONE ski performance dealt from
// Chris's fixed menu. v2 (10/18, Mark): "it's more about what they are trying to achieve, which is based on the IDP; then
// terrain plays a major factor; then they need to try and do something with their body to achieve it." The peer is now
// dealt ideal · terrain · body attempt from src/lib/terrain.js — the outcome the task itself asks for, the terrain
// profile of the run, and what a real candidate says they were trying to DO to get it there. Chris's menu stays as the
// ski-performance vocabulary the peer may use, filtered to what fits the terrain (10/17: "no one is going to try to carve
// in powder"). Mark never sees the brief until the score screen; what he verifies is intent vs. what the body did.
import { OUTCOMES as IDEALS, PROFILES, profileFor, outcomesFor, attemptsFor } from "./terrain.js";
export const OUTCOMES = [
  // carrying more speed is not a real intent in bumps or on ungroomed black, nor on a drill like pivot slips
  { key: "speed_up", text: "speed up", peer: "I wanted to carry more speed", fits: (t) => !t.has("bumps") && !(t.has("ungroomed") && t.has("steep")) && !t.has("drill") },
  { key: "slow_down", text: "slow down", peer: "I wanted to slow down without skidding", fits: () => true },
  { key: "corridor_shape", text: "maintain the corridor and turn shape", peer: "I was trying to hold the corridor and keep the turns the same shape", fits: () => true },
  { key: "speed_contact", text: "maintain speed and snow contact", peer: "I wanted to keep my speed steady and keep the skis on the snow", fits: () => true },
];
export const SKI_PERFORMANCES = [
  { key: "guide", text: "guide the ski", peer: "guiding the skis through the top of the turn", fits: () => true },
  // an arc is not what bumps ask for
  { key: "smooth_arc", text: "keep the ski travelling smoothly through the arc", peer: "keeping the skis travelling smoothly through the whole arc", fits: (t) => !t.has("bumps") && !t.has("pivot") },
  // rebound from turn to turn: not in soft snow, not in a pivot/slip drill
  { key: "push", text: "let the ski push me from turn to turn", peer: "letting the ski push me from one turn into the next", fits: (t) => !t.has("soft") && !t.has("pivot") && !t.has("basic") },
  // bending the ski deepest out of the fall line is a groomed-snow intent
  { key: "bend_exit", text: "bend the ski most deeply as I exit the fall line", peer: "bending the ski hardest as I come out of the fall line", fits: (t) => t.has("groomed") && !t.has("bumps") && !t.has("soft") && !t.has("pivot") && !t.has("basic") && (!t.has("drill") || t.has("task_carve")) },
  // carving: groomed, not bumps, not powder/crud, not a steered drill — unless the task itself asks for carved tracks
  { key: "carve", text: "carve when conditions allow", peer: "carving wherever the snow let me", fits: (t) => (t.has("task_carve") && !t.has("soft") && !t.has("bumps") && !t.has("ungroomed") && !t.has("pivot") && !t.has("basic")) || (t.has("groomed") && !t.has("bumps") && !t.has("soft") && !t.has("ungroomed") && !t.has("drill") && !t.has("basic") && !t.has("task_brushed")) },
];

/** Tags for the run: from the IDP task (name, terrain and tactics, ski performance, category) and the free-text
 *  conditions Mark typed. Returns a Set; an unknown run is treated as groomed, which is what the menu was written for. */
export function terrainTags({ task, conditions, activity } = {}) {
  const t = new Set();
  const terrain = `${task?.name || activity || ""} ${(task?.terrain || []).join(" ")}`.toLowerCase();
  const ski = (task?.ski || []).join(" ").toLowerCase();
  const cond = String(conditions || "").toLowerCase();
  const all = `${terrain} ${cond}`;
  if (/bump|mogul/.test(all)) t.add("bumps");
  if (/powder|pow\b|fresh|deep|crud|chop|soft|heavy|slush|wind ?buff/.test(cond) || /powder/.test(terrain)) t.add("soft");
  if (/ungroomed|variable|off[- ]?piste|trees|irregular/.test(all)) t.add("ungroomed");
  if (/black|steep/.test(all)) t.add("steep");
  if (/short/.test(terrain) || /short[- ]radius/.test(ski)) t.add("short");
  if (/pivot|slip|falling leaf|hop turn|leaper/.test(terrain)) t.add("pivot");   // drills built on a pivot or a leap: no arc, no rebound-push, no carve intent
  if (/wedge|stem christie/.test(terrain)) t.add("basic");   // wedge-based tasks: no carve, no deep bend out of the fall line, no rebound-push
  if (task?.category === "Individual Fundamentals") t.add("drill");
  if (/carv/.test(ski) && !/may be carved|or carved|carved or|carve in phases|carved in phases|depending on/.test(ski)) t.add("task_carve");   // the task REQUIRES carved tracks; "may be carved" does not
  if (/brushed|steer/.test(ski) && !/carv/.test(ski)) t.add("task_brushed");
  if ((/(?<!un)groomed|firm|hard ?pack|corduroy/.test(all) && !t.has("soft") && !t.has("ungroomed")) || (!t.has("bumps") && !t.has("soft") && !t.has("ungroomed"))) t.add("groomed");
  return t;
}
/** The menu that is real for this run. Never empty: guide / slow_down / corridor_shape / speed_contact fit everywhere. */
export function menuFor(tags) {
  const t = tags instanceof Set ? tags : terrainTags(tags);
  let skis = SKI_PERFORMANCES.filter((s) => s.fits(t));
  if (t.has("task_carve") && skis.some((s) => s.key === "carve")) skis = skis.filter((s) => s.key === "carve" || s.key === "guide" || s.key === "bend_exit" || s.key === "push");   // the task asks for carved tracks: the peer's performance intent is in that family
  return { outcomes: OUTCOMES.filter((o) => o.fits(t)), skis, tags: [...t] };
}

/** Deterministic from a seed so a brief survives reload and a test can reproduce it. */
const hash = (seed) => { let h = 2166136261; for (const ch of String(seed || "")) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; };
/** v1 deal (no run context): Chris's menu. Kept for old briefs and tests. */
export function dealIntent(seed, ctx) {
  if (ctx) return dealBrief(seed, ctx);
  const h = hash(seed);
  const o = OUTCOMES[h % OUTCOMES.length], s = SKI_PERFORMANCES[Math.floor(h / OUTCOMES.length) % SKI_PERFORMANCES.length];
  return { v: 1, outcome: o.key, ski: s.key, seed: String(seed || "") };
}
/** v2 deal: ideal (from the IDP task) · terrain profile (task line + typed conditions) · body attempt · ski vocabulary.
 *  `nonce` re-deals the attempt (and ideal, when the task offers more than one) without changing the run. */
export function dealBrief(seed, ctx, nonce = 0) {
  const h = hash(`${seed}:${nonce}`);
  const task = ctx.task || null, profile = profileFor(ctx);
  const ideals = outcomesFor(task, profile);
  const ideal = ideals[h % ideals.length];
  const attempts = attemptsFor(ideal, profile);
  const attempt = attempts[Math.floor(h / 7) % attempts.length];
  const { skis } = menuFor(ctx);
  const ski = skis[Math.floor(h / 97) % skis.length].key;
  return { v: 2, ideal, profile, attempt, ski, seed: String(seed || ""), nonce, tags: [...terrainTags(ctx)] };
}
export const isV2 = (i) => i?.v === 2 && IDEALS[i.ideal] && PROFILES[i.profile];
export const intentText = (i) => {
  if (isV2(i)) return `${IDEALS[i.ideal].text} on ${PROFILES[i.profile].label}, by trying to ${i.attempt}`;
  const o = OUTCOMES.find((x) => x.key === i?.outcome), s = SKI_PERFORMANCES.find((x) => x.key === i?.ski); return o && s ? `${o.text} by trying to ${s.text}` : "";
};
export const intentPeerWords = (i) => {
  if (isV2(i)) return `${IDEALS[i.ideal].peer} — I was trying to ${i.attempt}`;
  const o = OUTCOMES.find((x) => x.key === i?.outcome), s = SKI_PERFORMANCES.find((x) => x.key === i?.ski); return o && s ? `${o.peer}, ${s.peer}` : "";
};

/** What the peer is told, and only the peer. `skierBrief` is a mentor-written note when one exists (per-video brief). */
export function renderPeerBrief({ intent, taskText, skierBrief, who, activity, conditions }) {
  const p = isV2(intent) ? PROFILES[intent.profile] : null, ideal = isV2(intent) ? IDEALS[intent.ideal] : null, skiVocab = isV2(intent) ? SKI_PERFORMANCES.find((x) => x.key === intent.ski) : null;
  return [
    `YOUR BRIEF (private — Mark does not know this; he has to find it out by asking):`,
    p ? `- THE IDEAL you were after (it is what the task asks for): ${ideal.text}. In your words: "${ideal.peer}."` : null,
    p ? `- THE TERRAIN: ${p.label} — ${p.characteristics}. It asks for ${p.demands}. A skier here is realistically going for ${p.emphasis}; a skier here is NOT trying to ${p.never.join(" or ")}. If Mark asks about any of those, say so the way a skier would.` : null,
    p ? `- WHAT YOU WERE TRYING TO DO WITH YOUR BODY to get there: "${intent.attempt}." This is your honest intent; whether it worked is what Mark is here to tell you. If he describes something you didn't feel, don't argue — say you didn't notice it, and stay with what you were trying to do.` : null,
    p && skiVocab ? `- If he asks about the skis, the performance you wanted from them was ${skiVocab.text} ("${skiVocab.peer}").` : null,
    !p ? `- On this run you were trying to ${intentText(intent)}. That is your intent. Every answer about what you were doing, feeling or going for comes from it. In your own words it sounds like: "${intentPeerWords(intent)}."` : null,
    `- You are a ${who || "certified instructor"} skiing ${activity || "the task"}${conditions ? ` on ${conditions}` : ""}.`,
    taskText ? `- What the task asks for (you know this as an instructor; you may or may not have delivered it):\n${taskText.split("\n").map((l) => `  ${l}`).join("\n")}` : null,
    skierBrief ? `- What your mentor wrote about this skier's actual movement (this is what Mark saw; your feel may not match it):\n  ${skierBrief}` : null,
    `- Stay real to the snow and the terrain you were on. A skier does not try to carve in powder or crud, rarely in bumps, and does not carry more speed in tight bumps or on steep ungroomed snow. If he asks whether you were doing something that makes no sense on this run, say so the way a skier would ("not in that snow — I was just trying to keep the skis under me").`,
    `- If he closes with an open "anything I can clarify?", a skier says "no, I'm good" (Chris, 10/17: that question shuts a real person down). If instead he checks something specific — are you clear on the change in ski performance, the tactic, the body movement — answer honestly; if one was never said, say which. This is how a skier behaves, not a test you run on him.`,
    `- Volunteer nothing. Answer what is asked. If he never asks what you were going for, he never learns it.`,
  ].filter(Boolean).join("\n");
}

/** Score-screen reveal: the dealt intent beside what the peer actually said when asked (from the extraction, when present). */
export function revealIntent({ intent, extraction, dialogMessages }) {
  const asked = (dialogMessages || []).filter((m) => m.role === "user").map((m) => m.content);
  const answers = extraction?.intent_verification?.peer_answers || [];
  const askedIntent = extraction?.intent_verification?.asked === true || asked.some((q) => /intent|working on|trying to|going for|focus|want(ed)? to|goal/i.test(q));
  const v2 = isV2(intent) ? { ideal: IDEALS[intent.ideal].text, terrain: PROFILES[intent.profile].label, emphasis: PROFILES[intent.profile].emphasis, attempt: intent.attempt } : null;
  return { dealt: intentText(intent), peerWords: intentPeerWords(intent), askedIntent, questions: asked, peerAnswers: answers, v2 };
}
