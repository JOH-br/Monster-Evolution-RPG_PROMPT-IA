/**
 * Visual dos chefes novos (fase 32): o rosto próprio de cada um e os efeitos das mecânicas (névoa, escudo,
 * reflexos e a cor do aviso por tipo de defesa). O corpo continua sendo o modelo esculpido de sempre
 * (SculptCreature com `criatura.body` e `criatura.look`); este módulo monta o que vai por cima.
 *
 * Rosto: `montarRosto(def.rosto, r)` devolve um grupo no espaço da cabeça (origem no centro, +z para a frente,
 * `r` = raio da cabeça). Na integração ele vai no osso da cabeça, no lugar do rosto genérico (pedido do dono:
 * nenhum rosto igual). Só geometria simples e poucos triângulos por rosto.
 */
import * as THREE from 'three';
import { trocarCor } from '../core/daltonismo';
import type { RostoDef } from '../data/chefes';
import type { DefesaGolpe } from '../systems/eventosCombate';

/** Cor do aviso no chão e no brilho do chefe, por tipo de defesa (o jogador aprende: amarelo apara, vermelho esquiva). */
export const COR_DEFESA: Record<DefesaGolpe, number> = { aparavel: 0xffd23a, esquivavel: 0xff3b30, area: 0xff8a1f };

const toon = (color: number, emissive = 0, brilho = 0) => new THREE.MeshToonMaterial({ color, emissive: new THREE.Color(emissive), emissiveIntensity: brilho });

/** Um olho com a forma pedida. Devolve o pivô (o olho e a pupila dentro). */
function olho(def: RostoDef['olhos'], r: number): THREE.Group {
  const g = new THREE.Group();
  const er = def.tamanho * r;
  let geo: THREE.BufferGeometry;
  switch (def.forma) {
    case 'fenda':
      geo = new THREE.BoxGeometry(er * 2.4, er * 0.45, er * 0.5);
      break;
    case 'losango':
      geo = new THREE.OctahedronGeometry(er, 0);
      break;
    case 'amendoa':
      geo = new THREE.SphereGeometry(er, 14, 10);
      geo.scale(1.35, 0.7, 0.8);
      break;
    default:
      geo = new THREE.SphereGeometry(er, 16, 12);
  }
  const ball = new THREE.Mesh(geo, toon(def.cor, def.cor, def.brilho));
  ball.name = 'olho';
  g.add(ball);
  if (def.pupila !== 'nenhuma') {
    const pg = new THREE.SphereGeometry(er * 0.42, 10, 8);
    if (def.pupila === 'horizontal') pg.scale(1.5, 0.45, 0.6);
    else if (def.pupila === 'vertical') pg.scale(0.4, 1.5, 0.6);
    else pg.scale(1, 1, 0.6);
    const pupila = new THREE.Mesh(pg, toon(0x120c14));
    pupila.name = 'pupila';
    pupila.position.z = er * 0.78;
    g.add(pupila);
  }
  return g;
}

/** Onde fica cada olho: em linha, centrado, na altura e no espaço pedidos; saltados sobem para o alto da cabeça. */
export function posicoesDosOlhos(def: RostoDef['olhos'], r: number): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  for (let i = 0; i < def.n; i++) {
    const t = def.n === 1 ? 0 : i / (def.n - 1) - 0.5;
    const x = t * def.espaco * r * (def.n === 1 ? 0 : 2);
    const y = def.altura * r * (def.saltados ? 1.25 : 1);
    const z = Math.sqrt(Math.max(0.05, 1 - (x / r) ** 2 - (y / r) ** 2)) * r * (def.saltados ? 0.55 : 0.92);
    out.push(new THREE.Vector3(x, y, z));
  }
  return out;
}

