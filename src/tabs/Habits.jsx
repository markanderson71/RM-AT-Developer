// Habit indicators (session H1, 2026-12-26) — candidate view only. What Chris said is working and what he marked down,
// each read as yes / no off every scored session and line drill, beside the scores. One FOCUS habit at a time: its
// streak, and the scores of the lines it sits behind, so Mark can see whether the score follows the habit.
import React, { useEffect, useMemo, useState } from "react";
import { C } from "../theme.js";
import { Card, Hint } from "../components/index.jsx";
import { scoreColor } from "../components/ScoreViews.jsx";
import { shortDate } from "./Rationale.jsx";
import { LINE_LABEL } from "../lib/scorecard.js";
import { HABITS, HABIT, habitRun, scoreByHabit } from "../../lib/habits.js";
import { habitReps, habitFocus, rememberFocus } from "../lib/progress.js";
import { saveHabitFocus, loadHabitReadings } from "../api.js";

const MARK = { yes: { ch: "✓", color: "#28a858" }, no: { ch: "✗", color: "#e05028" }, na: { ch: "·", color: "#4d6888" } };
const GROUPS = [["habit", "Working on — Chris marked these down"], ["strength", "Working — keep these"], ["refine", "Refinement — later"]];
const th = { textAlign: "left", padding: "4px 8px", fontWeight: 700 };
const td = { padding: "5px 8px", color: C.muted, whiteSpace: "nowrap" };

