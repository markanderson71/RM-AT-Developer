// Peer brief v2 — ideal · terrain · body attempt (Mark, 10/18: "it's more about what they are trying to achieve, which is
// based on the IDP; then terrain plays a major factor; then they need to try and do something with their body to achieve
// it. The IDP is the ideal and there's only a certain number of outcomes the skier is trying to do.")
//
// Three tables, all data, all reviewed by Mark on 10/18 ("fairly realistic"). Correct a row here, not in a prompt.
//   OUTCOMES   — the bounded set a candidate is going for, each detected from the IDP task's tactics / ski-performance lines.
//   PROFILES   — terrain profiles: characteristics, what the terrain demands, what a real skier is going for there, never.
//   ATTEMPTS   — (outcome × profile) → what the candidate says they were trying to DO with their body. The thing Mark
//                verifies against the video: intent vs. what the body actually did.

export const OUTCOMES = {
  shape_speed: { text: "control my speed through the shape of the turn", peer: "controlling speed with turn shape, not by skidding", match: /control(s|ling)? speed|speed (control|through|with) (turn )?shape|speed (is )?managed through (round )?turn shape|turn shape (controls|supporting a consistent) speed|speed does not get out of control|controlled speed/i },
  rhythm_size: { text: "keep a consistent rhythm and turn size", peer: "same rhythm, same size, turn after turn", match: /consistent (rhythm|size|speed and size|rhythm and size|turns)|rhythm of short turns|turns of consistent|same time and rate|similar for all turns|round, consistent/i },
  corridor: { text: "hold the corridor", peer: "staying in my lane and keeping the turns inside the corridor", match: /corridor|lane|cat track|snowcat tracks wide|distance across the fall line/i },
  line: { text: "pick a line and hold it", peer: "choosing a line over, against and around the bumps and sticking to it", match: /(?<!fall )\bline\b|over, against, and around|line choice/i },
  contact: { text: "keep the skis on the snow", peer: "keeping the skis in contact with the snow the whole way", match: /contact with (the )?snow|skis maintain contact/i },
  flow: { text: "keep my momentum and let the turns flow one into the next", peer: "keeping the skis moving and the turns flowing", match: /flow (smoothly|with speed)|linked turns that flow|flows? smoothly|rhythm, flow|continuity/i },
  round: { text: "make complete, round turns", peer: "round, finished turns", match: /round,? (linked|carved|brushed|consistent|connected)|round(ed)? (turns|arcs)|round turn shape|completed turns|complete(d)? turn/i },
};
export const OUTCOME_ORDER = ["shape_speed", "rhythm_size", "corridor", "line", "contact", "flow", "round"];

export const PROFILES = {
  mild_groomed: { label: "mild groomed (green / easy blue)", characteristics: "low pitch, predictable surface, speed builds slowly", demands: "patience; let the ski work", emphasis: "keep momentum, round shape, flow", never: ["slow down for its own sake", "make survival moves"] },
  steep_groomed: { label: "steep groomed (black)", characteristics: "the pitch builds speed fast and the fall line pulls", demands: "early edge, turn completion, commitment down the hill", emphasis: "control through shape, stay in the corridor", never: ["carry more speed", "carve for its own sake"] },
  firm: { label: "firm / icy", characteristics: "little grip; the ski skids if it is tipped late or pushed", demands: "tip early and progressively, quiet upper body", emphasis: "grip through the top of the turn, a smooth edge", never: ["set the edge hard and quick", "carry more speed"] },
  soft: { label: "soft / powder", characteristics: "the ski floats, responds slowly, the snow is three-dimensional", demands: "even weight on both skis, rhythm, patience, keep moving", emphasis: "rhythm and flow, skis working together, stay afloat", never: ["carve", "set a hard edge", "go fast"] },
  variable: { label: "crud / variable", characteristics: "inconsistent resistance — the snow grabs and releases", demands: "a strong stable stance, active legs, keep the skis turning", emphasis: "contact, round turns, a consistent rhythm through the changes", never: ["carve", "do fine edge work"] },
  small_bumps: { label: "small / short bumps", characteristics: "the spacing fixes the rhythm; there is little time", demands: "quick leg turning, absorb and extend, a line near the fall line", emphasis: "rhythm and line, speed control with shape", never: ["carve", "make big turns", "carry more speed"] },
  large_bumps: { label: "large bumps", characteristics: "big shape changes — trough against face — with long gaps between", demands: "absorption range, line choice, pole timing", emphasis: "dealing with the bump: absorb, stay centered, hold the line", never: ["go fast", "carve"] },
  ungroomed_steep: { label: "ungroomed steep / trees", characteristics: "pitch plus obstacles plus variable snow", demands: "line, speed control, contact", emphasis: "control, line, stay in balance", never: ["go fast", "make flow the goal"] },
};