function boca(def: RostoDef['boca'], r: number, cor: number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'boca';
  const w = def.largura * r * 0.5;
  const escuro = toon(0x2a1218);
  switch (def.forma) {
    case 'larga': {
      // Um sorriso largo de anfíbio: arco achatado de orelha a orelha.
      const geo = new THREE.TorusGeometry(w, r * 0.05, 6, 24, Math.PI * 0.9);
      const m = new THREE.Mesh(geo, escuro);
      m.rotation.z = Math.PI * 1.05;
      m.scale.set(1, 0.35, 1);
      g.add(m);
      break;
    }
    case 'bico': {
      const geo = new THREE.ConeGeometry(r * 0.42 * def.largura, r * 1.0, 10);
      geo.rotateX(Math.PI / 2);
      const m = new THREE.Mesh(geo, toon(0xd8b860));
      m.position.z = r * 0.35;
      // Inclinado para baixo: de frente, o bico se lê como bico (e não como um ponto).
      m.rotation.x = 0.55;
      // Ponta curva para baixo, de ave de rapina.
      const ponta = new THREE.Mesh(new THREE.ConeGeometry(r * 0.08, r * 0.3, 6), toon(0x3a2f26));
      ponta.position.set(0, -r * 0.34, r * 0.72);
      ponta.rotation.x = Math.PI;
      g.add(m, ponta);
      break;
    }
    case 'grade': {
      // Grade de cárcere no lugar da boca: barras verticais numa moldura.
      const barra = new THREE.BoxGeometry(r * 0.05, r * 0.32, r * 0.06);
      for (let i = -2; i <= 2; i++) {
        const b = new THREE.Mesh(barra, toon(0x2e2c26));
        b.position.x = (i / 2) * w * 0.8;
        g.add(b);
      }
      const moldura = new THREE.Mesh(new THREE.BoxGeometry(w * 2, r * 0.06, r * 0.08), toon(cor));
      moldura.position.y = r * 0.17;
      g.add(moldura);
      break;
    }
    case 'fenda': {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w * 2, r * 0.03, r * 0.04), escuro);
      g.add(m);
      break;
    }
    default:
      break;
  }
  return g;
}

function extra(nome: RostoDef['extras'][number], r: number, d: RostoDef, olhos: THREE.Vector3[]): THREE.Object3D {
  const g = new THREE.Group();
  g.name = nome;
  const det = toon(d.cores.detalhe);
  switch (nome) {
    case 'barbilhoes':
      for (const s of [1, -1]) {
        const c = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.03, r * 0.012, r * 0.7, 6), det);
        c.position.set(s * r * 0.55, -r * 0.45, r * 0.6);
        c.rotation.z = s * 0.5;
        g.add(c);
      }
      break;
    case 'papo': {
      const p = new THREE.Mesh(new THREE.SphereGeometry(r * 0.45, 14, 10), det);
      p.scale.set(1.2, 0.6, 0.9);
      p.position.set(0, -r * 0.7, r * 0.35);
      g.add(p);
      break;
    }
    case 'sobrancelhaPesada':
      for (const o of olhos) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(r * 0.42, r * 0.09, r * 0.14), toon(0x3a2f26));
        b.position.set(o.x, o.y + r * 0.16, o.z + r * 0.02);
        b.rotation.z = -Math.sign(o.x || 1) * 0.35;
        g.add(b);
      }
      break;
    case 'cristaDePenas':
      for (let i = 0; i < 5; i++) {
        const c = new THREE.Mesh(new THREE.ConeGeometry(r * 0.12, r * (0.6 + i * 0.1), 5), det);
        c.position.set(0, r * 0.9, r * (0.2 - i * 0.22));
        c.rotation.x = -0.5 - i * 0.12;
        g.add(c);
      }
      break;
    case 'mascaraDePedra': {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.85, r * 0.8, r * 0.12, 8, 1, false), toon(d.cores.pele));
      m.rotation.x = Math.PI / 2;
      m.position.z = r * 0.82;
      m.scale.set(1, 1, 1.2);
      g.add(m);
      break;
    }
    case 'musgo':
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI;
        const s = new THREE.Mesh(new THREE.SphereGeometry(r * 0.12, 6, 5), det);
        s.position.set(Math.cos(a) * r * 0.8, r * 0.6 + Math.sin(a) * r * 0.3, r * 0.55);
        g.add(s);
      }
      break;
    case 'veuDeLuz': {
      const v = new THREE.Mesh(
        new THREE.CircleGeometry(r * 0.6, 20, Math.PI, Math.PI),
        new THREE.MeshBasicMaterial({ color: 0xfff8e6, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false }),
      );
      v.position.set(0, -r * 0.12, r * 0.86);
      g.add(v);
      break;
    }
    case 'coroaDeEspelhos':
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const e = new THREE.Mesh(
          new THREE.PlaneGeometry(r * 0.22, r * 0.4),
          new THREE.MeshStandardMaterial({ color: 0xf0f4ff, metalness: 1, roughness: 0.05, side: THREE.DoubleSide }),
        );
        e.position.set(Math.sin(a) * r * 0.7, r * 1.05, Math.cos(a) * r * 0.7);
        e.lookAt(0, r * 1.05, 0);
        g.add(e);
      }
      break;
    case 'lagrimasDeLuz':
      for (const o of olhos.filter((p) => Math.abs(p.x) > r * 0.2)) {
        const l = new THREE.Mesh(new THREE.ConeGeometry(r * 0.04, r * 0.3, 5), toon(d.cores.detalhe, d.cores.detalhe, 0.8));
        l.position.set(o.x, o.y - r * 0.28, o.z);
        l.rotation.x = Math.PI;
        g.add(l);
      }
      break;
  }
  return g;
}

