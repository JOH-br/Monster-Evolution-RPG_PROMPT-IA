/**
 * O que a fase 31 desenha no mundo aberto: a boca de cada masmorra e a entrada da Toca, os veios de
 * Minério Estelar que os meteoros deixam, os riscos dos meteoros no céu e os ninhos com ovo.
 * Só malha: as regras estão em `systems/eventosMundo.ts` e `systems/entradas.ts`.
 * Poucas chamadas de desenho: cada marco é um grupo pequeno, e só os perto do jogador ficam visíveis.
 */
import * as THREE from 'three';
import { ENTRADAS_MASMORRA, MASMORRA_IDS, TOCA_ENTRADA } from '../data/lugares31';
import { MASMORRAS } from '../data/masmorras';
import { METEORO_COR, type Meteoro, type NinhoAgora } from '../systems/eventosMundo';
import type { Vein } from '../world/veins';
import type { BiomaId } from '../world/regioes';

const lambert = (color: number, emissive = 0) => new THREE.MeshLambertMaterial({ color, flatShading: true, emissive, emissiveIntensity: emissive ? 0.9 : 0 });

/** Pedra e brilho da boca de cada masmorra, pelo tema. */
const BOCA: Record<BiomaId, { pedra: number; brilho: number }> = {
  verdejante: { pedra: 0x6f6a5a, brilho: 0x6aae4c },
  gelido: { pedra: 0x8fa6bc, brilho: 0xbfe6ff },
  brasa: { pedra: 0x6a4030, brilho: 0xff8a3a },
  pantano: { pedra: 0x4a5540, brilho: 0x8fbf8a },
  planalto: { pedra: 0x9a7a52, brilho: 0xe8d9a8 },
};

/** Distância em que os marcos aparecem (m): longe disso a neblina já esconde. */
const VISTA = 220;

/** Boca de caverna: dois pilares, a verga, um degrau e a escuridão de dentro, virada para o centro do mapa. */
function bocaDeMasmorra(tema: BiomaId): THREE.Group {
  const c = BOCA[tema];
  const g = new THREE.Group();
  const pedra = lambert(c.pedra);
  const pilar = new THREE.BoxGeometry(1.1, 4.2, 1.1);
  const a = new THREE.Mesh(pilar, pedra);
  a.position.set(-1.9, 2.1, 0);
  const b = new THREE.Mesh(pilar, pedra);
  b.position.set(1.9, 2.1, 0);
  const verga = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1, 1.4), pedra);
  verga.position.y = 4.5;
  verga.rotation.z = 0.04;
  const escuro = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 3.9), new THREE.MeshBasicMaterial({ color: 0x06070a }));
  escuro.position.set(0, 1.95, -0.2);
  const runa = new THREE.Mesh(new THREE.OctahedronGeometry(0.32), lambert(c.brilho, c.brilho));
  runa.position.set(0, 4.5, 0.75);
  runa.name = 'runa';
  const degrau = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.3, 1.6), pedra);
  degrau.position.set(0, 0.1, 0.9);
  for (const m of [a, b, verga, degrau]) {
    m.castShadow = true;
    m.receiveShadow = true;
  }
  g.add(a, b, verga, escuro, runa, degrau);
  return g;
}

/** Entrada da Toca: um monte de terra com a boca escura e duas pedras. */
function bocaDaToca(): THREE.Group {
  const g = new THREE.Group();
  const monte = new THREE.Mesh(new THREE.SphereGeometry(3, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), lambert(0x7a6448));
  monte.scale.set(1.2, 0.8, 1);
  monte.castShadow = true;
  monte.receiveShadow = true;
  const boca = new THREE.Mesh(new THREE.CircleGeometry(1.1, 16), new THREE.MeshBasicMaterial({ color: 0x0a0806 }));
  boca.position.set(0, 1.0, 2.55);
  boca.rotation.x = -0.35;
  const pedra = lambert(0x8a8478);
  const p1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55), pedra);
  p1.position.set(-1.5, 0.3, 2.6);
  const p2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.4), pedra);
  p2.position.set(1.4, 0.25, 2.8);
  const placa = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.6, 0.08), lambert(0xc9a46a, 0x3a2a10));
  placa.position.set(2.1, 1.1, 2.4);
  g.add(monte, boca, p1, p2, placa);
  return g;
}

/** Ângulo da boca de uma entrada: olha para o centro do mapa (de onde o jogador costuma vir). */
const anguloDaBoca = (x: number, z: number): number => Math.atan2(-x, -z);

