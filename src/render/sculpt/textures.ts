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
    // Escamas sem serrilhado (fase 27): cada escama é um domo com a borda marcada, e a borda é macia (4 px), em
    // 4 amostras por pixel. Antes a borda era um degrau de um pixel para o outro e o relevo (derivada na tela)
    // mostrava os texels ampliados como quadradinhos.
    const s = 32;
    const step = 16;
    const R = s * 0.62;
    const borda = 4;
    const escama = (px: number, py: number): number => {
      let val = 0.05;
      // Fileiras de cima para baixo: a de baixo cobre a de cima, com mistura macia na borda.
      for (let j = Math.floor(py / step) - 2; j <= Math.floor(py / step) + 1; j++) {
        const cy = j * step;
        const off = ((j % 2) + 2) % 2 ? s / 2 : 0;
        const i = Math.round((px - off) / s);
        for (const ii of [i - 1, i, i + 1]) {
          const cx = ii * s + off;
          const d = wrapD(px, py, ((cx % SIZE) + SIZE) % SIZE, ((cy % SIZE) + SIZE) % SIZE);
          if (d > R + 1) continue;
          // Cobertura: dentro do raio e da metade de baixo para cima um pouco (as escamas se sobrepõem).
          let dy = py - cy;
          if (dy > SIZE / 2) dy -= SIZE;
          if (dy < -SIZE / 2) dy += SIZE;
          const a = (1 - smooth(R - borda, R, d)) * smooth(-R * 0.45, -R * 0.15, dy);
          if (a <= 0) continue;
          const k = d / R;
          const h = 0.06 + 0.62 * smooth(0.45, 0.97, k) - 0.05 * (1 - k * k);
          val += (h - val) * a;
        }
      }
      return val;
    };
    const amostras = [
      [0.25, 0.25],
      [0.75, 0.25],
      [0.25, 0.75],
      [0.75, 0.75],
    ];
    const bruto = new Float32Array(SIZE * SIZE);
    for (let y = 0; y < SIZE; y++)
      for (let x = 0; x < SIZE; x++) {
        let m = 0;
        for (const [ox, oy] of amostras) m += escama(x + ox, y + oy);
        bruto[y * SIZE + x] = m / amostras.length;
      }
    // Um desfoque leve (3×3, com a volta da borda) tira o resto do degrau.
    for (let y = 0; y < SIZE; y++)
      for (let x = 0; x < SIZE; x++) {
        let m = 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++)
            m += bruto[((y + dy + SIZE) % SIZE) * SIZE + ((x + dx + SIZE) % SIZE)] * (dx === 0 && dy === 0 ? 4 : dx === 0 || dy === 0 ? 2 : 1);
        v[y * SIZE + x] = m / 16;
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

/**
 * Amplia um padrão (com volta nas bordas) por Catmull-Rom: a altura fica lisa entre os pixels, então a derivada
 * que o relevo usa não vira degrau por texel. Sem isso, ampliado na tela, cada texel aparecia como um quadradinho
 * (as faixas do sombreado de desenho animado deixavam isso bem visível nas escamas).
 */
export function ampliarPadrao(v: Float32Array, n: number, k: number): Float32Array {
  const m = n * k;
  const out = new Float32Array(m * m);
  const at = (x: number, y: number) => v[(((y % n) + n) % n) * n + (((x % n) + n) % n)];
  const cr = (p0: number, p1: number, p2: number, p3: number, t: number) =>
    p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
  for (let y = 0; y < m; y++) {
    const fy = (y + 0.5) / k - 0.5;
    const y0 = Math.floor(fy);
    const ty = fy - y0;
    for (let x = 0; x < m; x++) {
      const fx = (x + 0.5) / k - 0.5;
      const x0 = Math.floor(fx);
      const tx = fx - x0;
      const l = [-1, 0, 1, 2].map((dy) => cr(at(x0 - 1, y0 + dy), at(x0, y0 + dy), at(x0 + 1, y0 + dy), at(x0 + 2, y0 + dy), tx));
      out[y * m + x] = Math.min(1, Math.max(0, cr(l[0], l[1], l[2], l[3], ty)));
    }
  }
  return out;
}

