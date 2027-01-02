/**
 * Desenho dos espaços internos da fase 31: masmorras (com as peças do quebra-cabeça), interior das
 * casas e a Toca decorada. Tudo sai das regras puras (`systems/masmorra.ts`, `world/casas.ts`,
 * `systems/toca.ts`); aqui só há malha. Chão e paredes são `InstancedMesh` (poucas chamadas de
 * desenho); as peças que mudam (porta, alavanca, placa, bloco, gelo, ponte, turbina, cristal, baú)
 * são malhas próprias, atualizadas em `sync`.
 */
import * as THREE from 'three';
import { trocarCor } from '../core/daltonismo';
import { PECAS } from '../data/decoracao';
import type { ElementId } from '../data/elements';
import { ALTURA_FOSSO, LADRILHO_MASMORRA, placaApertada, portaAberta, type MasmorraEstado } from '../systems/masmorra';
import { ocupa, TOCA_H, TOCA_PORTA, TOCA_W, type TocaState } from '../systems/toca';
import type { InteriorCasa } from '../world/casas';
import { centroDoLadrilho, type GradeEspaco } from '../world/espacos';
import type { BiomaId } from '../world/regioes';

const lambert = (color: number, emissive = 0, extra: Partial<THREE.MeshLambertMaterialParameters> = {}) =>
  new THREE.MeshLambertMaterial({ color, flatShading: true, emissive, emissiveIntensity: emissive ? 1 : 0, ...extra });

/** Cores do chão e da parede por tema. */
const TEMA: Record<BiomaId, { chao: number; parede: number; detalhe: number }> = {
  verdejante: { chao: 0x5d6b4a, parede: 0x6f6a5a, detalhe: 0x6aae4c },
  gelido: { chao: 0x9fb8cc, parede: 0x7f96ac, detalhe: 0xbfe6ff },
  brasa: { chao: 0x8a5a3a, parede: 0x6a4030, detalhe: 0xff8a3a },
  pantano: { chao: 0x4a5a3a, parede: 0x3e4a36, detalhe: 0x8fbf8a },
  planalto: { chao: 0xb09a6a, parede: 0x9a7a52, detalhe: 0xe8d9a8 },
};

const COR_ELEMENTO: Record<ElementId, number> = { fogo: 0xff6a2a, agua: 0x3aa0ff, vento: 0x9fe8ff, terra: 0xc29a5a, luz: 0xfff2a0, sombra: 0x8a5ad8 };

/** Malhas instanciadas de caixas iguais (chão, paredes). */
function caixas(pos: Array<{ x: number; y: number; z: number }>, w: number, h: number, d: number, mat: THREE.Material): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(new THREE.BoxGeometry(w, h, d), mat, Math.max(1, pos.length));
  const mtx = new THREE.Matrix4();
  pos.forEach((p, i) => m.setMatrixAt(i, mtx.makeTranslation(p.x, p.y, p.z)));
  m.count = pos.length;
  m.receiveShadow = true;
  m.castShadow = true;
  m.computeBoundingSphere();
  return m;
}

/** Libera as geometrias e os materiais de um grupo (o espaço sai da cena). */
export function liberarGrupo(g: THREE.Object3D): void {
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    if (mat) for (const x of Array.isArray(mat) ? mat : [mat]) x.dispose();
    if (o instanceof THREE.InstancedMesh) o.dispose();
  });
}

// ---------- Masmorra ----------

interface PecaViva {
  tipo: string;
  k: number;
  obj: THREE.Object3D;
  i: number;
  j: number;
}

/** Uma masmorra na cena. `sync` a cada quadro com o estado e o ladrilho do jogador. */
export class MasmorraView {
  readonly group = new THREE.Group();
  private readonly pecas: PecaViva[] = [];
  private readonly blocos: THREE.Mesh[] = [];
  private tempo = 0;

