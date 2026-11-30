// Coral Bay: Underworld - Procedural textures (drawn at load, nothing fetched)
import * as THREE from 'three';
import { rng } from './geo.js';

let anisotropy = 4;
export function setAnisotropy(value) {
  anisotropy = value;
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function tex(c, repeat = true) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropy;
  return t;
}

function speckle(g, w, h, r, count, alpha) {
  for (let i = 0; i < count; i++) {
    const v = r() < 0.5 ? 0 : 255;
    g.fillStyle = `rgba(${v},${v},${v},${r() * alpha})`;
    const s = 1 + r() * 3;
    g.fillRect(r() * w, r() * h, s, s);
  }
}

// A tile of 8 x 8 windows. kind: 'concrete' (punched windows) or 'glass' (curtain wall).
export function facadeTextures(kind, seed) {
  const r = rng(seed);
  const N = 8;
  const P = 64;
  const size = N * P;
  const [c, g] = canvas(size, size);
  const [e, ge] = canvas(size, size);
  const glass = kind === 'glass';

  g.fillStyle = glass ? '#b9c6d4' : '#efe9df';
  g.fillRect(0, 0, size, size);
  speckle(g, size, size, r, 2500, 0.06);
  ge.fillStyle = '#000';
  ge.fillRect(0, 0, size, size);

  const side = glass ? 3 : 13;
  const top = glass ? 4 : 13;
  const bottom = glass ? 7 : 17;
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const x = i * P + side;
      const y = j * P + top;
      const w = P - side * 2;
      const h = P - top - bottom;
      const grad = g.createLinearGradient(0, y, 0, y + h);
      grad.addColorStop(0, glass ? '#5d7d9c' : '#33485c');
      grad.addColorStop(1, glass ? '#2c4660' : '#1a2733');
      g.fillStyle = grad;
      g.fillRect(x, y, w, h);
      if (!glass) {
        g.fillStyle = 'rgba(255,255,255,0.5)';
        g.fillRect(x - 3, y - 4, w + 6, 4);
        g.fillStyle = 'rgba(0,0,0,0.22)';
        g.fillRect(x - 3, y + h, w + 6, 4);
        g.fillStyle = 'rgba(255,255,255,0.18)';
        g.fillRect(x + w / 2 - 1, y, 2, h);
      }
      if (r() < (glass ? 0.3 : 0.4)) {
        const level = 0.55 + r() * 0.45;
        ge.fillStyle = r() < 0.78
          ? `rgba(255,${(185 + r() * 45) | 0},${(105 + r() * 60) | 0},${level})`
          : `rgba(185,220,255,${level})`;
        ge.fillRect(x, y, w, h);
        ge.fillStyle = 'rgba(0,0,0,0.4)';
        ge.fillRect(x, y, w, h * r() * 0.55);
      }
    }
    g.fillStyle = 'rgba(0,0,0,0.12)';
    g.fillRect(0, j * P + P - 3, size, 3);
  }
  return { map: tex(c), emissiveMap: tex(e) };
}

// Street-level shopfronts: four bays, each a lit sign, a striped awning and a display window with a door.
export function shopTextures(seed) {
  const r = rng(seed);
  const B = 256; // pixels per bay
  const [c, g] = canvas(B * 4, B);
  const [e, ge] = canvas(B * 4, B);
  const colors = ['#ff5d8f', '#18c7c1', '#ffb347', '#7b61ff', '#ff7b54', '#3ddc97'];
  g.fillStyle = '#d8d0c4';
  g.fillRect(0, 0, B * 4, B);
  speckle(g, B * 4, B, r, 2600, 0.07);
  ge.fillStyle = '#000';
  ge.fillRect(0, 0, B * 4, B);
  for (let i = 0; i < 4; i++) {
    const x = i * B;
    const color = colors[(r() * colors.length) | 0];
    const warm = r() < 0.7;

    // Sign board with glowing lettering
    g.fillStyle = '#20242c';
    g.fillRect(x + 8, 10, B - 16, 34);
    ge.fillStyle = color;
    let lx = x + 24;
    while (lx < x + B - 44) {
      const lw = 8 + r() * 16;
      ge.fillRect(lx, 19, lw, 16);
      lx += lw + 5 + (r() < 0.25 ? 12 : 0);
    }

    // Awning
    g.fillStyle = color;
    g.fillRect(x + 6, 46, B - 12, 34);
    g.fillStyle = 'rgba(255,255,255,0.4)';
    for (let k = 0; k < 6; k++) g.fillRect(x + 6 + k * 41, 46, 20, 34);
    g.fillStyle = 'rgba(0,0,0,0.28)';
    g.fillRect(x + 6, 76, B - 12, 6);

    // Window and door, framed in dark metal
    g.fillStyle = '#141c24';
    g.fillRect(x + 14, 84, B - 28, 142);
    g.fillStyle = '#2b2b2b';
    g.fillRect(x, 226, B, 30);
    const glow = ge.createLinearGradient(0, 88, 0, 222);
    glow.addColorStop(0, warm ? 'rgba(255,220,160,0.92)' : 'rgba(180,235,255,0.92)');
    glow.addColorStop(1, warm ? 'rgba(255,150,70,0.5)' : 'rgba(90,170,255,0.5)');
    ge.fillStyle = glow;
    ge.fillRect(x + 20, 88, 150, 134);
    ge.fillRect(x + 182, 88, 54, 138);

    // Goods on display: shelves and figures in silhouette
    ge.fillStyle = 'rgba(0,0,0,0.5)';
    ge.fillRect(x + 20, 150, 150, 4);
    for (let k = 0; k < 5; k++) {
      const w = 12 + r() * 16;
      const h = 14 + r() * 26;
      ge.fillRect(x + 24 + k * 29 + r() * 6, 150 - h, w, h);
    }
    for (let k = 0; k < 3; k++) {
      const fx = x + 40 + k * 48 + r() * 10;
      ge.beginPath();
      ge.arc(fx, 172, 7, 0, Math.PI * 2);
      ge.fill();
      ge.fillRect(fx - 9, 180, 18, 42);
    }
    // Door: darker glass, a handle
    ge.fillStyle = 'rgba(0,0,0,0.38)';
    ge.fillRect(x + 182, 88, 54, 138);
    ge.fillStyle = 'rgba(0,0,0,0.7)';
    ge.fillRect(x + 188, 150, 4, 26);
    ge.fillRect(x + 94, 88, 4, 62);
  }
  return { map: tex(c), emissiveMap: tex(e) };
}

