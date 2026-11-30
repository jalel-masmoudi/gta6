// Coral Bay: Underworld - 3D characters: the player, pedestrians and syndicate enforcers
import * as THREE from 'three';
import { S } from './geo.js';

// A figure about 1.8 m tall, facing +x at rest like the simulation's angle 0.
const torsoGeo = new THREE.CapsuleGeometry(0.2, 0.38, 3, 12);
torsoGeo.scale(0.72, 1, 1.2); // flatter front to back, wider at the shoulders
const hipsGeo = new THREE.SphereGeometry(0.19, 10, 8);
hipsGeo.scale(0.8, 0.62, 1.12);
const neckGeo = new THREE.CylinderGeometry(0.06, 0.07, 0.12, 8);
const headGeo = new THREE.SphereGeometry(0.14, 14, 12);
headGeo.scale(1, 1.12, 0.92);
const hairGeo = new THREE.SphereGeometry(0.152, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.56);
const legGeo = new THREE.CapsuleGeometry(0.082, 0.6, 2, 8);
legGeo.translate(0, -0.4, 0);
const shoeGeo = new THREE.BoxGeometry(0.27, 0.09, 0.12);
shoeGeo.translate(0.05, -0.78, 0);
const armGeo = new THREE.CapsuleGeometry(0.062, 0.48, 2, 8);
armGeo.translate(0, -0.29, 0);
const handGeo = new THREE.SphereGeometry(0.068, 8, 6);
handGeo.translate(0, -0.6, 0);
const gunGeo = new THREE.BoxGeometry(0.5, 0.09, 0.06);
gunGeo.translate(0.25, 0, 0);
const gripGeo = new THREE.BoxGeometry(0.08, 0.16, 0.05);
gripGeo.translate(0.04, -0.08, 0);
const flashGeo = new THREE.SphereGeometry(0.11, 8, 6);
const barGeo = new THREE.PlaneGeometry(1, 1);

const mats = new Map();
function mat(color) {
  let m = mats.get(color);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: 0.8 });
    mats.set(color, m);
  }
  return m;
}
const shoeMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.6 });
const gunMat = new THREE.MeshStandardMaterial({ color: 0x23272e, roughness: 0.4, metalness: 0.6 });
const flashMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd27a).multiplyScalar(3.2) });
const barMat = new THREE.MeshBasicMaterial({ color: 0xff3b30, depthTest: false, transparent: true });

const RAISED = Math.PI / 2 - 0.06; // an arm held out level

// look: { shirt, skin, pants, hair, scale }
export function createPerson(look) {
  const group = new THREE.Group();
  const rig = new THREE.Group();
  const scale = 0.96 * (look.scale || 1);
  rig.scale.setScalar(scale);
  group.add(rig);

  const part = (geo, material, parent = rig) => {
    const m = new THREE.Mesh(geo, material);
    m.castShadow = true;
    parent.add(m);
    return m;
  };
  const pants = mat(look.pants || 0x2c3340);
  const shirt = mat(look.shirt);
  const skin = mat(look.skin);

  const torso = part(torsoGeo, shirt);
  torso.position.y = 1.2;
  const hips = part(hipsGeo, pants);
  hips.position.y = 0.9;
  const neck = part(neckGeo, skin);
  neck.position.y = 1.62;
  const head = part(headGeo, skin);
  head.position.y = 1.76;
  const hair = part(hairGeo, mat(look.hair || 0x2b211c));
  hair.position.set(-0.012, 1.775, 0);
  hair.rotation.z = 0.5; // swept back, clear of the face

  const legL = part(legGeo, pants);
  const legR = part(legGeo, pants);
  legL.position.set(0, 0.86, 0.1);
  legR.position.set(0, 0.86, -0.1);
  part(shoeGeo, shoeMat, legL);
  part(shoeGeo, shoeMat, legR);

  const armL = part(armGeo, shirt);
  const armR = part(armGeo, shirt);
  armL.position.set(0, 1.47, -0.29);
  armR.position.set(0, 1.47, 0.29); // facing +x, the right side is +z
  part(handGeo, skin, armL);
  part(handGeo, skin, armR);

  // The weapon lies along the right arm, past the hand.
  const gun = part(gunGeo, gunMat, armR);
  gun.position.set(0, -0.6, 0);
  gun.rotation.z = -Math.PI / 2;
  gun.visible = false;
  part(gripGeo, gunMat, gun);
  const flash = new THREE.Mesh(flashGeo, flashMat);
  flash.position.set(0.56, 0, 0);
  flash.visible = false;
  gun.add(flash);

  let bar = null;
  let fall = 0;
  let raise = 0;

  return {
    group,
    // state: { x, y, angle, step (stride phase), speed (m/s), armed, long (two-handed weapon),
    //          ready (weapon up), firing, punching, dead, health (0..1, or undefined for no bar) }
    update(state, groundY, dt, camera) {
      group.position.set(state.x * S, groundY, state.y * S);
      group.rotation.y = -state.angle;

      fall += ((state.dead ? 1 : 0) - fall) * Math.min(1, dt * 7);
      rig.rotation.z = fall * (Math.PI / 2 - 0.08);
      rig.position.y = fall * 0.2;

      // Stride grows from a stroll to a sprint.
      const pace = state.dead ? 0 : Math.min(1, state.speed / 1.2);
      const reach = pace * Math.min(1.0, 0.45 + state.speed * 0.06);
      const swing = Math.sin(state.step) * reach;
      const lean = Math.min(0.2, state.speed * 0.02) * pace;
      legL.rotation.z = swing;
      legR.rotation.z = -swing;
      torso.rotation.z = -lean; // into the run
      torso.position.y = 1.2 + Math.abs(Math.cos(state.step)) * 0.03 * pace;

      // The weapon comes up fast to fire or aim and is lowered again more slowly.
      const armed = Boolean(state.armed) && !state.dead;
      const up = armed && (state.ready || state.firing) ? 1 : 0;
      raise += (up - raise) * Math.min(1, dt * (up > raise ? 18 : 3.5));
      gun.visible = armed;
      gun.scale.x = state.long ? 1.5 : 0.8;
      flash.visible = armed && Boolean(state.firing);

      // Arms swing against the legs; the gun arm swings less.
      const carry = armed ? 0.3 + swing * 0.25 : swing * 0.8;
      armR.rotation.z = state.punching ? RAISED : carry + (RAISED - carry) * raise;
      const support = armed && state.long ? raise : 0; // left hand comes across to a long gun
      const free = -swing * 0.8;
      armL.rotation.z = free + (RAISED - 0.25 - free) * support;
      armL.rotation.y = -0.6 * support;

      if (state.health !== undefined && !state.dead) {
        if (!bar) {
          bar = new THREE.Mesh(barGeo, barMat);
          bar.renderOrder = 5;
          group.add(bar);
        }
        bar.visible = true;
        bar.position.y = 2.15 * scale;
        bar.scale.set(Math.max(0.02, state.health) * 0.9, 0.09, 1);
        bar.quaternion.copy(group.quaternion).invert().multiply(camera.quaternion);
      } else if (bar) {
        bar.visible = false;
      }
    },
    dispose() {},
  };
}
