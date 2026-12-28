// Habit indicators (session H1, 2026-12-26). Mark: "find what's working, what's not, based on Chris's feedback, hold
// those as indicators of success, see if I can focus and get better at one of those, and see if the scorer starts to
// score me better."
//
// Each indicator is ONE thing Chris said on a recorded call, turned into a yes / no read off the Step 1 extraction —
// no model call, no score. They sit BESIDE the scores and never change them. Pure: used by the Progress tab, the line
// drill and the selftest. `na` = this piece of work cannot show the habit either way (the field is not there, or the
// rep was about another line); `na` never breaks or extends a streak.
import { has, comparisonFacts } from './extractStats.js';

// ── the five fundamentals, by what Mark might call them ──────────────────────────────────────────────────────────────
const FUND = [
  ['fore_aft', /fore[\s/_-]*aft|along the length|center(?:ed)? (?:of mass )?over|com (?:to|over) (?:the )?bos|\baft\b|back ?seat|shin|cuff pressure/i, 'fore/aft'],
  ['ski_to_ski', /ski[\s_-]*to[\s_-]*ski|outside ski|inside ski|weight transfer|lateral (?:balance|pressure)|balance_lateral|foot[\s-]*to[\s-]*foot/i, 'ski to ski'],
  ['edging', /\bedg\w*|tipp\w*|angulat\w*|inclinat\w*/i, 'edging'],
  ['rotary', /rotar\w*|rotat\w*|steer\w*|pivot\w*|guid\w*|twist\w*|upper[\s_-]*lower[\s_-]*separation|turn(?:ing)? (?:the |of the )?(?:legs?|feet|foot|femurs?|skis?)/i, 'rotary'],
  // Flexing and extending are movements, not this fundamental (Chris, 10/19: "you really focused a lot on flexion and
  // extension… you didn't really mention magnitude").
  ['magnitude', /magnitude|regulat\w*|pressure (?:management|control)|manag\w* pressure/i, 'magnitude of pressure'],
];
export const FUND_LABEL = { ...Object.fromEntries(FUND.map(([k, , l]) => [k, l])), pressure: 'pressure' };
/** Canonical fundamentals named in a piece of text. A bare "pressure" counts once, and only if no pressure fundamental was named. */
export function fundKeys(...texts) {
  const t = texts.filter(has).join(' ; ');
  const keys = new Set(FUND.filter(([, re]) => re.test(t)).map(([k]) => k));
  if (/pressur/i.test(t) && !['fore_aft', 'ski_to_ski', 'magnitude'].some((k) => keys.has(k))) keys.add('pressure');
  return keys;
}
const names = (set) => [...set].map((k) => FUND_LABEL[k] || k).join(', ');

/**
 * Fundamentals Mark joined in ONE thread, and those only named. The clerk records links in pairs (A affects B), so a
 * thread of three is two or more pairs that share a fundamental — A affects B, B affects C — said unprompted in the
 * same part of the session. Calibrated on the stored sessions (2026-12-26): counting every fundamental he linked
 * anywhere in a session said "three" on 10/19, where Chris said "you're only speaking to two"; the pairs there never
 * join (fore/aft–edging in one place, ski to ski–pressure in another). The clerk's own summary of the prescription
 * (`chain.other_fundamentals_affected`) is not used for the same reason: it lists more than Chris heard.
 * From extract v7 each claim carries `fundamentals_explained` (only those whose effect he states), which replaces the
 * pair for that claim — a one-record drill passage can then show three. Claims still join only through a shared fundamental.
 */
