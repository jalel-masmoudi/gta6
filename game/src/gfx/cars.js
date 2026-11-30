// Coral Bay: Underworld - 3D vehicle models, built from each vehicle type's own dimensions and colours
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { S, createBuilder } from './geo.js';
import { glowTexture } from './textures.js';

const BEVEL = 0.07; // how far the body's rounded edges stand out from its outline
const TAIL_GLOW = 2.4;
const BRAKE_GLOW = 8;

// Side profiles as [along, up] fractions of half-length and metres of height: [body, cabin].
const SHAPES = {
  venom: {
    body: [[-1, 0.3], [1, 0.26], [1, 0.52], [0.45, 0.66], [-0.55, 0.78], [-1, 0.8]],
    cabin: [[-0.6, 0.74], [0.38, 0.64], [0.02, 1.08], [-0.4, 1.1]],
    wheel: 0.33,
  },
  vindicator: {
    body: [[-1, 0.36], [1, 0.36], [1, 0.74], [0.3, 0.86], [-0.62, 0.9], [-1, 0.84]],
    cabin: [[-0.66, 0.86], [0.22, 0.84], [0.0, 1.3], [-0.46, 1.32]],
    wheel: 0.36,
  },
  stallion: {
    body: [[-1, 0.36], [1, 0.36], [1, 0.72], [0.5, 0.84], [-0.62, 0.9], [-1, 0.86]],
    cabin: [[-0.62, 0.86], [0.4, 0.82], [0.12, 1.38], [-0.42, 1.4]],
    wheel: 0.34,
  },
  interceptor: {
    body: [[-1, 0.36], [1, 0.36], [1, 0.74], [0.5, 0.86], [-0.62, 0.92], [-1, 0.88]],
    cabin: [[-0.62, 0.88], [0.4, 0.84], [0.12, 1.4], [-0.42, 1.42]],
    wheel: 0.35,
  },
  cargo: {
    body: [[-1, 0.42], [1, 0.42], [1, 1.0], [0.78, 1.16], [0.5, 2.1], [-1, 2.1]],
    cabin: [[0.5, 1.2], [0.8, 1.18], [0.62, 1.9], [0.5, 1.9]],
    wheel: 0.4,
  },
};

function extrude(points, hl, width, bevel) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x * hl, y)));
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: width - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 2,
  });
  g.translate(0, 0, -(width - bevel * 2) / 2);
  return g;
}

// Twin racing stripes laid over the bonnet, roof and boot, following the body's own outline.
function stripeGeometry(shape, hl) {
  const b = createBuilder();
  const uv = [0, 0, 1, 0, 1, 1, 0, 1];
  const band = (x0, y0, x1, y1) => {
    for (const z of [-0.2, 0.2]) {
      b.quad([x0, y0, z - 0.11], [x1, y1, z - 0.11], [x1, y1, z + 0.11], [x0, y0, z + 0.11], uv);
    }
  };
  const top = shape.body.slice(2); // nose to tail along the top of the body
  for (let i = 0; i < top.length - 1; i++) {
    band(top[i][0] * hl, top[i][1] + BEVEL + 0.008, top[i + 1][0] * hl, top[i + 1][1] + BEVEL + 0.008);
  }
  const [, , frontTop, rearTop] = shape.cabin;
  const roofY = (frontTop[1] + rearTop[1]) / 2 + 0.074;
  band(frontTop[0] * hl + 0.08, roofY, rearTop[0] * hl - 0.08, roofY);
  return b.build();
}