/**
 * Colisão das bocas (pilares das masmorras e o monte da Toca), para a grade de colisão do mundo.
 * A mesma conta de posição do modelo: rotação em y leva (x, 0) a (x cos a, -x sin a).
 */
export function colisoresDasEntradas(): Array<{ x: number; z: number; r: number }> {
  const out: Array<{ x: number; z: number; r: number }> = [];
  for (const id of MASMORRA_IDS) {
    const e = ENTRADAS_MASMORRA[id];
    const a = anguloDaBoca(e.x, e.z);
    for (const lx of [-1.9, 1.9]) out.push({ x: e.x + lx * Math.cos(a), z: e.z - lx * Math.sin(a), r: 0.75 });
  }
  const a = anguloDaBoca(TOCA_ENTRADA.x, TOCA_ENTRADA.z);
  out.push({ x: TOCA_ENTRADA.x - Math.sin(a) * 2.6, z: TOCA_ENTRADA.z - Math.cos(a) * 2.6, r: 2.6 });
  return out;
}

/** Bocas das masmorras e a entrada da Toca, no chão do mundo. */
export class EntradasView {
  readonly group = new THREE.Group();
  private readonly marcos: Array<{ obj: THREE.Object3D; x: number; z: number }> = [];
  private t = 0;

  constructor(heightAt: (x: number, z: number) => number) {
    this.group.name = 'entradas31';
    for (const id of MASMORRA_IDS) {
      const e = ENTRADAS_MASMORRA[id];
      const g = bocaDeMasmorra(MASMORRAS[id].tema);
      g.position.set(e.x, heightAt(e.x, e.z) - 0.15, e.z);
      g.rotation.y = anguloDaBoca(e.x, e.z);
      g.name = `boca-${id}`;
      this.group.add(g);
      this.marcos.push({ obj: g, x: e.x, z: e.z });
    }
    const toca = bocaDaToca();
    // A boca fica 2,6 m à frente do monte: o monte vai para trás da entrada.
    const ang = anguloDaBoca(TOCA_ENTRADA.x, TOCA_ENTRADA.z);
    const mx = TOCA_ENTRADA.x - Math.sin(ang) * 2.6;
    const mz = TOCA_ENTRADA.z - Math.cos(ang) * 2.6;
    toca.position.set(mx, heightAt(mx, mz) - 0.2, mz);
    toca.rotation.y = ang;
    toca.name = 'boca-toca';
    this.group.add(toca);
    this.marcos.push({ obj: toca, x: TOCA_ENTRADA.x, z: TOCA_ENTRADA.z });
  }

  update(dt: number, px: number, pz: number): void {
    this.t += dt;
    for (const m of this.marcos) {
      m.obj.visible = Math.hypot(m.x - px, m.z - pz) < VISTA;
      const runa = m.obj.getObjectByName('runa');
      if (runa && m.obj.visible) {
        runa.rotation.y = this.t * 1.2;
        runa.position.y = 4.5 + Math.sin(this.t * 2) * 0.08;
      }
    }
  }
}

/** Cristais de Minério Estelar, riscos de meteoro no céu e ninhos com ovo. */
export class EventosView {
  readonly group = new THREE.Group();
  private readonly veios = new Map<string, THREE.Group>();
  private readonly riscos = new Map<string, THREE.Mesh>();
  private readonly ninhos = new Map<string, THREE.Group>();
  private readonly matCristal = lambert(METEORO_COR, 0x4a5aa0);
  private readonly matRisco = new THREE.MeshBasicMaterial({ color: 0xdfe8ff, transparent: true, opacity: 0.9, fog: false });
  private readonly geoCristal = new THREE.OctahedronGeometry(0.5);
  private readonly geoRisco = new THREE.CylinderGeometry(0.06, 0.5, 26, 6, 1, true);
  private t = 0;

  constructor() {
    this.group.name = 'eventos31';
  }

