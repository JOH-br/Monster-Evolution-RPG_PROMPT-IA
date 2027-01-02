import * as THREE from 'three';
import type { AcessorioId, EncaixeId, PadraoId } from '../../data/aparencia';
import type { PatternId } from './recipes';
import { sculptRamp } from './sculptModel';

/**
 * Acessórios do editor de aparência (fase 36) em 3D: peças pequenas, de primitivas, presas nos ossos do monstro.
 * O tamanho vem do raio da cabeça (cabeça e rosto) ou do tronco (pescoço, costas e cauda), então servem em todo corpo.
 */

/** O padrão do editor para a textura de pele do esculpido (anéis viram listras largas; degradê é liso com tinta forte). */
export function padraoParaPele(id: PadraoId): { pattern: PatternId; scale: number; mode: number } {
  switch (id) {
    case 'listras':
      return { pattern: 'listras', scale: 1.3, mode: 1 };
    case 'aneis':
      return { pattern: 'listras', scale: 2.4, mode: 1 };
    case 'pintas':
      return { pattern: 'pintas', scale: 1.1, mode: 0 };
    case 'manchas':
      return { pattern: 'manchas', scale: 1.3, mode: 0 };
    case 'escamas':
      return { pattern: 'escamas', scale: 1.0, mode: 0 };
    default:
      return { pattern: 'manchas', scale: 6, mode: 0 };
  }
}

const MATS = new Map<string, THREE.Material>();
function mat(cor: number, brilho = false): THREE.Material {
  const k = `${cor}:${brilho}`;
  let m = MATS.get(k);
  if (!m) {
    m = brilho ? new THREE.MeshBasicMaterial({ color: cor }) : new THREE.MeshToonMaterial({ color: cor, gradientMap: sculptRamp() });
    MATS.set(k, m);
  }
  return m;
}

const escuro = (hex: number, k = 0.65) => new THREE.Color(hex).multiplyScalar(k).getHex();
const claro = (hex: number, k = 0.4) => new THREE.Color(hex).lerp(new THREE.Color(0xffffff), k).getHex();

function malha(
  geo: THREE.BufferGeometry,
  m: THREE.Material,
  pos: [number, number, number] = [0, 0, 0],
  rot: [number, number, number] = [0, 0, 0],
  esc?: [number, number, number],
): THREE.Mesh {
  const me = new THREE.Mesh(geo, m);
  me.position.set(...pos);
  me.rotation.set(...rot);
  if (esc) me.scale.set(...esc);
  me.castShadow = true;
  return me;
}

