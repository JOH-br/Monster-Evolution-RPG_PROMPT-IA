/**
 * Fase 31 no jogo: biomas novos (névoa e nome no HUD), eventos do mundo (meteoros, bandos, ninhos),
 * e os espaços internos (masmorras com quebra-cabeça, casas das aldeias e a Toca decorável).
 *
 * Parte da classe Game (veja docs/planos/fase-35.md): os métodos rodam com `this` = o jogo. O estado
 * mora em `jogo.mapa31` (criado pelo sistema `mundo31`), e a lógica por quadro roda pelo sistema.
 *
 * Como os espaços funcionam: o espaço fica em coordenadas locais em volta de (0, 0). Ao entrar, o
 * jogador vai para lá, o chão do mundo é trocado pelo chão do espaço (`chaoDoHeroi`), o resto da cena
 * é escondido a cada quadro e a neblina e o céu saem. Ao sair, tudo volta e o jogador aparece na porta.
 * O save guarda a porta (`posicaoParaSalvar`), nunca a posição de dentro.
 */
import * as THREE from 'three';
import { ELEMENTS, type ElementId } from '../data/elements';
import { isItemId, ITEMS, type ItemId } from '../data/items';
import { countOf } from '../systems/inventory';
import { ENTRADAS_MASMORRA, isMasmorraId, type MasmorraId } from '../data/lugares31';
import { MASMORRAS } from '../data/masmorras';
import { BOSS_IDS } from '../data/bosses';
import { isWildSpecies } from '../data/bosses';
import { WILD_SPECIES, type WildSpeciesId } from '../data/wild';
import type { Hero } from '../hero';
import { EntradasView, EventosView } from '../render/mapa31Render';
import { liberarGrupo, MasmorraView, montarCasa, montarToca } from '../render/espacoRender';
import { mulberry32 } from '../core/rng';
import { wildLevelAt } from '../systems/combat';
import { abrirCasa, abrirToca, todasAsEntradas, type Entrada } from '../systems/entradas';
import { eventosAtivos, nomeDoBioma, type EventosAtivos } from '../systems/eventosMundo';
import { desbloquearLore } from '../systems/lore';
import { LORE } from '../data/lore';
import {
  andar,
  chegouAoFim,
  criarEstado,
  DIRECOES,
  gradeDaMasmorra,
  inicioDe,
  PASSO,
  resolverMasmorra,
  usar,
  type Direcao,
  type MasmorraEstado,
} from '../systems/masmorra';
import { abrirBauDaMasmorra, catalogoParaTela, concluirMasmorra, decorar, guardarPeca } from '../systems/mundo';
import { veinReady } from '../systems/session';
import { bonusDescanso, confortoDaToca, gradeDaToca, type PecaColocada } from '../systems/toca';
import { daylight, hourOf } from '../systems/worldtime';
import { TocaScreen } from '../ui/tocaScreen';
import { atmosferaEm } from '../world/atmosfera';
import { centroDoLadrilho, chaoDoEspaco, dentroDaGrade, ladrilhoDe, type ChaoEspaco, type GradeEspaco } from '../world/espacos';
import { BIOMAS } from '../world/regioes';
import type { Vein } from '../world/veins';
import type { Ground } from '../entities/player';
import type { Interactable } from './comum';
import type { Game } from '../game';

import { t as tr, L, ativarTextos } from '../i18n';
/** Distância para pegar o ovo de um ninho e para o guardião aparecer (m). */
const OVO_ALCANCE = 2.4;
const GUARDIAO_PERTO = 32;
/** Distância em que um bando em trânsito aparece (m). */
const BANDO_PERTO = 90;
/** Tempo empurrando um bloco até ele andar um ladrilho (s). */
const EMPURRAO = 0.3;

interface MasmorraNoJogo {
  id: MasmorraId;
  estado: MasmorraEstado;
  grade: GradeEspaco;
  view: MasmorraView;
  /** Ladrilho do jogador (índice j * W + i), ou null fora da grade. */
  jogador: number | null;
  /** Bloco que o jogador está empurrando agora (marcado pela colisão) e há quanto tempo. */
  empurrandoAgora: Direcao | null;
  empurrando: Direcao | null;
  empurraoT: number;
  avisouFim: boolean;
}

export interface Espaco31 {
  tipo: Entrada['tipo'];
  id: string;
  nome: string;
  chao: ChaoEspaco;
  grade: GradeEspaco;
  grupo: THREE.Group;
  masmorra: MasmorraNoJogo | null;
  /** Saída de uma casa ou da Toca (coordenadas locais). */
  saida: { x: number; z: number } | null;
  /** Onde o jogador volta ao sair (a porta, no mundo). */
  volta: { x: number; z: number; facing: number };
  escondidos: Map<THREE.Object3D, boolean>;
  spawnPausado: boolean;
  camera: { pitch: number; distance: number };
}

/** Estado da fase 31 no jogo (não vai no save: o que é salvo está em `session.mundo` e `session.harvested`). */
export class EstadoMapa31 {
  readonly entradas = todasAsEntradas();
  readonly entradasView: EntradasView;
  readonly eventosView = new EventosView();
  readonly tocaTela: TocaScreen;
  eventos: EventosAtivos | null = null;
  eventosT = 0;
  espaco: Espaco31 | null = null;
  /** Bandos e guardiões que já apareceram (não repetem na mesma visita). */
  readonly bandosVistos = new Set<string>();
  readonly guardioes = new Map<string, number>();
  chuvaAvisada = -1;

