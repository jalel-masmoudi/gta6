// Coral Bay: Underworld - 3D geometry helpers: world scale, seeded RNG and a merged-quad mesh builder
import * as THREE from 'three';

// The simulation runs on a flat map measured in pixels; the 3D world is in metres.
// Map (x, y) becomes world (x * S, height, y * S).
export const S = 0.05;

// Pavement height above the asphalt.
export const CURB = 0.14;

// The island's edges in map units: a beach to the west, quay walls on the other three sides.
export const LAND = { x0: 480, y0: 180, x1: 4760, y1: 4680 };

// Deterministic random numbers, so the city looks the same on every load.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Collects flat-shaded quads into one BufferGeometry, so a whole district is a single draw call.
export function createBuilder() {
  const pos = [];
  const nor = [];
  const uv = [];
  const col = [];
  const idx = [];
  const c = new THREE.Color();

  // a, b, c, d are [x, y, z] corners, counter-clockwise seen from the visible side.
  function quad(a, b, cc, d, uvs, color = 0xffffff, gain = 1) {
    const i = pos.length / 3;
    // Normal from the two diagonals: still well defined when a quad tapers to a point. A zero
    // normal must never reach the shader: it lights as NaN, and bloom smears one NaN pixel
    // across the whole frame.
    const ux = cc[0] - a[0];
    const uy = cc[1] - a[1];
    const uz = cc[2] - a[2];
    const vx = d[0] - b[0];
    const vy = d[1] - b[1];
    const vz = d[2] - b[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l > 1e-9) {
      nx /= l;
      ny /= l;
      nz /= l;
    } else {
      nx = 0;
      ny = 1;
      nz = 0;
    }
    c.set(color);
    for (const p of [a, b, cc, d]) {
      pos.push(p[0], p[1], p[2]);
      nor.push(nx, ny, nz);
      col.push(c.r * gain, c.g * gain, c.b * gain);
    }
    for (const v of uvs) uv.push(v);
    idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }

  // A horizontal quad facing up; its texture repeats every `tile` metres.
  function flat(x0, z0, x1, z1, y, tile = 1, color, gain) {
    quad(
      [x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0],
      [x0 / tile, z0 / tile, x0 / tile, z1 / tile, x1 / tile, z1 / tile, x1 / tile, z0 / tile],
      color, gain
    );
  }

  // A horizontal quad showing a whole texture once.
  function decal(x0, z0, x1, z1, y, color, gain) {
    quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], [0, 1, 0, 0, 1, 0, 1, 1], color, gain);
  }

  // A vertical quad from (xa, za) to (xb, zb), visible from the right-hand side of that direction,
  // textured from (u0, v0) at its bottom start to (u1, v1) at its top end.
  function wall(xa, za, xb, zb, y0, y1, u0 = 0, u1 = 1, v0 = 0, v1 = 1, color, gain) {
    quad([xa, y0, za], [xb, y0, zb], [xb, y1, zb], [xa, y1, za], [u0, v0, u1, v0, u1, v1, u0, v1], color, gain);
  }

  // The four outward walls of an axis-aligned box; the texture repeats every tu metres across and tv metres up.
  function walls(x0, z0, x1, z1, y0, y1, tu = 1, tv = 1, color, gain) {
    const fx = (x1 - x0) / tu;
    const fz = (z1 - z0) / tu;
    const v1 = (y1 - y0) / tv;
    wall(x0, z1, x1, z1, y0, y1, 0, fx, 0, v1, color, gain);
    wall(x1, z1, x1, z0, y0, y1, 0, fz, 0, v1, color, gain);
    wall(x1, z0, x0, z0, y0, y1, 0, fx, 0, v1, color, gain);
    wall(x0, z0, x0, z1, y0, y1, 0, fz, 0, v1, color, gain);
  }

  // A closed-top box (no floor).
  function box(x0, z0, x1, z1, y0, y1, color, gain) {
    walls(x0, z0, x1, z1, y0, y1, 1, 1, color, gain);
    flat(x0, z0, x1, z1, y1, 1, color, gain);
  }

  function build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeBoundingSphere();
    return g;
  }

  return { quad, flat, decal, wall, walls, box, build, get empty() { return idx.length === 0; } };
}
