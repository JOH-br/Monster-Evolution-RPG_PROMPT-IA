/**
 * Espaços internos da fase 31: masmorras, interior das casas e a Toca do monstro. Cada espaço é uma
 * grade de ladrilhos com coordenadas locais centradas em (0, 0). O jogo troca o chão do mundo pelo
 * chão do espaço ao entrar (`chaoDoEspaco`), no mesmo formato do `Ground` do jogador.
 * Sem Three.js: a regra de colisão e de altura é pura e testável.
 */

export interface GradeEspaco {
  /** Colunas (eixo x) e linhas (eixo z). A linha 0 é a do norte (z menor). */
  W: number;
  H: number;
  /** Lado de um ladrilho, em metros. */
  ladrilho: number;
  /** Ladrilho que bloqueia o corpo (parede, porta fechada, fosso, objeto sólido). Fora da grade é sólido. */
  solido(i: number, j: number): boolean;
  /** Altura do chão do ladrilho (m). */
  altura(i: number, j: number): number;
}

export interface Ladrilho {
  i: number;
  j: number;
}

/** Centro de um ladrilho em coordenadas locais. */
export function centroDoLadrilho(g: GradeEspaco, i: number, j: number): { x: number; z: number } {
  return { x: (i - (g.W - 1) / 2) * g.ladrilho, z: (j - (g.H - 1) / 2) * g.ladrilho };
}

/** Ladrilho que contém o ponto local (x, z). */
export function ladrilhoDe(g: GradeEspaco, x: number, z: number): Ladrilho {
  return { i: Math.floor(x / g.ladrilho + g.W / 2), j: Math.floor(z / g.ladrilho + g.H / 2) };
}

export const dentroDaGrade = (g: GradeEspaco, i: number, j: number): boolean => i >= 0 && j >= 0 && i < g.W && j < g.H;

/** O chão de um espaço, no formato do `Ground` do jogador, mais a colisão com os ladrilhos sólidos. */
export interface ChaoEspaco {
  heightAt(x: number, z: number): number;
  slopeAt(x: number, z: number): number;
  readonly waterLevel: number;
  readonly limit: number;
  /** Empurra um círculo de raio r para fora de todo ladrilho sólido em volta. */
  resolve(x: number, z: number, r: number): { x: number; z: number };
}

/** Nível da água dos espaços: bem abaixo do chão, então ninguém nada dentro deles. */
export const AGUA_ESPACO = -50;

export function chaoDoEspaco(g: GradeEspaco): ChaoEspaco {
  const solidoEm = (i: number, j: number) => !dentroDaGrade(g, i, j) || g.solido(i, j);
  return {
    heightAt(x, z) {
      const t = ladrilhoDe(g, x, z);
      return dentroDaGrade(g, t.i, t.j) ? g.altura(t.i, t.j) : 0;
    },
    slopeAt() {
      return 0;
    },
    waterLevel: AGUA_ESPACO,
    limit: (Math.max(g.W, g.H) * g.ladrilho) / 2,
    resolve(x, z, r) {
      let px = x;
      let pz = z;
      const t = ladrilhoDe(g, px, pz);
      const meio = g.ladrilho / 2;
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          const i = t.i + di;
          const j = t.j + dj;
          if (!solidoEm(i, j)) continue;
          const c = centroDoLadrilho(g, i, j);
          // Ponto mais perto do quadrado do ladrilho; se o círculo o toca, sai pela menor distância.
          const qx = Math.max(c.x - meio, Math.min(px, c.x + meio));
          const qz = Math.max(c.z - meio, Math.min(pz, c.z + meio));
          const dx = px - qx;
          const dz = pz - qz;
          const d2 = dx * dx + dz * dz;
          if (d2 >= r * r) continue;
          if (d2 > 1e-9) {
            const d = Math.sqrt(d2);
            px = qx + (dx / d) * r;
            pz = qz + (dz / d) * r;
          } else {
            // O centro já está dentro do ladrilho: sai pelo lado mais perto.
            const sai = [
              [c.x - meio - r - px, 0],
              [c.x + meio + r - px, 0],
              [0, c.z - meio - r - pz],
              [0, c.z + meio + r - pz],
            ].sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]))[0];
            px += sai[0];
            pz += sai[1];
          }
        }
      }
      return { x: px, z: pz };
    },
  };
}

/** Lê uma grade escrita como texto: confere que todas as linhas têm a mesma largura. */
export function lerGrade(linhas: readonly string[]): { W: number; H: number; at(i: number, j: number): string } {
  const W = linhas[0]?.length ?? 0;
  if (W === 0 || linhas.some((l) => l.length !== W)) throw new Error('grade com linhas de larguras diferentes');
  return { W, H: linhas.length, at: (i, j) => (i >= 0 && j >= 0 && i < W && j < linhas.length ? linhas[j][i] : '#') };
}