/** Which profile this run is. Conditions Mark typed win over the task's terrain line; the task line sets the default. */
export function profileFor({ task, conditions, activity } = {}) {
  const cond = String(conditions || "").toLowerCase();
  const terrain = `${task?.name || activity || ""} ${(task?.terrain || []).join(" ")}`.toLowerCase();
  const bumps = /bump|mogul/.test(`${terrain} ${cond}`);
  // bump size: what Mark typed decides ("tight blue bumps" / "large bumps"); the task line only when he typed nothing about size
  const large = bumps && (/small|tight|short|little/.test(cond) ? false : /large|big|huge|deep troughs/.test(cond) ? true : /large|big|moderately formed|black/.test(terrain));
  const steep = /\bsteep\b(?!er)|advanced|(?<!gentle |easy )\bblack\b|double black/i.test(`${terrain} ${cond}`);   // "steeper green", "gentle black" are not steep
  const crudTyped = /crud|chop|cut ?up|tracked[- ]?out|tracked/.test(cond);          // what Mark typed: crud beats "heavy"/"soft" in the same phrase
  const soft = !crudTyped && /powder|\bpow\b|fresh|deep|soft|heavy|slush|wind ?buff/.test(cond);
  const crud = crudTyped || /variable|irregular|ungroomed/.test(`${cond} ${terrain}`);
  const trees = /trees|glade|off[- ]?piste/.test(`${cond} ${terrain}`);
  const firm = /firm|icy|\bice\b|hard ?pack|scraped|boilerplate/.test(cond);
  if (bumps) return large ? "large_bumps" : "small_bumps";
  if (soft) return "soft";
  if (trees || (crud && steep)) return "ungroomed_steep";
  if (crud) return "variable";
  if (firm) return "firm";
  if (steep) return "steep_groomed";
  return "mild_groomed";
}

/** The outcomes the IDP task itself asks for, in OUTCOME_ORDER. Never empty: a task that names none is "round" on groomed,
 *  "line" in bumps, "contact" in soft or variable snow. */
export function outcomesFor(task, profile) {
  const text = [...(task?.terrain || []), ...(task?.ski || [])].join(" \n ");
  const found = OUTCOME_ORDER.filter((k) => OUTCOMES[k].match.test(text));
  if (found.length) return found;
  return [/bumps/.test(profile) ? "line" : profile === "soft" || profile === "variable" ? "contact" : "round"];
}

