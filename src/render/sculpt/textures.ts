/**
 * Procedural canvas textures (phase 16): tileable skin patterns and the eye.
 * Everything is drawn here at runtime; no image files, nothing downloaded.
 */
import * as THREE from 'three';
import type { PatternId } from './recipes';

const SIZE = 256;

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** Distance on a wrapping square (for tileable dots). */
const wrapD = (ax: number, ay: number, bx: number, by: number) => {
  let dx = Math.abs(ax - bx);
  let dy = Math.abs(ay - by);
  if (dx > SIZE / 2) dx = SIZE - dx;
  if (dy > SIZE / 2) dy = SIZE - dy;
  return Math.hypot(dx, dy);
};

/** Pattern value 0..1 per pixel: 1 = mark (darker, raised). */
export function patternValue(id: PatternId, seed = 7): Float32Array {
  const v = new Float32Array(SIZE * SIZE);
  const r = rng(seed);
  const TAU = Math.PI * 2;
  if (id === 'listras') {
    for (let y = 0; y < SIZE; y++)
      for (let x = 0; x < SIZE; x++) {
        const u = x / SIZE;
        const w = y / SIZE;
        const s = Math.sin(u * TAU * 3 + Math.sin(w * TAU * 2) * 1.1 + Math.sin(w * TAU * 5) * 0.25);
        v[y * SIZE + x] = smooth(0.35, 0.6, s);
      }
  } else if (id === 'manchas' || id === 'pintas') {
    const big = id === 'manchas';
    const dots = Array.from({ length: big ? 12 : 20 }, () => [r() * SIZE, r() * SIZE, big ? 16 + r() * 26 : 5 + r() * 8]);
    for (let y = 0; y < SIZE; y++)
      for (let x = 0; x < SIZE; x++) {
        let m = 0;
        for (const [cx, cy, cr] of dots) {
          // Wobbly edges so the spots look painted, not stamped.
          const a = Math.atan2(y - cy, x - cx);
          const rr = cr * (1 + 0.18 * Math.sin(a * 3 + cx) + 0.1 * Math.sin(a * 5 + cy));
          const d = wrapD(x, y, cx, cy);
          m = Math.max(m, big ? 1 - smooth(rr * 0.8, rr, d) : 1 - smooth(rr * 0.65, rr, d));
          // Rosette ring around the small dots.
          if (!big) m = Math.max(m, (1 - smooth(1.2, 2.6, Math.abs(d - rr * 1.6))) * 0.6);
        }
        v[y * SIZE + x] = m;
      }
  } else if (id === 'escamas') {
    const s = 32;
    const step = 16;
    for (let y = 0; y < SIZE; y++)
      for (let x = 0; x < SIZE; x++) {
        let val = 0;
        // Rows overlap downwards: the last row that covers the pixel wins.
        for (let j = Math.floor(y / step) - 2; j <= Math.floor(y / step) + 1; j++) {
          const cy = j * step;
          const off = ((j % 2) + 2) % 2 ? s / 2 : 0;
          const i = Math.round((x - off) / s);
          for (const ii of [i - 1, i, i + 1]) {
            const cx = ii * s + off;
            const d = wrapD(x, y, ((cx % SIZE) + SIZE) % SIZE, ((cy % SIZE) + SIZE) % SIZE);
            if (d < s * 0.62 && y >= cy - 2) val = smooth(0.55, 1, d / (s * 0.62)) * 0.62 + (1 - d / (s * 0.62)) * 0.06;
          }
        }
        v[y * SIZE + x] = val;
      }
  } else {
    // 'nenhum': soft cloudy noise, barely visible.
    const blobs = Array.from({ length: 30 }, () => [r() * SIZE, r() * SIZE, 20 + r() * 40]);
    for (let y = 0; y < SIZE; y++)
      for (let x = 0; x < SIZE; x++) {
        let m = 0;
        for (const [cx, cy, cr] of blobs) m += Math.max(0, 1 - wrapD(x, y, cx, cy) / cr) * 0.25;
        v[y * SIZE + x] = Math.min(1, m) * 0.35;
      }
  }
  return v;
}

const PATTERN_CACHE = new Map<PatternId, THREE.DataTexture>();

export function patternTexture(id: PatternId): THREE.DataTexture {
  const hit = PATTERN_CACHE.get(id);
  if (hit) return hit;
  const v = patternValue(id);
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let i = 0; i < v.length; i++) {
    const b = Math.round(v[i] * 255);
    data[i * 4] = b;
    data[i * 4 + 1] = b;
    data[i * 4 + 2] = b;
    data[i * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.colorSpace = THREE.NoColorSpace;
  t.needsUpdate = true;
  PATTERN_CACHE.set(id, t);
  return t;
}

const EYE_CACHE = new Map<number, THREE.CanvasTexture>();

/**
 * Eye texture for a SphereGeometry: the iris faces +z (u = 0.25, v = 0.5).
 * Iris ring, darker rim, pupil and two painted highlights (cartoon style).
 */
export function eyeTexture(iris: number): THREE.CanvasTexture {
  const hit = EYE_CACHE.get(iris);
  if (hit) return hit;
  const W = 512;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const sclera = g.createLinearGradient(0, 0, 0, H);
  sclera.addColorStop(0, '#d9d4cc');
  sclera.addColorStop(0.5, '#fbf8f2');
  sclera.addColorStop(1, '#d9d4cc');
  g.fillStyle = sclera;
  g.fillRect(0, 0, W, H);
  const cx = W * 0.25;
  const cy = H * 0.5;
  const col = new THREE.Color(iris);
  const css = (k: number) => `#${col.clone().multiplyScalar(k).getHexString()}`;
  const ir = 40;
  const grad = g.createRadialGradient(cx, cy, 4, cx, cy, ir);
  grad.addColorStop(0, css(1.25));
  grad.addColorStop(0.55, css(1));
  grad.addColorStop(0.9, css(0.55));
  grad.addColorStop(1, '#14101a');
  g.fillStyle = grad;
  g.beginPath();
  g.arc(cx, cy, ir, 0, Math.PI * 2);
  g.fill();
  // Fibres in the iris.
  g.strokeStyle = 'rgba(255,255,255,0.12)';
  g.lineWidth = 1.5;
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * 20, cy + Math.sin(a) * 20);
    g.lineTo(cx + Math.cos(a) * (ir - 6), cy + Math.sin(a) * (ir - 6));
    g.stroke();
  }
  g.fillStyle = '#0c0a10';
  g.beginPath();
  g.arc(cx, cy, 17, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.95)';
  g.beginPath();
  g.ellipse(cx - 12, cy - 12, 9, 7, -0.5, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.6)';
  g.beginPath();
  g.arc(cx + 11, cy + 11, 4, 0, Math.PI * 2);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  EYE_CACHE.set(iris, t);
  return t;
}