/** O rosto inteiro de um chefe, no espaço da cabeça. */
export function montarRosto(d: RostoDef, r: number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'rostoDeChefe';
  const pos = posicoesDosOlhos(d.olhos, r);
  for (const p of pos) {
    const o = olho(d.olhos, r);
    o.position.copy(p);
    if (d.olhos.saltados) {
      // Olhos de sapo: cada um num montinho no alto da cabeça.
      const monte = new THREE.Mesh(new THREE.SphereGeometry(d.olhos.tamanho * r * 1.25, 12, 8), toon(d.cores.pele));
      monte.position.copy(p).add(new THREE.Vector3(0, -d.olhos.tamanho * r * 0.5, -d.olhos.tamanho * r * 0.3));
      g.add(monte);
    }
    g.add(o);
  }
  const b = boca(d.boca, r, d.cores.detalhe);
  b.position.set(0, d.boca.forma === 'bico' ? -r * 0.05 : -r * 0.38, r * (d.boca.forma === 'bico' ? 0.55 : 0.9));
  g.add(b);
  for (const e of d.extras) g.add(extra(e, r, d, pos));
  return g;
}

/** Assinatura do rosto para comparar (teste e depuração): nomes, formas e quantidades. */
export function assinaturaDoRosto(g: THREE.Object3D): string {
  const partes: string[] = [];
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) partes.push(`${o.parent?.name || o.name}:${o.geometry.type}`);
  });
  return partes.sort().join('|');
}

export function triangulosDoRosto(g: THREE.Object3D): number {
  let n = 0;
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      const geo = o.geometry as THREE.BufferGeometry;
      n += (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
    }
  });
  return n;
}

export function descartar(g: THREE.Object3D): void {
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
    }
  });
}

// ---------- Efeitos das mecânicas ----------

/** Onde os reflexos da Lumiara aparecem: em volta do centro, girando devagar. A verdadeira é um deles (a cena decide qual). */
export function posicoesDosReflexos(cx: number, cz: number, n: number, tempoMs: number, raio = 5): Array<{ x: number; z: number }> {
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = (i / (n + 1)) * Math.PI * 2 + tempoMs * 0.0004;
    return { x: cx + Math.sin(a) * raio, z: cz + Math.cos(a) * raio };
  });
}

/**
 * Bolha do escudo elemental: esfera translúcida da cor do elemento, um pouco maior que o chefe. Só a face de fora:
 * numa sala apertada de masmorra a câmera entra na bolha, e a face de dentro cobria a tela inteira.
 */
export function criarEscudo(cor: number, raio: number): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(raio, 24, 16),
    new THREE.MeshBasicMaterial({ color: cor, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.FrontSide }),
  );
  m.name = 'escudoElemental';
  return m;
}

/** Névoa da Brumagoa: discos baixos e translúcidos em camadas sobre a arena (barato: 6 planos). */
export function criarNevoa(raio: number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'nevoa';
  const geo = new THREE.CircleGeometry(raio, 32);
  geo.rotateX(-Math.PI / 2);
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xcfdccf, transparent: true, opacity: 0.1, depthWrite: false }));
    m.position.y = 0.4 + i * 0.5;
    g.add(m);
  }
  return g;
}

/** Densidade da névoa (0..1) para o fade: sobe em 0,6 s ao esconder e desce em 0,4 s ao revelar. */
export function densidadeDaNevoa(escondida: boolean, msDesdeAMudanca: number): number {
  return escondida ? Math.min(1, msDesdeAMudanca / 600) : Math.max(0, 1 - msDesdeAMudanca / 400);
}