export function interacting(x) {
  const named = new Set();
  const bySection = {};
  for (const c of x?.connections || []) {
    const a = fundKeys(c.fundamental), b = fundKeys(c.linked_fundamental);
    [...a, ...b].forEach((k) => named.add(k));
    if (c.prompted) continue;
    // extract v7+: the clerk lists every fundamental whose effect Mark states in this claim. Older records hold a pair.
    if (Array.isArray(c.fundamentals_explained)) {
      const e = new Set(c.fundamentals_explained.flatMap((f) => [...fundKeys(f)]));
      e.forEach((k) => named.add(k));
      if (e.size) (bySection[c.section || 'said'] ||= []).push([...e]);
      continue;
    }
    if (!a.size || !b.size) continue;
    (bySection[c.section || 'said'] ||= []).push([...new Set([...a, ...b])]);
  }
  let linked = new Set(), where = null;
  for (const [section, groups] of Object.entries(bySection)) {
    const comps = [];                                  // merge pairs that share a fundamental
    for (const g of groups) {
      const hit = comps.filter((c) => g.some((k) => c.has(k)));
      const merged = new Set(g); hit.forEach((c) => { c.forEach((k) => merged.add(k)); comps.splice(comps.indexOf(c), 1); });
      comps.push(merged);
    }
    for (const c of comps) {
      if (['fore_aft', 'ski_to_ski', 'magnitude'].some((k) => c.has(k))) c.delete('pressure');   // a bare "pressure" beside a named pressure fundamental is the same one
      if (c.size > linked.size) { linked = c; where = section; }
    }
  }
  return { linked, named, where };
}

const yes = (detail) => ({ state: 'yes', detail });
const no = (detail) => ({ state: 'no', detail });
const na = (detail = '') => ({ state: 'na', detail });

/**
 * kind: 'habit' (Chris marked it down — train it out) · 'strength' (he said it is working — keep it) · 'refine' (4 → 5).
 * lines: the form lines the habit sits behind (the scores shown next to it). tip: his words, with the call date.
 */
