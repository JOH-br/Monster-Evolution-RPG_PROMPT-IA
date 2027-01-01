/**
 * Onde cada peça do rosto fica (código puro, sem three): olhos por quantidade e forma, e a malha de detalhes do rosto
 * (nariz de botão, narinas, bigodes, marcas e sardas) projetada na pele. Serve ao modelo esculpido e ao GLB.
 * Unidades: as posições de olho são em raios da cabeça, relativas ao centro dela; a malha sai em metros, relativa ao centro.
 * Eixos: y para cima, +z para a frente (o rosto), x para a esquerda do monstro.
 */
import { mulberry32 } from '../../core/rng';
import { emptyMesh, hexLinear, tube, type MeshData, type V3 } from './field';
import { EYE_SHAPE_LOOK, type FaceGenome } from './faceGenome';

/** Proporção da cabeça-base (elipsoide) usada pelos dois caminhos: largura, altura, profundidade. */
export const HEAD_SCALE: V3 = [1, 0.94, 0.96];

export interface EyePlace {
  /** Centro do olho em raios da cabeça. */
  x: number;
  y: number;
  z: number;
  /** Raio do olho em raios da cabeça. */
  r: number;
  /** −1 direita, 1 esquerda, 0 no meio (ciclope, terceiro olho). */
  side: number;
  /** Proporção do globo (largura, altura) e inclinação. */
  sx: number;
  sy: number;
  tilt: number;
  /** Tem sobrancelha em cima. */
  brow: boolean;
}

/** Frente da cabeça-base (elipsoide HEAD_SCALE), em raios. */
export const headFrontZ = (x: number, y: number): number => HEAD_SCALE[2] * Math.sqrt(Math.max(0.02, 1 - (x / HEAD_SCALE[0]) ** 2 - (y / HEAD_SCALE[1]) ** 2));

/**
 * Olhos de um rosto. `baseR` é o raio de olho padrão do estágio (em raios da cabeça): olhos grandes no filhote,
 * mais estreitos no adulto.
 */
export function eyePlaces(f: FaceGenome, baseR: number): EyePlace[] {
  const e = f.eyes;
  const [sx, sy] = EYE_SHAPE_LOOK[e.shape];
  const r = baseR * e.size;
  const sink = 0.035;
  const at = (x: number, y: number, rr: number, side: number, brow: boolean, tilt = e.tilt): EyePlace => ({
    x,
    y,
    z: headFrontZ(x, y) - sink - rr * 0.08,
    r: rr,
    side,
    sx,
    sy,
    tilt: side === 0 ? 0 : tilt,
    brow,
  });
  // Os olhos não se encostam: o espaçamento mínimo cresce com o raio (e com a largura da forma).
  const ext = (rr: number) => rr * (sx * Math.abs(Math.cos(e.tilt)) + sy * Math.abs(Math.sin(e.tilt)));
  const spacing = Math.max(e.spacing, ext(r) * 1.02 + 0.03);
  switch (e.count) {
    case 1:
      return [at(0, e.height + 0.04, Math.min(0.5, r * 1.5), 0, true)];
    case 3: {
      const lower = e.height - 0.02;
      const top = Math.min(0.62, lower + r * sy + r * 0.62 + 0.08);
      return [at(spacing, lower, r, 1, true), at(-spacing, lower, r, -1, true), at(0, top, r * 0.6, 0, false)];
    }
    case 4: {
      const rr = r * 0.88;
      const s2 = Math.max(spacing * 0.92, ext(rr) + 0.02);
      const lower = e.height - 0.06;
      const upper = Math.min(0.6, lower + rr * sy + rr * 0.62 + 0.06);
      return [at(s2, lower, rr, 1, false), at(-s2, lower, rr, -1, false), at(s2 * 0.8, upper, rr * 0.62, 1, true), at(-s2 * 0.8, upper, rr * 0.62, -1, true)];
    }
    default:
      return [at(spacing, e.height, r, 1, true), at(-spacing, e.height, r, -1, true)];
  }
}

/** Distância da pele à frente do centro da cabeça (em metros), numa posição (x, y) relativa ao centro. */
export type SkinProbe = (x: number, y: number) => number;

