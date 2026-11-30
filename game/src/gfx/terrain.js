// Coral Bay: Underworld - Static 3D terrain: streets, pavements, parks, beach, quays and the far shore
import * as THREE from 'three';
import { S, CURB, LAND, rng, createBuilder } from './geo.js';
import { asphaltTexture, pavementTexture, sandTexture, grassTexture } from './textures.js';

const WHITE = 0xe9e6dc;
const YELLOW = 0xf0b63a;
const KERB = 0x9a9388;
const BEACH_X = 330; // where the sand runs out under the water, in map units
const BEACH_DEPTH = 1.0;

export function createTerrain(scene, city) {
  const HALF = city.HALF_ROAD;
  const roadRects = city.roads.map((r) => r.bounds);
  const onRoad = (x, y) => roadRects.some((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);

  // Split the island along every road edge: each cell is then all asphalt or all pavement.
  const cuts = (lo, hi, list) => [...new Set([lo, hi, ...list])].filter((v) => v >= lo && v <= hi).sort((a, b) => a - b);
  const xs = cuts(LAND.x0, LAND.x1, roadRects.flatMap((b) => [b.x, b.x + b.w]));
  const ys = cuts(LAND.y0, LAND.y1, roadRects.flatMap((b) => [b.y, b.y + b.h]));
  const isRoad = (i, j) =>
    i >= 0 && j >= 0 && i < xs.length - 1 && j < ys.length - 1 && onRoad((xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2);

  // The outer ring of roads; everything beyond it is parkland.
  const ringX1 = Math.max(...city.nsRoadsX) + HALF;
  const ringY0 = Math.min(...city.ewRoadsY) - HALF;
  const ringY1 = Math.max(...city.ewRoadsY) + HALF;

  const road = createBuilder();
  const pave = createBuilder();
  const grass = createBuilder();
  const T = 3.2; // pavement texture size in metres

  for (let i = 0; i < xs.length - 1; i++) {
    for (let j = 0; j < ys.length - 1; j++) {
      const x0 = xs[i] * S;
      const x1 = xs[i + 1] * S;
      const z0 = ys[j] * S;
      const z1 = ys[j + 1] * S;
      if (isRoad(i, j)) {
        road.flat(x0, z0, x1, z1, 0, 6);
        continue;
      }
      const mx = (xs[i] + xs[i + 1]) / 2;
      const my = (ys[j] + ys[j + 1]) / 2;
      if (mx > ringX1 || my < ringY0 || my > ringY1) grass.flat(x0, z0, x1, z1, CURB, 5);
      else pave.flat(x0, z0, x1, z1, CURB, T, mx < LAND.x0 + 60 ? 0xe2c79c : 0xffffff);
      // Kerb faces wherever a raised cell meets asphalt.
      if (isRoad(i, j + 1)) pave.wall(x0, z1, x1, z1, 0, CURB, x0 / T, x1 / T, 0, 0.06, KERB);
      if (isRoad(i + 1, j)) pave.wall(x1, z1, x1, z0, 0, CURB, z1 / T, z0 / T, 0, 0.06, KERB);
      if (isRoad(i, j - 1)) pave.wall(x1, z0, x0, z0, 0, CURB, x1 / T, x0 / T, 0, 0.06, KERB);
      if (isRoad(i - 1, j)) pave.wall(x0, z0, x0, z1, 0, CURB, z0 / T, z1 / T, 0, 0.06, KERB);
    }
  }

  // Road paint: double yellow centre line, white edge lines and zebra crossings.
  const paint = createBuilder();
  const strip = (xa, ya, xb, yb, color) =>
    paint.flat(Math.min(xa, xb) * S, Math.min(ya, yb) * S, Math.max(xa, xb) * S, Math.max(ya, yb) * S, 0.012, 1, color);

  for (const r of city.roads) {
    const ns = r.dir === 'ns';
    const c = ns ? r.x : r.y;
    const crossings = ns ? city.ewRoadsY : city.nsRoadsX;
    const stops = [ns ? r.y1 : r.x1, ...crossings.flatMap((v) => [v - HALF, v + HALF]), ns ? r.y2 : r.x2];
    for (let k = 0; k < stops.length; k += 2) {
      const a = stops[k] + (k === 0 ? 0 : 66);
      const b = stops[k + 1] - (k + 2 === stops.length ? 0 : 66);
      if (b - a < 20) continue;
      const line = (off, w, color) =>
        ns ? strip(c + off - w / 2, a, c + off + w / 2, b, color) : strip(a, c + off - w / 2, b, c + off + w / 2, color);
      line(-2.8, 2.4, YELLOW);
      line(2.8, 2.4, YELLOW);
      line(-HALF + 6, 2.6, WHITE);
      line(HALF - 6, 2.6, WHITE);
    }
  }
  for (const n of city.intersections) {
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      if (!onRoad(n.x + dx * (HALF + 64), n.y + dy * (HALF + 64))) continue;
      for (let k = -60; k <= 60; k += 20) {
        if (dx === 0) strip(n.x + k - 5, n.y + dy * (HALF + 12), n.x + k + 5, n.y + dy * (HALF + 58), WHITE);
        else strip(n.x + dx * (HALF + 12), n.y + k - 5, n.x + dx * (HALF + 58), n.y + k + 5, WHITE);
      }
    }
  }

  // Beach: sand sloping from the boardwalk down under the water.
  const sand = createBuilder();
  const bx0 = BEACH_X * S;
  const bx1 = LAND.x0 * S;
  const lz0 = LAND.y0 * S;
  const lz1 = LAND.y1 * S;
  const lx1 = LAND.x1 * S;
  const top = CURB - 0.02;
  sand.quad(
    [bx0, -BEACH_DEPTH, lz0], [bx0, -BEACH_DEPTH, lz1], [bx1, top, lz1], [bx1, top, lz0],
    [bx0 / 4, lz0 / 4, bx0 / 4, lz1 / 4, bx1 / 4, lz1 / 4, bx1 / 4, lz0 / 4]
  );

  // Quay walls down to the water, a low sea wall on top, and a groyne at each end of the beach.
  const STONE = 0xa9a39a;
  pave.wall(lx1, lz0, bx1, lz0, -2, CURB, 0, (lx1 - bx1) / T, 0, 0.7, STONE);
  pave.wall(bx1, lz1, lx1, lz1, -2, CURB, 0, (lx1 - bx1) / T, 0, 0.7, STONE);
  pave.wall(lx1, lz1, lx1, lz0, -2, CURB, 0, (lz1 - lz0) / T, 0, 0.7, STONE);
  const wallTop = CURB + 0.95;
  pave.walls(bx1, lz0 + 0.5, lx1 - 0.5, lz0 + 0.9, CURB, wallTop, T, T, STONE);
  pave.flat(bx1, lz0 + 0.5, lx1 - 0.5, lz0 + 0.9, wallTop, T, STONE);
  pave.walls(bx1, lz1 - 0.9, lx1 - 0.5, lz1 - 0.5, CURB, wallTop, T, T, STONE);
  pave.flat(bx1, lz1 - 0.9, lx1 - 0.5, lz1 - 0.5, wallTop, T, STONE);
  pave.walls(lx1 - 0.9, lz0 + 0.5, lx1 - 0.5, lz1 - 0.5, CURB, wallTop, T, T, STONE);
  pave.flat(lx1 - 0.9, lz0 + 0.5, lx1 - 0.5, lz1 - 0.5, wallTop, T, STONE);
  for (const z of [lz0, lz1 - 0.7]) {
    pave.walls(bx0 - 2, z, bx1, z + 0.7, -2, CURB + 0.35, T, T, STONE);
    pave.flat(bx0 - 2, z, bx1, z + 0.7, CURB + 0.35, T, STONE);
  }

  const add = (builder, material) => {
    const m = new THREE.Mesh(builder.build(), material);
    m.receiveShadow = true;
    scene.add(m);
  };
  add(road, new THREE.MeshStandardMaterial({ map: asphaltTexture(), roughness: 0.62 }));
  add(pave, new THREE.MeshStandardMaterial({ map: pavementTexture(), vertexColors: true, roughness: 0.9 }));
  add(grass, new THREE.MeshStandardMaterial({ map: grassTexture(), roughness: 1 }));
  add(sand, new THREE.MeshStandardMaterial({ map: sandTexture(), roughness: 1 }));
  add(paint, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }));

  // The far shore: hazy hills across the bay, left out of the fog so they read as distance.
  const r = rng(5);
  const hill = new THREE.SphereGeometry(1, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  const near = new THREE.Color(0x6a5a86);
  const hazy = new THREE.Color(0xd9978c);
  for (let k = 0; k < 16; k++) {
    const angle = -2.0 + (k / 15) * 4.0 + (r() - 0.5) * 0.15; // every side but the open ocean to the west
    const dist = 430 + r() * 150;
    const m = new THREE.Mesh(hill, new THREE.MeshBasicMaterial({ color: near.clone().lerp(hazy, 0.35 + r() * 0.45), fog: false }));
    m.scale.set(70 + r() * 90, 14 + r() * 34, 50 + r() * 60);
    m.position.set(120 + Math.cos(angle) * dist, -1.5, 120 + Math.sin(angle) * dist);
    m.rotation.y = r() * Math.PI;
    scene.add(m);
  }

  const slope = (top + BEACH_DEPTH) / ((LAND.x0 - BEACH_X) * S);

  return {
    onRoad,
    // Height of the ground under a map position.
    groundY(x, y) {
      if (x < LAND.x0) return top - (LAND.x0 - x) * S * slope;
      return onRoad(x, y) ? 0 : CURB;
    },
  };
}