  constructor(jogo: Game) {
    this.entradasView = new EntradasView((x, z) => jogo.world.heightAt(x, z));
    this.tocaTela = new TocaScreen({
      catalogo: () => catalogoParaTela(jogo.p1.requireSession().mundo, jogo.p1.requireSession().inventory, jogo.chefesVencidos()),
      toca: () => jogo.p1.requireSession().mundo.toca,
      colocar: (c) => jogo.colocarNaToca(c),
      guardar: (n) => jogo.guardarDaToca(n),
      conforto: () => confortoDaToca(jogo.p1.requireSession().mundo.toca),
      bonus: () => bonusDescanso(confortoDaToca(jogo.p1.requireSession().mundo.toca)),
      fechar: () => jogo.closeMenu(),
    });
  }
}

const NOME_DA_CELULA: Record<string, { rotulo: string; toque: string }> = {
  L: { rotulo: L('jogo.mapa31.nomeDaCelula.L.rotulo'), toque: L('jogo.mapa31.nomeDaCelula.L.toque') },
  F: { rotulo: L('jogo.mapa31.nomeDaCelula.F.rotulo'), toque: L('jogo.mapa31.nomeDaCelula.F.toque') },
  G: { rotulo: L('jogo.mapa31.nomeDaCelula.G.rotulo'), toque: L('jogo.mapa31.nomeDaCelula.G.toque') },
  V: { rotulo: L('jogo.mapa31.nomeDaCelula.V.rotulo'), toque: L('jogo.mapa31.nomeDaCelula.V.toque') },
  R: { rotulo: L('jogo.mapa31.nomeDaCelula.R.rotulo'), toque: L('jogo.mapa31.nomeDaCelula.R.toque') },
  T: { rotulo: L('jogo.mapa31.nomeDaCelula.T.rotulo'), toque: L('jogo.mapa31.nomeDaCelula.T.toque') },
  C: { rotulo: L('jogo.mapa31.nomeDaCelula.C.rotulo'), toque: L('jogo.mapa31.nomeDaCelula.C.toque') },
  $: { rotulo: L('jogo.mapa31.nomeDaCelula.$.rotulo'), toque: L('jogo.mapa31.nomeDaCelula.$.toque') },
};

/** Fase 31: biomas novos, eventos do mundo e espaços internos. */
export class Mapa31Part {
  // ---------- Consultas que outras partes usam ----------

  /** O chão em que o herói pisa: o do espaço, se está dentro de um, ou o do mundo. */
  chaoDoHeroi(this: Game, h: Hero): Ground & { resolve?: ChaoEspaco['resolve'] } {
    const e = this.mapa31?.espaco;
    if (!e) return this.world;
    // Foi levado para fora por outra regra (desmaio, viagem rápida): sai do espaço sem mover ninguém.
    const p = h.body;
    if (Math.abs(p.x) > e.chao.limit + 6 || Math.abs(p.z) > e.chao.limit + 6) {
      this.sairDoEspaco(false);
      return this.world;
    }
    return e.chao;
  }

  /** A colisão horizontal do herói: paredes do espaço, ou árvores e casas do mundo. */
  colisaoDoHeroi(this: Game, h: Hero): (x: number, z: number, r: number) => { x: number; z: number } {
    const chao = this.chaoDoHeroi(h);
    return chao.resolve ? chao.resolve : (x, z, r) => this.grid.resolve(x, z, r);
  }

  dentroDeEspaco(this: Game): boolean {
    return !!this.mapa31?.espaco;
  }

  /** Nome e cor do lugar no HUD: o espaço, ou o bioma de verdade (com o pântano e o planalto). */
  lugarDoHud(this: Game, x: number, z: number): { name: string; uiColor: string } {
    const e = this.mapa31?.espaco;
    if (e) {
      const carga = e.masmorra?.estado.carga;
      return { name: carga ? tr('jogo.mapa31.lugarDoHud.carga', { nome: e.nome, nome2: ELEMENTS[carga].name }) : e.nome, uiColor: '#c9a46a' };
    }
    const id = this.world.biomaAt(x, z);
    return { name: nomeDoBioma(id), uiColor: BIOMAS[id].uiColor };
  }

  /** Multiplica a cura do descanso: na Toca, pelo conforto dela. */
  bonusDescansoAqui(this: Game, h: Hero): number {
    const s = h.session;
    return s && this.mapa31?.espaco?.tipo === 'toca' ? bonusDescanso(confortoDaToca(s.mundo.toca)) : 1;
  }

  /** Posição que vai no save: dentro de um espaço, a porta dele no mundo. */
  posicaoParaSalvar(this: Game, h: Hero): { x: number; z: number; facing: number } {
    const e = this.mapa31?.espaco;
    return e ? { ...e.volta } : { x: h.body.x, z: h.body.z, facing: h.body.facing };
  }

  /** Veios dos meteoros que ainda existem (entram na busca de interação como os outros veios). */
  veiosDoMapa31(this: Game): Vein[] {
    return this.mapa31 && !this.mapa31.espaco ? (this.mapa31.eventos?.veios ?? []) : [];
  }

  chefesVencidos(this: Game): typeof BOSS_IDS {
    const s = this.p1.requireSession();
    return BOSS_IDS.filter((id) => (s.world.bossWins[id] ?? 0) > 0);
  }

  /** Prêmio do baú de uma masmorra. Gancho para o agente RPG acrescentar o dele. */
  recompensaDaMasmorra(this: Game, id: MasmorraId): ReadonlyArray<{ item: ItemId; qtd: number }> {
    // Fase 32 (RPG): mais uma runa de nível 2 da família da masmorra (src/jogo/combate2.ts).
    return [...MASMORRAS[id].recompensa, ...this.premioDeCombateDaMasmorra(id)];
  }