export function asphaltTexture() {
  const r = rng(11);
  const [c, g] = canvas(512, 512);
  g.fillStyle = '#3b3e45';
  g.fillRect(0, 0, 512, 512);
  speckle(g, 512, 512, r, 22000, 0.16);
  g.strokeStyle = 'rgba(15,15,18,0.45)';
  g.lineWidth = 1.2;
  for (let i = 0; i < 14; i++) {
    let x = r() * 512;
    let y = r() * 512;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 7; k++) {
      x += (r() - 0.5) * 70;
      y += (r() - 0.5) * 70;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  for (let i = 0; i < 9; i++) {
    g.fillStyle = `rgba(20,20,24,${0.08 + r() * 0.1})`;
    g.beginPath();
    g.ellipse(r() * 512, r() * 512, 20 + r() * 50, 10 + r() * 26, r() * 3, 0, Math.PI * 2);
    g.fill();
  }
  return tex(c);
}

export function pavementTexture() {
  const r = rng(23);
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#b8b0a3';
  g.fillRect(0, 0, 256, 256);
  for (let j = 0; j < 4; j++) {
    for (let i = 0; i < 4; i++) {
      const v = (r() * 22) | 0;
      g.fillStyle = `rgba(${v},${v},${v},0.16)`;
      g.fillRect(i * 64, j * 64, 64, 64);
    }
  }
  speckle(g, 256, 256, r, 5000, 0.1);
  g.strokeStyle = 'rgba(60,54,46,0.55)';
  g.lineWidth = 2;
  for (let k = 0; k <= 256; k += 64) {
    g.beginPath();
    g.moveTo(k, 0);
    g.lineTo(k, 256);
    g.moveTo(0, k);
    g.lineTo(256, k);
    g.stroke();
  }
  return tex(c);
}

export function sandTexture() {
  const r = rng(37);
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#e6c88f';
  g.fillRect(0, 0, 256, 256);
  speckle(g, 256, 256, r, 9000, 0.12);
  return tex(c);
}

export function grassTexture() {
  const r = rng(41);
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#5f8f45';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 60; i++) {
    g.fillStyle = `rgba(${r() < 0.5 ? '40,80,30' : '150,180,90'},${0.05 + r() * 0.08})`;
    g.beginPath();
    g.ellipse(r() * 256, r() * 256, 12 + r() * 30, 8 + r() * 20, r() * 3, 0, Math.PI * 2);
    g.fill();
  }
  speckle(g, 256, 256, r, 9000, 0.1);
  return tex(c);
}

// A soft round glow: particles, lamp halos, headlight pools.
export function glowTexture() {
  const [c, g] = canvas(128, 128);
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return tex(c, false);
}

// Neon lettering for a building's sign.
export function signTexture(text, color) {
  const [c, g] = canvas(512, 96);
  g.font = '900 54px "Arial Black", Impact, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let size = 54;
  while (g.measureText(text).width > 480 && size > 18) {
    size -= 2;
    g.font = `900 ${size}px "Arial Black", Impact, sans-serif`;
  }
  g.shadowColor = color;
  g.shadowBlur = 18;
  g.fillStyle = color;
  g.fillText(text, 256, 50);
  g.fillText(text, 256, 50);
  g.shadowBlur = 0;
  g.fillStyle = 'rgba(255,255,255,0.5)'; // a hot core, still tinted
  g.fillText(text, 256, 50);
  return tex(c, false);
}

export function helipadTexture() {
  const [c, g] = canvas(256, 256);
  g.fillStyle = '#3a3f47';
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#ffd60a';
  g.lineWidth = 12;
  g.beginPath();
  g.arc(128, 128, 104, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = '#ffd60a';
  g.font = '900 150px Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('H', 128, 138);
  return tex(c, false);
}
