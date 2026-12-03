/**
 * Rival AI: greedy planner with a one-turn lookahead, weighing captures,
 * attrition exposure, opening new fronts and building a planet up to a unit
 * spread. Cheap enough for the 50 ms per-turn budget (worst case ~12 ms on a
 * 30 planet map).
 */
import {
  ASSIGN_PER_TURN,
  SPREAD_COST,
  canAssign,
  cloneState,
  controls,
  ownerAt,
  resolveTurn,
} from "./engine.js";

// Above this many planets the lookahead is skipped to stay inside the budget.
const LOOKAHEAD_MAX_PLANETS = 45;

const W = {
  capture: 46,
  reinforce: 7,
  neutralise: 26,
  chip: 1.5,
  tol: 0.85,
  degree: 0.6,
  expand: 4.5,
  hopeless: -14,
  build: 1.3,
  attrition: 2.2,
};

function scorePlanet(s, me, i, spreadTarget) {
  const opp = 1 - me;
  const u = s.units[me][i];
  const o = s.units[opp][i];
  const deg = s.adj[i].length;
  let score = 0;

  if (u + 1 > o) {
    if (u > o) score += W.reinforce;
    else score += W.capture + deg * W.degree + (u === o ? 0 : 6);
  } else if (u + 1 === o) {
    score += W.neutralise;
  } else {
    score += W.chip;
  }

  let mineN = 0;
  let theirsN = 0;
  for (const j of s.adj[i]) {
    const w = ownerAt(s, j);
    if (w === me) mineN += 1;
    else if (w === opp) theirsN += 1;
  }
  if (theirsN > mineN) score -= W.attrition * (theirsN - mineN);

  // planets with no units of mine that unlock fresh fronts are worth seeding
  if (u === 0) {
    let fresh = 0;
    for (const j of s.adj[i]) {
      if (s.tol[me][j] <= 0 || s.units[me][j] > 0) continue;
      let touchesMine = false;
      for (const k of s.adj[j]) {
        if (controls(s, me, k)) {
          touchesMine = true;
          break;
        }
      }
      if (!touchesMine) fresh += 1;
    }
    score += fresh * W.expand;
  }

  score += s.tol[me][i] * W.tol + deg * W.degree;
  if (o >= u + 4) score += W.hopeless;
  if (u >= 1 && u < SPREAD_COST && deg >= 5) score += (SPREAD_COST - u) * W.build + deg * 0.5;
  if (spreadTarget === i) score += 8;
  return score;
}

function chooseSpread(s, me, budget) {
  const opp = 1 - me;
  let best = null;
  let bestVal = 12;

  for (let i = 0; i < s.n; i++) {
    const u = s.units[me][i];
    const need = Math.max(0, SPREAD_COST - u);
    if (need > budget) continue;
    if (need > 0 && !canAssign(s, me, i)) continue;

    const deg = s.adj[i].length;
    const after = u + need - SPREAD_COST;
    const keep = after > s.units[opp][i];

    let val = deg * 1.1;
    for (const j of s.adj[i]) {
      const a = s.units[me][j];
      const b = s.units[opp][j];
      if (a + 1 > b) val += a > b ? 3 : 9;
      else if (a + 1 === b) val += 5;
      else val += 0.5;
    }
    if (!keep) val -= 30;
    val -= need * 2.2;

    if (val > bestVal) {
      bestVal = val;
      best = { planet: i, need };
    }
  }
  return best;
}

/** Greedy 5 picks against the static heuristic. */
function greedyPicks(s, me, spreadTarget) {
  const sim = cloneState(s);
  const picks = [];
  while (picks.length < ASSIGN_PER_TURN) {
    let best = -1;
    let bestScore = -Infinity;
    for (let i = 0; i < sim.n; i++) {
      if (!canAssign(sim, me, i)) continue;
      const jitter = ((i * 7919) % 11) * 0.02;
      const sc = scorePlanet(sim, me, i, spreadTarget) + jitter;
      if (sc > bestScore) {
        bestScore = sc;
        best = i;
      }
    }
    if (best < 0) {
      picks.push(-1);
      continue;
    }
    sim.units[me][best] += 1;
    picks.push(best);
  }
  return picks;
}

function boardValue(s, me) {
  let v = 0;
  for (let i = 0; i < s.n; i++) {
    const u = s.units[me][i];
    const o = s.units[1 - me][i];
    const weight = 1 + s.adj[i].length * 0.12;
    if (u > o) v += weight;
    else if (o > u) v -= weight;
    v += (u - o) * 0.04;
  }
  return v;
}

/** Each pick is scored by playing the whole turn out against a greedy reply. */
function lookaheadPicks(s, me, spread) {
  const opp = 1 - me;
  const sim = cloneState(s);
  const picks = [];

  while (picks.length < ASSIGN_PER_TURN) {
    let best = -1;
    let bestVal = -Infinity;
    for (let i = 0; i < sim.n; i++) {
      if (!canAssign(sim, me, i)) continue;

      const trial = cloneState(sim);
      trial.units[me][i] += 1;
      const mine = picks.concat([i]);
      while (mine.length < ASSIGN_PER_TURN) mine.push(i);

      const oppSpread = chooseSpread(trial, opp, ASSIGN_PER_TURN);
      const oppPlan = {
        assigns: greedyPicks(trial, opp, oppSpread ? oppSpread.planet : -1),
        spread: oppSpread ? oppSpread.planet : null,
      };
      const next = resolveTurn(trial, [
        { assigns: mine, spread },
        oppPlan,
      ]);
      const val = boardValue(next, me) * 10 + scorePlanet(sim, me, i, spread === null ? -1 : spread) * 0.1;

      if (val > bestVal) {
        bestVal = val;
        best = i;
      }
    }
    if (best < 0) {
      picks.push(-1);
      continue;
    }
    sim.units[me][best] += 1;
    picks.push(best);
  }
  return picks;
}

export function chooseActions(state, me) {
  const spreadPlan = chooseSpread(state, me, ASSIGN_PER_TURN);
  const spread = spreadPlan ? spreadPlan.planet : null;

  if (!spreadPlan || state.n > LOOKAHEAD_MAX_PLANETS) {
    return { assigns: greedyPicks(state, me, spread === null ? -1 : spread), spread };
  }

  // Reserve the units needed to reach a spread, then plan the rest.
  const sim = cloneState(state);
  const picks = [];
  if (spreadPlan.need > 0) {
    for (let k = 0; k < spreadPlan.need; k++) {
      picks.push(spreadPlan.planet);
      sim.units[me][spreadPlan.planet] += 1;
    }
  }
  picks.push(...lookaheadPicks(sim, me, spread));

  while (picks.length < ASSIGN_PER_TURN) picks.push(-1);
  return { assigns: picks.slice(0, ASSIGN_PER_TURN), spread };
}