  // ---------- Interação ----------

  /** O que dá para usar aqui: dentro de um espaço, só as peças dele; fora, portas e ovos. */
  interagivelDoMapa31(this: Game, h: Hero): Interactable | null {
    const st = this.mapa31;
    const s = h.session;
    if (!st || !s) return null;
    const p = h.body;
    const e = st.espaco;
    if (e) {
      if (h !== this.p1) return null;
      if (e.masmorra) return this.interagivelDaMasmorra(e.masmorra, p.x, p.z, p.facing);
      if (e.saida && Math.hypot(e.saida.x - p.x, e.saida.z - p.z) < 1.5)
        return {
          kind: 'mapa31',
          acao: 'sair',
          rotulo: e.tipo === 'toca' ? tr('jogo.mapa31.interagivelDoMapa31.sair_toca') : tr('jogo.mapa31.interagivelDoMapa31.sair_casa'),
          toque: tr('jogo.mapa31.interagivelDoMapa31.sair'),
        };
      if (e.tipo === 'toca')
        return {
          kind: 'mapa31',
          acao: 'decorar',
          rotulo: tr('jogo.mapa31.interagivelDoMapa31.decorar_toca'),
          toque: tr('jogo.mapa31.interagivelDoMapa31.decorar'),
        };
      return null;
    }
    if (h !== this.p1) return null;
    for (const n of st.eventos?.ninhos ?? [])
      if (Math.hypot(n.ninho.x - p.x, n.ninho.z - p.z) < OVO_ALCANCE)
        return {
          kind: 'mapa31',
          acao: `ovo:${n.chaveOvo}`,
          rotulo: tr('jogo.mapa31.interagivelDoMapa31.pegar_ovo_ninho'),
          toque: tr('jogo.mapa31.interagivelDoMapa31.ovo'),
        };
    let melhor: Entrada | null = null;
    let d = Infinity;
    for (const en of st.entradas) {
      const dd = Math.hypot(en.x - p.x, en.z - p.z);
      const alcance = en.tipo === 'casa' ? 1.6 : 3;
      if (dd <= alcance && dd < d) {
        d = dd;
        melhor = en;
      }
    }
    if (!melhor) return null;
    if (melhor.tipo === 'masmorra') {
      const feita = s.mundo.masmorras[melhor.id]?.feita ? tr('jogo.mapa31.interagivelDoMapa31.concluida') : '';
      return {
        kind: 'mapa31',
        acao: `entrar:masmorra:${melhor.id}`,
        rotulo: tr('jogo.mapa31.interagivelDoMapa31.entrar', { nome: ENTRADAS_MASMORRA[melhor.id].nome, feita }),
        toque: tr('jogo.mapa31.interagivelDoMapa31.entrar2'),
      };
    }
    if (melhor.tipo === 'toca')
      return {
        kind: 'mapa31',
        acao: 'entrar:toca:toca',
        rotulo: tr('jogo.mapa31.interagivelDoMapa31.entrar_toca'),
        toque: tr('jogo.mapa31.interagivelDoMapa31.toca'),
      };
    return {
      kind: 'mapa31',
      acao: `entrar:casa:${melhor.id}`,
      rotulo: tr('jogo.mapa31.interagivelDoMapa31.entrar_casa'),
      toque: tr('jogo.mapa31.interagivelDoMapa31.entrar2'),
    };
  }

  /** Peça da masmorra ao alcance: a da frente primeiro, depois o próprio ladrilho e os vizinhos. */
  interagivelDaMasmorra(this: Game, mm: MasmorraNoJogo, x: number, z: number, facing: number): Interactable | null {
    const m = mm.estado;
    const t = ladrilhoDe(mm.grade, x, z);
    if (!dentroDaGrade(mm.grade, t.i, t.j)) return null;
    if (t.i === m.pecas.inicio.i && t.j === m.pecas.inicio.j)
      return {
        kind: 'mapa31',
        acao: 'sair',
        rotulo: tr('jogo.mapa31.interagivelDaMasmorra.sair_masmorra'),
        toque: tr('jogo.mapa31.interagivelDaMasmorra.sair'),
      };
    const fx = Math.sin(facing);
    const fz = Math.cos(facing);
    const frente: Direcao = Math.abs(fx) > Math.abs(fz) ? (fx > 0 ? 'l' : 'o') : fz > 0 ? 's' : 'n';
    const ordem: Array<[number, number]> = [PASSO[frente], [0, 0], ...DIRECOES.filter((d) => d !== frente).map((d) => PASSO[d])];
    for (const [di, dj] of ordem) {
      const i = t.i + di;
      const j = t.j + dj;
      if (i < 0 || j < 0 || i >= m.W || j >= m.H) continue;
      const c = m.def.grade[j][i];
      const alvo = j * m.W + i;
      if (!this.celulaUsavel(m, c, alvo, i, j)) continue;
      const nome = NOME_DA_CELULA[c];
      return { kind: 'mapa31', acao: `usar:${alvo}`, rotulo: nome.rotulo, toque: nome.toque };
    }
    return null;
  }

  /** Se a peça ainda tem o que fazer (alavanca e fonte sempre; obstáculo até ser aberto; baú até abrir). */
  celulaUsavel(this: Game, m: MasmorraEstado, c: string, alvo: number, i: number, j: number): boolean {
    const achar = (l: Array<{ i: number; j: number }>) => l.findIndex((p) => p.i === i && p.j === j);
    switch (c) {
      case 'L':
      case 'F':
        return true;
      case 'G':
      case 'V':
        return !m.destruidos.has(alvo);
      case 'R':
        return !m.pontes[achar(m.pecas.lajes)];
      case 'T':
        return !m.turbinas[achar(m.pecas.turbinas)];
      case 'C':
        return !m.cristais[achar(m.pecas.cristais)];
      case '$':
        return !m.baus[achar(m.pecas.baus)];
      default:
        return false;
    }
  }