export function patternTexture(id: PatternId): THREE.DataTexture {
  const hit = PATTERN_CACHE.get(id);
  if (hit) return hit;
  // As escamas têm relevo: quatro vezes mais texels, lisos (o relevo das outras é zero).
  const k = id === 'escamas' ? 4 : 1;
  const n = SIZE * k;
  const v = k > 1 ? ampliarPadrao(patternValue(id), SIZE, k) : patternValue(id);
  const data = new Uint8Array(n * n * 4);
  // 16 bits de altura: R é o byte alto e G o baixo (o shader junta os dois).
  // B é o relevo já iluminado de cima (128 = plano): a borda de cima de cada escama clareia e a de baixo escurece.
  // Fica na textura, lisa, em vez de virar normal na tela: a derivada por bloco de 2×2 pixels, passando pela rampa
  // do sombreado de desenho animado, era o que dava o serrilhado ("pixelado") nas escamas.
  const passo = 2 * k;
  for (let i = 0; i < v.length; i++) {
    const h = Math.round(Math.min(1, Math.max(0, v[i])) * 65535);
    const x = i % n;
    const y = (i - x) / n;
    const relevo = id === 'escamas' ? (v[((y - passo + n) % n) * n + x] - v[((y + passo) % n) * n + x]) * 2.2 : 0;
    data[i * 4] = h >> 8;
    data[i * 4 + 1] = h & 255;
    data[i * 4 + 2] = Math.round(128 + Math.max(-127, Math.min(127, relevo * 127)));
    data[i * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.colorSpace = THREE.NoColorSpace;
  t.needsUpdate = true;
  PATTERN_CACHE.set(id, t);
  return t;
}

/**
 * Texturas de olho em uso, contadas por quem usa: cada rosto pega com eyeTexture() e devolve com soltarOlho().
 * Com rostos únicos, cada monstro pode ter um olho novo; sem a contagem o cache só cresceria. As que ninguém
 * usa ficam numa reserva pequena (a mesma criatura volta logo, por exemplo na troca de detalhe) e as mais
 * antigas da reserva são descartadas.
 */
const EYE_CACHE = new Map<string, { t: THREE.CanvasTexture; usos: number }>();
const EYE_KEY = new Map<THREE.Texture, string>();
/** Quantas texturas de olho sem uso ficam guardadas. */
export const OLHOS_DE_RESERVA = 12;

/** Devolve uma textura de olho pega com eyeTexture(). Sem uso e fora da reserva, ela é descartada. */
export function soltarOlho(t: THREE.Texture | null | undefined): void {
  const key = t && EYE_KEY.get(t);
  const e = key !== undefined && key !== null ? EYE_CACHE.get(key) : undefined;
  if (!e) return;
  e.usos = Math.max(0, e.usos - 1);
  if (e.usos > 0) return;
  // Vai para o fim da fila: a reserva descarta as que estão paradas há mais tempo.
  EYE_CACHE.delete(key!);
  EYE_CACHE.set(key!, e);
  let sobra = 0;
  for (const v of EYE_CACHE.values()) if (v.usos === 0) sobra++;
  for (const [k, v] of EYE_CACHE) {
    if (sobra <= OLHOS_DE_RESERVA) break;
    if (v.usos > 0) continue;
    EYE_CACHE.delete(k);
    EYE_KEY.delete(v.t);
    v.t.dispose();
    sobra--;
  }
}

/** Quantas texturas de olho existem agora (em uso e na reserva). */
export function texturasDeOlho(): { total: number; emUso: number } {
  let emUso = 0;
  for (const v of EYE_CACHE.values()) if (v.usos > 0) emUso++;
  return { total: EYE_CACHE.size, emUso };
}

export interface EyeLook {
  iris: number;
  /** Raio da íris, 0,55 a 0,9 do máximo. */
  irisSize?: number;
  pupil?: 'redonda' | 'fenda' | 'horizontal' | 'estrela';
  sclera?: number;
}

/**
 * Eye texture for a SphereGeometry: the iris faces +z (u = 0.25, v = 0.5).
 * Iris ring, darker rim, pupil (round, slit, bar or star) and two painted highlights (cartoon style).
 * Cada combinação de íris, pupila e esclera tem a sua textura, guardada para quem tiver o mesmo olho.
 * Quem pega devolve com soltarOlho() quando o rosto sai.
 */
export function eyeTexture(look: number | EyeLook): THREE.CanvasTexture {
  const L: EyeLook = typeof look === 'number' ? { iris: look } : look;
  const irisSize = L.irisSize ?? 0.72;
  const pupil = L.pupil ?? 'redonda';
  const scleraHex = L.sclera ?? 0xfbf8f2;
  const key = `${L.iris}|${irisSize.toFixed(2)}|${pupil}|${scleraHex}`;
  const hit = EYE_CACHE.get(key);
  if (hit) {
    hit.usos++;
    return hit.t;
  }
  const W = 512;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const scl = new THREE.Color(scleraHex);
  const dark = scl.r + scl.g + scl.b < 0.9;
  const sc = (k: number) => `#${scl.clone().multiplyScalar(k).getHexString()}`;
  const sclera = g.createLinearGradient(0, 0, 0, H);
  sclera.addColorStop(0, sc(dark ? 0.7 : 0.87));
  sclera.addColorStop(0.5, sc(1));
  sclera.addColorStop(1, sc(dark ? 0.7 : 0.87));
  g.fillStyle = sclera;
  g.fillRect(0, 0, W, H);
  const cx = W * 0.25;
  const cy = H * 0.5;
  const col = new THREE.Color(L.iris);
  const css = (k: number) => `#${col.clone().multiplyScalar(k).getHexString()}`;
  const ir = Math.round(56 * irisSize);
  // Esclera escura: a íris brilha (olhos de sombra e de chefe).
  if (dark) {
    const halo = g.createRadialGradient(cx, cy, ir * 0.8, cx, cy, ir * 1.6);
    halo.addColorStop(0, css(0.6));
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = halo;
    g.beginPath();
    g.arc(cx, cy, ir * 1.6, 0, Math.PI * 2);
    g.fill();
  }
  const grad = g.createRadialGradient(cx, cy, 4, cx, cy, ir);
  grad.addColorStop(0, css(1.3));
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
    g.moveTo(cx + Math.cos(a) * ir * 0.5, cy + Math.sin(a) * ir * 0.5);
    g.lineTo(cx + Math.cos(a) * (ir - 6), cy + Math.sin(a) * (ir - 6));
    g.stroke();
  }
  g.fillStyle = '#0c0a10';
  g.beginPath();
  const pr = ir * 0.42;
  if (pupil === 'fenda') g.ellipse(cx, cy, pr * 0.3, ir * 0.86, 0, 0, Math.PI * 2);
  else if (pupil === 'horizontal') g.roundRect(cx - ir * 0.74, cy - pr * 0.36, ir * 1.48, pr * 0.72, pr * 0.36);
  else if (pupil === 'estrela') {
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i / 10) * Math.PI * 2;
      const rr = i % 2 ? pr * 0.5 : pr * 1.25;
      if (i === 0) g.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      else g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    g.closePath();
  } else g.arc(cx, cy, pr, 0, Math.PI * 2);
  g.fill();
  if (pupil === 'estrela') {
    // A estrela tem um miolo colorido, para ler de longe.
    g.fillStyle = css(1.5);
    g.beginPath();
    g.arc(cx, cy, pr * 0.22, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = 'rgba(255,255,255,0.95)';
  g.beginPath();
  g.ellipse(cx - ir * 0.3, cy - ir * 0.3, ir * 0.22, ir * 0.17, -0.5, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.6)';
  g.beginPath();
  g.arc(cx + ir * 0.28, cy + ir * 0.28, ir * 0.1, 0, Math.PI * 2);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  EYE_CACHE.set(key, { t, usos: 1 });
  EYE_KEY.set(t, key);
  return t;
}