  constructor(
    private readonly m: MasmorraEstado,
    private readonly grade: GradeEspaco,
  ) {
    this.group.name = `masmorra-${m.def.id}`;
    const tema = TEMA[m.def.tema];
    const L = LADRILHO_MASMORRA;
    const chao: Array<{ x: number; y: number; z: number }> = [];
    const paredes: Array<{ x: number; y: number; z: number }> = [];
    const fundo: Array<{ x: number; y: number; z: number }> = [];
    for (let j = 0; j < m.H; j++) {
      for (let i = 0; i < m.W; i++) {
        const c = m.def.grade[j][i];
        const p = centroDoLadrilho(grade, i, j);
        if (c === '#') {
          // Só as paredes que encostam num ladrilho andável (o resto fica escondido e não custa nada).
          const vizinha = [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ].some(([di, dj]) => {
            const n = m.def.grade[j + dj]?.[i + di];
            return n !== undefined && n !== '#';
          });
          // Parede baixa (2 m): a câmera de cima vê o jogador e as peças por cima dela.
          if (vizinha) paredes.push({ x: p.x, y: 1, z: p.z });
          continue;
        }
        if (c === '~') fundo.push({ x: p.x, y: ALTURA_FOSSO - 0.1, z: p.z });
        else chao.push({ x: p.x, y: -0.1, z: p.z });
        this.adicionarPeca(c, i, j, p.x, p.z, tema.detalhe);
      }
    }
    this.group.add(caixas(chao, L, 0.2, L, lambert(tema.chao)));
    this.group.add(caixas(paredes, L, 2, L, lambert(tema.parede)));
    if (fundo.length) this.group.add(caixas(fundo, L, 0.2, L, lambert(m.def.tema === 'pantano' ? 0x2f4f4a : 0x1a1410)));
    // Blocos: uma malha por bloco (eles andam).
    for (let b = 0; b < m.blocos.length; b++) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(L * 0.9, L * 0.9, L * 0.9), lambert(0x8d8479));
      mesh.castShadow = true;
      this.blocos.push(mesh);
      this.group.add(mesh);
    }
    const luz = new THREE.PointLight(0xffe2b0, 14, 30, 1.6);
    luz.position.set(0, 5, 0);
    this.group.add(luz, new THREE.AmbientLight(0xffffff, 0.35));
    this.sync(null, 1);
  }

  private adicionarPeca(c: string, i: number, j: number, x: number, z: number, detalhe: number): void {
    const L = LADRILHO_MASMORRA;
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    let tipo = '';
    let k = -1;
    const achar = (lista: Array<{ i: number; j: number }>) => lista.findIndex((p) => p.i === i && p.j === j);
    switch (c) {
      case 'L': {
        tipo = 'L';
        k = achar(this.m.pecas.alavancas);
        g.add(new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 0.5), lambert(0x5a4a44)));
        const cabo = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.1, 6), lambert(0xc9a25a));
        cabo.position.y = 0.6;
        cabo.name = 'cabo';
        g.add(cabo);
        break;
      }
      case 'P':
        tipo = 'P';
        k = achar(this.m.pecas.placas);
        g.add(new THREE.Mesh(new THREE.BoxGeometry(L * 0.8, 0.12, L * 0.8), lambert(detalhe, 0)));
        break;
      case 'D':
        tipo = 'D';
        k = achar(this.m.pecas.portas);
        g.add(new THREE.Mesh(new THREE.BoxGeometry(L, 2.2, L * 0.4), lambert(0x6b4a30)));
        g.children[0].position.y = 1.1;
        break;
      case 'G':
      case 'V': {
        tipo = 'G';
        k = j * this.m.W + i;
        const mat = c === 'G' ? lambert(0xbfe6ff, 0x203040, { transparent: true, opacity: 0.8 }) : lambert(0x4f7a2a);
        const mesh = new THREE.Mesh(c === 'G' ? new THREE.BoxGeometry(L, 2, L) : new THREE.IcosahedronGeometry(L * 0.62, 1), mat);
        mesh.position.y = c === 'G' ? 1 : 1.1;
        g.add(mesh);
        break;
      }
      case 'R':
        tipo = 'R';
        k = achar(this.m.pecas.lajes);
        g.add(new THREE.Mesh(new THREE.BoxGeometry(L * 0.9, 0.1, L * 0.9), lambert(0xc29a5a)));
        break;
      case 'T': {
        tipo = 'T';
        k = achar(this.m.pecas.turbinas);
        g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.6, 1.2, 8), lambert(0x8d8479)));
        const pas = new THREE.Group();
        pas.name = 'pas';
        pas.position.y = 1.5;
        for (let a = 0; a < 4; a++) {
          const pa = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.3), lambert(0xe8d9a8));
          pa.rotation.y = (a * Math.PI) / 2;
          pa.position.set(Math.cos((a * Math.PI) / 2) * 0.35, 0, -Math.sin((a * Math.PI) / 2) * 0.35);
          pas.add(pa);
        }
        g.add(pas);
        break;
      }
      case 'C': {
        tipo = 'C';
        k = achar(this.m.pecas.cristais);
        const cr = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), lambert(0x8a8a9a));
        cr.position.y = 1.1;
        cr.scale.set(0.7, 1.4, 0.7);
        cr.name = 'cristal';
        g.add(cr, new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 0.5, 6), lambert(0x5a5a66)));
        break;
      }
      case 'F': {
        tipo = 'F';
        k = achar(this.m.pecas.fontes);
        const el = this.m.def.fontes[k];
        g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 1, 8), lambert(0x7a7468)));
        const orbe = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35, 1), lambert(trocarCor(COR_ELEMENTO[el]), trocarCor(COR_ELEMENTO[el])));
        orbe.position.y = 1.35;
        orbe.name = 'orbe';
        g.add(orbe);
        break;
      }
      case '$':
        tipo = '$';
        k = achar(this.m.pecas.baus);
        g.add(new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.7, 0.8), lambert(0x7a5332)));
        g.children[0].position.y = 0.35;
        break;
      case 'X': {
        tipo = 'X';
        const anel = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.9, 20).rotateX(-Math.PI / 2), lambert(detalhe, detalhe));
        anel.position.y = 0.02;
        g.add(anel);
        break;
      }
      case 'S': {
        tipo = 'S';
        const arco = new THREE.Mesh(new THREE.TorusGeometry(1, 0.15, 6, 12, Math.PI), lambert(0x8d8479));
        arco.position.set(0, 0, L * 0.5);
        g.add(arco);
        break;
      }
      default:
        return;
    }
    // A ponte da laje: um tabuleiro sobre cada ladrilho do fosso dela, que sobe quando a ponte é feita.
    if (c === 'R') {
      for (const t of this.m.pecas.fossoDaLaje[k]) {
        const p = centroDoLadrilho(this.grade, t % this.m.W, Math.floor(t / this.m.W));
        const tab = new THREE.Mesh(new THREE.BoxGeometry(L, 0.3, L), lambert(0xa08a6a));
        tab.position.set(p.x, ALTURA_FOSSO, p.z);
        this.group.add(tab);
        this.pecas.push({ tipo: 'ponte', k, obj: tab, i: t % this.m.W, j: Math.floor(t / this.m.W) });
      }
    }
    for (const o of g.children) o.castShadow = true;
    this.group.add(g);
    this.pecas.push({ tipo, k, obj: g, i, j });
  }

  /** Atualiza as peças pelo estado. `jogador`: ladrilho do jogador (índice), para placas e portas. */
  sync(jogador: number | null, dt: number): void {
    this.tempo += dt;
    const m = this.m;
    const k = Math.min(1, dt * 8);
    for (const p of this.pecas) {
      switch (p.tipo) {
        case 'D': {
          const alvo = portaAberta(m, p.k, jogador) ? -3.1 : 0;
          p.obj.position.y += (alvo - p.obj.position.y) * k;
          break;
        }
        case 'L': {
          const cabo = p.obj.getObjectByName('cabo')!;
          cabo.rotation.z += ((m.alavancas[p.k] ? -0.7 : 0.7) - cabo.rotation.z) * k;
          break;
        }
        case 'P':
          p.obj.position.y += ((placaApertada(m, p.k, jogador) ? -0.05 : 0) - p.obj.position.y) * k;
          break;
        case 'G':
          p.obj.visible = !m.destruidos.has(p.k);
          break;
        case 'ponte':
          p.obj.position.y += ((m.pontes[p.k] ? -0.15 : ALTURA_FOSSO) - p.obj.position.y) * Math.min(1, dt * 3);
          break;
        case 'T':
          if (m.turbinas[p.k]) p.obj.getObjectByName('pas')!.rotation.y += dt * 6;
          break;
        case 'C': {
          const cr = p.obj.getObjectByName('cristal') as THREE.Mesh;
          const mat = cr.material as THREE.MeshLambertMaterial;
          if (m.cristais[p.k] && mat.emissiveIntensity === 0) {
            mat.color.setHex(0xfff2a0);
            mat.emissive.setHex(0xffe070);
            mat.emissiveIntensity = 1;
          }
          cr.rotation.y += dt * (m.cristais[p.k] ? 1.5 : 0);
          break;
        }
        case 'F': {
          const orbe = p.obj.getObjectByName('orbe')!;
          orbe.position.y = 1.35 + Math.sin(this.tempo * 2 + p.k) * 0.08;
          break;
        }
        case '$':
          p.obj.children[0].scale.y = m.baus[p.k] ? 0.6 : 1;
          break;
      }
    }
    // Blocos deslizam até o ladrilho novo.
    m.blocos.forEach((t, b) => {
      const p = centroDoLadrilho(this.grade, t % m.W, Math.floor(t / m.W));
      const mesh = this.blocos[b];
      if (dt >= 1) mesh.position.set(p.x, LADRILHO_MASMORRA * 0.45, p.z);
      else {
        mesh.position.x += (p.x - mesh.position.x) * k;
        mesh.position.z += (p.z - mesh.position.z) * k;
        mesh.position.y = LADRILHO_MASMORRA * 0.45;
      }
    });
  }

  dispose(): void {
    liberarGrupo(this.group);
  }
}

