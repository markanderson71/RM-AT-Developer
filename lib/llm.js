// Anthropic Messages wrapper for server-side use. Model assignments per architecture §11.
import Anthropic from '@anthropic-ai/sdk';

export const MODELS = {
  sonnet: 'claude-sonnet-4-6',   // Step 1 Extract, PSIA chunk boundaries
  opus: 'claude-opus-4-6',       // Step 2 Evaluate, Zoom extraction (sessions 2, 4)
};

let _client;
function client() {
  if (_client) return _client;
  if (!process.env.ANTHROPIC_API_KEY) throw new Error('ANTHROPIC_API_KEY not set');
  // Calls are STREAMED (see complete()), so `timeout` only bounds the wait for the response to START; a fast failure
  // (429/529/connection reset) still gets one retry. The old setting — 240 s on a non-streamed call, plus a retry —
  // could not fit in a 300 s function: on 2026-09-21 Opus needed ~250 s for one evaluation, the SDK cut it off at 240,
  // started again, and Vercel answered 504.
  _client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: 90_000, maxRetries: 1 });
  return _client;
}

/**
 * Longest a single model call may run. The functions that call this have 300 s; leave room for retrieval and the reply.
 * Off Vercel there is no such ceiling: the CLIs set LLM_BUDGET_MS (e.g. 900000) so a slow Opus evening is waited out,
 * not failed — the 275 s cut-off exists for the serverless function, not for the model. Never set it in the Vercel env.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { jsonrepair } from 'jsonrepair';

/** Wall-clock deadline for everything an endpoint does (10/7). Vercel kills a function at maxDuration and the client sees a
 *  200 with no JSON; a retry that cannot finish before then must not start. slow() in lib/http.js sets it; calls read it. */
const deadlineStore = new AsyncLocalStorage();
export function withDeadline(ms, fn) { return deadlineStore.run({ at: Date.now() + ms }, fn); }
export function remainingMs() { const d = deadlineStore.getStore(); return d ? Math.max(0, d.at - Date.now()) : Infinity; }

export const CALL_BUDGET_MS = Number(process.env.LLM_BUDGET_MS) > 0 ? Number(process.env.LLM_BUDGET_MS) : 275_000;

export async function complete(opts) { return (await completeRaw(opts)).text; }

/** complete() that also reports why the model stopped — a JSON caller needs to know a truncation from a bad response. */
export async function completeRaw({ model, system, user, maxTokens = 4000, temperature = 0, budgetMs = null, _client: injected }) {
  budgetMs ??= Number(process.env.LLM_BUDGET_MS) > 0 ? Number(process.env.LLM_BUDGET_MS) : CALL_BUDGET_MS;
  budgetMs = Math.min(budgetMs, Math.max(1000, remainingMs() - 2000));   // never outlive the endpoint's own deadline
  const stream = (injected || client()).messages.stream({
    model,
    max_tokens: maxTokens,
    temperature,
    system,
    messages: [{ role: 'user', content: user }],
  });
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; stream.abort(); }, budgetMs);
  try {
    const res = await stream.finalMessage();
    if (res.stop_reason === 'max_tokens') console.warn(`complete(): ${model} stopped at max_tokens=${maxTokens}`);
    return { text: res.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n'), stopReason: res.stop_reason, outputTokens: res.usage?.output_tokens ?? null };
  } catch (err) {
    // A clean, explainable failure inside the function's limit — never Vercel's bare 504.
    if (timedOut) throw Object.assign(new Error(`the model (${model}) had not finished after ${Math.round(budgetMs / 1000)} s — it is running slowly right now; try again in a few minutes`), { status: 504 });
    throw err;
  } finally { clearTimeout(timer); }
}

/** The slice of a model response that is the JSON: tolerates ```json fences and preamble. */
export function jsonSlice(text) {
  if (!text) throw new Error('empty model response');
  const clean = text.replace(/```json|```/g, '').trim();
  const starts = [clean.indexOf('{'), clean.indexOf('[')].filter((i) => i >= 0);
  if (!starts.length) throw new Error('no JSON in response');
  const s = Math.min(...starts);
  const closer = clean[s] === '{' ? '}' : ']';
  const e = clean.lastIndexOf(closer);
  return clean.slice(s, e + 1);
}
/** Pull the first JSON object/array out of a model response. */
export function extractJson(text) { return JSON.parse(jsonSlice(text)); }

/** extractJson, and when the JSON is complete but has one syntax slip — an unescaped quote inside a quoted phrase, a
 *  missing comma between array elements, a trailing comma — repair it rather than fail. 10/7: the clerk, at temperature
 *  0, produced the same slip at the same place on every attempt ("Expected ',' or ']' after array element … position
 *  23146"), so feeding the error back could never fix it. Repair is for COMPLETE responses only: a truncation is
 *  recognised by stop_reason first and continued, never repaired (repairing a cut-off document would silently drop the
 *  rest of the inventory). Returns { value, repaired }. */
