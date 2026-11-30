// Coral Bay: Underworld - 3D buildings: textured towers, shopfronts, neon trim and rooftop signs
import * as THREE from 'three';
import { S, CURB, rng, createBuilder } from './geo.js';
import { facadeTextures, shopTextures, signTexture, helipadTexture } from './textures.js';

const PALETTES = {
  'Ocean Promenade': [0xffd9c2, 0xffc6d0, 0xbfeee6, 0xfff1d6, 0xf7b7a3],
  'Neon Palms': [0xf7a8c8, 0xc9b6ff, 0xffb59e, 0xffe2a8, 0xa9e3ff],
  'Downtown Spire': [0xcfd9e6, 0xaebcd0, 0xe6ecf2, 0x9fb4cc, 0xd8cfc4],
  'Marina Cay': [0xdff4f2, 0xbfe6ea, 0xffffff, 0xf3e3c8, 0xa8d8d0],
  'Industrial Docks': [0xc9a27e, 0xb98b6a, 0xa8a39a, 0xd2b48c, 0x8f9aa3],
};
const HEIGHT = { 'Downtown Spire': 1.75, 'Marina Cay': 1.15, 'Industrial Docks': 0.6 };
const WIN_W = 3.2; // metres per window
const FLOOR = 3.4; // metres per storey
const SHOP_H = 4.2;

