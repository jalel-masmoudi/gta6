/**
 * Planet Control — UI wiring: turn loop, input, review stepping, HUD.
 */
import {
  ASSIGN_PER_TURN,
  SPREAD_COST,
  canAssign,
  createState,
  ownerAt,
  resolveTurn,
  tally,
  validTargets,
} from "./engine.js";
import { generateMap } from "./mapgen.js";
import { chooseActions } from "./bot.js";
import { Renderer } from "./render.js";

const canvas = document.getElementById("board");
const tooltip = document.getElementById("tooltip");
const renderer = new Renderer(canvas);

const els = {
  scoreYou: document.getElementById("scoreYou"),
  scoreRival: document.getElementById("scoreRival"),
  turnLabel: document.getElementById("turnLabel"),
  assignLabel: document.getElementById("assignLabel"),
  pips: document.getElementById("pips"),
  spreadLabel: document.getElementById("spreadLabel"),
  btnSpread: document.getElementById("btnSpread"),
  btnEnd: document.getElementById("btnEnd"),
  btnUndo: document.getElementById("btnUndo"),
  btnHd: document.getElementById("btnHd"),
  btnDebug: document.getElementById("btnDebug"),
  btnWatch: document.getElementById("btnWatch"),
  btnNew: document.getElementById("btnNew"),
  log: document.getElementById("log"),
  status: document.getElementById("status"),
  overlay: document.getElementById("overlay"),
  resultTitle: document.getElementById("resultTitle"),
  resultEyebrow: document.getElementById("resultEyebrow"),
  resultScore: document.getElementById("resultScore"),
  resultText: document.getElementById("resultText"),
  btnAgain: document.getElementById("btnAgain"),
};

for (let k = 0; k < ASSIGN_PER_TURN; k++) {
  const pip = document.createElement("span");
  pip.className = "pip";
  els.pips.appendChild(pip);
}

let map = null;
let state = null;
let history = [];
let reviewIndex = null;
let pending = new Map();
let spreadFrom = null;
let spreadMode = false;
let mode = "play"; // "play" | "watch"
let thinking = false;
let timer = null;
let statusTimer = null;
let seed = 0;

/* ------------------------------------------------------------------ game flow */

function newGame(nextSeed = Math.floor(Math.random() * 1e9)) {
  clearTimeout(timer);
  clearTimeout(statusTimer);
  seed = nextSeed;
  map = generateMap(seed);
  state = createState({ adj: map.adj, start0: map.start0, start1: map.start1 });
  history = [state];
  reviewIndex = null;
  pending = new Map();
  spreadFrom = null;
  spreadMode = false;
  thinking = false;
  mode = "play";
  els.overlay.hidden = true;
  renderer.setMap(map);
  renderer.pulses.clear();
  renderer.hover = -1;
  tooltip.hidden = true;
  sync();
}

function awaitingInput() {
  return mode === "play" && !state.over && !thinking && reviewIndex === null;
}

function totalPending() {
  let n = 0;
  for (const v of pending.values()) n += v;
  return n;
}

function assign(planet) {
  if (!awaitingInput()) return;
  if (!canAssign(state, 0, planet)) {
    nudge(`#${planet} is out of reach or out of tolerance`);
    return;
  }
  if (totalPending() >= ASSIGN_PER_TURN) {
    nudge("All 5 units are placed — end your turn");
    return;
  }
  pending.set(planet, (pending.get(planet) || 0) + 1);
  sync();
}

function removePending(planet) {
  if (!awaitingInput()) return;
  const count = pending.get(planet) || 0;
  if (!count) return;
  if (count === 1) pending.delete(planet);
  else pending.set(planet, count - 1);
  sync();
}

function selectSpread(planet) {
  if (!awaitingInput()) return;
  if (state.units[0][planet] < SPREAD_COST) {
    nudge("You need 5 units there to spread");
    return;
  }
  spreadFrom = planet;
  spreadMode = false;
  sync();
}

function clearPending() {
  if (!awaitingInput()) return;
  pending = new Map();
  spreadFrom = null;
  spreadMode = false;
  sync();
}