  /** Elementos das magias do monstro: servem como a carga de uma fonte na masmorra. */
  elementosDoHeroi(this: Game, h: Hero): ElementId[] {
    const out = new Set<ElementId>();
    for (const sp of h.spells) if (sp?.element) out.add(sp.element);
    return [...out];
  }

  interagirMapa31(this: Game, acao: string): void {
    const s = this.p1.session;
    if (!s) return;
    const [tipo, a, b] = acao.split(':');
    if (tipo === 'entrar') {
      const en = this.mapa31?.entradas.find((e) => e.tipo === a && e.id === b);
      if (en) this.entrarNoEspaco(en);
      return;
    }
    if (tipo === 'sair') {
      this.sairDoEspaco(true);
      return;
    }
    if (tipo === 'decorar') {
      this.abrirTelaDaToca();
      return;
    }
    if (tipo === 'ovo') {
      this.pegarOvo(acao.slice(4));
      return;
    }
    if (tipo === 'usar') this.usarNaMasmorra(Number(a));
  }

  usarNaMasmorra(this: Game, alvo: number): void {
    const e = this.mapa31?.espaco;
    const mm = e?.masmorra;
    const s = this.p1.session;
    if (!e || !mm || !s || mm.jogador === null) return;
    const m = mm.estado;
    const c = m.def.grade[Math.floor(alvo / m.W)][alvo % m.W];
    const r = usar(m, mm.jogador, alvo, this.elementosDoHeroi(this.p1));
    if (!r.ok) {
      const motivo = r.motivo ?? 'nada';
      if (motivo.startsWith('precisa de ')) {
        const el = motivo.slice('precisa de '.length) as ElementId;
        this.toast(tr('jogo.mapa31.usarNaMasmorra.precisa_pegue_carga_numa', { valor: ELEMENTS[el]?.name ?? el }), 'warn');
      } else this.toast(tr('jogo.mapa31.usarNaMasmorra.nada_acontece'), 'info');
      this.audio.denied();
      return;
    }
    this.p1.model.attack();
    this.audio.click();
    if (c === '$') {
      const got = abrirBauDaMasmorra(s.mundo, mm.id, s.inventory, this.recompensaDaMasmorra(mm.id));
      this.toast(
        got.length
          ? tr('jogo.mapa31.usarNaMasmorra.bau', { lista: got.map(([id, q]) => `${q}× ${ITEMS[id].name}`).join(', ') })
          : tr('jogo.mapa31.usarNaMasmorra.bau_esta_vazio_ja'),
        got.length ? 'good' : 'info',
      );
      return;
    }
    if (c === 'F' && m.carga) this.toast(tr('jogo.mapa31.usarNaMasmorra.carga_use_numa_peca', { nome: ELEMENTS[m.carga].name }), 'info');
    else if (c === 'L')
      this.toast(r.oque === 'alavanca ligada' ? tr('jogo.mapa31.usarNaMasmorra.alavanca_ligada') : tr('jogo.mapa31.usarNaMasmorra.alavanca_desligada'), 'info');
    else this.toast(`${(r.oque ?? '').replace(/^./, (x) => x.toUpperCase())}.`, 'good');
  }

  pegarOvo(this: Game, chave: string): void {
    const st = this.mapa31;
    const s = this.p1.session;
    if (!st || !s) return;
    const n = st.eventos?.ninhos.find((x) => x.chaveOvo === chave);
    if (!n || s.harvested[chave] !== undefined) return;
    if (this.combat.threatNear(n.ninho.x, n.ninho.z, 12)) {
      this.toast(tr('jogo.mapa31.pegarOvo.guardiao_ninho_nao_deixa'), 'warn');
      this.audio.denied();
      return;
    }
    s.harvested[chave] = s.clock;
    s.mundo.ovos += 1;
    st.eventosT = 0;
    this.audio.click();
    this.count('ovos31');
    this.toast(tr('jogo.mapa31.pegarOvo.ovo_guardado_toca_total', { nome: n.ninho.nome, ovos: s.mundo.ovos }), 'good');
  }

  // ---------- Entrar e sair ----------