// ---------- Casa ----------

/** O interior de uma casa na cena. */
export function montarCasa(casa: InteriorCasa): THREE.Group {
  const g = new THREE.Group();
  g.name = `casa-${casa.id}`;
  const parede = casa.bioma === 'gelido' ? 0xdfe8f0 : casa.bioma === 'brasa' ? 0xe0b98a : 0xb98a5a;
  const piso = new THREE.Mesh(new THREE.CircleGeometry(4.2, 24).rotateX(-Math.PI / 2), lambert(0x8a6b45));
  piso.receiveShadow = true;
  const muro = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 2.6, 24, 1, true), lambert(parede, 0, { side: THREE.BackSide }));
  muro.position.y = 1.3;
  g.add(piso, muro);
  for (const m of casa.moveis) {
    const c = centroDoLadrilho(casa.grade, m.i, m.j);
    const altura = m.tipo === 'tapete' ? 0.03 : m.tipo === 'estante' || m.tipo === 'tear' ? 1.6 : m.tipo === 'cama' ? 0.45 : m.tipo === 'lareira' ? 1.2 : 0.75;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(m.w * 0.92, altura, m.d * 0.92),
      lambert(m.cor, m.tipo === 'lareira' || m.tipo === 'fogao' ? 0x662200 : 0),
    );
    mesh.position.set(c.x + (m.w - 1) / 2, altura / 2, c.z + (m.d - 1) / 2);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
  }
  const luz = new THREE.PointLight(0xffd9a0, 10, 14, 1.6);
  luz.position.set(0, 2.2, 0);
  g.add(luz, new THREE.AmbientLight(0xffffff, 0.4));
  return g;
}