export default function Habits({ sessions, viewer, config, onConfig }) {
  const [readings, setReadings] = useState({});
  useEffect(() => { let on = true; loadHabitReadings().then((r) => on && setReadings(r)).catch(() => {}); return () => { on = false; }; }, []);
  const { reps, unread } = useMemo(() => habitReps(sessions, viewer, readings), [sessions, viewer, readings]);
  const [focus, setFocus] = useState(() => habitFocus(config));
  const [msg, setMsg] = useState("");
  const pick = async (k) => {
    setFocus(k); rememberFocus(k); onConfig?.({ _HABIT_FOCUS: k });
    setMsg((await saveHabitFocus(k).catch(() => false)) ? "" : "Focus kept on this device only — the save didn't reach the server.");
  };
  const h = HABIT[focus];
  const run = habitRun(reps, focus);
  const byScore = scoreByHabit(reps, focus);
  const cols = reps.slice(-14);
  const focusReps = reps.filter((r) => ["yes", "no"].includes(r.states?.[focus]?.state)).slice(-14);

  return (
    <Card style={{ borderLeft: `3px solid ${C.green}` }}>
      <div style={{ fontSize: 15, fontWeight: 700, color: C.green, marginBottom: 4 }}>Habits — from Chris's feedback</div>
      <Hint style={{ marginBottom: 8, lineHeight: 1.5 }}>Each row is one thing Chris said on a call, read as yes or no from what you said in every scored session and line drill. They sit beside the scores and never change them. Pick one to focus on; it counts as gone after {run.goal} clean reps in a row. The program reads your words — whether you saw the skier correctly is still Chris's and the video's.</Hint>

      <div style={{ padding: "10px 12px", borderRadius: 8, background: "rgba(40,168,88,0.07)", border: "1px solid rgba(40,168,88,0.2)", marginBottom: 10 }}>
        <div style={{ display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap" }}>
          <span style={{ fontSize: 11, color: C.muted, textTransform: "uppercase", letterSpacing: "0.05em" }}>Focus</span>
          <b style={{ fontSize: 15, color: C.body }}>{h.label}</b>
          <span style={{ fontSize: 13, fontWeight: 700, color: run.retired ? C.green : run.streak ? C.amber : C.muted }}>{run.retired ? `Gone — ${run.streak} clean in a row` : `${run.streak} clean in a row · ${run.goal - run.streak} to go`}</span>
          <span style={{ fontSize: 11, color: C.dim }}>{run.clean} of {run.measured} reps clean overall</span>
        </div>
        <div style={{ fontSize: 13, color: C.body, marginTop: 4 }}>Chris, {h.tip.when}: “{h.tip.quote}”</div>
        <div style={{ fontSize: 12, color: C.muted, marginTop: 2 }}>Counts as yes when: {h.how}</div>
        {focusReps.length > 0 && (
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 8 }}>
            {focusReps.map((r) => { const st = r.states[focus]; const m = MARK[st.state]; return (
              <span key={r.id} title={`${shortDate(r.date) || r.id} · ${r.label}${r.kind === "drill" ? " (drill)" : ""} — ${st.detail}`} style={{ minWidth: 34, textAlign: "center", padding: "3px 5px", borderRadius: 5, background: `${m.color}18`, border: `1px solid ${m.color}40`, fontSize: 11, color: C.muted }}>
                <div style={{ fontSize: 14, fontWeight: 800, color: m.color }}>{m.ch}</div>
                {h.lines.map((l) => (r.lines?.[l] != null ? <div key={l} style={{ color: scoreColor(r.lines[l]), fontWeight: 700 }}>{r.lines[l]}{r.mentor?.[l] != null ? <span style={{ color: scoreColor(r.mentor[l]), fontWeight: 500 }}> · C{r.mentor[l]}</span> : null}</div> : null))}
                <div style={{ fontSize: 9 }}>{r.kind === "drill" ? "drill" : shortDate(r.date)}</div>
              </span>
            ); })}
          </div>
        )}
        {focusReps.length > 0 && <Hint style={{ marginTop: 4 }}>Under each mark: the AI's score on {h.lines.map((l) => LINE_LABEL[l]).join(" and ")}{h.lines.length > 1 ? ", in that order" : ""}; “C” is Chris's where he scored it. Hover for what was read.</Hint>}
        {byScore.some((b) => b.ai.nWith + b.ai.nWithout > 0) && (
          <div style={{ marginTop: 8, fontSize: 12, color: C.body }}>
            <b>Does the score follow the habit?</b> Full sessions only.
            {byScore.map((b) => {
              const few = b.ai.nWith < 3 || b.ai.nWithout < 3;
              return <div key={b.line} style={{ color: C.muted, marginTop: 2 }}>{LINE_LABEL[b.line]} — AI: <b style={{ color: C.body }}>{b.ai.with ?? "—"}</b> with it ({b.ai.nWith}) · <b style={{ color: C.body }}>{b.ai.without ?? "—"}</b> without ({b.ai.nWithout}){b.chris.nWith + b.chris.nWithout > 0 ? <> · Chris: {b.chris.with ?? "—"} with ({b.chris.nWith}) · {b.chris.without ?? "—"} without ({b.chris.nWithout})</> : null}{few ? <span style={{ color: C.dim }}> — too few sessions to tell yet</span> : null}</div>;
            })}
          </div>
        )}
        {!focusReps.length && <Hint style={{ marginTop: 6 }}>No rep has shown this habit either way yet. Score a session, or run a line drill on {h.lines.map((l) => LINE_LABEL[l]).join(" or ")}.</Hint>}
        {msg && <Hint style={{ marginTop: 4, color: C.orange }}>{msg}</Hint>}
      </div>

      {cols.length > 0 && (
        <div style={{ overflowX: "auto" }}>
          <table style={{ borderCollapse: "collapse", fontSize: 12, minWidth: 460 }}>
            <thead><tr style={{ color: C.muted, fontSize: 10, textTransform: "uppercase", letterSpacing: "0.05em" }}>
              <th style={th}>Indicator</th><th style={{ ...th, textAlign: "center" }}>Streak</th>
              {cols.map((r) => <th key={r.id} style={{ ...th, textAlign: "center" }} title={r.label}>{r.kind === "drill" ? "drill" : shortDate(r.date) || r.id}</th>)}
            </tr></thead>
            <tbody>
              {GROUPS.map(([kind, title]) => (
                <React.Fragment key={kind}>
                  <tr><td colSpan={cols.length + 2} style={{ ...td, paddingTop: 10, fontSize: 10, fontWeight: 700, color: C.dim, textTransform: "uppercase", letterSpacing: "0.05em" }}>{title}</td></tr>
                  {HABITS.filter((x) => x.kind === kind).map((x) => { const rn = habitRun(reps, x.key); return (
                    <tr key={x.key} style={{ borderTop: "1px solid rgba(255,255,255,0.05)", background: x.key === focus ? "rgba(40,168,88,0.06)" : "transparent" }}>
                      <td style={{ ...td, whiteSpace: "normal", minWidth: 190 }} title={`Chris, ${x.tip.when}: “${x.tip.quote}” — ${x.how}`}>
                        <b style={{ color: C.body }}>{x.label}</b>
                        {kind === "habit" && x.key !== focus && <button type="button" onClick={() => pick(x.key)} style={{ marginLeft: 6, fontSize: 10, color: C.green, background: "none", border: `1px solid ${C.green}50`, borderRadius: 4, padding: "0 5px", cursor: "pointer" }}>focus</button>}
                        {x.key === focus && <span style={{ marginLeft: 6, fontSize: 10, color: C.green }}>● focus</span>}
                      </td>
                      <td style={{ ...td, textAlign: "center", fontWeight: 700, color: rn.retired ? C.green : C.muted }}>{kind === "refine" ? "—" : rn.measured ? `${rn.streak}` : "—"}</td>
                      {cols.map((r) => { const st = r.states?.[x.key] || { state: "na", detail: "" }; const m = MARK[st.state]; return <td key={r.id} style={{ ...td, textAlign: "center" }} title={st.detail}>{st.value != null ? <span style={{ fontSize: 11 }}>{st.value}</span> : <span style={{ fontSize: 15, fontWeight: 800, color: m.color }}>{m.ch}</span>}</td>; })}
                    </tr>
                  ); })}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!cols.length && <div style={{ fontSize: 13, color: C.muted }}>No scored session carries its reading yet — score or rescore one in MA History and it appears here.</div>}
      {unread.length > 0 && <Hint style={{ marginTop: 6 }}>{unread.length} scored session{unread.length === 1 ? "" : "s"} not shown — the stored reading was trimmed to fit ({unread.map((u) => shortDate(u.date) || u.id).join(", ")}). Rescore in MA History to bring {unread.length === 1 ? "it" : "them"} in.</Hint>}
      <Hint style={{ marginTop: 4 }}>“·” = that piece of work couldn't show the habit either way; it doesn't break a streak. Three rows (a change not a task, names what isn't working, equipment inferred) are only read on sessions scored from 12/26 on.</Hint>
    </Card>
  );
}