  entrarNoEspaco(this: Game, en: Entrada): void {
    const st = this.mapa31;
    const s = this.p1.session;
    if (!st || !s || st.espaco) return;
    if (this.net || this.fight || this.rift || this.wave || this.duel) {
      this.toast(tr('jogo.mapa31.entrarNoEspaco.agora_nao_entrar_termine'), 'warn');
      this.audio.denied();
      return;
    }
    const h = this.p1;
    let chao: ChaoEspaco;
    let grade: GradeEspaco;
    let grupo: THREE.Group;
    let inicio: { x: number; z: number };
    let masmorra: MasmorraNoJogo | null = null;
    let saida: { x: number; z: number } | null = null;
    let nome: string;
    if (en.tipo === 'masmorra') {
      const def = MASMORRAS[en.id];
      const estado = criarEstado(def, s.mundo.masmorras[en.id]?.feita === true);
      const ref: { mm: MasmorraNoJogo | null } = { mm: null };
      grade = gradeDaMasmorra(estado, () => ref.mm?.jogador ?? null);
      const base = chaoDoEspaco(grade);
      const view = new MasmorraView(estado, grade);
      masmorra = { id: en.id, estado, grade, view, jogador: inicioDe(estado), empurrandoAgora: null, empurrando: null, empurraoT: 0, avisouFim: false };
      ref.mm = masmorra;
      const mm = masmorra;
      // A colisão marca o bloco que o jogador está empurrando (o sistema move o bloco depois de um tempo).
      chao = {
        ...base,
        resolve: (x, z, r) => {
          this.marcarEmpurrao(mm, x, z, r);
          return base.resolve(x, z, r);
        },
      };
      grupo = view.group;
      inicio = centroDoLadrilho(grade, estado.pecas.inicio.i, estado.pecas.inicio.j);
      nome = def.nome;
    } else if (en.tipo === 'casa') {
      const casa = abrirCasa(en.id);
      if (!casa) return;
      chao = casa.chao;
      grade = casa.interior.grade;
      grupo = montarCasa(casa.interior);
      inicio = casa.interior.inicio;
      saida = casa.interior.saida;
      nome = tr('jogo.mapa31.entrarNoEspaco.casa_aldeia');
    } else {
      const toca = abrirToca(s.mundo);
      chao = toca.chao;
      grade = gradeDaToca(s.mundo.toca);
      grupo = montarToca(s.mundo.toca, grade);
      inicio = toca.inicio;
      saida = toca.inicio;
      nome = tr('jogo.mapa31.entrarNoEspaco.toca_monstro');
    }
    grupo.userData.mapa31 = true;
    this.gfx.scene.add(grupo);
    const p = h.body;
    st.espaco = {
      tipo: en.tipo,
      id: en.id,
      nome,
      chao,
      grade,
      grupo,
      masmorra,
      saida,
      volta: { x: p.x, z: p.z, facing: p.facing + Math.PI },
      escondidos: new Map(),
      spawnPausado: this.combat.spawnPaused,
      camera: { pitch: h.rig.pitch, distance: h.rig.distance },
    };
    this.espacoAtual = { tipo: en.tipo, id: en.id };
    this.gfx.setInterior(true);
    // Sem selvagens do lado de fora mordendo através da parede.
    this.combat.spawnPaused = true;
    const enabled = this.combat.enabled;
    this.combat.clear();
    this.combat.enabled = enabled;
    h.resting = false;
    // Todos os jogadores desta tela entram juntos, lado a lado, olhando para o norte.
    this.screens.forEach((pl, k) => {
      pl.body.placeAt(inicio.x + (k - (this.screens.length - 1) / 2) * 0.9, inicio.z - (en.tipo === 'masmorra' ? 0 : 0.6), chao, Math.PI);
      pl.rig.snapBehind(Math.PI);
      // Câmera mais alta dentro: vista de cima, como uma planta da sala.
      pl.rig.pitch = en.tipo === 'masmorra' ? 1.12 : 0.95;
      pl.rig.distance = en.tipo === 'masmorra' ? 13 : 8;
    });
    this.audio.open();
    if (masmorra) {
      const def = masmorra.estado.def;
      this.toast(
        masmorra.estado.feita ? tr('jogo.mapa31.entrarNoEspaco.concluida_portas_estao_abertas', { nome: def.nome }) : `${def.nome}. ${def.descricao}`,
        'info',
      );
      if (!masmorra.estado.feita) this.toast(tr('jogo.mapa31.entrarNoEspaco.pista', { dica: def.dica }), 'info');
    } else if (en.tipo === 'toca') this.toast(tr('jogo.mapa31.entrarNoEspaco.sua_toca_use_achar'), 'info');
    this.count(`entrou-${en.tipo}`);
  }

  /** Sai do espaço. `mover`: põe os jogadores de volta na porta (falso quando outra regra já os levou). */
  sairDoEspaco(this: Game, mover: boolean): void {
    const st = this.mapa31;
    const e = st?.espaco;
    if (!st || !e) return;
    st.espaco = null;
    this.espacoAtual = null;
    this.gfx.scene.remove(e.grupo);
    if (e.masmorra) e.masmorra.view.dispose();
    else liberarGrupo(e.grupo);
    for (const [o, v] of e.escondidos) o.visible = v;
    this.gfx.setInterior(false);
    this.combat.spawnPaused = e.spawnPausado;
    for (const pl of this.screens) {
      pl.rig.pitch = e.camera.pitch;
      pl.rig.distance = e.camera.distance;
      if (!mover) continue;
      pl.body.placeAt(e.volta.x, e.volta.z, this.world, e.volta.facing);
      pl.rig.snapBehind(e.volta.facing);
    }
    if (mover) this.audio.open();
    if (e.tipo === 'toca' || e.masmorra) this.saveNow();
  }

  // ---------- Toca ----------

  abrirTelaDaToca(this: Game): void {
    const st = this.mapa31;
    if (!st || st.espaco?.tipo !== 'toca') return;
    this.openMenuScreen(st.tocaTela);
  }

  colocarNaToca(this: Game, c: PecaColocada): ReturnType<typeof decorar> {
    const s = this.p1.requireSession();
    const motivo = decorar(s.mundo, s.inventory, this.chefesVencidos(), c);
    if (!motivo) {
      this.remontarToca();
      this.audio.click();
    } else this.audio.denied();
    return motivo;
  }

  guardarDaToca(this: Game, n: number): boolean {
    const ok = guardarPeca(this.p1.requireSession().mundo, n);
    if (ok) this.remontarToca();
    return ok;
  }

  /** Troca o modelo da Toca depois de uma peça posta ou guardada (e a colisão com os móveis). */
  remontarToca(this: Game): void {
    const e = this.mapa31?.espaco;
    const s = this.p1.session;
    if (!e || e.tipo !== 'toca' || !s) return;
    this.gfx.scene.remove(e.grupo);
    liberarGrupo(e.grupo);
    e.grade = gradeDaToca(s.mundo.toca);
    e.chao = chaoDoEspaco(e.grade);
    e.grupo = montarToca(s.mundo.toca, e.grade);
    e.grupo.userData.mapa31 = true;
    this.gfx.scene.add(e.grupo);
  }