export const HABITS = [
  {
    key: 'three_fundamentals', kind: 'habit', label: 'Three fundamentals, interacting', lines: ['cause_effect', 'prescription'],
    tip: { quote: "You're only speaking to two fundamentals — at least three, and depth of how they interact.", when: '10/19' },
    how: 'Three or more fundamentals joined in one thread, each with its effect stated — unprompted, in one part of the MA. Naming or listing three, or linking them in separate pairs, is a no. Flexing and extending are movements, not fundamentals.',
    measure(x) {
      if (!Array.isArray(x?.connections)) return na();
      const { linked, named, where } = interacting(x);
      const extra = [...named].filter((k) => !linked.has(k));
      const d = `${linked.size} in one thread${linked.size ? `: ${names(linked)}${where && where !== 'said' ? ` (${where.replace(/_/g, ' ')})` : ''}` : ''}${extra.length ? ` · also named, not joined to it: ${names(new Set(extra))}` : ''}`;
      return linked.size >= 3 ? yes(d) : no(d);
    },
  },
  {
    key: 'full_chain', kind: 'habit', label: 'One full chain, with the how', lines: ['cause_effect'],
    tip: { quote: 'Naming fundamentals is not connecting them.', when: '9/17' },
    how: 'At least one unprompted chain that runs movement or fundamental → what the ski did → the outcome, with the physical reason.',
    measure(x) {
      const cs = x?.connections;
      if (!Array.isArray(cs)) return na();
      const done = (c) => (has(c.body_movement) || has(c.fundamental)) && has(c.ski_performance) && has(c.outcome) && c.how_stated === true;
      const un = cs.filter((c) => !c.prompted);
      const n = un.filter(done).length;
      if (n) return yes(`${n} of ${un.length} unprompted chain${un.length === 1 ? '' : 's'} complete`);
      const miss = [['the ski', (c) => has(c.ski_performance)], ['the outcome', (c) => has(c.outcome)], ['the how', (c) => c.how_stated === true]].filter(([, f]) => !un.some(f)).map(([l]) => l);
      return no(un.length ? `0 of ${un.length} complete${miss.length ? ` · no chain reaches ${miss.join(' or ')}` : ' · the links are spread across chains'}` : 'no unprompted chain');
    },
  },
  {
    key: 'both_comparisons', kind: 'habit', label: 'Both comparisons made', lines: ['evaluate'],
    tip: { quote: "Evaluate is relative to the ideal AND what they're trying to do.", when: '10/2' },
    how: "What happened against the skier's intent, and against the task skied well — both said.",
    measure(x) {
      const c = x?.comparison_to_intended_outcome;
      if (!c) return na();
      const f = c.vs_intent?.state ? comparisonFacts(JSON.parse(JSON.stringify(c))) : null;
      if (!f) return na();
      const d = `vs intent: ${f.vs_intent.state} · vs ideal: ${f.vs_ideal.state}`;
      return f.both_made ? yes(d) : no(d);
    },
  },
  {
    key: 'change_not_task', kind: 'habit', label: 'A change in performance, not a task', lines: ['prescription'],
    tip: { quote: "It's not about picking a task — what is the change in performance?", when: '10/2' },
    how: 'The prescription states what the ski will do differently and what that does for the outcome, not an activity. Read by extract v5 and later.',
    measure(x) {
      const p = x?.prescription;
      if (!p?.chain) return na();
      // Read only where the clerk recorded activity_only (extract v5+). On older sessions its summary of the chain is
      // filled from the examiner rationale and says yes to a peer piece that opened "my activity would be…" (10/2).
      if (typeof p.activity_only !== 'boolean') return na('not read on this session');
      if (p.activity_only === true) return no('an activity or drill, no change stated');
      const ski = has(p.chain.ski_performance_change), out = has(p.chain.outcome_change);
      return ski && out ? yes('ski change and outcome both stated') : no(`missing: ${[!ski && 'what the ski does differently', !out && 'what that does for the outcome'].filter(Boolean).join(' and ')}`);
    },
  },
  {
    key: 'names_gap', kind: 'habit', label: "Names what isn't working", lines: ['prescription'],
    tip: { quote: "You're fluffing them — call a spade a spade.", when: '10/19' },
    how: 'Before the change, the prescription says plainly what is not working. Read by extract v6 and later.',
    measure(x) {
      const v = x?.prescription?.names_what_is_not_working;
      if (typeof v !== 'boolean') return na('not read on this session');
      return v ? yes('said plainly') : no('the gap is softened or left out');
    },
  },
  {
    key: 'equipment_effect', kind: 'habit', label: 'Equipment: what the ski allowed, and the snow', lines: ['equipment'],
    tip: { quote: 'What did the ski allow them to do because of what they did?', when: '10/2' },
    how: "Both halves: the effect on what this skier did toward the outcome, and how the ski meets this snow and terrain. A recommendation is not an effect.",
    measure(x) {
      const e = x?.equipment;
      if (!e) return na();
      if (e.addressed === false) return no('equipment not addressed');
      const eff = e.states_effect_on_observed_performance === true, env = e.linked_to_environment === true;
      return eff && env ? yes('effect on this skier, and the environment') : no(`missing: ${[!eff && 'the effect on what this skier did', !env && 'the snow and terrain'].filter(Boolean).join(' and ')}`);
    },
  },
  {
    key: 'equipment_inferred', kind: 'habit', label: 'Equipment: inferred, not asserted', lines: ['equipment'],
    tip: { quote: "If you don't know the ski, say you're inferring from what the ski does in the snow.", when: '10/19' },
    how: "The ski's type or dimensions are offered as a read from the snow, not stated as fact. Read by extract v6 and later.",
    measure(x) {
      const v = x?.equipment?.identity_claim;
      if (!['asserted', 'inferred', 'none'].includes(v)) return na('not read on this session');
      return v === 'asserted' ? no("the ski's type or size stated as fact") : yes(v === 'inferred' ? 'said as an inference' : 'no claim about the ski itself');
    },
  },
  {
    key: 'dp_blend', kind: 'strength', label: 'Desired performance as a blend', lines: ['desired_performances'],
    tip: { quote: 'Pretty darn spot on.', when: '10/19' },
    how: 'The ideal for the task stated with two or more fundamentals.',
    measure(x) {
      const d = x?.desired_performance;
      if (!d) return na();
      const ks = fundKeys(...(d.fundamentals_blended || []));
      return d.stated && ks.size >= 2 ? yes(names(ks)) : no(d.stated ? `only ${ks.size} fundamental${ks.size === 1 ? '' : 's'}` : 'not stated');
    },
  },
  {
    key: 'reaches_ski', kind: 'strength', label: 'Chains reach the ski', lines: ['cause_effect'],
    tip: { quote: 'Body to ski to outcome to a little physics… higher degree than normal.', when: '10/2' },
    how: 'At least half of the chains say what the ski did on the snow.',
    measure(x) {
      const cs = x?.connections;
      if (!Array.isArray(cs) || !cs.length) return na();
      const n = cs.filter((c) => has(c.ski_performance)).length;
      return n * 2 >= cs.length ? yes(`${n} of ${cs.length}`) : no(`${n} of ${cs.length}`);
    },
  },
  {
    key: 'peer_brief', kind: 'refine', label: 'Peer prescription length', lines: ['prescription'],
    tip: { quote: 'In half the time.', when: '10/19' },
    how: 'Words in the prescription as delivered to the peer. Tracked, not judged, until the habits above hold (Chris, 10/2: 196 words is too long).',
    measure(x) {
      const w = x?.delivery_stats?.peer_prescription_words;
      return Number.isFinite(w) && w > 0 ? { state: 'na', detail: `${w} words`, value: w } : na();
    },
  },
];
export const HABIT = Object.fromEntries(HABITS.map((h) => [h.key, h]));
// Default focus: the read that was a NO on six of the seven sessions Chris scored (stored extractions, 2026-12-26) —
// no unprompted chain gave the physical reason. Three-in-one-thread was already a yes on four of the seven.
export const DEFAULT_FOCUS = 'full_chain';