const cache = new Map();
function partsFor(type, spec) {
  let parts = cache.get(type);
  if (parts) return parts;
  const shape = SHAPES[type] || SHAPES.stallion;
  const hl = (spec.length * S) / 2;
  const w = spec.width * S;
  const wheel = new THREE.CylinderGeometry(shape.wheel, shape.wheel, 0.28, 14);
  wheel.rotateX(Math.PI / 2);
  const rim = new THREE.CylinderGeometry(shape.wheel * 0.55, shape.wheel * 0.55, 0.3, 10);
  rim.rotateX(Math.PI / 2);
  // A painted roof panel over the glass, wherever the cabin has a top worth covering.
  const [, , frontTop, rearTop] = shape.cabin;
  const roofLen = (frontTop[0] - rearTop[0]) * hl;
  let roof = null;
  if (roofLen > 0.5) {
    roof = new THREE.BoxGeometry(roofLen + 0.16, 0.07, w * 0.86 + 0.02);
    roof.translate(((frontTop[0] + rearTop[0]) / 2) * hl, (frontTop[1] + rearTop[1]) / 2 + 0.03, 0);
  }
  // Dark sills and bumpers wrapped round the bottom of the paintwork.
  const floorY = shape.body[0][1];
  const sill = new THREE.BoxGeometry((hl + BEVEL) * 2 + 0.06, 0.2, w + 0.04);
  sill.translate(0, floorY + 0.07, 0);
  // The supercar carries a rear wing.
  const deckY = shape.body[5][1];
  let wing = null;
  if (type === 'venom') {
    const blade = new THREE.BoxGeometry(0.3, 0.04, w * 0.94);
    blade.translate(-hl * 0.86, deckY + 0.25, 0);
    const posts = [1, -1].map((side) => {
      const post = new THREE.BoxGeometry(0.07, 0.24, 0.06);
      post.translate(-hl * 0.86, deckY + 0.11, side * w * 0.3);
      return post;
    });
    wing = mergeGeometries([blade, ...posts]);
  }
  parts = {
    hl,
    w,
    r: shape.wheel,
    roof,
    sill,
    wing,
    stripes: type === 'vindicator' ? stripeGeometry(shape, hl) : null,
    body: extrude(shape.body, hl, w, BEVEL),
    cabin: extrude(shape.cabin, hl, w * 0.86, 0.05),
    wheel,
    rim,
    noseY: shape.body[2][1] - 0.14,
    tailY: Math.min(0.9, shape.body[5][1] - 0.14),
  };
  cache.set(type, parts);
  return parts;
}

const tyreMat = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.9 });
const rimMat = new THREE.MeshStandardMaterial({ color: 0xc9ccd2, roughness: 0.3, metalness: 0.7 });
const glassMat = new THREE.MeshStandardMaterial({ color: 0x0d1620, roughness: 0.08, metalness: 0.6 });
const wreckMat = new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 1 });
const trimMat = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.7 });
const plateMat = new THREE.MeshStandardMaterial({ color: 0xf4f1e6, roughness: 0.6 });
const plateGeo = new THREE.BoxGeometry(0.03, 0.13, 0.46);
const lampGeo = new THREE.BoxGeometry(0.07, 0.15, 0.48);
const barGeo = new THREE.BoxGeometry(0.3, 0.14, 0.5);
const poolGeo = new THREE.PlaneGeometry(1, 1);
poolGeo.rotateX(-Math.PI / 2);
let poolTex = null;

const bright = (hex, gain) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(gain) });