function endTurn() {
  if (!awaitingInput()) return;
  const valid = validTargets(state, 0).length;
  const total = totalPending();
  if (valid > 0 && total < ASSIGN_PER_TURN) {
    nudge(`Place ${ASSIGN_PER_TURN - total} more unit${ASSIGN_PER_TURN - total === 1 ? "" : "s"}`);
    return;
  }
  const assigns = [];
  for (const [planet, count] of pending) for (let k = 0; k < count; k++) assigns.push(planet);
  while (assigns.length < ASSIGN_PER_TURN) assigns.push(-1);
  resolveRound({ assigns, spread: spreadFrom });
}

function resolveRound(humanAction) {
  const a0 = humanAction ?? chooseActions(state, 0);
  const a1 = chooseActions(state, 1);
  const prev = state;
  const next = resolveTurn(prev, [a0, a1]);

  for (let i = 0; i < next.n; i++) {
    const before = ownerAt(prev, i);
    const after = ownerAt(next, i);
    if (after !== null && after !== before) {
      renderer.pulse(i, after === 0 ? "rgba(62,224,255,0.95)" : "rgba(255,77,125,0.95)");
    }
  }

  state = next;
  history.push(next);
  reviewIndex = null;
  pending = new Map();
  spreadFrom = null;
  spreadMode = false;
  thinking = false;
  sync();

  if (state.over) {
    finish();
    return;
  }
  schedule();
}

function schedule() {
  clearTimeout(timer);
  thinking = true;
  sync();
  if (mode === "watch") {
    timer = setTimeout(() => {
      thinking = false;
      resolveRound(null);
    }, 900);
  } else {
    timer = setTimeout(() => {
      thinking = false;
      sync();
    }, 460);
  }
}

function finish() {
  const t = tally(state);
  const win = state.winner === 0;
  els.resultTitle.textContent = state.winner === null ? "Draw" : win ? "Victory" : "Defeat";
  els.resultTitle.className = state.winner === null ? "" : win ? "you" : "rival";
  els.resultEyebrow.textContent =
    state.reason === "domination"
      ? "Every planet controlled"
      : state.reason === "elimination"
        ? "Elimination"
        : `${state.turn} turns played`;
  els.resultScore.innerHTML = `<span class="you">${t.c0}</span> · <span class="rival">${t.c1}</span>`;
  els.resultText.textContent =
    state.winner === null
      ? "Both sides hold the same number of planets."
      : win
        ? "You hold more planets than the rival at the end of the game."
        : "The rival holds more planets than you at the end of the game.";
  els.overlay.hidden = false;
}

/* ------------------------------------------------------------------ rendering */

function sync() {
  const shown = reviewIndex === null ? state : history[reviewIndex];
  const t = tally(shown);
  els.scoreYou.textContent = t.c0;
  els.scoreRival.textContent = t.c1;
  const shownTurn = shown.over ? shown.turn : shown.turn + 1;
  els.turnLabel.textContent = `${shownTurn} / ${state.n}`;

  const input = awaitingInput();
  const pend = reviewIndex === null ? pending : new Map();
  renderer.setView({
    state: shown,
    pending: pend,
    spreadFrom: reviewIndex === null ? spreadFrom : null,
    valid: input ? validTargets(shown, 0) : [],
    awaiting: input,
    review: reviewIndex !== null,
  });

  const total = [...pend.values()].reduce((a, b) => a + b, 0);
  els.assignLabel.textContent = `Assign ${total} / ${ASSIGN_PER_TURN}`;
  [...els.pips.children].forEach((pip, i) => pip.classList.toggle("on", i < total));

  els.btnSpread.setAttribute("aria-pressed", String(spreadMode || spreadFrom !== null));
  els.spreadLabel.textContent = spreadFrom === null ? "none" : `#${spreadFrom}`;
  els.btnSpread.disabled = !input;
  els.btnUndo.disabled = !input || (total === 0 && spreadFrom === null);
  els.btnEnd.disabled = !input || (total < ASSIGN_PER_TURN && validTargets(shown, 0).length > 0);

  els.btnWatch.setAttribute("aria-pressed", String(mode === "watch"));
  els.btnWatch.textContent = mode === "watch" ? "Take control" : "Watch AI";

  renderLog(shown);
  setStatus(shown);
}

