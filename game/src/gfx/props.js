// Coral Bay: Underworld - Instanced street furniture: palms, street lamps and beach parasols
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { S, CURB, LAND, rng, createBuilder } from './geo.js';
import { glowTexture } from './textures.js';

function paint(geometry, color) {
  const c = new THREE.Color(color);
  const n = geometry.attributes.position.count;
  const data = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) data.set([c.r, c.g, c.b], i * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(data, 3));
  return geometry;
}

// One palm, about 7 m tall: a leaning trunk and two rings of drooping fronds.
function palmGeometry() {
  const H = 6.6;
  const trunk = new THREE.CylinderGeometry(0.11, 0.2, H, 6, 6);
  trunk.translate(0, H / 2, 0);
  const p = trunk.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) / H;
    p.setX(i, p.getX(i) + t * t * 0.9);
  }
  trunk.computeVertexNormals();
  paint(trunk, 0x8a6a4a);

  const fronds = createBuilder();
  const r = rng(99);
  const ring = (count, length, lift, droop, phase) => {
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2 + phase + (r() - 0.5) * 0.3;
      const dx = Math.cos(a);
      const dz = Math.sin(a);
      const len = length * (0.85 + r() * 0.3);
      const N = 5;
      let prev = null;
      for (let s = 0; s <= N; s++) {
        const t = s / N;
        const w = 0.42 * Math.sin(Math.PI * Math.min(0.96, t * 0.92 + 0.1));
        const cx = 0.9 + dx * len * t;
        const cz = dz * len * t;
        const cy = H + lift * t - droop * t * t;
        const cur = [[cx - dz * w, cy, cz + dx * w], [cx + dz * w, cy, cz - dx * w], t];
        if (prev) {
          const shade = 0.55 + 0.45 * t;
          fronds.quad(prev[0], cur[0], cur[1], prev[1], [0, prev[2], 0, t, 1, t, 1, prev[2]], 0x4f9a3c, shade);
        }
        prev = cur;
      }
    }
  };
  ring(8, 3.1, 1.5, 2.6, 0);
  ring(7, 2.7, 0.5, 2.9, 0.4);
  return mergeGeometries([trunk, fronds.build()]);
}

function lampGeometry() {
  const pole = new THREE.CylinderGeometry(0.06, 0.09, 5.2, 6);
  pole.translate(0, 2.6, 0);
  const arm = new THREE.BoxGeometry(1.5, 0.08, 0.08);
  arm.translate(0.72, 5.2, 0);
  const head = new THREE.BoxGeometry(0.6, 0.12, 0.26);
  head.translate(1.3, 5.16, 0);
  return paint(mergeGeometries([pole, arm, head]), 0x3d434c);
}

function parasolGeometry() {
  const pole = new THREE.CylinderGeometry(0.03, 0.03, 2.2, 5);
  pole.translate(0, 1.1, 0);
  const top = new THREE.ConeGeometry(1.5, 0.55, 10, 1, true);
  top.translate(0, 2.3, 0);
  return mergeGeometries([paint(pole, 0xdddddd), paint(top, 0xffffff)]);
}

export function createProps(scene, city, terrain) {
  const r = rng(321);
  const dummy = new THREE.Object3D();
  const place = (mesh, i, x, y, z, turn, scale) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, turn, 0);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  };

  // Palms: the avenue rows from the city plan, moved out to the kerb, plus groves in the parks.
  const spots = [];
  for (const p of city.palmTrees) {
    const road = city.nsRoadsX.reduce((best, x) => (Math.abs(x - p.x) < Math.abs(best - p.x) ? x : best));
    const x = p.x < 540 ? p.x : road + Math.sign(p.x - road) * (city.HALF_ROAD + 15);
    if (!terrain.onRoad(x, p.y)) spots.push([x, p.y, p.size / 30]);
  }
  const grove = (x0, y0, x1, y1, count) => {
    for (let k = 0; k < count; k++) {
      const x = x0 + r() * (x1 - x0);
      const y = y0 + r() * (y1 - y0);
      const scale = 0.8 + r() * 0.6;
      // Keep trunks off the roads that run out into the parks.
      if (![-30, 0, 30].some((d) => terrain.onRoad(x + d, y) || terrain.onRoad(x, y + d))) spots.push([x, y, scale]);
    }
  };
  grove(560, LAND.y0 + 40, 4700, 410, 34);
  grove(560, 4190, 4700, LAND.y1 - 40, 34);
  grove(4490, 440, LAND.x1 - 40, 4160, 30);

  const palms = new THREE.InstancedMesh(
    palmGeometry(),
    new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85 }),
    spots.length
  );
  spots.forEach(([x, y, scale], i) => place(palms, i, x * S, CURB, y * S, r() * Math.PI * 2, scale));
  palms.castShadow = true;
  palms.receiveShadow = true;
  scene.add(palms);

  // Street lamps: skip any the plan put in the middle of a crossing.
  const lamps = city.streetLights.filter((l) => !terrain.onRoad(l.x, l.y));
  const poles = new THREE.InstancedMesh(lampGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.4 }), lamps.length);
  const bulbGeo = new THREE.BoxGeometry(0.5, 0.05, 0.2);
  bulbGeo.translate(1.3, 5.08, 0);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0 });
  bulbMat.color.multiplyScalar(3.2);
  const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, lamps.length);
  const pools = createBuilder();
  lamps.forEach((l, i) => {
    const road = city.nsRoadsX.reduce((best, x) => (Math.abs(x - l.x) < Math.abs(best - l.x) ? x : best));
    const side = Math.sign(road - l.x) || 1;
    const turn = side > 0 ? 0 : Math.PI;
    place(poles, i, l.x * S, CURB, l.y * S, turn, 1);
    place(bulbs, i, l.x * S, CURB, l.y * S, turn, 1);
    const px = l.x * S + side * 1.6;
    pools.decal(px - 4.5, l.y * S - 4.5, px + 4.5, l.y * S + 4.5, 0.03, 0xffb060, 0.5);
  });
  poles.castShadow = true;
  scene.add(poles, bulbs);
  const poolMesh = new THREE.Mesh(
    pools.build(),
    new THREE.MeshBasicMaterial({ map: glowTexture(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  poolMesh.renderOrder = 2;
  scene.add(poolMesh);

  // Parasols along the beach.
  const colors = [0xff5d8f, 0x18c7c1, 0xffd23f, 0xff7b54, 0x7b61ff, 0xffffff];
  const count = 46;
  const parasols = new THREE.InstancedMesh(
    parasolGeometry(),
    new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 }),
    count
  );
  const tint = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const x = 395 + r() * 70;
    const y = LAND.y0 + 120 + (i / count) * (LAND.y1 - LAND.y0 - 240) + r() * 40;
    place(parasols, i, x * S, terrain.groundY(x, y) - 0.05, y * S, r() * 6, 0.9 + r() * 0.25);
    parasols.setColorAt(i, tint.set(colors[(r() * colors.length) | 0]));
  }
  parasols.castShadow = true;
  scene.add(parasols);
}