export interface FaceAnchors {
  /** Altura da boca (em raios) e ponta do nariz (x, y em raios), se houver. */
  mouthY: number;
  noseTip: [number, number] | null;
  /** Centro das bochechas/focinho, onde nascem os bigodes (em raios). */
  muzzle: [number, number];
}

const lin = (hex: number): V3 => hexLinear(hex);
/** Clareia uma cor escura (mistura com branco até ter luz suficiente). */
function lightTone(hex: number): number {
  const l = (((hex >> 16) & 255) + ((hex >> 8) & 255) + (hex & 255)) / 765;
  if (l > 0.45) return hex;
  const t = Math.min(1, (0.6 - l) / 0.6);
  const ch = (s: number) => Math.round(((hex >> s) & 255) + (255 - ((hex >> s) & 255)) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

/**
 * Malha de detalhes do rosto. Tudo o que é pequeno demais para o campo de distância (que tem ~3,5 cm de célula no alto)
 * vem aqui, em geometria exata, e custa uma chamada de desenho por criatura.
 */
export function faceDeco(f: FaceGenome, r: number, eyes: EyePlace[], anchors: FaceAnchors, probe: SkinProbe): MeshData {
  const out = emptyMesh();
  const lift = r * 0.022;
  /** Ponto na pele (em metros, relativo ao centro) e a normal aproximada, a partir de (x, y) em raios. */
  const onSkin = (x: number, y: number): { p: V3; n: V3 } => {
    const X = x * r;
    const Y = y * r;
    const z = probe(X, Y);
    const e = r * 0.04;
    const dzx = (probe(X + e, Y) - probe(X - e, Y)) / (2 * e);
    const dzy = (probe(X, Y + e) - probe(X, Y - e)) / (2 * e);
    const nl = Math.hypot(dzx, dzy, 1);
    const n: V3 = [-dzx / nl, -dzy / nl, 1 / nl];
    return { p: [X + n[0] * lift, Y + n[1] * lift, z + n[2] * lift], n };
  };
  const push = (p: V3, n: V3, c: V3) => {
    out.pos.push(...p);
    out.nor.push(...n);
    out.col.push(...c);
    out.mask.push(0);
    out.glow.push(0);
    out.skinI.push(0, 0, 0, 0);
    out.skinW.push(1, 0, 0, 0);
  };
  /**
   * Mancha na pele com contorno estrelado em volta de (cx, cy): `rad(a)` dá o raio (em raios) no ângulo a.
   * Grade polar (3 anéis × 18 fatias), cada vértice projetado na pele: a mancha acompanha a curva do rosto.
   */
  const blob = (cx: number, cy: number, rad: (a: number) => number, color: number) => {
    const c = lin(color);
    // Mais anéis nas manchas grandes: a grade acompanha as bordas das órbitas sem afundar.
    const big = Math.max(rad(0), rad(Math.PI / 2), rad(Math.PI), rad(-Math.PI / 2));
    const SEG = big > 0.15 ? 32 : 18;
    const RINGS = big > 0.15 ? 7 : big > 0.06 ? 4 : 2;
    const base = out.pos.length / 3;
    const mid = onSkin(cx, cy);
    push(mid.p, mid.n, c);
    for (let k = 1; k <= RINGS; k++)
      for (let s = 0; s < SEG; s++) {
        const a = (s / SEG) * Math.PI * 2;
        const rr = (rad(a) * k) / RINGS;
        const v = onSkin(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
        push(v.p, v.n, c);
      }
    const ring = (k: number, s: number) => base + 1 + (k - 1) * SEG + (s % SEG);
    for (let s = 0; s < SEG; s++) out.idx.push(base, ring(1, s), ring(1, s + 1));
    for (let k = 1; k < RINGS; k++)
      for (let s = 0; s < SEG; s++) {
        const a = ring(k, s);
        const b = ring(k, s + 1);
        const cc = ring(k + 1, s + 1);
        const d = ring(k + 1, s);
        out.idx.push(a, d, cc, a, cc, b);
      }
  };
  const ellipse = (cx: number, cy: number, rx: number, ry: number, rot: number, color: number) =>
    blob(
      cx,
      cy,
      (a) => {
        const ca = Math.cos(a - rot);
        const sa = Math.sin(a - rot);
        return 1 / Math.sqrt((ca / rx) ** 2 + (sa / ry) ** 2);
      },
      color,
    );
  const ball = (x: number, y: number, rad: number, color: number, sx = 1, sy = 1) => {
    const s = onSkin(x, y);
    const c = lin(color);
    const rr = rad * r;
    // Uma esfera achatada na pele: tubo curto de cúpula dos dois lados.
    const back: V3 = [s.p[0] - s.n[0] * rr * 0.6, s.p[1] - s.n[1] * rr * 0.6, s.p[2] - s.n[2] * rr * 0.6];
    const front: V3 = [s.p[0] + s.n[0] * rr * 0.25, s.p[1] + s.n[1] * rr * 0.25, s.p[2] + s.n[2] * rr * 0.25];
    const before = out.pos.length / 3;
    tube({ pts: [back, front], radii: [rr * 0.85, rr], color: c, bone: 0, sides: 12, round: true }, out);
    if (sx !== 1 || sy !== 1)
      for (let i = before; i < out.pos.length / 3; i++) {
        out.pos[i * 3] = s.p[0] + (out.pos[i * 3] - s.p[0]) * sx;
        out.pos[i * 3 + 1] = s.p[1] + (out.pos[i * 3 + 1] - s.p[1]) * sy;
      }
  };
  const rng = mulberry32(f.marks.seed + 17);
  const m = f.marks;
  const two = [1, -1];
  const mainEyes = eyes.filter((e) => e.side !== 0 || eyes.length === 1);

  // ---------- marcas ----------
  switch (m.style) {
    case 'bochechas':
      for (const s of two) ellipse(s * 0.56, anchors.mouthY + 0.2, 0.17, 0.11, s * 0.15, m.color);
      break;
    case 'sardas':
      for (const s of two)
        for (let i = 0; i < 6; i++) {
          const a = rng() * Math.PI * 2;
          const d = Math.sqrt(rng()) * 0.16;
          ellipse(s * 0.47 + Math.cos(a) * d, anchors.mouthY + 0.26 + Math.sin(a) * d * 0.7, 0.028, 0.024, 0, m.color);
        }
      break;
    case 'mascara':
      // Máscara: uma mancha larga em volta de cada olho, ligadas por uma ponte sobre o nariz.
      for (const e of mainEyes) ellipse(e.x * 1.05, e.y + 0.02, e.r * e.sx * 1.55 + 0.06, e.r * e.sy * 1.35 + 0.05, e.side * (0.2 + e.tilt * 0.5), m.color);
      if (mainEyes.length >= 2) ellipse(0, mainEyes[0].y + 0.05, Math.abs(mainEyes[0].x) * 0.7, 0.09, 0, m.color);
      break;
    case 'listras':
      for (const s of two)
        for (let i = 0; i < 3; i++) ellipse(s * (0.66 + i * 0.04), anchors.mouthY + 0.34 + i * 0.15, 0.17 - i * 0.02, 0.032, s * (0.35 + i * 0.12), m.color);
      ellipse(0, 0.66, 0.035, 0.16, 0, m.color);
      break;
    case 'lagrimas':
      for (const e of mainEyes) {
        const y0 = e.y - e.r * e.sy - 0.05;
        // Lágrima é clara (brilho, gelo, tinta de palhaço), nunca escura: escura parece machucado.
        const tear = lightTone(m.color);
        ellipse(e.x * 1.04, y0 - 0.11, 0.035, 0.12, e.side * -0.1, tear);
        ellipse(e.x * 1.06, y0 - 0.26, 0.05, 0.05, 0, tear);
      }
      break;
    case 'losango': {
      const top = Math.max(...eyes.map((e) => e.y + e.r * e.sy)) + 0.14;
      blob(
        0,
        Math.min(0.72, top + 0.08),
        (a) => {
          const ca = Math.abs(Math.cos(a));
          const sa = Math.abs(Math.sin(a));
          return 1 / (ca / 0.1 + sa / 0.16);
        },
        m.color,
      );
      break;
    }
    case 'pintas':
      for (let i = 0; i < 4; i++) {
        const s = i % 2 ? 1 : -1;
        ellipse(s * (0.5 + rng() * 0.22), anchors.mouthY + 0.15 + rng() * 0.55, 0.05 + rng() * 0.04, 0.045 + rng() * 0.03, rng(), m.color);
      }
      break;
    default:
      break;
  }

  // ---------- nariz ----------
  const n = f.nose;
  const tip = anchors.noseTip;
  if (tip) {
    const [nx, ny] = tip;
    if (n.style === 'botao' || n.style === 'focinho') ball(nx, ny, 0.1 * n.size, n.color, 1.35, 0.9);
    if (n.style === 'chato') {
      // Nariz chato: um disco achatado de frente, com as narinas na face do disco.
      const s = onSkin(nx, ny);
      const R = 0.15 * n.size * r;
      const front: V3 = [s.p[0] + s.n[0] * R * 0.55, s.p[1] + s.n[1] * R * 0.55, s.p[2] + s.n[2] * R * 0.55];
      const back: V3 = [s.p[0] - s.n[0] * R * 0.4, s.p[1] - s.n[1] * R * 0.4, s.p[2] - s.n[2] * R * 0.4];
      const before = out.pos.length / 3;
      tube({ pts: [back, front], radii: [R * 1.05, R], color: lin(n.color), bone: 0, sides: 16 }, out);
      for (let i = before; i < out.pos.length / 3; i++) out.pos[i * 3 + 1] = s.p[1] + (out.pos[i * 3 + 1] - s.p[1]) * 0.78;
      for (const side of two) {
        const nc = lin(0x1a1218);
        const base = out.pos.length / 3;
        const cx = front[0] + side * R * 0.42;
        const cy = front[1];
        const cz = front[2] + r * 0.004;
        push([cx, cy, cz], [0, 0, 1], nc);
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * Math.PI * 2;
          push([cx + Math.cos(a) * R * 0.2, cy + Math.sin(a) * R * 0.3, cz], [0, 0, 1], nc);
        }
        for (let k = 0; k < 12; k++) out.idx.push(base, base + 1 + k, base + 1 + ((k + 1) % 12));
      }
    }
    if (n.style === 'tromba' || n.style === 'focinho')
      for (const s of two) ellipse(nx + s * 0.07 * n.size, ny - (n.style === 'focinho' ? 0.05 : 0), 0.028 * n.size, 0.038 * n.size, s * 0.3, 0x1a1218);
    if (n.style === 'narinas') for (const s of two) ellipse(nx + s * 0.075 * n.size, ny, 0.018 * n.size, 0.036 * n.size, s * 0.5, 0x1a1218);
  }

  // ---------- bigodes ----------
  const w = f.whiskers;
  if (w.count > 0) {
    const c = lin(w.color);
    const [mx, my] = anchors.muzzle;
    for (const s of two)
      for (let i = 0; i < w.count; i++) {
        const ang = (i - (w.count - 1) / 2) * 0.28;
        const root = onSkin(s * mx, my + ang * 0.12);
        const L = r * 0.75 * w.length;
        const p0: V3 = [root.p[0] - root.n[0] * r * 0.02, root.p[1], root.p[2] - root.n[2] * r * 0.02];
        const dir: V3 = [s * Math.cos(ang), Math.sin(ang) - 0.05, 0.35];
        const p1: V3 = [p0[0] + dir[0] * L * 0.5, p0[1] + dir[1] * L * 0.5, p0[2] + dir[2] * L * 0.5];
        const p2: V3 = [p0[0] + dir[0] * L, p0[1] + dir[1] * L - L * 0.12, p0[2] + dir[2] * L * 0.8];
        tube({ pts: [p0, p1, p2], radii: [r * 0.016, r * 0.011, r * 0.003], color: c, bone: 0, sides: 4 }, out);
      }
  }
  return out;
}