// ---------- Toca ----------

/** A Toca decorada. Remontar depois de cada peça posta ou tirada (é barato: no máximo 40 peças). */
export function montarToca(t: TocaState, grade: GradeEspaco): THREE.Group {
  const g = new THREE.Group();
  g.name = 'toca';
  const piso = new THREE.Mesh(new THREE.BoxGeometry(TOCA_W, 0.2, TOCA_H), lambert(0x6b5a44));
  piso.position.y = -0.1;
  piso.receiveShadow = true;
  g.add(piso);
  // Paredes de terra em volta, com o vão da porta.
  const muro: Array<{ x: number; y: number; z: number }> = [];
  for (let j = 0; j < grade.H; j++)
    for (let i = 0; i < grade.W; i++) {
      const borda = i === 0 || j === 0 || i === grade.W - 1 || j === grade.H - 1;
      if (!borda || (i === TOCA_PORTA.i + 1 && j === grade.H - 1)) continue;
      const p = centroDoLadrilho(grade, i, j);
      muro.push({ x: p.x, y: 1.4, z: p.z });
    }
  g.add(caixas(muro, 1, 2.8, 1, lambert(0x7a6448)));
  let luzes = 0;
  for (const c of t.pecas) {
    const def = PECAS[c.peca];
    const cel = ocupa(c);
    const w = c.rot ? def.d : def.w;
    const d = c.rot ? def.w : def.d;
    const a = centroDoLadrilho(grade, cel[0].i + 1, cel[0].j + 1);
    const cx = a.x + (w - 1) / 2;
    const cz = a.z + (d - 1) / 2;
    const peca = formaDaPeca(def.id, def.cor, w, d);
    peca.position.set(cx, 0, cz);
    // Peça de parede: encostada na parede mais perto, virada para dentro.
    if (def.camada === 'parede') {
      const ci = cel[0].i;
      const cj = cel[0].j;
      if (cj === 0) peca.position.z = cz - 0.4;
      else if (cj + d >= TOCA_H) {
        peca.position.z = cz + 0.4;
        peca.rotation.y = Math.PI;
      } else if (ci === 0) {
        peca.position.x = cx - 0.4;
        peca.rotation.y = Math.PI / 2;
      } else {
        peca.position.x = cx + 0.4;
        peca.rotation.y = -Math.PI / 2;
      }
    }
    peca.name = `peca-${def.id}`;
    g.add(peca);
    if (def.luz && luzes < 3) {
      const l = new THREE.PointLight(def.cor, 4, 6, 1.8);
      l.position.set(cx, 1.6, cz);
      g.add(l);
      luzes++;
    }
  }
  g.add(new THREE.AmbientLight(0xffe6c8, 0.5));
  return g;
}