export function parseJsonLenient(text) {
  const slice = jsonSlice(text);
  try { return { value: JSON.parse(slice), repaired: false }; }
  catch (err) {
    let fixed; try { fixed = jsonrepair(slice); } catch { throw err; }
    const value = JSON.parse(fixed);   // throws the repair's own error if it is still not JSON
    console.warn(`parseJsonLenient: repaired the model's JSON (${err.message})`);
    return { value, repaired: true };
  }
}
/** The 160 characters around a parse error's position, so a retry can see the slip instead of just its name. */
function errorContext(text, err) {
  const m = /position (\d+)/.exec(err?.message || ''); if (!m) return '';
  const at = Number(m[1]); const slice = jsonSlice(text);
  return `\nThe problem is here (…marks the cut):\n…${slice.slice(Math.max(0, at - 80), at)}⟵HERE⟶${slice.slice(at, at + 80)}…`;
}

export const MAX_TOKENS_CEILING = 16_000;
const MIN_RETRY_MS = 45_000;

/** complete() + extractJson() with one retry. A response cut off at max_tokens is not a formatting failure — the JSON is
 *  simply unfinished (10/7: "Expected ',' or ']' after array element … position 22980" on a session's extraction at
 *  6000 tokens). Regenerating it at a bigger budget cannot fit in the function's 300 s next to the first attempt
 *  (10/7, second report: a 200 with no body — Vercel killed the retry), so the retry asks the model to CONTINUE the
 *  JSON from where it stopped and the two halves are stitched; only the remainder is generated. A genuinely malformed
 *  response gets the parse error fed back as before. Either retry is skipped when the endpoint's deadline is too near. */
export async function completeJson(opts) {
  const first = await completeRaw(opts);
  if (first.stopReason === 'max_tokens') {
    const tooLate = remainingMs() < MIN_RETRY_MS;
    if (tooLate) throw Object.assign(new Error(`the model's JSON did not fit in ${opts.maxTokens || 4000} tokens and there is no time left to continue it — try again; if it repeats, this session is unusually long`), { status: 422 });
    const tail = first.text.slice(-1200);
    const cont = await completeRaw({ ...opts, maxTokens: Math.min(MAX_TOKENS_CEILING, opts.maxTokens || 4000), user: `${opts.user}\n\nYou already produced the first part of this JSON and it was cut off at the output limit. It ends exactly like this:\n…${tail}\n\nContinue from EXACTLY that point — output only the remainder of the JSON, starting with the very next character, with nothing before it (no fence, no repeat of what is above, no commentary). Keep quotes tight.` });
    if (cont.stopReason === 'max_tokens') throw Object.assign(new Error(`the model's JSON did not fit even after a continuation — this session is unusually long; split it or shorten the transcript`), { status: 422 });
    return stitchJson(first.text, cont.text);
  }
  let err;
  try { return parseJsonLenient(first.text).value; } catch (e) { err = e; }
  if (remainingMs() < MIN_RETRY_MS) throw err;
  // Not repairable: one retry that shows the model the slip itself, off temperature 0 so the same output cannot simply recur.
  const retry = await completeRaw({
    ...opts, temperature: Math.max(opts.temperature ?? 0, 0.3),
    user: `${opts.user}\n\nYour previous response could not be parsed as JSON (${err.message}).${errorContext(first.text, err)}\nReturn ONLY valid JSON, no prose, no code fences. Escape every double quote inside a quoted phrase as \\" and put a comma between every pair of array elements.`,
  });
  return parseJsonLenient(retry.text).value;
}

/** Join a cut-off response to its continuation. The continuation may restart a little before the cut (a re-emitted
 *  token, the start of the field, a code fence), so the candidates are tried in order: the plain join with the overlap
 *  stripped, then the join at each line boundary in the head's last 2000 characters; the first that parses wins, with
 *  a repair as the last resort. */
export function stitchJson(head, cont) {
  const tryParse = (t) => { try { return JSON.parse(jsonSlice(t)); } catch { return undefined; } };
  const c = cont.replace(/^\s*```(?:json)?\s*/, '');
  const candidates = [head + stripOverlap(head, c), head + c];
  const from = Math.max(0, head.length - 2000);
  for (let i = head.length - 1; i > from; i--) if (head[i] === '\n') candidates.push(head.slice(0, i + 1) + c);
  for (const t of candidates) { const v = tryParse(t); if (v !== undefined) return v; }
  const { value } = parseJsonLenient(candidates[0]);
  return value;
}

/** The continuation sometimes restarts a little before the cut (re-emits the last token or two) or opens a code fence:
 *  drop a leading fence and the longest suffix of `head` that the continuation begins with. */
export function stripOverlap(head, cont) {
  let c = cont.replace(/^\s*```(?:json)?\s*/, '');
  const h = head.slice(-400);
  for (let n = Math.min(h.length, c.length); n >= 3; n--) { if (c.startsWith(h.slice(-n))) { c = c.slice(n); break; } }
  return c;
}
