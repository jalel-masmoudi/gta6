// Coral Bay: Underworld - 3D renderer: builds the city once, then mirrors the simulation into the scene each frame
import * as THREE from 'three';
import { S } from './gfx/geo.js';
import { createPost } from './gfx/post.js';
import { setAnisotropy } from './gfx/textures.js';
import { createAtmosphere } from './gfx/sky.js';
import { createTerrain } from './gfx/terrain.js';
import { createBuildings } from './gfx/buildings.js';
import { createProps } from './gfx/props.js';
import { createCarModel } from './gfx/cars.js';
import { createPerson } from './gfx/people.js';
import { createEffects } from './gfx/effects.js';

const PLAYER_LOOK = { shirt: 0x2f6fe0, skin: 0xf5cd79, pants: 0x39445a, hair: 0x2a1f1a };
const PANTS = [0x2c3340, 0x4a5568, 0x6b4f3a, 0x1f2937, 0xd9d2c5];

// still: a single staged frame (a screenshot) rather than live play. It is drawn at full quality
// whatever the hardware, and stays readable from the canvas afterwards.
export function createRenderer(canvas, { still = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance', preserveDrawingBuffer: still });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  setAnisotropy(Math.min(8, renderer.capabilities.getMaxAnisotropy()));

  // Without a GPU the browser draws 3D in software: live play then gets a lighter frame.
  const gl = renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
  const light = !still && /swiftshader|llvmpipe|software/i.test(gpu);
  const pixelRatio = still || light ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
  renderer.setPixelRatio(pixelRatio);

  const scene = new THREE.Scene();
  const view = new THREE.PerspectiveCamera(58, 16 / 9, 0.3, 1600);
  const post = createPost(renderer, scene, view, { pixelRatio, samples: light ? 0 : 4 });

  let world = null;
  let sizeW = 0;
  let sizeH = 0;
  let last = performance.now() / 1000;
  let frame = 0;
  let curDist = Infinity; // the first frame takes the camera's own distance
  const focus = new THREE.Vector3();
  const cars = new Map();
  const people = new Map();

  function build(city) {
    const atmosphere = createAtmosphere(scene, renderer, { shadowMapSize: light ? 2048 : 4096 });
    const terrain = createTerrain(scene, city);
    createBuildings(scene, city);
    createProps(scene, city, terrain);
    const effects = createEffects(scene);
    return { atmosphere, terrain, effects, city };
  }

  function insideBuilding(city, x, y, pad) {
    for (const b of city.buildings) {
      if (x > b.x - pad && x < b.x + b.w + pad && y > b.y - pad && y < b.y + b.h + pad) return true;
    }
    return false;
  }

  // Keeps one model per simulation object, dropping the models of objects that are gone.
  // Each entry tracks its ground speed (m/s) and a stride phase that advances with distance
  // covered, so feet keep pace with the ground whatever the frame rate.
  function sync(pool, key, make, apply, dt) {
    let entry = pool.get(key);
    if (!entry) {
      entry = { model: make(), x: key.x, y: key.y, speed: 0, phase: Math.random() * 6, stamp: 0 };
      pool.set(key, entry);
      scene.add(entry.model.group);
    }
    entry.stamp = frame;
    const moved = Math.hypot(key.x - entry.x, key.y - entry.y) * S;
    const speed = moved < 3 ? moved / dt : 0; // a jump that far is a respawn, not a stride
    entry.speed += (speed - entry.speed) * Math.min(1, dt * 12);
    if (moved < 3) entry.phase += (moved / (1.3 + 0.35 * entry.speed)) * Math.PI * 2;
    entry.x = key.x;
    entry.y = key.y;
    apply(entry);
  }

  function sweep(pool) {
    for (const [key, entry] of pool) {
      if (entry.stamp === frame) continue;
      scene.remove(entry.model.group);
      entry.model.dispose();
      pool.delete(key);
    }
  }

  function render(state, cam, width, height) {
    if (!world) world = build(state.city);
    const { terrain, atmosphere, effects, city } = world;
    const { player, fleet, combat, pedestrians } = state;

    if (width !== sizeW || height !== sizeH) {
      sizeW = width;
      sizeH = height;
      renderer.setSize(width, height, false);
      post.setSize(width, height);
    }

    const now = performance.now() / 1000;
    const dt = Math.min(0.1, Math.max(0.001, now - last));
    last = now;
    frame++;

    // Chase camera: behind the focus along its heading, pulled in when a building would be in the way.
    const fx = Math.cos(cam.yaw);
    const fz = Math.sin(cam.yaw);
    const mapX = cam.x + cam.shakeX;
    const mapY = cam.y + cam.shakeY;
    let dist = cam.dist;
    if (cam.height < 7) {
      while (dist > 1.4 && insideBuilding(city, mapX - (fx * dist) / S, mapY - (fz * dist) / S, 14)) dist -= 0.35;
      curDist = dist < curDist ? dist : curDist + (dist - curDist) * Math.min(1, dt * 4);
      dist = curDist;
    } else {
      curDist = dist;
    }
    const ground = terrain.groundY(cam.x, cam.y);
    focus.set(mapX * S, ground, mapY * S);
    const near = dist / Math.max(0.01, cam.dist);
    view.fov = cam.fov;
    view.aspect = width / Math.max(1, height);
    view.updateProjectionMatrix();
    view.position.set(focus.x - fx * dist, ground + cam.height * (0.5 + 0.5 * near), focus.z - fz * dist);
    view.lookAt(focus.x + fx * 4, ground + cam.lookHeight, focus.z + fz * 4);

    for (const v of fleet.vehicles) {
      sync(cars, v, () => createCarModel(v), (e) => e.model.update(v, dt, now, terrain.groundY(v.x, v.y)), dt);
    }
    sweep(cars);

    if (!player.inVehicle) {
      const weapon = player.currentWeapon.id;
      const armed = weapon !== 'fists';
      sync(people, player, () => createPerson(PLAYER_LOOK), (e) =>
        e.model.update({
          x: player.x, y: player.y, angle: player.angle, step: e.phase, speed: e.speed,
          armed, long: weapon === 'rifle' || weapon === 'smg', ready: player.isAiming || player.attackCooldown > 0,
          firing: armed && player.isAttacking, punching: !armed && player.isAttacking, dead: player.isDead,
        }, terrain.groundY(player.x, player.y), dt, view), dt);
    }
    for (const ped of pedestrians.pedestrians) {
      sync(people, ped, () => createPerson({
        shirt: ped.spec.shirt, skin: ped.spec.skin, pants: PANTS[Math.abs(Math.floor(ped.x + ped.y)) % PANTS.length],
      }), (e) =>
        e.model.update({
          x: ped.x, y: ped.y, angle: ped.angle, step: e.phase, speed: e.speed, dead: ped.isDead,
        }, terrain.groundY(ped.x, ped.y), dt, view), dt);
    }
    for (const en of combat.enemies) {
      sync(people, en, () => createPerson({
        shirt: en.isBoss ? 0x7928ca : 0xd90429, skin: 0xf0c8a8, pants: 0x111116, hair: 0x111111, scale: en.isBoss ? 1.15 : 1,
      }), (e) =>
        e.model.update({
          x: en.x, y: en.y, angle: en.angle, step: e.phase, speed: e.speed, armed: true, ready: true,
          long: en.weaponType === 'rifle' || en.weaponType === 'smg', firing: en.shootTimer > 0 && en.shootTimer < 0.07,
          dead: en.isDead, health: en.health / en.maxHealth,
        }, terrain.groundY(en.x, en.y), dt, view), dt);
    }
    sweep(people);

    const bufferH = height * pixelRatio;
    const viewScale = bufferH / 2 / Math.tan((view.fov * Math.PI) / 360);
    effects.update(state, now, viewScale, terrain.groundY);
    atmosphere.update(now, focus, view);

    post.render();
  }

  // Where the ray through a screen point meets the street (at gun height), on the map.
  // Above the horizon there is no such point: x and y are null and only the ray's heading is given.
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function pick(screenX, screenY, width, height) {
    if (!world) return null;
    ndc.set((screenX / Math.max(1, width)) * 2 - 1, 1 - (screenY / Math.max(1, height)) * 2);
    ray.setFromCamera(ndc, view);
    const o = ray.ray.origin;
    const d = ray.ray.direction;
    if (d.y < -0.02) {
      const t = (1.2 - o.y) / d.y;
      if (t > 0 && t < 400) return { x: (o.x + d.x * t) / S, y: (o.z + d.z * t) / S, dirX: d.x, dirY: d.z };
    }
    return { x: null, y: null, dirX: d.x, dirY: d.z };
  }

  return {
    render,
    pick,
  };
}
