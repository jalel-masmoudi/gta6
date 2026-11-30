// Coral Bay: Underworld - 3D effects: particles, skid marks, bullet tracers, cash pickups and the mission beacon
import * as THREE from 'three';
import { S } from './geo.js';
import { glowTexture } from './textures.js';

const MAX_PARTICLES = 700;
const MAX_SKIDS = 240;
const MAX_BULLETS = 90;
const MAX_CASH = 48;

// Soft round points drawn in one call; `size` is in metres.
function pointCloud(blending) {
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(new Float32Array(MAX_PARTICLES * 3), 3);
  const color = new THREE.BufferAttribute(new Float32Array(MAX_PARTICLES * 4), 4);
  const size = new THREE.BufferAttribute(new Float32Array(MAX_PARTICLES), 1);
  for (const a of [position, color, size]) a.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', position);
  geometry.setAttribute('color', color);
  geometry.setAttribute('size', size);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending,
    uniforms: { scale: { value: 600 } },
    vertexShader: `
      attribute vec4 color;
      attribute float size;
      uniform float scale;
      varying vec4 vColor;
      void main() {
        vColor = color;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = size * scale / max(0.1, -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec4 vColor;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = (1.0 - smoothstep(0.15, 1.0, d)) * vColor.a;
        if (a < 0.01) discard;
        gl_FragColor = vec4(vColor.rgb, a);
      }`,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 4;
  let n = 0;
  return {
    points,
    begin() {
      n = 0;
    },
    add(x, y, z, r, g, b, a, s) {
      if (n >= MAX_PARTICLES) return;
      position.setXYZ(n, x, y, z);
      color.setXYZW(n, r, g, b, a);
      size.setX(n, s);
      n++;
    },
    end(scale) {
      geometry.setDrawRange(0, n);
      position.needsUpdate = color.needsUpdate = size.needsUpdate = true;
      material.uniforms.scale.value = scale;
    },
  };
}

