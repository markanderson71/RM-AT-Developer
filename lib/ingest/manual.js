// Draft PSIA Alpine Technical Manual → PENDING psia_doc chunks (architecture §6.8, added 2026-12-16).
//
// The manual is an unpublished draft. Mark: "Chris will still oversee the manual as it is more nuanced." So, unlike
// every other psia_doc, these chunks are inserted pending (no embedding — unretrievable twice over, same as Zoom
// chunks) and carry metadata.reviewer = 'chris'. author stays 'psia': the text is PSIA's words, not Chris's, and
// author drives the §7.3 privileged slot. Chris approves section by section in the Progress tab; an approved chunk
// is cited as "PSIA ATM (draft)".
//
// Input: reference-pending/<file>.md, produced once from the PDF by scripts/atm-draft-to-md.py. Sections are
// `## <id> <Part> › <Chapter> › <Section> (p. N)`. Kept OUT of /reference so bootstrap never ingests it approved.
import { sonnetChunk, keywordTags, mergeTags } from './psia.js';
import { CRITERIA, SKILLS, TYPES } from '../vocab.js';

export const DRAFT = { reviewer: 'chris', version: 'draft', draft_of: 'PSIA Alpine Technical Manual' };

/** Review order for Chris: what the scorer leans on first (MA process, fundamentals, skills, AT-level skiing, physics). */
export const REVIEW_ORDER = ['4b', '1c', '1b', '2c', '3b', '3a', '1a', '5a', '5b', '2b', '2a'];

/** Per-chapter guidance for the chunker (instructions only; never source text). */
const HINTS = {
  '1a': 'Balance and movement. One chunk per concept (how skiers move, balanced stance, each reference alignment, movement in turns). type=definition; mental_model for an image/analogy used to explain a movement.',
  '1b': 'The Skills (ski actions: rotational, edge, pressure control) and how they blend into carving, steering, skidding. One chunk per skill, one per turn type (carved / steered / skidded), one for the carve-steer-skid comparison. Keep each definition whole. type=definition.',
  '1c': 'The Alpine Fundamentals (skier actions). One chunk for the list and the Skills/Fundamentals distinction; one for Fundamental APPLICATION (prioritisation) with its examples; one for Fundamental INTEGRATION (how one fundamental affects the others) with its examples — tag cause_effect; then one chunk per fundamental description, and separate chunks for its named sub-concepts (moving CoM / BoS / combined; each pressure-transfer pattern; inclination; hip angulation; knee angulation; counter; counter-rotation; upper body rotation). A pull-quote goes with the concept it illustrates. type=definition.',
  '2a': 'Beginner zone. One chunk per turn type\'s description, per phase (initiation / shaping / finish), per Skill Focus block, per Fundamental application block, per learning experience, per skier-improvement item. Keep "ski performance" and "body performance" statements together with the turn they describe. type=definition (idp_task where it describes an assessment activity).',
  '2b': 'Intermediate zone. Same rules as the beginner zone: one chunk per turn description, per phase, per Skill Focus block, per Fundamental application block, per learning experience, per skier-improvement item. type=definition.',
  '2c': 'Advanced zone — dynamic parallel turns, the Level III / Alpine Trainer reference skiing. One chunk per turn description, per phase (initiation / shaping / finish), per Skill Focus block, per Fundamental application block (keep the fundamental with its bullets), per learning experience, per skier-improvement item. Add skill l3_vs_at. type=definition; desired_performances applies to every turn description.',
  '3a': 'Biomechanics. One chunk per movement concept, per joint / anatomical region, per reference frame (anatomical, balance axis, gravity, skis, terrain), per movement-direction term group. type=physics for mechanisms; definition for terminology. Tag biomechanics.',
  '3b': 'Mechanics / physics. One chunk per concept (ski-snow interaction, sidecut, camber, balance, each law of motion, each skiing force, each physical quantity). Where a concept depends on the previous one, prepend a 1–2 sentence overlap. type=physics. Tag biomechanics.',
  '4b': 'Skiing (movement) analysis — the MA process the exam assesses. One chunk per step definition (observation, evaluation, prescription), one per sub-concept (first impressions, ways to observe, general observations + the observation chart, information overload, actual vs intended, cause-and-effect relationships with ALL its examples in one chunk, underlying causes, DIRT with Direction — every definition in one chunk, other factors, prescription add/reduce/change, the worked observation→evaluation→prescription examples as one chunk). type=principle for process guidance, definition for terms. Tag describe / evaluate / cause_effect / prescription as they apply.',
  '5a': 'Equipment — boots and skis. One chunk per component or design property (boot fit, flex, alignment, ski shape, sidecut, camber/rocker, width, length). type=definition, physics where it explains a mechanism. Tag equipment.',
  '5b': 'Equipment — bindings, poles, helmets. One chunk per item. type=definition. Tag equipment.',
};

