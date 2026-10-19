// Assessment activities — the national list (reference/national-alpine-activities-2026.md, 10/19) and the superseded IDP
// (reference/skiing-idp-2025.md), parsed deterministically — one object per Assessment Activity. The file is
// 44 KB, so it is loaded with a dynamic import (its own chunk) only when a mode needs a task list; the parser is pure.
const LEVEL_ORDER = ["LEVEL I", "LEVEL II", "LEVEL III"];

export function parseIdp(text) {
  const out = [];
  const blocks = String(text || "").split(/\n(?=## )/);
  for (const b of blocks) {
    const head = b.match(/^## (.+?) — (Individual Fundamentals|Integrated Fundamentals|Versatility) \(([^)]+)\)/);
    if (!head) continue;
    const section = (label) => { const m = b.match(new RegExp(`\\*\\*${label}:\\*\\*\\s*([\\s\\S]*?)(?=\\n\\*\\*|\\n\\n\\n|$)`)); return m ? m[1].split("\n").map((l) => l.replace(/^\s*-\s*/, "").trim()).filter(Boolean) : []; };
    const focus = b.match(/\*\*Fundamental Focus:\*\*\s*([^\n]+)/)?.[1]?.trim() || "";
    const description = b.match(/\*\*Activity Description:\*\*\s*([^\n]+)/)?.[1]?.trim() || "";   // national list only
    const levels = head[3].split(",").map((s) => s.trim()).filter((s) => LEVEL_ORDER.includes(s));
    out.push({ name: head[1].trim(), category: head[2], levels, focus, description, ski: section("Ski Performance"), body: section("Body Performance"), terrain: section("Terrain and Tactics") });
  }
  return out;
}

let cache = null, legacy = null;
/** Browser: the CURRENT task list (national, 10/19), loaded once. Node (tests/scripts) can call parseIdp on the file directly. */
export async function loadIdpTasks() {
  if (cache) return cache;
  const mod = await import("../../reference/national-alpine-activities-2026.md?raw");
  cache = parseIdp(mod.default || mod);
  return cache;
}
/** The superseded PSIA-RM IDP (Nov 2025) — for reading old sessions only; never dealt. */
export async function loadLegacyTasks() {
  if (legacy) return legacy;
  const mod = await import("../../reference/skiing-idp-2025.md?raw");
  legacy = parseIdp(mod.default || mod);
  return legacy;
}

/** Tasks an AT candidate is examined on: Level III individual fundamentals plus every integrated / versatility activity. */
export const atTasks = (tasks) => (tasks || []).filter((t) => t.levels.includes("LEVEL III"));

/** Old IDP names and the free text Mark typed in sessions → the national activity (10/19, Chris: RM is on the national list).
 *  Keys are normalised (lower case, punctuation stripped). A removed activity with no national equivalent is absent. */
export const TASK_ALIASES = {
  "white pass turn": "Whitepass", "white pass": "Whitepass",
  "short radius leapers": "Short turn Leapers", "leapers": "Short turn Leapers",
  "javelin turns": "Javelin", "reverse javelin turn": "Reverse Javelin",
  "falling leaf with edge change": "Falling Leaf w/ edge change",
  "wedge christie turn": "Wedge Christie Turns", "basic parallel turn": "Basic Parallel Turns", "dynamic parallel turn": "Dynamic Parallel Turns",
  "dynamic short turns": "Dynamic Short Radius Turns", "performance short turns": "Dynamic Short Radius Turns", "short turns": "Dynamic Short Radius Turns", "shorts": "Dynamic Short Radius Turns",
  "carved long turns": "Dynamic Large Radius Turns", "performance medium turns": "Dynamic Large Radius Turns", "long turns": "Dynamic Large Radius Turns",
  "short turns bumps": "Dynamic Short Radius Turns in Moguls", "short turns in bumps": "Dynamic Short Radius Turns in Moguls", "fall line bumps": "Dynamic Short Radius Turns in Moguls", "bumps": "Dynamic Short Radius Turns in Moguls", "moguls": "Dynamic Short Radius Turns in Moguls",
  "basic parallel short turns bumps": "Short Swing Turns in Moguls",
  "parallel skiing variable terrain": "Medium-Short-Medium Radius Turns in Ungroomed Snow", "variable conditions and terrain": "Medium-Short-Medium Radius Turns in Ungroomed Snow", "variable": "Medium-Short-Medium Radius Turns in Ungroomed Snow",
  "large turns bumps": "Dynamic Short Radius Turns in Moguls",
};
const norm = (n) => String(n || "").toLowerCase().replace(/\s*\(variant [ab]\)/, "").replace(/[^a-z0-9]+/g, " ").trim();
export function findTask(tasks, name) {
  const n = norm(name); if (!n) return null;
  const list = tasks || [];
  const byName = (x) => list.find((t) => norm(t.name) === norm(x));
  return byName(n) || (TASK_ALIASES[n] && byName(TASK_ALIASES[n])) || list.find((t) => norm(t.name).includes(n)) || list.find((t) => n.includes(norm(t.name))) || null;
}

/** The task as text for a prompt: what it requires, skied well. */
export function renderTask(t) {
  if (!t) return "";
  return [`IDP TASK: ${t.name} (${t.category}${t.levels.length ? `; ${t.levels.join(", ")}` : ""})`, t.description ? `Activity: ${t.description}` : null, t.focus ? `Fundamental focus: ${t.focus}` : null,
    t.ski.length ? `Ski performance:\n${t.ski.map((s) => `- ${s}`).join("\n")}` : null, t.body.length ? `Body performance:\n${t.body.map((s) => `- ${s}`).join("\n")}` : null,
    t.terrain.length ? `Terrain and tactics:\n${t.terrain.map((s) => `- ${s}`).join("\n")}` : null].filter(Boolean).join("\n");
}