export function createEffects(scene) {
  const glow = pointCloud(THREE.AdditiveBlending);
  const soft = pointCloud(THREE.NormalBlending);
  scene.add(soft.points, glow.points);

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  const instanced = (geometry, material, count) => {
    const m = new THREE.InstancedMesh(geometry, material, count);
    m.frustumCulled = false;
    m.count = 0;
    scene.add(m);
    return m;
  };

  const skidGeo = new THREE.PlaneGeometry(1, 1);
  skidGeo.rotateX(-Math.PI / 2);
  const skids = instanced(
    skidGeo,
    new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0x050506, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
    MAX_SKIDS
  );
  skids.renderOrder = 1;

  const tracerMat = new THREE.MeshBasicMaterial({ toneMapped: false });
  tracerMat.color.setScalar(3.5);
  const tracers = instanced(new THREE.BoxGeometry(1, 0.05, 0.05), tracerMat, MAX_BULLETS);
  tracers.setColorAt(0, tint.set(0xffffff));

  const cashMat = new THREE.MeshBasicMaterial({ color: 0x2ee67a, toneMapped: false });
  cashMat.color.multiplyScalar(2.2);
  const cash = instanced(new THREE.BoxGeometry(0.55, 0.3, 0.08), cashMat, MAX_CASH);

  // Mission beacon: a pillar of light and a ring on the ground.
  const beacon = new THREE.Group();
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xffd60a, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 90, 20, 1, true), beamMat);
  beam.position.y = 45;
  const ringGeo = new THREE.RingGeometry(4.6, 5.2, 48);
  ringGeo.rotateX(-Math.PI / 2);
  const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd60a).multiplyScalar(2.5), transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false }));
  ring.position.y = 0.2;
  beacon.add(beam, ring);
  beacon.visible = false;
  beacon.renderOrder = 3;
  scene.add(beacon);

  return {
    // viewScale: pixels per metre at one metre from the camera.
    update(state, time, viewScale, groundY) {
      const { combat, pedestrians, missions } = state;

      glow.begin();
      soft.begin();
      let nSkid = 0;
      for (const p of combat.particles) {
        const k = Math.max(0, p.life / p.maxLife);
        const age = p.maxLife - p.life;
        const x = p.x * S;
        const z = p.y * S;
        if (p.type === 'skid') {
          if (nSkid >= MAX_SKIDS) continue;
          dummy.position.set(x, groundY(p.x, p.y) + 0.02, z);
          dummy.rotation.set(0, 0, 0);
          const spread = 1.9 * (0.4 + 0.6 * k); // marks shrink away as they age
          dummy.scale.set(spread, 1, spread);
          dummy.updateMatrix();
          skids.setMatrixAt(nSkid++, dummy.matrix);
          continue;
        }
        tint.set(p.type === 'smoke' ? 0x9a9aa4 : p.color);
        const size = p.size * S * 2.2;
        const lift = Math.abs(p.vx) * 0.12;
        if (p.type === 'smoke') soft.add(x, 0.8 + age * 2.2, z, tint.r, tint.g, tint.b, 0.4 * k, size * 1.6);
        else if (p.type === 'blood') soft.add(x, Math.max(0.06, 1.1 + lift - age * age * 9), z, tint.r * 0.6, tint.g * 0.6, tint.b * 0.6, 0.85 * k, size * 0.5);
        else if (p.type === 'fire') glow.add(x, 0.6 + age * 2.4, z, tint.r * 2.2, tint.g * 2.2, tint.b * 2.2, 0.8 * k, size * 1.5);
        else if (p.type === 'explosion') glow.add(x, 0.9 + lift * 3 + age * 2.5, z, tint.r * 2.6, tint.g * 2.6, tint.b * 2.6, 0.75 * k, size * 1.5);
        else if (p.type === 'nitro') glow.add(x, 0.45, z, tint.r * 1.5, tint.g * 1.5, tint.b * 1.5, 0.7 * k, size * 0.8);
        else if (p.type === 'cash_spark') glow.add(x, 1 + age * 3, z, tint.r * 2, tint.g * 2, tint.b * 2, k, size * 1.4);
        else glow.add(x, 0.9 + lift * 2 - age * 1.5, z, tint.r * 3, tint.g * 3, tint.b * 3, k, size);
      }
      glow.end(viewScale);
      soft.end(viewScale);
      skids.count = nSkid;
      skids.instanceMatrix.needsUpdate = true;

      let n = 0;
      for (const b of combat.bullets) {
        if (n >= MAX_BULLETS) break;
        const speed = Math.hypot(b.vx, b.vy);
        const len = Math.max(1.2, speed * S * 2.2);
        const ax = speed > 0 ? b.vx / speed : 1;
        const ay = speed > 0 ? b.vy / speed : 0;
        dummy.position.set((b.x - ax * len * 10) * S, 1.3, (b.y - ay * len * 10) * S);
        dummy.rotation.set(0, -Math.atan2(b.vy, b.vx), 0);
        dummy.scale.set(len, 1, 1);
        dummy.updateMatrix();
        tracers.setMatrixAt(n, dummy.matrix);
        tracers.setColorAt(n, tint.set(b.color));
        n++;
      }
      tracers.count = n;
      tracers.instanceMatrix.needsUpdate = true;
      if (tracers.instanceColor) tracers.instanceColor.needsUpdate = true;

      n = 0;
      for (const c of pedestrians.cashPickups) {
        if (n >= MAX_CASH) break;
        dummy.position.set(c.x * S, groundY(c.x, c.y) + 0.75 + Math.sin(time * 3 + c.x) * 0.12, c.y * S);
        dummy.rotation.set(0, time * 2.4 + c.x, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        cash.setMatrixAt(n++, dummy.matrix);
      }
      cash.count = n;
      cash.instanceMatrix.needsUpdate = true;

      const wp = missions.getWaypoint();
      beacon.visible = Boolean(wp);
      if (wp) {
        beacon.position.set(wp.x * S, 0, wp.y * S);
        beamMat.opacity = 0.24 + Math.sin(time * 3) * 0.08;
        ring.scale.setScalar(1 + Math.sin(time * 3) * 0.05);
      }
    },
  };
}