/** What the candidate was trying to do with their body to get that outcome on that terrain — in a skier's words. */
export const ATTEMPTS = {
  shape_speed: {
    mild_groomed: ["finish each turn a little more before I start the next", "stay patient at the top and let the shape slow me instead of pushing the tails", "keep the turns round by tipping and turning together"],
    steep_groomed: ["get the skis turning across the hill earlier with my legs", "finish the turn more before I let it go", "keep moving down the hill with my upper body instead of leaning in"],
    firm: ["tip the skis earlier and more gradually so they grip at the top", "stay over the outside ski and keep my upper body quiet", "round the turn out instead of setting the edge hard at the bottom"],
    soft: ["keep my weight even on both skis and let the shape do the slowing", "stay patient and keep the skis moving", "turn my legs steadily instead of forcing the skis around"],
    variable: ["keep the skis turning through the heavy snow so the shape controls the speed", "stay forward and strong so the snow doesn't throw me back", "round the turns out rather than checking"],
    small_bumps: ["turn my legs quicker so the skis come across the hill on every bump", "finish the turn on the backside of the bump", "stay close to the fall line and let shape do the slowing"],
    large_bumps: ["turn the skis across the hill on the backside of the bump to shed speed", "absorb the face so I'm not launched and don't pick up speed", "finish on the bump before the trough"],
    ungroomed_steep: ["get the skis across the hill early every turn", "finish the turn before the next obstacle", "keep my upper body facing down the hill so I can turn the legs"],
  },
  rhythm_size: {
    mild_groomed: ["keep the pole plant steady for the rhythm", "turn the legs at the same rate every turn", "start each turn at the same point"],
    steep_groomed: ["keep the pole plant steady and the legs turning at the same rate", "stay committed down the hill so each turn starts on time", "finish each turn the same amount"],
    firm: ["keep the edge change smooth and at the same point each turn", "tip at the same rate so the skis grip the same every turn", "quiet upper body so the rhythm comes from the legs"],
    soft: ["keep a steady rhythm so the skis keep coming up through the snow", "turn both legs together at the same rate", "stay patient between turns instead of rushing"],
    variable: ["keep the rhythm going through the changes in snow", "turn the legs at the same rate whatever the snow does", "stay centered so the snow doesn't change my timing"],
    small_bumps: ["turn my legs quicker under a quiet body", "keep the pole plant steady for rhythm", "stay close to the fall line"],
    large_bumps: ["match the rhythm to the bumps instead of fighting them", "plant the pole on the bump to time each turn", "keep the same line so the size stays the same"],
    ungroomed_steep: ["keep the legs turning at a steady rate between the obstacles", "pole plant for timing every turn", "pick turns of the same size where the snow lets me"],
  },
  corridor: {
    mild_groomed: ["keep the turns the same size so I stay in the lane", "turn the legs under a quiet upper body", "start the turn before I drift out of the corridor"],
    steep_groomed: ["get the skis turning early so I don't drift across the hill", "keep the upper body facing down the corridor", "finish the turn without traversing"],
    firm: ["tip early so the skis grip before they run out of the lane", "keep the upper body quiet and the legs turning", "stay over the outside ski so it holds"],
    soft: ["keep the skis turning so I don't straight-line the lane", "stay centered and let both skis work", "keep the rhythm so the turns stay the same width"],
    variable: ["keep turning the legs so the snow doesn't push me out of the lane", "stay strong and centered through the changes", "keep the turns the same size"],
    small_bumps: ["stay in the fall line and turn the legs quickly", "keep the upper body facing down the corridor", "pick the line that keeps me in the lane"],
    large_bumps: ["choose a line that keeps me in the lane and stick to it", "absorb instead of getting pushed sideways", "keep the upper body facing down the hill"],
    ungroomed_steep: ["keep the skis turning and the upper body down the hill", "pick a line that stays in the lane", "finish each turn where I meant to"],
  },
  line: {
    mild_groomed: ["pick where each turn starts and stick to it", "look ahead a turn or two", "keep the turns the same shape so the line holds"],
    steep_groomed: ["look ahead and start the turn where I planned", "commit down the hill at the top of the turn", "keep the turns round so the line stays steady"],
    firm: ["pick the softer snow and tip early", "look ahead and keep the upper body quiet", "start each turn where I planned instead of where the ski took me"],
    soft: ["look ahead and keep the skis moving along the line", "keep both skis working so I don't sink off the line", "keep the rhythm steady so the line holds"],
    variable: ["pick the line through the better snow and hold it", "stay forward and keep turning the legs", "look ahead a turn or two"],
    small_bumps: ["look ahead and pick the next bump before I get there", "stay close to the fall line", "turn the legs quickly on the backside of each bump"],
    large_bumps: ["flex and extend my legs to stay centered over the bump", "plant the pole on the bump to time it", "turn the legs on the backside so the skis come around"],
    ungroomed_steep: ["look ahead and pick the line around the obstacles", "keep the skis turning so I can hold the line", "stay balanced over the skis through the changes"],
  },
  contact: {
    mild_groomed: ["keep the skis on the snow by tipping and turning smoothly", "stay centered over the skis", "move with the skis instead of hopping them around"],
    steep_groomed: ["keep the skis on the snow by turning the legs instead of setting the edge", "stay centered so I don't get thrown back", "roll the edges rather than pivoting in the air"],
    firm: ["keep the skis on the snow by tipping progressively", "stay over the outside ski", "no hard edge set — keep the pressure smooth"],
    soft: ["keep both skis working together in the snow", "stay centered and let the skis come up on their own", "keep moving so the skis stay in contact"],
    variable: ["stay forward and keep weight on both skis", "keep the legs turning through the heavy stuff", "soften the knees and let the skis follow the snow"],
    small_bumps: ["absorb the bump with my legs so the skis stay down", "extend into the trough", "keep the skis turning on the snow instead of in the air"],
    large_bumps: ["flex to absorb the face and extend into the trough", "stay centered so the skis stay on the snow", "keep the legs soft over the top of the bump"],
    ungroomed_steep: ["keep the skis on the snow by turning the legs", "stay centered through the changes in snow", "absorb the bumps and the holes with my legs"],
  },
  flow: {
    mild_groomed: ["tip the skis earlier from my feet so they start the turn on their own", "stay patient at the top and let the ski bend", "move with the skis instead of pushing them"],
    steep_groomed: ["keep moving down the hill from one turn into the next", "release the edge at the end of the turn instead of holding it", "stay centered so the skis keep running"],
    firm: ["keep the edge change smooth so the skis keep running", "tip early rather than pushing", "stay centered over the skis"],
    soft: ["keep the skis moving and the rhythm steady", "stay patient and let the skis come around", "even weight on both skis so they float together"],
    variable: ["keep the skis moving through the changes", "stay forward and let the legs absorb", "keep the turns round so I don't get stopped"],
    small_bumps: ["keep the legs turning so the skis never stop", "absorb and extend so the bumps don't check me", "stay close to the fall line"],
    large_bumps: ["absorb the bump so it doesn't stop me", "keep the skis moving through the trough", "stay centered so I come off the bump balanced"],
    ungroomed_steep: ["keep the skis turning between the obstacles", "stay centered so the snow doesn't stop me", "look ahead so I'm not reacting"],
  },
  round: {
    mild_groomed: ["tip and turn the skis together from the top of the turn", "stay patient so the ski bends into a round arc", "finish each turn before starting the next"],
    steep_groomed: ["start the turn early so it's round instead of a Z", "finish the turn across the hill", "commit down the hill so the top of the turn is round"],
    firm: ["tip early so the top of the turn is round and the ski grips", "keep the pressure smooth through the whole arc", "stay over the outside ski"],
    soft: ["keep the skis turning steadily so the turns stay round", "even weight so both skis follow the arc", "stay patient at the top"],
    variable: ["keep the legs turning so the turns stay round through the changes", "stay forward and strong", "finish the turns rather than checking"],
    small_bumps: ["turn the skis through the whole turn, not just at the bottom", "turn the legs on the backside of the bump", "keep the skis on the snow so the turn stays round"],
    large_bumps: ["turn the legs around the bump so the turn stays round", "absorb so I'm not thrown onto the tails", "finish the turn on the bump"],
    ungroomed_steep: ["keep the legs turning so the turns stay round", "finish each turn across the hill", "stay centered through the changes"],
  },
};

export const attemptsFor = (outcome, profile) => ATTEMPTS[outcome]?.[profile] || ATTEMPTS.round.mild_groomed;