export function createBuildings(scene, city) {
  const concrete = createBuilder();
  const glass = createBuilder();
  const shops = createBuilder();
  const roofs = createBuilder();
  const neon = createBuilder();
  const pads = createBuilder();
  const signs = new THREE.Group();
  const signGeo = new THREE.PlaneGeometry(1, 1);

  // Windowed walls around a box, snapped to whole windows and storeys.
  function facade(bd, x0, z0, x1, z1, y0, y1, color, r) {
    const floors = Math.max(1, Math.round((y1 - y0) / FLOOR));
    const v0 = Math.floor(r() * 8) / 8;
    const side = (xa, za, xb, zb) => {
      const n = Math.max(1, Math.round(Math.hypot(xb - xa, zb - za) / WIN_W));
      const u0 = Math.floor(r() * 8) / 8;
      bd.wall(xa, za, xb, zb, y0, y1, u0, u0 + n / 8, v0, v0 + floors / 8, color);
    };
    side(x0, z1, x1, z1);
    side(x1, z1, x1, z0);
    side(x1, z0, x0, z0);
    side(x0, z0, x0, z1);
  }

  function shopfront(x0, z0, x1, z1, y0, y1) {
    const side = (xa, za, xb, zb) => {
      const n = Math.max(1, Math.round(Math.hypot(xb - xa, zb - za) / 4));
      shops.wall(xa, za, xb, zb, y0, y1, 0, n / 4, 0, 1);
    };
    side(x0, z1, x1, z1);
    side(x1, z1, x1, z0);
    side(x1, z0, x0, z0);
    side(x0, z0, x0, z1);
  }

  city.buildings.forEach((b, index) => {
    const r = rng(1000 + index * 77);
    const palette = PALETTES[b.district] || PALETTES['Ocean Promenade'];
    const docks = b.district === 'Industrial Docks';
    const base = (9 + (b.height3D - 50) * 0.3) * (HEIGHT[b.district] || 1);
    const alongX = b.w >= b.h;
    const parts = (alongX ? b.w : b.h) * S > 24 ? 2 + (r() < 0.45 ? 1 : 0) : 1;
    const shares = Array.from({ length: parts }, () => 1 + (r() - 0.5) * 0.5);
    const total = shares.reduce((a, v) => a + v, 0);
    let run = 0;
    let padDone = !b.roofDetails.some((d) => d.type === 'helipad');

    for (let k = 0; k < parts; k++) {
      const a0 = run / total;
      run += shares[k];
      const a1 = run / total;
      const x0 = (alongX ? b.x + b.w * a0 : b.x) * S;
      const x1 = (alongX ? b.x + b.w * a1 : b.x + b.w) * S;
      const z0 = (alongX ? b.y : b.y + b.h * a0) * S;
      const z1 = (alongX ? b.y + b.h : b.y + b.h * a1) * S;
      const H = CURB + Math.max(7.5, base * (0.6 + r() * 0.8));
      const color = palette[(r() * palette.length) | 0];
      const isGlass = (b.district === 'Downtown Spire' && r() < 0.7) || (b.district === 'Marina Cay' && r() < 0.35);
      const bd = isGlass ? glass : concrete;

      let y = CURB;
      if (!docks) {
        shopfront(x0, z0, x1, z1, CURB, CURB + SHOP_H);
        y = CURB + SHOP_H;
        if (b.district === 'Neon Palms' || r() < 0.4) neon.walls(x0 - 0.07, z0 - 0.07, x1 + 0.07, z1 + 0.07, y - 0.12, y + 0.12, 1, 1, b.trimColor, 2.4);
      }

      // Roof box in world space; tall parts step back above a podium.
      let rx0 = x0;
      let rz0 = z0;
      let rx1 = x1;
      let rz1 = z1;
      if (H - CURB > 22 && Math.min(x1 - x0, z1 - z0) > 9) {
        const yP = y + FLOOR * (2 + ((r() * 2) | 0));
        facade(bd, x0, z0, x1, z1, y, yP, color, r);
        roofs.flat(x0, z0, x1, z1, yP, 1, 0x6f747c);
        const ix = (x1 - x0) * (0.1 + r() * 0.08);
        const iz = (z1 - z0) * (0.1 + r() * 0.08);
        rx0 += ix;
        rx1 -= ix;
        rz0 += iz;
        rz1 -= iz;
        y = yP;
      }
      facade(bd, rx0, rz0, rx1, rz1, y, H, color, r);
      roofs.flat(rx0, rz0, rx1, rz1, H, 1, 0x6f747c);
      neon.walls(rx0 - 0.07, rz0 - 0.07, rx1 + 0.07, rz1 + 0.07, H - 0.5, H - 0.18, 1, 1, b.trimColor, 2.4);

      // Rooftop plant and, on the tallest towers, a helipad.
      const units = 1 + ((r() * 3) | 0);
      for (let u = 0; u < units; u++) {
        const ux = rx0 + 1 + r() * Math.max(0.1, rx1 - rx0 - 4);
        const uz = rz0 + 1 + r() * Math.max(0.1, rz1 - rz0 - 3.4);
        roofs.box(ux, uz, ux + 1.8, uz + 1.3, H, H + 0.9 + r() * 0.5, 0x8a9099);
      }
      if (!padDone && Math.min(rx1 - rx0, rz1 - rz0) > 7) {
        const cx = (rx0 + rx1) / 2;
        const cz = (rz0 + rz1) / 2;
        pads.decal(cx - 3, cz - 3, cx + 3, cz + 3, H + 0.03);
        padDone = true;
      }

      // The building's name in neon, on both street faces of its first part.
      if (k === 0) {
        const map = signTexture(b.name, b.trimColor);
        const material = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false });
        material.color.setScalar(2.2);
        const span = alongX ? x1 - x0 : z1 - z0;
        const w = Math.min(span * 0.82, 11);
        const sy = docks ? Math.min(H - 1.6, CURB + 6) : CURB + SHOP_H + 1.5;
        const faces = alongX
          ? [[(x0 + x1) / 2, z1 + 0.09, 0], [(x0 + x1) / 2, z0 - 0.09, Math.PI]]
          : [[x1 + 0.09, (z0 + z1) / 2, Math.PI / 2], [x0 - 0.09, (z0 + z1) / 2, -Math.PI / 2]];
        for (const [sx, sz, turn] of faces) {
          const m = new THREE.Mesh(signGeo, material);
          m.scale.set(w, (w * 96) / 512, 1);
          m.position.set(sx, sy, sz);
          m.rotation.y = turn;
          signs.add(m);
        }
      }
    }
  });

  const lit = (t, extra) =>
    new THREE.MeshStandardMaterial({
      map: t.map, emissiveMap: t.emissiveMap, emissive: 0xffffff, emissiveIntensity: 1.7, vertexColors: true, roughness: 0.82, ...extra,
    });
  const add = (builder, material, cast = true) => {
    if (builder.empty) return;
    const m = new THREE.Mesh(builder.build(), material);
    m.castShadow = cast;
    m.receiveShadow = true;
    scene.add(m);
  };
  add(concrete, lit(facadeTextures('concrete', 3)));
  add(glass, lit(facadeTextures('glass', 9), { roughness: 0.3, metalness: 0.15 }));
  add(shops, lit(shopTextures(17), { emissiveIntensity: 0.95, vertexColors: false, roughness: 0.45 }));
  add(roofs, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  add(neon, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), false);
  add(pads, new THREE.MeshStandardMaterial({ map: helipadTexture(), roughness: 0.9 }), false);
  scene.add(signs);
}
