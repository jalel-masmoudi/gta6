/**
 * Planet Control — pure rules engine.
 *
 * Player 0 = "you" (cyan), player 1 = "rival" (rose).
 * State is a plain object with typed arrays so the AI can clone it cheaply.
 *
 * Turn order (see rules):
 *   1. both players assign their 5 units (tolerance -1 per planet assigned to, once per turn)
 *   2. unit spread (sacrifice 5 units on a planet -> +1 on each neighbour, tolerance untouched)
 *   3. attrition: a planet with more neighbours controlled by the opponent than by you loses 1 of your units
 */

export const TOLERANCE = 5;
export const ASSIGN_PER_TURN = 5;
export const SPREAD_COST = 5;
export const START_UNITS = 5;

export function createState({ adj, start0, start1 }) {
  const n = adj.length;
  const units = [new Int16Array(n), new Int16Array(n)];
  const tol = [new Int8Array(n), new Int8Array(n)];
  tol[0].fill(TOLERANCE);
  tol[1].fill(TOLERANCE);

  // Both players are considered to have already assigned 5 units to their starting planet,
  // which is why the starting planet's tolerance is only 4.
  units[0][start0] = START_UNITS;
  units[1][start1] = START_UNITS;
  tol[0][start0] = TOLERANCE - 1;
  tol[1][start1] = TOLERANCE - 1;

  return {
    n,
    adj,
    start0,
    start1,
    units,
    tol,
    turn: 0,
    over: false,
    winner: null, // 0 | 1 | null (draw)
    reason: "",
    last: null,
  };
}

export function cloneState(s) {
  return {
    n: s.n,
    adj: s.adj,
    start0: s.start0,
    start1: s.start1,
    units: [s.units[0].slice(), s.units[1].slice()],
    tol: [s.tol[0].slice(), s.tol[1].slice()],
    turn: s.turn,
    over: s.over,
    winner: s.winner,
    reason: s.reason,
    last: s.last,
  };
}

/** 0, 1 or null for the player with strictly more units on the planet. */
export function ownerAt(s, i) {
  const a = s.units[0][i];
  const b = s.units[1][i];
  if (a > b) return 0;
  if (b > a) return 1;
  return null;
}

export function controls(s, p, i) {
  return s.units[p][i] > s.units[1 - p][i];
}

/** A planet is a valid target when tolerance remains and it is reachable. */
export function canAssign(s, p, i) {
  if (s.tol[p][i] <= 0) return false;
  if (s.units[p][i] > 0) return true;
  for (const j of s.adj[i]) if (controls(s, p, j)) return true;
  return false;
}

export function validTargets(s, p) {
  const out = [];
  for (let i = 0; i < s.n; i++) if (canAssign(s, p, i)) out.push(i);
  return out;
}

export function tally(s) {
  let c0 = 0;
  let c1 = 0;
  let u0 = 0;
  let u1 = 0;
  for (let i = 0; i < s.n; i++) {
    u0 += s.units[0][i];
    u1 += s.units[1][i];
    const o = ownerAt(s, i);
    if (o === 0) c0 += 1;
    else if (o === 1) c1 += 1;
  }
  return { c0, c1, u0, u1 };
}

/**
 * Resolve one full turn. `actions[p] = { assigns: number[], spread: number | null }`.
 * Invalid / out of reach assignments are ignored, exactly like the rules state.
 */
export function resolveTurn(state, actions) {
  const s = cloneState(state);
  const log = [];
  const touched = [new Set(), new Set()];

  // --- 1. assignments (both players, computed from the same turn-start snapshot) ---
  for (let p = 0; p < 2; p++) {
    const list = actions[p] && actions[p].assigns ? actions[p].assigns : [];
    const valid = new Uint8Array(s.n);
    for (let i = 0; i < s.n; i++) valid[i] = canAssign(state, p, i) ? 1 : 0;

    let submitted = 0;
    for (const raw of list) {
      if (submitted >= ASSIGN_PER_TURN) break;
      submitted += 1;
      if (!Number.isInteger(raw) || raw < 0 || raw >= s.n) continue; // ignored
      if (!valid[raw]) continue; // out of reach -> ignored
      s.units[p][raw] += 1;
      touched[p].add(raw);
      log.push({ kind: "assign", player: p, planet: raw });
    }
  }

  // tolerance drops by 1 per planet you assigned to this turn (not per unit)
  for (let p = 0; p < 2; p++) {
    for (const i of touched[p]) if (s.tol[p][i] > 0) s.tol[p][i] -= 1;
  }

  // --- 2. unit spread (both players, simultaneously) ---
  for (let p = 0; p < 2; p++) {
    const from = actions[p] ? actions[p].spread : null;
    if (!Number.isInteger(from) || from < 0 || from >= s.n) continue;
    if (s.units[p][from] < SPREAD_COST) continue;
    s.units[p][from] -= SPREAD_COST;
    for (const j of s.adj[from]) s.units[p][j] += 1;
    log.push({ kind: "spread", player: p, planet: from });
  }

  // --- 3. attrition (simultaneous: counts are read from the same pre-attrition board) ---
  const losses = [];
  for (let i = 0; i < s.n; i++) {
    let c0 = 0;
    let c1 = 0;
    for (const j of s.adj[i]) {
      const w = ownerAt(s, j);
      if (w === 0) c0 += 1;
      else if (w === 1) c1 += 1;
    }
    if (c1 > c0 && s.units[0][i] > 0) losses.push([0, i]);
    if (c0 > c1 && s.units[1][i] > 0) losses.push([1, i]);
  }
  for (const [p, i] of losses) {
    s.units[p][i] -= 1;
    log.push({ kind: "attrition", player: p, planet: i });
  }

  // --- turn end / victory ---
  s.turn += 1;
  const t = tally(s);
  s.last = { log, counts: t };

  if (t.u0 === 0 || t.u1 === 0) {
    s.over = true;
    s.winner = t.u0 === 0 && t.u1 === 0 ? null : t.u0 === 0 ? 1 : 0;
    s.reason = "elimination";
  } else if (t.c0 === s.n) {
    s.over = true;
    s.winner = 0;
    s.reason = "domination";
  } else if (t.c1 === s.n) {
    s.over = true;
    s.winner = 1;
    s.reason = "domination";
  } else if (s.turn >= s.n) {
    s.over = true;
    s.winner = t.c0 > t.c1 ? 0 : t.c1 > t.c0 ? 1 : null;
    s.reason = "turns";
  }

  return s;
}

/** Compact description used by the AI to weigh a position. */
export function evaluate(s, me) {
  const opp = 1 - me;
  const t = tally(s);
  const mine = me === 0 ? t.c0 : t.c1;
  const theirs = me === 0 ? t.c1 : t.c0;
  const myUnits = me === 0 ? t.u0 : t.u1;
  const theirUnits = me === 0 ? t.u1 : t.u0;
  return (mine - theirs) * 100 + (myUnits - theirUnits) * 2;
}

export { ownerAt as owner };
export const other = (p) => 1 - p;