  // ---------- Masmorra ----------

  /** Chamado pela colisão: o círculo do jogador entra num ladrilho vizinho com bloco? */
  marcarEmpurrao(this: Game, mm: MasmorraNoJogo, x: number, z: number, r: number): void {
    const g = mm.grade;
    const t = ladrilhoDe(g, x, z);
    const meio = g.ladrilho / 2;
    for (const d of DIRECOES) {
      const [di, dj] = PASSO[d];
      const i = t.i + di;
      const j = t.j + dj;
      if (!mm.estado.blocos.includes(j * mm.estado.W + i)) continue;
      const c = centroDoLadrilho(g, i, j);
      const qx = Math.max(c.x - meio, Math.min(x, c.x + meio));
      const qz = Math.max(c.z - meio, Math.min(z, c.z + meio));
      if (Math.hypot(x - qx, z - qz) < r) mm.empurrandoAgora = d;
    }
  }

  /** A cada quadro dentro da masmorra: ladrilho do jogador, empurrão de bloco, peças e o final. */
  atualizarMasmorra(this: Game, mm: MasmorraNoJogo, dt: number): void {
    const p = this.p1.body;
    const t = ladrilhoDe(mm.grade, p.x, p.z);
    mm.jogador = dentroDaGrade(mm.grade, t.i, t.j) ? t.j * mm.estado.W + t.i : null;
    if (mm.jogador !== null) this.loreDaSala(mm, t.i, t.j);
    if (mm.empurrandoAgora && mm.empurrandoAgora === mm.empurrando) mm.empurraoT += dt;
    else {
      mm.empurrando = mm.empurrandoAgora;
      mm.empurraoT = 0;
    }
    mm.empurrandoAgora = null;
    if (mm.empurrando && mm.empurraoT > EMPURRAO && mm.jogador !== null) {
      const antes = mm.estado.blocos.join(',');
      andar(mm.estado, mm.jogador, mm.empurrando);
      if (mm.estado.blocos.join(',') !== antes) {
        this.audio.swing();
        this.p1.model.attack();
      }
      mm.empurraoT = -0.15;
    }
    mm.view.sync(mm.jogador, dt);
    const s = this.p1.session;
    if (s && !mm.avisouFim && mm.jogador !== null && chegouAoFim(mm.estado, mm.jogador)) {
      mm.avisouFim = true;
      const primeira = concluirMasmorra(s.mundo, mm.id);
      if (primeira) {
        this.count('masmorras31');
        this.toast(tr('jogo.mapa31.atualizarMasmorra.concluida_abra_bau_volte', { nome: mm.estado.def.nome }), 'good');
        this.saveNow();
      }
    }
  }

  /** Fase 37: entrar numa sala com página de lore (salão das raízes, poço de cristal) abre a página no diário. */
  loreDaSala(this: Game, mm: MasmorraNoJogo, i: number, j: number): void {
    const s = this.p1.session;
    const salas = mm.estado.def.salasLore;
    if (!s || !salas) return;
    for (const sala of salas) {
      if (j < sala.linhas[0] || j > sala.linhas[1] || i < sala.colunas[0] || i > sala.colunas[1]) continue;
      const d = desbloquearLore(s, sala.lore);
      if (!d) continue;
      // Mesmo aviso e contadores que o CONTEÚDO usa para as outras páginas.
      this.toast(
        tr('jogo.mapa31.loreDaSala.pagina_nova_diario_lore', { dTitulo: d.titulo, valor: d.receita ? tr('jogo.mapa31.loreDaSala.receita') : '' }),
        'info',
      );
      this.count('lore');
      if (s.extras.lore.length >= LORE.length) this.count('loreCompleto');
    }
  }

  // ---------- Por quadro (pelo sistema mundo31) ----------

  atualizarMapa31(this: Game, dt: number, jogando: boolean): void {
    const st = this.mapa31;
    const s = this.p1.session;
    if (!st) return;
    const p = this.p1.body;
    const e = st.espaco;
    if (!s || this.mode === 'title' || this.mode === 'creating') {
      if (e) this.sairDoEspaco(false);
      this.gfx.setRegiao({ nevoa: 0, ceu: 0, horizonte: 0, pesoCor: 0 }, 1);
      st.eventosView.group.visible = false;
      return;
    }
    if (e) {
      // Esconde o mundo: tudo da cena que não é o espaço, os jogadores, as luzes e os efeitos.
      const manter = new Set<THREE.Object3D>([e.grupo, this.combat.group, this.blobShadow, ...this.players.map((pl) => pl.model.root)]);
      for (const o of this.gfx.scene.children) {
        if (manter.has(o) || (o as THREE.Light).isLight || o.userData.mapa31) continue;
        if (!e.escondidos.has(o)) e.escondidos.set(o, o.visible);
        o.visible = false;
      }
      if (e.masmorra && jogando) this.atualizarMasmorra(e.masmorra, dt);
      return;
    }
    // Mundo aberto: névoa e cor do céu da região.
    const noite = 1 - daylight(hourOf(s.clock));
    const atm = atmosferaEm(this.world, p.x, p.z, s.clock, noite);
    this.gfx.setRegiao(atm, Math.min(1, dt * 2));
    st.entradasView.update(dt, p.x, p.z);
    st.eventosView.group.visible = true;
    st.eventosView.update(dt);
    st.eventosT -= dt;
    if (st.eventosT <= 0) {
      st.eventosT = 1;
      st.eventos = eventosAtivos(this.world, s.clock, s.harvested);
      st.eventosView.setVeios(st.eventos.veios, (id) => veinReady(s, id));
      st.eventosView.setNinhos(st.eventos.ninhos, (x, z) => this.world.heightAt(x, z));
      if (jogando) this.eventosPorPerto();
    }
    if (st.eventos) st.eventosView.setMeteoros(st.eventos.meteoros, s.clock);
  }