  /** Veios de meteoro ainda não minerados. `pronto` diz se o veio ainda tem minério. */
  setVeios(veios: readonly Vein[], pronto: (id: string) => boolean): void {
    const vivos = new Set<string>();
    for (const v of veios) {
      if (!pronto(v.id)) continue;
      vivos.add(v.id);
      if (this.veios.has(v.id)) continue;
      const g = new THREE.Group();
      g.name = `veio-${v.id}`;
      // Cratera rasa: uma calota achatada que afunda no chão (acompanha a encosta sem flutuar).
      const cratera = new THREE.Mesh(new THREE.SphereGeometry(1.3, 10, 6), lambert(0x4a4038));
      cratera.scale.set(1, 0.14, 1);
      cratera.position.y = -0.05;
      g.add(cratera);
      for (let k = 0; k < 5; k++) {
        const c = new THREE.Mesh(this.geoCristal, this.matCristal);
        const a = (k / 5) * Math.PI * 2;
        c.position.set(Math.cos(a) * 0.45 * (k ? 1 : 0), 0.35 + (k ? 0 : 0.25), Math.sin(a) * 0.45 * (k ? 1 : 0));
        c.scale.set(0.6, k ? 1.2 : 1.8, 0.6);
        c.rotation.set((k - 2) * 0.2, a, (k % 2) * 0.3);
        c.castShadow = true;
        g.add(c);
      }
      const luz = new THREE.PointLight(METEORO_COR, 2.5, 9, 1.8);
      luz.position.y = 1.2;
      g.add(luz);
      g.position.set(v.x, v.y, v.z);
      this.group.add(g);
      this.veios.set(v.id, g);
    }
    for (const [id, g] of this.veios)
      if (!vivos.has(id)) {
        this.group.remove(g);
        g.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.geometry && m.geometry !== this.geoCristal) m.geometry.dispose();
        });
        this.veios.delete(id);
      }
  }

  /** Meteoros que caem nos próximos segundos: um risco do alto até o ponto de queda. */
  setMeteoros(lista: readonly Meteoro[], clock: number): void {
    const vivos = new Set(lista.map((m) => m.id));
    for (const m of lista) {
      let r = this.riscos.get(m.id);
      if (!r) {
        r = new THREE.Mesh(this.geoRisco, this.matRisco);
        r.name = `risco-${m.id}`;
        r.rotation.z = 0.6;
        this.group.add(r);
        this.riscos.set(m.id, r);
      }
      // Faltam até 20 s: o risco desce de 260 m até o chão.
      const falta = Math.max(0, m.cai - clock) / 20;
      r.position.set(m.x + falta * 150, m.y + 8 + falta * 250, m.z);
    }
    for (const [id, r] of this.riscos)
      if (!vivos.has(id)) {
        this.group.remove(r);
        this.riscos.delete(id);
      }
  }

  /** Ninhos que têm ovo agora. */
  setNinhos(lista: readonly NinhoAgora[], heightAt: (x: number, z: number) => number): void {
    const vivos = new Set(lista.map((n) => n.ninho.id));
    for (const n of lista) {
      if (this.ninhos.has(n.ninho.id)) continue;
      const g = new THREE.Group();
      g.name = `ninho-${n.ninho.id}`;
      const palha = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.28, 6, 12).rotateX(-Math.PI / 2), lambert(0x9a7a4a));
      palha.position.y = 0.22;
      const ovo = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), lambert(corDoOvo(n.ninho.bioma), 0x222222));
      ovo.scale.y = 1.3;
      ovo.position.y = 0.42;
      ovo.name = 'ovo';
      palha.castShadow = true;
      ovo.castShadow = true;
      g.add(palha, ovo);
      g.position.set(n.ninho.x, heightAt(n.ninho.x, n.ninho.z), n.ninho.z);
      this.group.add(g);
      this.ninhos.set(n.ninho.id, g);
    }
    for (const [id, g] of this.ninhos)
      if (!vivos.has(id)) {
        this.group.remove(g);
        g.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
        this.ninhos.delete(id);
      }
  }

  update(dt: number): void {
    this.t += dt;
    for (const g of this.veios.values()) g.rotation.y = Math.sin(this.t * 0.5) * 0.08;
    for (const g of this.ninhos.values()) {
      const ovo = g.getObjectByName('ovo');
      if (ovo) ovo.rotation.z = Math.sin(this.t * 3) * 0.08 * (Math.sin(this.t * 0.7) > 0.6 ? 1 : 0);
    }
  }

  /** Quantos de cada coisa estão na cena (testes). */
  contagem(): { veios: number; riscos: number; ninhos: number } {
    return { veios: this.veios.size, riscos: this.riscos.size, ninhos: this.ninhos.size };
  }
}

const COR_OVO: Record<BiomaId, number> = { verdejante: 0xe8e0c0, gelido: 0xd8ecff, brasa: 0xf0b080, pantano: 0xa8c090, planalto: 0xf0e0a8 };
const corDoOvo = (b: BiomaId): number => COR_OVO[b];