/** Parse the reference-pending markdown into sections. Pure. */
export function parseManualMd(text) {
  const out = [];
  const blocks = text.split(/\n(?=## )/).filter((b) => b.startsWith('## '));
  for (const b of blocks) {
    const head = b.split('\n')[0].replace(/^##\s*/, '').trim();
    const m = head.match(/^(\d[a-z])\s+(.+?)\s*\(p\.\s*(\d+)\)$/);
    if (!m) continue;
    const [, id, path, page] = m;
    const parts = path.split(' › ');
    const body = b.split('\n').slice(1).join('\n').trim();
    if (!body) continue;
    out.push({ id, part: parts[0], chapter: parts[1] || parts[0], section: parts.slice(2).join(' › ') || parts[1], page: Number(page), body });
  }
  return out;
}

/** A section's source_ref: one per section, so the approval view groups by section and Chris can approve a section at once. */
export const sectionRef = (file, s) => `${file}#${s.id} ${s.chapter} › ${s.section}`;

/** Shape one chunker output as a pending draft chunk. Pure. */
export function toDraftChunk(c, { file, section: s, seq, draftDate }) {
  const kw = keywordTags(c.text);
  const extraSkills = s.id === '2c' ? ['l3_vs_at'] : [];
  const extraCriteria = { '3a': ['biomechanics'], '3b': ['biomechanics'], '5a': ['equipment'], '5b': ['equipment'], '2c': ['desired_performances'] }[s.id] || [];
  const order = REVIEW_ORDER.indexOf(s.id);
  return {
    text: c.text.trim(),
    source: 'psia_doc',
    source_ref: sectionRef(file, s),
    criteria: mergeTags([...(c.criteria || []), ...extraCriteria], kw.criteria, CRITERIA),
    skills: mergeTags([...(c.skills || []), ...extraSkills], kw.skills, SKILLS),
    type: TYPES.includes(c.type) ? c.type : 'definition',
    author: 'psia',
    date: draftDate,
    approved: false,
    metadata: {
      ...DRAFT, draft_date: draftDate, file,
      part: s.part, chapter: s.chapter, section: s.section, chapter_id: s.id, page: s.page, title: c.title || null,
      sec: seq,                                              // order inside the section (listPending sorts on it)
      group_order: order < 0 ? 99 : order,                   // section order in the approval view
      timestamp: `p. ${s.page}`,                             // shown as the chip the Zoom chunks use for call time
      call_title: `Draft Alpine Technical Manual · ${s.chapter} › ${s.section}`,
      context: `Draft PSIA Alpine Technical Manual (${draftDate}), ${s.part} › ${s.chapter} › ${s.section}, p. ${s.page}${c.title ? ` — "${c.title}"` : ''}. PSIA's wording, not yours: approve it if it reflects the standard you assess to.`,
    },
  };
}

/**
 * Chunk the draft. Returns pending chunks (not inserted).
 * @param {{file:string, text:string, draftDate:string, only?:string[], log?:Function, chunker?:Function}} o
 *   chunker defaults to the §6.1 Sonnet chunker (with its groundedness guard); tests pass a stub.
 */
export async function chunkDraftManual({ file, text, draftDate, only = null, log = console.log, chunker = sonnetChunk }) {
  const sections = parseManualMd(text).filter((s) => !only || only.includes(s.id));
  const chunks = [];
  for (const s of sections) {
    let seq = 0;
    for (const piece of splitAtParagraphs(s.body)) {
      const out = await chunker(`${s.chapter} › ${s.section}`, piece, HINTS[s.id] || '');
      for (const c of out) chunks.push(toDraftChunk(c, { file, section: s, seq: seq++, draftDate }));
    }
    log(`  ${s.id} ${s.section} (p. ${s.page}): ${seq} chunks`);
  }
  // One text, one chunk: the chunker occasionally repeats a pull-quote or an overlap verbatim.
  const seen = new Set();
  return chunks.filter((c) => (seen.has(c.text) ? false : seen.add(c.text)));
}

/** Same splitter as psia.js (kept local so the draft path has no hidden coupling to it beyond the chunker). */
export function splitAtParagraphs(text, max = 14000) {
  if (text.length <= max) return [text];
  const out = []; let cur = '';
  for (const p of text.split(/\n\s*\n/)) {
    if ((cur + '\n\n' + p).length > max && cur) { out.push(cur); cur = p; } else cur = cur ? `${cur}\n\n${p}` : p;
  }
  if (cur) out.push(cur);
  return out;
}
