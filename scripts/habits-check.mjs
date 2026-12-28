// Check the habit reads against what Chris actually said (added 2026-12-27). Re-reads the sessions Chris scored, and
// Mark's line drills, with the CURRENT clerk (Step 1 only — Sonnet; nothing is scored, nothing is saved) and prints the
// habit reads. Two are known answers and fail the run if the read disagrees:
//   b0uzv9r (10/19)  three_fundamentals must be NO   — Chris: "you're only speaking to two fundamentals"
//   yalu898 (12/26)  three_fundamentals must be YES  — the drill passage ties ski to ski, edging and rotary, each with its effect
//
//   npm run habits:check                 the seven Chris-scored sessions + every saved drill
//   npm run habits:check -- b0uzv9r      just these ids
// Needs ANTHROPIC_API_KEY and the Supabase keys. Extraction is not repeatable: a read that flips between two runs is a
// rule the clerk finds ambiguous — tell Claude which one.
process.env.LLM_BUDGET_MS ||= '900000';
import 'dotenv/config';
import { getMaSessions } from '../lib/sheet.js';
import { extractSession, extractPassage } from '../lib/prompts/extract.js';
import { measureHabits, HABITS } from '../lib/habits.js';
import { mentorScores } from '../lib/mentorScores.js';

const KNOWN = { b0uzv9r: { three_fundamentals: 'no' }, yalu898: { three_fundamentals: 'yes' } };
const want = process.argv.slice(2).map((x) => x.replace(/^ma_/, ''));
const bare = (id) => String(id).replace(/^ma_/, '');
const sessions = (await getMaSessions()).filter((s) => {
  if (want.length) return want.includes(bare(s.id));
  const drill = String(s.type || '').toLowerCase() === 'drill';
  return drill || (String(s.date) >= '2026-09-01' && Object.keys(mentorScores(s) || {}).length > 0);
}).sort((a, b) => String(a.date).localeCompare(String(b.date)));
if (!sessions.length) { console.error('no sessions matched'); process.exit(1); }

let bad = 0;
for (const s of sessions) {
  const drill = String(s.type || '').toLowerCase() === 'drill';
  let x, line = null;
  try {
    if (drill) {
      let sum = {}; try { sum = typeof s.summary === 'string' ? JSON.parse(s.summary) : s.summary || {}; } catch { /* unreadable */ }
      line = sum.drill || 'cause_effect';
      const sec = typeof s.sections === 'string' ? JSON.parse(s.sections || '{}') : s.sections || {};
      const passage = sec.presentation || sec.prescription_delivery || Object.values(sec)[0];
      if (!passage) { console.log(`\n${s.date} ${bare(s.id)} drill — no passage stored`); continue; }
      x = await extractPassage({ session: s, section: 'presentation', passage, reference: { task: s.activity || null, one_chain: line === 'cause_effect' } });
    } else x = await extractSession(s);
  } catch (e) { console.log(`\n${s.date} ${bare(s.id)} — extraction failed: ${e.message}`); bad++; continue; }
  const st = measureHabits(x, { line });
  console.log(`\n${s.date} ${bare(s.id)} ${drill ? `drill (${line})` : s.activity || ''}`);
  for (const h of HABITS) {
    if (!st[h.key] || st[h.key].state === 'na') continue;
    const exp = KNOWN[bare(s.id)]?.[h.key];
    const flag = exp ? (exp === st[h.key].state ? '  ← matches Chris' : `  ← EXPECTED ${exp.toUpperCase()}`) : '';
    if (exp && exp !== st[h.key].state) bad++;
    console.log(`  ${st[h.key].state.padEnd(3)} ${h.label.padEnd(44)} ${st[h.key].detail}${flag}`);
  }
  for (const c of (x.connections || []).filter((c) => !c.prompted)) console.log(`      explained: [${(c.fundamentals_explained || []).join(', ')}]  «${String(c.quote || '').slice(0, 90)}»`);
}
console.log(bad ? `\n${bad} read(s) disagree with the known answers — paste this output to Claude.` : '\nKnown answers hold.');
process.exit(bad ? 1 : 0);