  /** Avisa da chuva de meteoros, solta o bando que passa perto e o guardião do ninho. */
  eventosPorPerto(this: Game): void {
    const st = this.mapa31!;
    const s = this.p1.requireSession();
    const ev = st.eventos!;
    const p = this.p1.body;
    if (ev.chuva && st.chuvaAvisada !== ev.chuva.dia) {
      st.chuvaAvisada = ev.chuva.dia;
      const dist = Math.round(Math.hypot(ev.chuva.x - p.x, ev.chuva.z - p.z));
      this.toast(
        tr('jogo.mapa31.eventosPorPerto.chuva_meteoros_esta_noite', { dist, nomeDoBioma: nomeDoBioma(this.world.biomaAt(ev.chuva.x, ev.chuva.z)) }),
        'info',
      );
    }
    const b = ev.bando;
    if (b && !st.bandosVistos.has(`bando-${b.ciclo}`) && Math.hypot(b.x - p.x, b.z - p.z) < BANDO_PERTO && isWildSpecies(b.especie as WildSpeciesId)) {
      st.bandosVistos.add(`bando-${b.ciclo}`);
      const rng = mulberry32(b.ciclo * 977 + 13);
      let soltos = 0;
      for (let k = 0; k < b.quantos * 3 && soltos < b.quantos; k++) {
        const a = rng() * Math.PI * 2;
        const r = 4 + rng() * 8;
        const x = b.x + Math.cos(a) * r;
        const z = b.z + Math.sin(a) * r;
        if (this.world.heightAt(x, z) < this.world.waterLevel + 0.3) continue;
        this.combat.spawn(b.especie as WildSpeciesId, wildLevelAt(Math.hypot(x, z), rng), x, z);
        soltos++;
      }
      if (soltos)
        this.toast(
          tr('jogo.mapa31.eventosPorPerto.bando_migra', {
            nome: WILD_SPECIES[b.especie as WildSpeciesId].name,
            nomeDoBioma: nomeDoBioma(b.origem),
            nomeDoBioma2: nomeDoBioma(b.destino),
          }),
          'info',
        );
    }
    for (const n of ev.ninhos) {
      if (!n.guardiao || st.guardioes.has(n.chaveOvo) || !isWildSpecies(n.guardiao as WildSpeciesId)) continue;
      if (Math.hypot(n.ninho.x - p.x, n.ninho.z - p.z) > GUARDIAO_PERTO) continue;
      const rng = mulberry32(n.ciclo * 31 + n.ninho.x);
      const x = n.ninho.x + 2.5;
      const z = n.ninho.z + 1.5;
      const w = this.combat.spawn(n.guardiao as WildSpeciesId, wildLevelAt(Math.hypot(x, z), rng) + 2, x, z, true);
      st.guardioes.set(n.chaveOvo, w.id);
      this.toast(tr('jogo.mapa31.eventosPorPerto.guarda', { nome: WILD_SPECIES[n.guardiao as WildSpeciesId].name, nome2: n.ninho.nome }), 'warn');
    }
    void s;
  }

  // ---------- Testes (só o build de teste chama) ----------