function renderLog(shown) {
  if (shown.turn === 0) {
    els.log.innerHTML = '<li class="empty">No turns played yet.</li>';
    return;
  }
  const log = (shown.last && shown.last.log) || [];
  const items = [];
  for (const p of [0, 1]) {
    const tag = p === 0 ? "You" : "Rival";
    const cls = p === 0 ? "you" : "rival";
    const assigns = new Map();
    for (const e of log) {
      if (e.kind === "assign" && e.player === p) assigns.set(e.planet, (assigns.get(e.planet) || 0) + 1);
    }
    if (assigns.size) {
      const parts = [...assigns.entries()].map(([i, n]) => `#${i}${n > 1 ? `×${n}` : ""}`);
      items.push(`<li class="${cls}"><span class="tag">${tag}</span> → ${parts.join(" · ")}</li>`);
    }
    const sp = log.find((e) => e.kind === "spread" && e.player === p);
    if (sp) items.push(`<li class="${cls}"><span class="tag">${tag}</span> spread from #${sp.planet}</li>`);
  }
  const attrition = log.filter((e) => e.kind === "attrition");
  if (attrition.length) {
    items.push(`<li class="sys">Attrition drained ${attrition.map((e) => `#${e.planet}`).join(" · ")}</li>`);
  }
  if (!items.length) items.push('<li class="empty">Nothing happened.</li>');
  els.log.innerHTML = items.join("");
}

function setStatus(shown) {
  if (!els.status) return;
  let text;
  if (shown.over) {
    text = state.winner === null ? "Draw." : state.winner === 0 ? "You win." : "Rival wins.";
  } else if (reviewIndex !== null) {
    text = `Reviewing turn ${shown.turn} of ${state.n} — → to resume`;
  } else if (mode === "watch") {
    text = thinking ? "Resolving…" : "AI vs AI";
  } else if (thinking) {
    text = "Resolving turn…";
  } else {
    text = `Your turn — ${totalPending()}/${ASSIGN_PER_TURN} units placed`;
  }
  els.status.textContent = text;
}

function nudge(message) {
  if (!els.status) return;
  els.status.textContent = message;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => sync(), 1800);
}

/* ------------------------------------------------------------------ review */

function review(delta) {
  if (history.length < 2) return;
  const last = history.length - 1;
  const cur = reviewIndex === null ? last : reviewIndex;
  let next = cur + delta;
  if (next >= last) {
    reviewIndex = null;
  } else {
    reviewIndex = Math.max(0, next);
  }
  pending = new Map();
  spreadFrom = null;
  spreadMode = false;
  sync();
}

/* ------------------------------------------------------------------ input */

canvas.addEventListener("pointerdown", (e) => {
  const planet = renderer.hitTest(e.clientX, e.clientY);
  if (planet < 0) return;
  if (e.button === 2 || e.shiftKey) {
    removePending(planet);
    return;
  }
  if (!awaitingInput()) return;
  if (spreadMode) selectSpread(planet);
  else assign(planet);
});

canvas.addEventListener("contextmenu", (e) => e.preventDefault());

canvas.addEventListener("pointermove", (e) => {
  const planet = renderer.hitTest(e.clientX, e.clientY);
  renderer.hover = planet;
  if (planet < 0) {
    tooltip.hidden = true;
    return;
  }
  const shown = reviewIndex === null ? state : history[reviewIndex];
  const owner = ownerAt(shown, planet);
  const can = canAssign(shown, 0, planet);
  const ownerText = owner === null ? "Neutral" : owner === 0 ? "Your star" : "Rival star";
  tooltip.innerHTML =
    `<div class="tt-title">Planet #${planet}</div>` +
    `<div class="you">You · ${shown.units[0][planet]} units · tolerance ${shown.tol[0][planet]}</div>` +
    `<div class="rival">Rival · ${shown.units[1][planet]} units · tolerance ${shown.tol[1][planet]}</div>` +
    `<div class="foot">${ownerText}${awaitingInput() ? (can ? " · can assign" : " · out of reach") : ""}</div>`;
  const rect = canvas.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  tooltip.hidden = false;
  tooltip.style.left = `${x}px`;
  tooltip.style.top = `${y}px`;
  tooltip.style.transform = x > rect.width - 210 ? "translate(-100%, 0) translate(-12px, 12px)" : "translate(12px, 12px)";
});

