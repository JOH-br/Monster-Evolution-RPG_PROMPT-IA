/**
 * Atlas de sprites das partículas, desenhado por código (fase 28): nenhuma textura de fora.
 * Puro (sem Three.js): devolve os bytes RGBA, que o `particles.ts` embrulha numa DataTexture.
 * Grade de 4 × 4 quadros. Fumaça e chama têm 4 quadros cada (flipbook: a partícula troca de quadro pela vida).
 * O RGB guarda o sombreado (1 = cor cheia da partícula) e o alfa guarda a forma.
 */
import type { SpriteId } from '../../data/vfx';

export const ATLAS_GRADE = 4;

/** Primeiro quadro e quantidade de quadros de cada sprite. */
export const SPRITE_QUADROS: Record<SpriteId, { base: number; quadros: number }> = {
  brilho: { base: 0, quadros: 1 },
  faisca: { base: 1, quadros: 1 },
  gota: { base: 2, quadros: 1 },
  lasca: { base: 3, quadros: 1 },
  pena: { base: 4, quadros: 1 },
  estrela: { base: 5, quadros: 1 },
  fumaca: { base: 6, quadros: 4 },
  chama: { base: 10, quadros: 4 },
};

const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const suave = (a: number, b: number, x: number): number => {
  const k = clamp01((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};

/** Ruído de valor 2D com semente (hash inteiro), de 0 a 1. */
function hash(x: number, y: number, s: number): number {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function ruido(x: number, y: number, s: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi, s);
  const b = hash(xi + 1, yi, s);
  const c = hash(xi, yi + 1, s);
  const d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
/** Ruído em camadas (fbm) com 3 oitavas. */
function fbm(x: number, y: number, s: number): number {
  return ruido(x, y, s) * 0.55 + ruido(x * 2.1, y * 2.1, s + 7) * 0.3 + ruido(x * 4.3, y * 4.3, s + 13) * 0.15;
}

type Pixel = (u: number, v: number) => [number, number];

/** Cada quadro: (u, v) de -1 a 1, devolve [sombreado, alfa]. */
function desenhoDoQuadro(q: number): Pixel {
  switch (q) {
    case 0: // brilho: miolo claro e halo macio
      return (u, v) => {
        const d = Math.hypot(u, v);
        return [1, clamp01(Math.exp(-d * d * 5.5) * 1.05 - 0.02)];
      };
    case 1: // faísca: estrela fina de 4 pontas
      return (u, v) => {
        const d = Math.hypot(u, v);
        const raio = Math.min(Math.abs(u) * 0.12 + Math.abs(v), Math.abs(v) * 0.12 + Math.abs(u));
        const braco = clamp01(1 - raio * 9) * clamp01(1 - d);
        return [1, clamp01(Math.max(braco, Math.exp(-d * d * 30)))];
      };
    case 2: // gota: lágrima com reflexo
      return (u, v) => {
        const vy = v + 0.15;
        const larg = 0.5 * clamp01(1 - (vy + 0.55) * 0.7);
        const d = Math.hypot(u / Math.max(0.05, larg + 0.1), (vy - 0.15) / 0.75);
        const a = suave(1, 0.8, d);
        const brilho = Math.exp(-((u + 0.12) ** 2 + (vy - 0.3) ** 2) * 60);
        return [0.75 + brilho * 0.5, a];
      };
    case 3: // lasca: losango irregular com face clara e face escura
      return (u, v) => {
        const d = Math.abs(u) * 1.3 + Math.abs(v) * 0.9 + (ruido(u * 3 + 5, v * 3, 3) - 0.5) * 0.25;
        const a = suave(0.82, 0.74, d);
        return [u + v > 0 ? 1 : 0.62, a];
      };
    case 4: // pena: haste curva e barbas
      return (u, v) => {
        const hx = u - 0.18 * v * v;
        const larg = 0.34 * Math.sqrt(clamp01(1 - v * v));
        const corpo = suave(larg, larg * 0.8, Math.abs(hx)) * suave(1, 0.85, Math.abs(v));
        const haste = suave(0.05, 0.02, Math.abs(hx));
        const barbas = 0.8 + 0.2 * Math.sin((v + Math.abs(hx) * 0.8) * 40);
        return [Math.max(haste, barbas * 0.9), clamp01(corpo * 0.9 + haste * 0.3)];
      };
    case 5: // estrela de 5 pontas, macia
      return (u, v) => {
        const a = Math.atan2(v, u);
        const d = Math.hypot(u, v);
        const r = 0.45 + 0.35 * Math.pow(Math.abs(Math.cos((a * 5) / 2)), 3);
        return [1, clamp01(suave(r, r * 0.7, d) + Math.exp(-d * d * 14) * 0.6)];
      };
    default: {
      if (q >= 6 && q < 10) {
        // fumaça: nuvem fofa que se abre e afina ao longo dos 4 quadros
        const f = q - 6;
        return (u, v) => {
          const d = Math.hypot(u, v);
          const n = fbm(u * 2.2 + f * 0.7, v * 2.2 - f * 0.5, 11);
          const borda = 0.78 + f * 0.05;
          const a = suave(borda, borda - 0.45, d + (n - 0.5) * 0.55) * (1 - f * 0.18);
          return [0.72 + n * 0.45 - v * 0.12, clamp01(a)];
        };
      }
      // chama: língua que sobe; os quadros rolam o ruído para cima
      const f = q - 10;
      return (u, v) => {
        const vy = -v; // +1 é o topo
        const larg = 0.55 * clamp01(1 - (vy + 1) * 0.42) + 0.08;
        const n = fbm(u * 3, vy * 2.2 - f * 0.55, 23);
        const d = Math.abs(u) / larg + (n - 0.5) * 0.7;
        const corpo = suave(1, 0.55, d) * suave(1, 0.55, Math.abs(vy + 0.05) + (n - 0.5) * 0.4);
        const miolo = suave(0.6, 0.1, Math.hypot(u * 1.6, vy + 0.35));
        return [0.8 + miolo * 0.5, clamp01(corpo)];
      };
    }
  }
}

/** Desenha o atlas inteiro. `tam` é o lado de cada quadro em pixels. */
export function gerarAtlas(tam = 64): { largura: number; altura: number; dados: Uint8Array } {
  const lado = tam * ATLAS_GRADE;
  const dados = new Uint8Array(lado * lado * 4);
  for (let q = 0; q < ATLAS_GRADE * ATLAS_GRADE; q++) {
    const desenho = q < 14 ? desenhoDoQuadro(q) : null;
    const ox = (q % ATLAS_GRADE) * tam;
    // A linha 0 da DataTexture é a de baixo (v = 0): a primeira linha de quadros fica embaixo.
    const oy = Math.floor(q / ATLAS_GRADE) * tam;
    for (let y = 0; y < tam; y++) {
      for (let x = 0; x < tam; x++) {
        const u = ((x + 0.5) / tam) * 2 - 1;
        const v = ((y + 0.5) / tam) * 2 - 1;
        const [s, a] = desenho ? desenho(u, v) : [0, 0];
        // Borda do quadro sempre transparente: sem vazar para o vizinho no filtro linear.
        const borda = x === 0 || y === 0 || x === tam - 1 || y === tam - 1 ? 0 : 1;
        const k = ((oy + y) * lado + ox + x) * 4;
        const c = Math.round(clamp01(s) * 255);
        dados[k] = c;
        dados[k + 1] = c;
        dados[k + 2] = c;
        dados[k + 3] = Math.round(clamp01(a) * borda * 255);
      }
    }
  }
  return { largura: lado, altura: lado, dados };
}

/** Cobertura (soma do alfa, 0..1) de um quadro do atlas, para o teste. */
export function coberturaDoQuadro(atlas: { largura: number; dados: Uint8Array }, q: number): number {
  const tam = atlas.largura / ATLAS_GRADE;
  const ox = (q % ATLAS_GRADE) * tam;
  const oy = Math.floor(q / ATLAS_GRADE) * tam;
  let soma = 0;
  for (let y = 0; y < tam; y++) for (let x = 0; x < tam; x++) soma += atlas.dados[((oy + y) * atlas.largura + ox + x) * 4 + 3];
  return soma / (tam * tam * 255);
}