/** A peça de um acessório, em volta da origem do encaixe. `r` é o raio da cabeça ou do tronco. */
export function pecaDoAcessorio(id: AcessorioId, cor: number, r: number): THREE.Group {
  const g = new THREE.Group();
  g.name = `acessorio-${id}`;
  const c = mat(cor);
  const add = (m: THREE.Mesh) => g.add(m);
  switch (id) {
    case 'coroaFolhas':
      add(malha(new THREE.TorusGeometry(r * 0.62, r * 0.07, 6, 18), c, [0, r * 0.05, 0], [Math.PI / 2, 0, 0]));
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        add(
          malha(
            new THREE.ConeGeometry(r * 0.12, r * 0.38, 5),
            mat(claro(cor, 0.15)),
            [Math.cos(a) * r * 0.62, r * 0.2, Math.sin(a) * r * 0.62],
            [0, 0, Math.cos(a) * 0.5],
          ),
        );
      }
      break;
    case 'chapeuExplorador':
      add(malha(new THREE.CylinderGeometry(r * 0.95, r * 0.95, r * 0.06, 20), c, [0, r * 0.02, 0]));
      add(malha(new THREE.CylinderGeometry(r * 0.48, r * 0.56, r * 0.5, 16), c, [0, r * 0.28, 0]));
      add(malha(new THREE.CylinderGeometry(r * 0.57, r * 0.57, r * 0.1, 16), mat(escuro(cor, 0.5)), [0, r * 0.1, 0]));
      break;
    case 'tiaraEstrelas':
      add(malha(new THREE.TorusGeometry(r * 0.55, r * 0.04, 6, 20, Math.PI), c, [0, r * 0.02, 0], [Math.PI / 2, 0, Math.PI]));
      for (const a of [-0.9, 0, 0.9])
        add(malha(new THREE.OctahedronGeometry(r * (a === 0 ? 0.16 : 0.11)), mat(cor, true), [Math.sin(a) * r * 0.55, r * 0.18, Math.cos(a) * r * 0.55]));
      break;
    case 'gorroLa':
      add(malha(new THREE.SphereGeometry(r * 0.66, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), c, [0, -r * 0.08, 0]));
      add(malha(new THREE.TorusGeometry(r * 0.64, r * 0.1, 6, 20), mat(claro(cor, 0.6)), [0, -r * 0.06, 0], [Math.PI / 2, 0, 0]));
      add(malha(new THREE.SphereGeometry(r * 0.16, 10, 8), mat(claro(cor, 0.75)), [0, r * 0.62, 0]));
      break;
    case 'oculosSol':
      for (const s of [-1, 1]) add(malha(new THREE.CylinderGeometry(r * 0.2, r * 0.2, r * 0.05, 14), c, [s * r * 0.26, 0, 0], [Math.PI / 2, 0, 0]));
      add(malha(new THREE.BoxGeometry(r * 0.2, r * 0.04, r * 0.04), c, [0, r * 0.04, 0]));
      break;
    case 'monoculo':
      add(malha(new THREE.TorusGeometry(r * 0.2, r * 0.03, 6, 18), c, [r * 0.26, 0, 0]));
      add(malha(new THREE.CylinderGeometry(r * 0.01, r * 0.01, r * 0.5, 4), c, [r * 0.42, -r * 0.3, -r * 0.05], [0, 0, 0.3]));
      break;
    case 'mascaraFesta':
      add(malha(new THREE.SphereGeometry(r * 0.5, 16, 8), c, [0, 0, 0], [0, 0, 0], [1.15, 0.42, 0.25]));
      for (const s of [-1, 1]) add(malha(new THREE.ConeGeometry(r * 0.1, r * 0.32, 5), mat(claro(cor, 0.3)), [s * r * 0.58, r * 0.16, 0], [0, 0, -s * 0.7]));
      break;
    case 'cachecol':
      add(malha(new THREE.TorusGeometry(r * 0.5, r * 0.14, 8, 20), c, [0, 0, 0], [Math.PI / 2, 0, 0]));
      add(malha(new THREE.BoxGeometry(r * 0.22, r * 0.55, r * 0.08), mat(escuro(cor, 0.85)), [r * 0.22, -r * 0.3, r * 0.5], [0.2, 0, 0.15]));
      break;
    case 'laco':
      for (const s of [-1, 1]) add(malha(new THREE.ConeGeometry(r * 0.16, r * 0.3, 6), c, [s * r * 0.15, 0, r * 0.52], [0, 0, (s * Math.PI) / 2]));
      add(malha(new THREE.SphereGeometry(r * 0.08, 8, 6), mat(escuro(cor)), [0, 0, r * 0.52]));
      break;
    case 'medalha':
      add(malha(new THREE.TorusGeometry(r * 0.46, r * 0.03, 5, 20), mat(0xc8452c), [0, 0, 0], [Math.PI / 2 + 0.25, 0, 0]));
      add(malha(new THREE.CylinderGeometry(r * 0.16, r * 0.16, r * 0.04, 16), c, [0, -r * 0.2, r * 0.5], [Math.PI / 2, 0, 0]));
      break;
    case 'sinoFesta':
      add(malha(new THREE.TorusGeometry(r * 0.46, r * 0.03, 5, 20), mat(0xc8452c), [0, 0, 0], [Math.PI / 2 + 0.25, 0, 0]));
      add(malha(new THREE.SphereGeometry(r * 0.15, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), c, [0, -r * 0.12, r * 0.52]));
      break;
    case 'colarCristal':
      add(malha(new THREE.TorusGeometry(r * 0.46, r * 0.025, 5, 20), mat(0xe8ecf4), [0, 0, 0], [Math.PI / 2 + 0.25, 0, 0]));
      add(malha(new THREE.OctahedronGeometry(r * 0.13), mat(cor, true), [0, -r * 0.2, r * 0.5], [0, 0, 0], [0.8, 1.3, 0.8]));
      break;
    case 'capaHeroi':
    case 'capaEco':
      add(malha(new THREE.BoxGeometry(r * 1.3, r * 1.5, r * 0.05), c, [0, -r * 0.6, -r * 0.15], [0.18, 0, 0]));
      add(malha(new THREE.TorusGeometry(r * 0.42, r * 0.05, 5, 16, Math.PI), mat(escuro(cor)), [0, r * 0.1, r * 0.05], [Math.PI / 2, 0, Math.PI]));
      break;
    case 'mochila':
      add(malha(new THREE.BoxGeometry(r * 0.8, r * 0.85, r * 0.45), c, [0, -r * 0.1, -r * 0.2]));
      add(malha(new THREE.BoxGeometry(r * 0.6, r * 0.3, r * 0.12), mat(escuro(cor)), [0, -r * 0.2, -r * 0.47]));
      break;
    case 'asasPapel':
      for (const s of [-1, 1]) {
        const forma = new THREE.Shape();
        forma.moveTo(0, 0);
        forma.lineTo(s * r * 1.2, r * 0.7);
        forma.lineTo(s * r * 0.9, -r * 0.35);
        forma.lineTo(0, 0);
        add(malha(new THREE.ShapeGeometry(forma), mat(cor), [s * r * 0.1, 0, -r * 0.15], [0, s * 0.5, 0]));
      }
      (g.children as THREE.Mesh[]).forEach((m) => ((m.material as THREE.Material).side = THREE.DoubleSide));
      break;
    case 'fitaCauda':
      add(malha(new THREE.TorusGeometry(r * 0.2, r * 0.06, 6, 14), c, [0, 0, 0], [0, Math.PI / 2, 0]));
      for (const s of [-1, 1]) add(malha(new THREE.BoxGeometry(r * 0.08, r * 0.35, r * 0.02), c, [s * r * 0.08, -r * 0.25, 0], [0, 0, s * 0.3]));
      break;
    case 'lanternaCauda':
      add(malha(new THREE.CylinderGeometry(r * 0.01, r * 0.01, r * 0.2, 4), mat(0x3b3f4a), [0, -r * 0.1, 0]));
      add(malha(new THREE.SphereGeometry(r * 0.16, 12, 8), mat(cor, true), [0, -r * 0.3, 0], [0, 0, 0], [1, 1.25, 1]));
      break;
    case 'anelVazio':
      add(malha(new THREE.TorusGeometry(r * 0.24, r * 0.05, 8, 18), mat(cor, true), [0, 0, 0], [0, Math.PI / 2, 0]));
      break;
  }
  return g;
}

/** Onde cada encaixe fica no osso: cabeça no alto, rosto na frente, pescoço e costas no peito, cauda na ponta. */
export function posicaoDoEncaixe(enc: EncaixeId, headR: number, torsoR: number): [number, number, number] {
  switch (enc) {
    case 'cabeca':
      return [0, headR * 0.92, 0];
    case 'rosto':
      return [0, headR * 0.12, headR * 0.92];
    case 'pescoco':
      return [0, torsoR * 0.55, torsoR * 0.15];
    case 'costas':
      return [0, torsoR * 0.35, -torsoR * 0.85];
    default:
      return [0, 0, 0];
  }
}
