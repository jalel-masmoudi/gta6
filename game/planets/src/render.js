/**
 * Canvas renderer for Planet Control.
 * HD toggles device-pixel-ratio 2 + glows; Debug shows ids, numbers and tolerances.
 */
import { SPREAD_COST, canAssign, ownerAt, TOLERANCE } from "./engine.js";

const YOU = "#3ee0ff";
const RIVAL = "#ff4d7d";
const YOU_DIM = "rgba(62,224,255,0.28)";
const RIVAL_DIM = "rgba(255,77,125,0.28)";
const NEUTRAL = "#2b3a5c";
const NEUTRAL_RIM = "#5a6f99";

const MONO = '600 11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

function starPath(ctx, x, y, outer, inner, spikes = 5, rot = -Math.PI / 2) {
  ctx.beginPath();
  for (let k = 0; k < spikes * 2; k++) {
    const rad = k % 2 === 0 ? outer : inner;
    const a = rot + (k * Math.PI) / spikes;
    const px = x + Math.cos(a) * rad;
    const py = y + Math.sin(a) * rad;
    if (k === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.hd = true;
    this.debug = false;
    this.map = null;
    this.view = null;
    this.pos = [];
    this.radius = [];
    this.stars = [];
    this.time = 0;
    this.hover = -1;
    this.pulses = new Map(); // planet -> { until, color }
    this.w = 0;
    this.h = 0;
    this.dpr = 1;

    const rand = (() => {
      let a = 1337;
      return () => {
        a = (a * 1664525 + 1013904223) >>> 0;
        return a / 4294967296;
      };
    })();
    for (let i = 0; i < 220; i++) {
      this.stars.push({ x: rand(), y: rand(), r: 0.4 + rand() * 1.2, p: rand() * Math.PI * 2, s: 0.6 + rand() });
    }

    this.resize();
    window.addEventListener("resize", () => this.resize());
    const loop = (t) => {
      this.time = t / 1000;
      this.draw();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  setMap(map) {
    this.map = map;
    this.layout();
  }

  setView(view) {
    this.view = view;
    this.layout();
  }

  setOptions({ hd, debug }) {
    if (hd !== undefined) this.hd = hd;
    if (debug !== undefined) this.debug = debug;
    this.resize();
  }

  pulse(planet, color) {
    this.pulses.set(planet, { until: performance.now() + 900, color });
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.w = Math.max(1, rect.width);
    this.h = Math.max(1, rect.height);
    this.dpr = this.hd ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.layout();
  }

  scale() {
    return Math.min(this.w, this.h) / 760;
  }

  layout() {
    if (!this.map) return;
    const pad = Math.max(30, Math.min(this.w, this.h) * 0.075);
    const innerW = Math.max(1, this.w - pad * 2);
    const innerH = Math.max(1, this.h - pad * 2);
    const s = this.scale();
    this.pos = [];
    this.radius = [];
    for (const p of this.map.points) {
      this.pos.push({ x: pad + p.x * innerW, y: pad + p.y * innerH });
    }
    for (let i = 0; i < this.map.points.length; i++) {
      const deg = this.map.adj[i].length;
      this.radius.push(Math.min(22, Math.max(7, (9 + deg * 1.15) * s)));
    }
  }

  hitTest(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < this.pos.length; i++) {
      const d = Math.hypot(this.pos[i].x - x, this.pos[i].y - y);
      const reach = this.radius[i] + 12;
      if (d < reach && d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  draw() {
    const ctx = this.ctx;
    const { w, h, dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const bg = ctx.createRadialGradient(w * 0.5, h * 0.42, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
    bg.addColorStop(0, "#101a31");
    bg.addColorStop(0.55, "#0a1020");
    bg.addColorStop(1, "#04060d");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // nebula wash
    if (this.hd) {
      const neb = ctx.createRadialGradient(w * 0.78, h * 0.2, 0, w * 0.78, h * 0.2, Math.max(w, h) * 0.55);
      neb.addColorStop(0, "rgba(120,80,220,0.10)");
      neb.addColorStop(1, "rgba(120,80,220,0)");
      ctx.fillStyle = neb;
      ctx.fillRect(0, 0, w, h);
      const neb2 = ctx.createRadialGradient(w * 0.15, h * 0.85, 0, w * 0.15, h * 0.85, Math.max(w, h) * 0.5);
      neb2.addColorStop(0, "rgba(30,180,190,0.09)");
      neb2.addColorStop(1, "rgba(30,180,190,0)");
      ctx.fillStyle = neb2;
      ctx.fillRect(0, 0, w, h);
    }

    for (const st of this.stars) {
      const a = 0.28 + 0.42 * (0.5 + 0.5 * Math.sin(this.time * st.s + st.p));
      ctx.fillStyle = `rgba(200,220,255,${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(st.x * w, st.y * h, st.r, 0, Math.PI * 2);
      ctx.fill();
    }

    const view = this.view;
    if (!view || !this.map) return;
    const { state } = view;

    // links
    ctx.lineWidth = 1;
    for (const [a, b] of this.map.edges) {
      const wa = ownerAt(state, a);
      const wb = ownerAt(state, b);
      if (wa !== null && wa === wb) {
        ctx.strokeStyle = wa === 0 ? "rgba(62,224,255,0.30)" : "rgba(255,77,125,0.30)";
        ctx.lineWidth = 1.6;
      } else {
        ctx.strokeStyle = "rgba(120,150,200,0.16)";
        ctx.lineWidth = 1;
      }
      ctx.beginPath();
      ctx.moveTo(this.pos[a].x, this.pos[a].y);
      ctx.lineTo(this.pos[b].x, this.pos[b].y);
      ctx.stroke();
    }

    // valid targets halo
    if (view.awaiting) {
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 3.2);
      for (const i of view.valid) {
        const p = this.pos[i];
        const r = this.radius[i] + 9 + pulse * 3;
        ctx.strokeStyle = `rgba(62,224,255,${0.18 + pulse * 0.22})`;
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 5]);
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // spread source link
    if (view.spreadFrom !== null && view.spreadFrom !== undefined && view.spreadFrom >= 0) {
      const from = this.pos[view.spreadFrom];
      ctx.strokeStyle = "rgba(255,214,102,0.65)";
      ctx.lineWidth = 1.6;
      for (const j of state.adj[view.spreadFrom]) {
        const to = this.pos[j];
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(to.x, to.y);
        ctx.stroke();
      }
    }

    // planets
    for (let i = 0; i < this.pos.length; i++) {
      this.drawPlanet(ctx, i, view);
    }

    // pulses
    const now = performance.now();
    for (const [planet, p] of this.pulses) {
      if (now > p.until) {
        this.pulses.delete(planet);
        continue;
      }
      const k = 1 - (p.until - now) / 900;
      const pos = this.pos[planet];
      if (!pos) continue;
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = 0.7 * (1 - k);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, this.radius[planet] + 6 + k * 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    if (this.hover >= 0 && this.pos[this.hover]) {
      const p = this.pos[this.hover];
      ctx.strokeStyle = "rgba(255,255,255,0.6)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, this.radius[this.hover] + 7, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  drawPlanet(ctx, i, view) {
    const { state, pending, spreadFrom } = view;
    const { x, y } = this.pos[i];
    const r = this.radius[i];
    const owner = ownerAt(state, i);
    const color = owner === 0 ? YOU : owner === 1 ? RIVAL : null;

    ctx.save();
    if (owner !== null) {
      if (this.hd) {
        ctx.shadowColor = owner === 0 ? "rgba(62,224,255,0.75)" : "rgba(255,77,125,0.75)";
        ctx.shadowBlur = 16;
      }
      starPath(ctx, x, y, r * 1.28, r * 0.52);
      const grad = ctx.createRadialGradient(x, y, r * 0.1, x, y, r * 1.3);
      grad.addColorStop(0, owner === 0 ? "#d9fbff" : "#ffd9e4");
      grad.addColorStop(0.45, color);
      grad.addColorStop(1, owner === 0 ? "#0b6f86" : "#8c1338");
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = owner === 0 ? "rgba(180,245,255,0.85)" : "rgba(255,190,210,0.85)";
      ctx.lineWidth = 1.1;
      ctx.stroke();
    } else {
      const grad = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
      grad.addColorStop(0, "#3d4f77");
      grad.addColorStop(0.6, NEUTRAL);
      grad.addColorStop(1, "#141d33");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = NEUTRAL_RIM;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();

    // orbiting units
    const mine = state.units[0][i];
    const theirs = state.units[1][i];
    const s = this.scale();
    const orbit = r + 8 * s;
    const total = mine + theirs;
    const dot = Math.max(1.7, 2.4 * s);

    if (total <= 16) {
      let idx = 0;
      const drawDots = (count, col, offset) => {
        for (let k = 0; k < count; k++) {
          const a = offset + (idx / Math.max(1, total)) * Math.PI * 2 + this.time * 0.18;
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(x + Math.cos(a) * orbit, y + Math.sin(a) * orbit, dot, 0, Math.PI * 2);
          ctx.fill();
          idx += 1;
        }
      };
      drawDots(mine, YOU, 0);
      drawDots(theirs, RIVAL, Math.PI * 0.5);
    } else {
      ctx.font = MONO;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = YOU;
      ctx.fillText(`${mine}`, x - r * 0.42, y - r * 1.55);
      ctx.fillStyle = RIVAL;
      ctx.fillText(`${theirs}`, x + r * 0.42, y - r * 1.55);
    }

    // tolerance bars, left = you, right = rival
    this.drawTolerance(ctx, x - r - 8 * s, y, state.tol[0][i], YOU, -1, s);
    this.drawTolerance(ctx, x + r + 8 * s, y, state.tol[1][i], RIVAL, 1, s);

    // pending assignment badge
    const pend = pending ? pending.get(i) : 0;
    if (pend) {
      const bx = x;
      const by = y + r + 13 * s;
      ctx.fillStyle = YOU;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(bx - 12, by - 8, 24, 16, 8) : ctx.rect(bx - 12, by - 8, 24, 16);
      ctx.fill();
      ctx.fillStyle = "#04121a";
      ctx.font = '700 11px ui-monospace, Menlo, monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`+${pend}`, bx, by + 0.5);
    }

    if (spreadFrom === i) {
      ctx.strokeStyle = "rgba(255,214,102,0.95)";
      ctx.lineWidth = 2;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(x, y, r + 13 * s, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (this.debug) {
      ctx.font = MONO;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(220,232,255,0.92)";
      ctx.fillText(`#${i}`, x, y - r - 14 * s);
      ctx.fillStyle = "rgba(180,205,240,0.8)";
      ctx.font = '600 10px ui-monospace, Menlo, monospace';
      ctx.fillText(`${mine}:${theirs}`, x, y + 0.5);
    }
  }

  drawTolerance(ctx, x, y, value, color, dir, s) {
    const segW = 3.4 * s;
    const segH = 4.4 * s;
    const gap = 1.7 * s;
    const totalH = TOLERANCE * segH + (TOLERANCE - 1) * gap;
    for (let k = 0; k < TOLERANCE; k++) {
      const yy = y - totalH / 2 + k * (segH + gap);
      ctx.fillStyle = k < value ? color : "rgba(160,185,220,0.16)";
      ctx.fillRect(x - segW / 2, yy, segW, segH);
    }
    if (this.debug) {
      ctx.font = '600 9px ui-monospace, Menlo, monospace';
      ctx.fillStyle = color;
      ctx.textAlign = dir < 0 ? "right" : "left";
      ctx.textBaseline = "middle";
      ctx.fillText(`${value}`, x + dir * (segW / 2 + 3 * s), y);
    }
  }
}