canvas.addEventListener("pointerleave", () => {
  renderer.hover = -1;
  tooltip.hidden = true;
});

els.btnEnd.addEventListener("click", endTurn);
els.btnUndo.addEventListener("click", clearPending);
els.btnSpread.addEventListener("click", () => {
  if (!awaitingInput()) return;
  spreadMode = !spreadMode;
  if (!spreadMode && spreadFrom === null) {
    /* nothing selected yet */
  }
  sync();
  if (spreadMode) nudge("Pick a planet holding 5 of your units");
});
els.btnNew.addEventListener("click", () => newGame());
els.btnAgain.addEventListener("click", () => newGame());
els.btnHd.addEventListener("click", () => {
  renderer.setOptions({ hd: !renderer.hd });
  els.btnHd.setAttribute("aria-pressed", String(renderer.hd));
});
els.btnDebug.addEventListener("click", () => {
  renderer.setOptions({ debug: !renderer.debug });
  els.btnDebug.setAttribute("aria-pressed", String(renderer.debug));
});
els.btnWatch.addEventListener("click", () => {
  clearTimeout(timer);
  thinking = false;
  mode = mode === "watch" ? "play" : "watch";
  reviewIndex = null;
  pending = new Map();
  spreadFrom = null;
  spreadMode = false;
  if (mode === "watch") {
    sync();
    schedule();
  } else {
    sync();
  }
});

window.addEventListener("keydown", (e) => {
  if (e.key === "ArrowRight") {
    e.preventDefault();
    review(1);
  } else if (e.key === "ArrowLeft") {
    e.preventDefault();
    review(-1);
  } else if (e.key === " ") {
    e.preventDefault();
    endTurn();
  } else if (e.key === "r" || e.key === "R") {
    newGame();
  } else if (e.key === "d" || e.key === "D") {
    els.btnDebug.click();
  } else if (e.key === "h" || e.key === "H") {
    els.btnHd.click();
  }
});

/* ------------------------------------------------------------------ debug hook */

window.__planets = {
  snapshot() {
    const shown = reviewIndex === null ? state : history[reviewIndex];
    return {
      seed,
      n: state.n,
      turn: state.turn,
      over: state.over,
      winner: state.winner,
      reason: state.reason,
      counts: tally(state),
      reviewIndex,
      historyLength: history.length,
      pending: [...pending.entries()],
      spreadFrom,
      mode,
      awaiting: awaitingInput(),
      thinking,
      valid: awaitingInput() ? validTargets(state, 0) : [],
      units: [Array.from(state.units[0]), Array.from(state.units[1])],
      tol: [Array.from(state.tol[0]), Array.from(state.tol[1])],
      shownUnits: [Array.from(shown.units[0]), Array.from(shown.units[1])],
      shownTurn: shown.turn,
      start0: map.start0,
      start1: map.start1,
      edges: map.edges,
      points: map.points,
      options: { hd: renderer.hd, debug: renderer.debug },
    };
  },
  screenPos(i) {
    const p = renderer.pos[i];
    const rect = canvas.getBoundingClientRect();
    return { x: rect.left + p.x, y: rect.top + p.y };
  },
  assign,
  removePending,
  endTurn,
  newGame,
  review,
  setOptions(options) {
    renderer.setOptions(options);
    els.btnHd.setAttribute("aria-pressed", String(renderer.hd));
    els.btnDebug.setAttribute("aria-pressed", String(renderer.debug));
    sync();
  },
};

newGame();