  /** Ganchos para os testes de navegador: veja tests/browser/smoke27_mapa31.py. */
  apiMapa31(this: Game): Record<string, unknown> {
    const jogo = this;
    const dirInput = (d: Direcao) => {
      const [dx, dz] = PASSO[d];
      const yaw = jogo.p1.rig.yaw;
      return { moveX: Math.cos(yaw) * dx - Math.sin(yaw) * dz, moveY: -Math.sin(yaw) * dx - Math.cos(yaw) * dz };
    };
    return {
      estado: () => {
        const st = jogo.mapa31;
        const e = st?.espaco;
        const s = jogo.p1.session;
        const mm = e?.masmorra;
        return {
          // O campo público que o som lê (jogo.espacoAtual), não o estado interno.
          dentro: jogo.espacoAtual ? { ...jogo.espacoAtual } : null,
          dentroInterno: e ? { tipo: e.tipo, id: e.id } : null,
          // Páginas de lore das masmorras já abertas neste save (fase 37).
          lore: (s?.extras.lore ?? []).filter((id) => id.startsWith('masmorra:')),
          hud: jogo.lugarDoHud(jogo.p1.body.x, jogo.p1.body.z).name,
          bioma: jogo.world.biomaAt(jogo.p1.body.x, jogo.p1.body.z),
          nevoa: jogo.gfx.nevoaAgora,
          interior: jogo.gfx.emInterior,
          masmorra: mm
            ? {
                jogador: mm.jogador,
                W: mm.estado.W,
                fim: mm.estado.pecas.fim,
                carga: mm.estado.carga,
                blocos: [...mm.estado.blocos],
                alavancas: [...mm.estado.alavancas],
                chegou: mm.jogador !== null && chegouAoFim(mm.estado, mm.jogador),
              }
            : null,
          mundo: s ? JSON.parse(JSON.stringify(s.mundo)) : null,
          eventos: st?.eventos
            ? {
                veios: st.eventos.veios.map((v) => ({ id: v.id, x: v.x, z: v.z })),
                ninhos: st.eventos.ninhos.length,
                bando: !!st.eventos.bando,
                chuva: !!st.eventos.chuva,
              }
            : null,
          cena: st?.eventosView.contagem(),
          interagir: jogo.interactTarget?.kind === 'mapa31' ? jogo.interactTarget.rotulo : null,
        };
      },
      /** Leva o jogador até a porta e entra (como se apertasse Interagir na frente dela). */
      entrar: (tipo: string, id: string) => {
        const en = jogo.mapa31?.entradas.find((e) => e.tipo === tipo && e.id === id);
        if (!en) return false;
        jogo.p1.body.placeAt(en.x, en.z + 1, jogo.world, Math.PI);
        jogo.entrarNoEspaco(en);
        return !!jogo.mapa31?.espaco;
      },
      sair: () => jogo.sairDoEspaco(true),
      /** Solução do resolvedor para a masmorra (os mesmos passos que o jogador faz). */
      solucao: (id: string) => (isMasmorraId(id) ? (resolverMasmorra(MASMORRAS[id])?.passos ?? null) : null),
      /**
       * Anda um ladrilho na direção, com o corpo de verdade (entrada, colisão e empurrão do bloco),
       * quadro a quadro de 1/60 s. Devolve o ladrilho em que parou.
       */
      andar: (d: Direcao) => {
        const e = jogo.mapa31?.espaco;
        const mm = e?.masmorra;
        if (!mm) return null;
        const h = jogo.p1;
        const alvo = (mm.jogador ?? 0) + PASSO[d][0] + PASSO[d][1] * mm.estado.W;
        for (let k = 0; k < 240 && mm.jogador !== alvo; k++) {
          jogo.moveHero(h, { ...dirInput(d), sprint: false, jump: false }, 1 / 60);
          jogo.atualizarMasmorra(mm, 1 / 60);
        }
        // Para no centro do ladrilho (como o jogador que solta a tecla ali).
        if (mm.jogador === alvo) {
          const c = centroDoLadrilho(mm.grade, alvo % mm.estado.W, Math.floor(alvo / mm.estado.W));
          for (let k = 0; k < 60 && Math.hypot(c.x - h.body.x, c.z - h.body.z) > 0.08; k++) {
            const dx = c.x - h.body.x;
            const dz = c.z - h.body.z;
            const l = Math.hypot(dx, dz);
            const yaw = h.rig.yaw;
            const f = Math.min(1, l * 2) / l;
            jogo.moveHero(
              h,
              { moveX: (Math.cos(yaw) * dx - Math.sin(yaw) * dz) * f, moveY: (-Math.sin(yaw) * dx - Math.cos(yaw) * dz) * f, sprint: false, jump: false },
              1 / 60,
            );
            jogo.atualizarMasmorra(mm, 1 / 60);
          }
          h.body.vx = h.body.vz = 0;
        }
        return mm.jogador;
      },
      /** Vira para o ladrilho `alvo` e aperta Interagir (usa o que o jogo oferece ali). */
      usar: (alvo: number) => {
        const mm = jogo.mapa31?.espaco?.masmorra;
        if (!mm || mm.jogador === null) return null;
        const W = mm.estado.W;
        const di = (alvo % W) - (mm.jogador % W);
        const dj = Math.floor(alvo / W) - Math.floor(mm.jogador / W);
        if (di || dj) jogo.p1.body.facing = Math.atan2(di, dj);
        const t = jogo.findInteractable(jogo.p1);
        jogo.interactTarget = t;
        if (t?.kind !== 'mapa31') return null;
        jogo.interact();
        return t.rotulo;
      },
      /** Acha o próximo dia com chuva de meteoros e devolve o relógio logo depois do primeiro cair. */
      meteoro: () => {
        const s = jogo.p1.requireSession();
        for (let dia = Math.max(1, Math.floor(s.clock / 1200)); dia < 400; dia++) {
          const ev = eventosAtivos(jogo.world, dia * 1200 + 1199, s.harvested);
          const v = ev.veios.find((x) => x.id.startsWith(`meteoro-${dia}-`));
          if (v) return { dia, clock: dia * 1200 + 1199, x: v.x, z: v.z, id: v.id };
        }
        return null;
      },
      /** Aperta Interagir onde o jogador está (o mesmo caminho da tecla). Devolve o que foi usado. */
      interagir: () => {
        const t = jogo.findInteractable(jogo.p1);
        jogo.interactTarget = t;
        if (!t) return null;
        jogo.interact();
        return t.kind === 'mapa31' ? t.rotulo : t.kind;
      },
      /** Põe o jogador num ponto de dentro do espaço (coordenadas locais). */
      irPara: (x: number, z: number) => {
        const e = jogo.mapa31?.espaco;
        if (!e) return false;
        jogo.p1.body.placeAt(x, z, e.chao, jogo.p1.body.facing);
        return true;
      },
      abrirToca: () => jogo.abrirTelaDaToca(),
      tocaVisivel: () => jogo.mapa31?.tocaTela.visible ?? false,
      /** Quantos do item há na bolsa. */
      bolsa: (id: string) => (isItemId(id) ? countOf(jogo.p1.requireSession().inventory, id) : 0),
      /** Ninhos com ovo agora (id, posição, chave do ovo e espécie do guardião). */
      ninhos: () => (jogo.mapa31?.eventos?.ninhos ?? []).map((n) => ({ id: n.ninho.id, x: n.ninho.x, z: n.ninho.z, chave: n.chaveOvo, guardiao: n.guardiao })),
    };
  }
}

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(OVO_ALCANCE, GUARDIAO_PERTO, BANDO_PERTO, EMPURRAO, NOME_DA_CELULA);