/** Every indicator on one extraction. `line`: a one-line drill — only the habits behind that line are read. */
export function measureHabits(x, { line = null } = {}) {
  const out = {};
  for (const h of HABITS) {
    if (line && !h.lines.includes(line)) continue;
    let r; try { r = h.measure(x || {}); } catch { r = na(); }
    out[h.key] = r;
  }
  return out;
}

/**
 * One habit across reps (oldest → newest): { measured, clean, streak (clean reps in a row, counted from the newest),
 * retired (streak ≥ goal), last }. Reps that could not show the habit are skipped.
 */
export function habitRun(reps, key, goal = 10) {
  const seen = (reps || []).map((r) => r.states?.[key]?.state).filter((s) => s === 'yes' || s === 'no');
  let streak = 0;
  for (let i = seen.length - 1; i >= 0 && seen[i] === 'yes'; i--) streak++;
  return { measured: seen.length, clean: seen.filter((s) => s === 'yes').length, streak, goal, retired: streak >= goal, last: seen[seen.length - 1] || null };
}

/**
 * Does the score follow the habit? Full sessions only (a drill is one line, scored on one passage). For each line the
 * habit sits behind: the average score when the habit was there and when it was not, for the AI and for Chris. Counts
 * are returned so the screen can say "too few to tell" — two sessions each way is not a finding.
 */
export function scoreByHabit(reps, key) {
  const h = HABIT[key];
  const avg = (xs) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);
  return (h?.lines || []).map((line) => {
    const pick = (state, who) => (reps || []).filter((r) => r.kind === 'session' && r.states?.[key]?.state === state).map((r) => (who === 'ai' ? r.lines?.[line] : r.mentor?.[line])).filter((v) => v != null);
    const row = (who) => ({ with: avg(pick('yes', who)), nWith: pick('yes', who).length, without: avg(pick('no', who)), nWithout: pick('no', who).length });
    return { line, ai: row('ai'), chris: row('chris') };
  });
}