/**
 * Forma de cada peça da Toca (fase 31): cada uma com silhueta própria, feita de poucas primitivas.
 * `w` e `d`: tamanho já girado, em ladrilhos de 1 m. A origem é o centro da peça, no chão.
 */
export function formaDaPeca(id: string, cor: number, w: number, d: number): THREE.Group {
  const g = new THREE.Group();
  const mat = lambert(cor);
  const escuro = lambert(new THREE.Color(cor).multiplyScalar(0.62).getHex());
  const brilho = lambert(cor, cor);
  const madeira = lambert(0x7a5434);
  const pedra = lambert(0x8a8478);
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, sombra = true): THREE.Mesh => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.castShadow = sombra;
    mesh.receiveShadow = true;
    g.add(mesh);
    return mesh;
  };
  const W = w * 0.9;
  const D = d * 0.9;
  switch (id) {
    case 'camaPalha':
    case 'camaPeles': {
      add(new THREE.BoxGeometry(W, 0.3, D), madeira, 0, 0.15, 0);
      add(new THREE.BoxGeometry(W * 0.94, 0.18, D * 0.94), mat, 0, 0.38, 0);
      const longo = D >= W;
      add(
        new THREE.BoxGeometry(longo ? W * 0.7 : 0.35, 0.16, longo ? 0.35 : D * 0.7),
        lambert(0xf0e6d0),
        longo ? 0 : -W / 2 + 0.3,
        0.52,
        longo ? -D / 2 + 0.3 : 0,
      );
      if (id === 'camaPeles') add(new THREE.BoxGeometry(W * 0.96, 0.06, D * 0.5), escuro, 0, 0.5, D * 0.2);
      break;
    }
    case 'tapeteFibra':
    case 'tapeteCouro': {
      const t = add(new THREE.CylinderGeometry(0.5, 0.5, 0.04, 20), mat, 0, 0.02, 0, false);
      t.scale.set(W, 1, D);
      const borda = add(new THREE.TorusGeometry(0.47, 0.025, 4, 24), escuro, 0, 0.045, 0, false);
      borda.rotation.x = -Math.PI / 2;
      borda.scale.set(W, D, 1);
      break;
    }
    case 'bauMadeira':
      add(new THREE.BoxGeometry(W, 0.55, D * 0.8), madeira, 0, 0.28, 0);
      add(new THREE.BoxGeometry(W * 1.02, 0.14, D * 0.84), mat, 0, 0.6, 0);
      add(new THREE.BoxGeometry(0.16, 0.2, 0.06), lambert(0xd8b050), 0, 0.5, D * 0.42);
      break;
    case 'mesaPedra': {
      add(new THREE.BoxGeometry(W, 0.14, D), pedra, 0, 0.72, 0);
      for (const [sx, sz] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ])
        add(new THREE.BoxGeometry(0.14, 0.66, 0.14), pedra, sx * (W / 2 - 0.15), 0.33, sz * (D / 2 - 0.15));
      break;
    }
    case 'banquinho':
      add(new THREE.CylinderGeometry(0.28, 0.24, 0.42, 10), mat, 0, 0.21, 0);
      break;
    case 'fogareiro':
      add(new THREE.CylinderGeometry(0.42, 0.48, 0.3, 10), pedra, 0, 0.15, 0);
      add(new THREE.ConeGeometry(0.22, 0.55, 7), brilho, 0, 0.55, 0, false);
      add(new THREE.ConeGeometry(0.12, 0.35, 6), lambert(0xffe08a, 0xffc040), 0.1, 0.5, 0.06, false);
      break;
    case 'lanternaAmbar':
      add(new THREE.CylinderGeometry(0.05, 0.07, 1.3, 6), madeira, 0, 0.65, 0);
      add(new THREE.SphereGeometry(0.2, 10, 8), brilho, 0, 1.42, 0, false);
      break;
    case 'cristalLuz':
    case 'pedraEstelar': {
      add(new THREE.CylinderGeometry(0.3, 0.36, 0.2, 8), pedra, 0, 0.1, 0);
      const k = add(id === 'cristalLuz' ? new THREE.OctahedronGeometry(0.3) : new THREE.DodecahedronGeometry(0.3), brilho, 0, 0.6, 0, false);
      k.scale.y = id === 'cristalLuz' ? 1.7 : 1;
      break;
    }
    case 'vasoErvas':
      add(new THREE.CylinderGeometry(0.24, 0.18, 0.4, 10), lambert(0xa85a3a), 0, 0.2, 0);
      add(new THREE.IcosahedronGeometry(0.32, 0), mat, 0, 0.62, 0);
      add(new THREE.IcosahedronGeometry(0.2, 0), escuro, 0.16, 0.78, 0.05);
      break;
    case 'estanteRaiz': {
      add(new THREE.BoxGeometry(W, 1.7, D * 0.7), madeira, 0, 0.85, 0);
      for (let k = 0; k < 3; k++) add(new THREE.BoxGeometry(W * 0.86, 0.3, 0.1), mat, 0, 0.35 + k * 0.5, D * 0.35);
      break;
    }
    case 'cataVento': {
      add(new THREE.CylinderGeometry(0.05, 0.06, 1.5, 6), madeira, 0, 0.75, 0);
      for (let k = 0; k < 4; k++) {
        const pa = add(new THREE.BoxGeometry(0.5, 0.12, 0.02), mat, 0, 1.5, 0.05, false);
        pa.rotation.z = (k * Math.PI) / 2;
        pa.position.x = Math.cos((k * Math.PI) / 2) * 0.24;
        pa.position.y = 1.5 + Math.sin((k * Math.PI) / 2) * 0.24;
      }
      break;
    }
    case 'ninhoVazio': {
      const n = add(new THREE.TorusGeometry(0.34, 0.14, 6, 12), mat, 0, 0.14, 0);
      n.rotation.x = -Math.PI / 2;
      break;
    }
    case 'estatuaMusgo':
      add(new THREE.BoxGeometry(0.6, 0.3, 0.6), pedra, 0, 0.15, 0);
      add(new THREE.SphereGeometry(0.34, 10, 8), mat, 0, 0.62, 0);
      add(new THREE.SphereGeometry(0.22, 10, 8), mat, 0, 1.05, 0);
      add(new THREE.SphereGeometry(0.06, 6, 4), lambert(0x1a1a1a), -0.08, 1.1, 0.19, false);
      add(new THREE.SphereGeometry(0.06, 6, 4), lambert(0x1a1a1a), 0.08, 1.1, 0.19, false);
      break;
    case 'globoEstelar':
      add(new THREE.CylinderGeometry(0.08, 0.22, 0.7, 8), madeira, 0, 0.35, 0);
      add(new THREE.SphereGeometry(0.3, 14, 10), brilho, 0, 0.95, 0, false);
      break;
    case 'cortinaJuncos':
      add(new THREE.BoxGeometry(W, 1.6, 0.06), mat, 0, 1.3, 0);
      add(new THREE.CylinderGeometry(0.03, 0.03, W * 1.05, 6).rotateZ(Math.PI / 2), madeira, 0, 2.12, 0);
      break;
    case 'espelhoAreia': {
      const e = add(new THREE.CircleGeometry(0.4, 18), lambert(0xd8e8f0, 0x304050), 0, 1.5, 0.03, false);
      e.scale.y = 1.3;
      const moldura = add(new THREE.TorusGeometry(0.42, 0.05, 5, 18), mat, 0, 1.5, 0.02, false);
      moldura.scale.y = 1.3;
      break;
    }
    case 'mapaParede':
      add(new THREE.BoxGeometry(W * 0.9, 0.8, 0.03), lambert(0xe8d8b0), 0, 1.5, 0.02, false);
      add(new THREE.BoxGeometry(W * 0.3, 0.2, 0.035), mat, -W * 0.15, 1.6, 0.03, false);
      break;
    default:
      if (id.startsWith('trofeu')) {
        add(new THREE.CylinderGeometry(0.3, 0.36, 0.6, 8), pedra, 0, 0.3, 0);
        const t = add(new THREE.IcosahedronGeometry(0.26, 0), brilho, 0, 0.88, 0);
        t.rotation.set(0.4, 0.6, 0);
        add(new THREE.TorusGeometry(0.3, 0.03, 4, 16).rotateX(Math.PI / 2), lambert(0xd8b050), 0, 0.62, 0, false);
      } else add(new THREE.BoxGeometry(W, 0.8, D), mat, 0, 0.4, 0);
  }
  return g;
}