// ---------- Na cena do jogo (integração) ----------

/**
 * O que a luta de um chefe novo põe na cena além do corpo: a marca do golpe no chão (cor pela defesa),
 * a névoa, o escudo e o contorno da arena. Uma instância por luta; `descartarCena` solta tudo.
 */
export class CenaChefeNovo {
  readonly group = new THREE.Group();
  private readonly circulo: THREE.Mesh;
  private readonly linha: THREE.Mesh;
  private readonly borda: THREE.Mesh;
  readonly nevoa: THREE.Group;
  readonly escudo: THREE.Mesh;
  // Começa "há muito tempo sem névoa": com 0, a névoa aparecia inteira nos primeiros 400 ms de toda luta (fade de saída).
  private nevoaDesde = -1e9;
  private nevoaAntes = false;

  constructor(
    corElemento: number,
    readonly arena: number,
    raioDoCorpo: number,
  ) {
    this.group.name = 'cenaChefeNovo';
    const mat = (cor: number, op: number) =>
      new THREE.MeshBasicMaterial({ color: cor, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide });
    this.circulo = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2), mat(0xffffff, 0.75));
    this.linha = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5), mat(0xffffff, 0.4));
    this.borda = new THREE.Mesh(new THREE.RingGeometry(arena - 0.25, arena, 96).rotateX(-Math.PI / 2), mat(corElemento, 0.35));
    this.circulo.visible = this.linha.visible = false;
    this.nevoa = criarNevoa(arena);
    this.nevoa.visible = false;
    this.escudo = criarEscudo(corElemento, raioDoCorpo);
    this.escudo.visible = false;
    this.group.add(this.circulo, this.linha, this.borda, this.nevoa, this.escudo);
  }

  /** A marca do golpe em andamento (null apaga). `falta` de 0 a 1 faz a marca pulsar mais perto do impacto. */
  marcar(
    m: { forma: 'alvo' | 'circulo' | 'linha'; x: number; z: number; dx: number; dz: number; alcance: number } | null,
    defesa: DefesaGolpe,
    y: number,
    progresso: number,
  ): void {
    this.circulo.visible = !!m && m.forma !== 'linha';
    this.linha.visible = !!m && m.forma === 'linha';
    if (!m) return;
    const cor = trocarCor(COR_DEFESA[defesa]);
    const alvo = m.forma === 'linha' ? this.linha : this.circulo;
    (alvo.material as THREE.MeshBasicMaterial).color.setHex(cor);
    (alvo.material as THREE.MeshBasicMaterial).opacity = 0.35 + 0.5 * Math.min(1, Math.max(0, progresso));
    alvo.position.set(m.x, y + 0.08, m.z);
    if (m.forma === 'linha') {
      alvo.rotation.y = Math.atan2(m.dx, m.dz);
      alvo.scale.set(2.6, 1, m.alcance);
    } else alvo.scale.setScalar(m.alcance);
  }

  /** Arena, névoa e escudo a cada quadro. `ms` é o relógio da luta. */
  atualizar(o: { cx: number; cz: number; y: number; chefe: { x: number; y: number; z: number }; nevoa: boolean; escudo: boolean; ms: number }): number {
    this.borda.position.set(o.cx, o.y + 0.06, o.cz);
    this.nevoa.position.set(o.cx, o.y, o.cz);
    if (o.nevoa !== this.nevoaAntes) {
      this.nevoaAntes = o.nevoa;
      this.nevoaDesde = o.ms;
    }
    const dens = densidadeDaNevoa(o.nevoa, o.ms - this.nevoaDesde);
    this.nevoa.visible = dens > 0.01;
    this.nevoa.children.forEach((c, i) => {
      ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = dens * (0.34 - i * 0.03);
      c.rotation.y = o.ms * 0.00005 * (i % 2 ? 1 : -1);
    });
    this.escudo.visible = o.escudo;
    this.escudo.position.set(o.chefe.x, o.chefe.y, o.chefe.z);
    if (o.escudo) this.escudo.rotation.y = o.ms * 0.0008;
    return dens;
  }

  descartarCena(): void {
    this.group.removeFromParent();
    descartar(this.group);
  }
}