export function createCarModel(vehicle) {
  const spec = vehicle.spec;
  const p = partsFor(vehicle.type, spec);
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({ color: spec.bodyColor, roughness: 0.22, metalness: 0.25 });
  const body = new THREE.Mesh(p.body, bodyMat);
  body.castShadow = true;
  body.receiveShadow = true;
  const cabin = new THREE.Mesh(p.cabin, glassMat);
  cabin.castShadow = true;
  if (p.roof) cabin.add(new THREE.Mesh(p.roof, bodyMat));
  body.add(new THREE.Mesh(p.sill, trimMat));
  if (p.wing) {
    const wing = new THREE.Mesh(p.wing, bodyMat);
    wing.castShadow = true;
    body.add(wing);
  }
  group.add(body, cabin);

  // Trim: racing stripes on the muscle car, white doors on the cruiser.
  const accentMat = new THREE.MeshStandardMaterial({
    color: spec.accentColor, roughness: 0.4, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  if (vehicle.isPolice) {
    const doors = new THREE.Mesh(new THREE.BoxGeometry(p.hl * 0.95, 0.4, p.w + 0.02), accentMat);
    doors.position.set(-p.hl * 0.12, 0.62, 0);
    body.add(doors);
  } else if (p.stripes) {
    body.add(new THREE.Mesh(p.stripes, accentMat));
  }

  const wheels = [];
  for (const [fx, fz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const pivot = new THREE.Group();
    pivot.position.set(fx * p.hl * 0.62, p.r, fz * (p.w / 2 - 0.1));
    const spin = new THREE.Group();
    const tyre = new THREE.Mesh(p.wheel, tyreMat);
    tyre.castShadow = true;
    spin.add(tyre, new THREE.Mesh(p.rim, rimMat));
    pivot.add(spin);
    group.add(pivot);
    wheels.push({ pivot, spin, front: fx > 0 });
  }

  const headMat = bright(0xfff1c8, 2.6);
  const tailMat = bright(0xff2a1a, TAIL_GLOW);
  for (const fz of [1, -1]) {
    const head = new THREE.Mesh(lampGeo, headMat);
    head.position.set(p.hl + BEVEL + 0.02, p.noseY, fz * (p.w / 2 - 0.36));
    const tail = new THREE.Mesh(lampGeo, tailMat);
    tail.position.set(-p.hl - BEVEL - 0.02, p.tailY, fz * (p.w / 2 - 0.36));
    group.add(head, tail);
  }
  const plate = new THREE.Mesh(plateGeo, plateMat);
  plate.position.set(-p.hl - BEVEL - 0.01, p.tailY - 0.22, 0);
  group.add(plate);

  // Headlight spill on the road ahead.
  if (!poolTex) poolTex = glowTexture();
  const pool = new THREE.Mesh(
    poolGeo,
    new THREE.MeshBasicMaterial({ map: poolTex, color: 0xffe2a8, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  pool.scale.set(9, 1, 5);
  pool.position.set(p.hl + 4.2, 0.04, 0);
  pool.renderOrder = 2;
  group.add(pool);

  let red = null;
  let blue = null;
  let flare = null;
  if (vehicle.isPolice) {
    red = new THREE.Mesh(barGeo, bright(0xff2020, 1));
    blue = new THREE.Mesh(barGeo, bright(0x2060ff, 1));
    red.position.set(-p.hl * 0.14, 1.5, 0.3);
    blue.position.set(-p.hl * 0.14, 1.5, -0.3);
    flare = new THREE.Mesh(
      poolGeo,
      new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    flare.scale.set(15, 1, 15);
    flare.position.y = 0.05;
    flare.renderOrder = 2;
    group.add(red, blue, flare);
  }

  let roll = 0;
  let wrecked = false;

  return {
    group,
    update(v, dt, time, groundY) {
      group.position.set(v.x * S, groundY, v.y * S);
      group.rotation.y = -v.angle;

      if (v.exploded && !wrecked) {
        wrecked = true;
        body.material = wreckMat;
        cabin.material = wreckMat;
        for (const part of [...body.children, ...cabin.children]) part.material = wreckMat;
        headMat.color.setScalar(0.02);
        tailMat.color.setScalar(0.02);
        pool.visible = false;
        if (flare) flare.visible = false;
        if (red) red.material.color.setScalar(0.02);
        if (blue) blue.material.color.setScalar(0.02);
      }
      if (wrecked) return;

      // The simulation moves `speed` pixels per tick at 60 ticks a second.
      roll -= ((v.speed * 60 * S) / p.r) * dt;
      for (const wh of wheels) {
        wh.spin.rotation.z = roll;
        if (wh.front) wh.pivot.rotation.y = -Math.max(-0.5, Math.min(0.5, v.steerAngle * 12));
      }
      // Body roll: the top leans to the outside of a corner.
      const lean = -Math.max(-0.07, Math.min(0.07, v.steerAngle * Math.abs(v.speed) * 0.09));
      body.rotation.x = cabin.rotation.x = lean;

      const braking = v.speed < 0 || v.isDrifting;
      tailMat.color.set(0xff2a1a).multiplyScalar(braking ? BRAKE_GLOW : TAIL_GLOW);

      if (flare) {
        const on = v.sirenOn;
        const phase = Math.sin(time * 14) > 0;
        red.material.color.set(0xff2020).multiplyScalar(on && phase ? 9 : 0.5);
        blue.material.color.set(0x2060ff).multiplyScalar(on && !phase ? 9 : 0.5);
        flare.visible = on;
        flare.material.color.set(phase ? 0xff2a2a : 0x2a6aff);
      }
    },
    dispose() {
      bodyMat.dispose();
      accentMat.dispose();
      headMat.dispose();
      tailMat.dispose();
      pool.material.dispose();
      if (flare) {
        flare.material.dispose();
        red.material.dispose();
        blue.material.dispose();
      }
    },
  };
}
