import { BOSS_IDS, BOSSES, isWildSpecies, type BossId, type CreatureId } from '../data/bosses';
import { CENAS, FINAIS, QUEST_FINAL } from '../data/historia';
import { ITEMS, type ItemId } from '../data/items';
import { NPCS, type NpcId } from '../data/npcs';
import { BOSS_ARENAS } from '../data/places';
import type { QuestDef, QuestRewards } from '../data/quests';
import { ESTACAO_LABEL, ESTACOES, RECEITAS, type EstacaoId, type ReceitaId } from '../data/receitas';
import type { RegraEspecialDef } from '../data/fimDeJogo';
import { RIFT } from '../systems/endgame';
import { conversarHoje, coracoes, darPresente, type MudancaAfinidade, type PresenteResult } from '../systems/afinidade';
import { detalhesVisuais } from '../systems/aparencia';
import {
  ajudarSelvagem,
  convidarCompanheiro,
  dispensarCompanheiro,
  itemParaNecessidade,
  NECESSIDADE_LABEL,
  necessidadeDe,
  renomearCompanheiro,
  type AjudaResult,
} from '../systems/companheiro';
import { cozinhar, estacaoPerto, modificadoresDeEfeito, type CozinharResult } from '../systems/culinaria';
import type { Aparencia, Necessidade, RecordeLocal } from '../systems/extrasState';
import {
  corridaLiberada,
  derrotaNaCorrida,
  fecharCorrida,
  iniciarCorrida,
  nivelNaCorrida,
  planoDoDesafio,
  planoSemFim,
  pontuarDesafio,
  proximoChefe,
  recordeSemFim,
  registrarTentativa,
  regrasDoDesafio,
  resgatarMarco,
  semanaDe,
  semFimLiberada,
  vidaEntreChefes,
  vitoriaNaCorrida,
  type Corrida,
  type DesafioSemanal,
} from '../systems/fimDeJogo';
import { cenaDoFinal, epilogo, finalAtual, iniciarCena, opcoesDisponiveis, type CenaEmCurso } from '../systems/historia';
import { carregarPlacar, mesclarRecordesDoSave, registrarNoPlacar, salvarPlacar, type Placar } from '../systems/placar';
import type { Session } from '../systems/session';
import { dayOf } from '../systems/training';
import type { WildState } from '../systems/wild';
import { Caldeirao } from '../render/caldeirao';
import { AparenciaScreen } from '../ui/aparenciaScreen';
import { CenaScreen } from '../ui/cenaScreen';
import { CompanheiroScreen } from '../ui/companheiroScreen';
import type { DialogOption } from '../ui/dialogBox';
import { el, type Screen } from '../ui/dom';
import { FimDeJogoScreen } from '../ui/fimDeJogoScreen';
import { LoreScreen } from '../ui/loreScreen';
import { MoradoresScreen } from '../ui/moradoresScreen';
import { PlacarScreen } from '../ui/placarScreen';
import { ReceitasScreen } from '../ui/receitasScreen';
import type { Interactable } from './comum';
import type { Hero } from '../hero';
import type { Game } from '../game';

import { t as tr } from '../i18n';
/**
 * Conteúdo da v4 (fases 36 a 38) ligado ao jogo: as telas novas, a cozinha, os presentes e a voz dos moradores,
 * as cenas de câmera, os modos de fim de jogo e o placar local. As regras ficam em src/systems; o que roda a cada
 * quadro fica no sistema "conteudo" (src/jogo/sistemas/conteudo.ts).
 * Parte da classe Game: os métodos rodam com `this` = o jogo (veja docs/planos/fase-35.md).
 */

export type TelaConteudo = 'aparencia' | 'receitas' | 'lore' | 'moradores' | 'companheiro' | 'desafios' | 'placar';

/** Um modo da Fenda que não é a Fenda comum: desafio da semana ou Fenda sem fim. */
export interface ModoFenda {
  tipo: 'semana' | 'semFim';
  desafio: DesafioSemanal | null;
  /** A regra especial do desafio (null na Fenda sem fim). */
  regra: RegraEspecialDef | null;
  vale: boolean;
  andar: number;
  semente: number;
  /** Prêmio do andar (Fenda sem fim). */
  premio: { xp: number; brilhos: number };
  vidaPerdida: number;
  desmaiou: boolean;
}

export interface EstadoConteudo {
  telas: Record<TelaConteudo, Screen> & { cena: CenaScreen };
  aparenciaTela: AparenciaScreen;
  moradoresTela: MoradoresScreen;
  caldeirao: Caldeirao;
  placar: Placar;
  /** Cena de câmera em curso, com o que fazer no fim e onde o herói estava. */
  cena: { run: CenaEmCurso; aoFim: (() => void) | null; volta: { x: number; z: number } | null } | null;
  /** O morador da conversa que acabou de começar: a primeira fala ganha a opção "Amizade". */
  conversa: NpcId | null;
  /** Fala em curso (para parar quando o jogador responde). */
  fala: { npc: NpcId; parar: () => void } | null;
  /** Modo especial da Fenda em curso (desafio da semana, sem fim). */
  modoFenda: ModoFenda | null;
  /** Corrida de chefes em curso. */
  corrida: { c: Corrida; t: number; lutando: BossId | null; vitoriasAntes: number; vitorias: number } | null;
  /** Último resultado de modo de fim de jogo (para a depuração e os testes). */
  ultimo: { tipo: string; pontos: number; posicao: number | null } | null;
}

export class ConteudoPart {
  /** Cria as telas, o caldeirão, o placar e os botões do menu de pausa. Chamado pelo sistema "conteudo" no init. */
  montarConteudo(this: Game): void {
    const s = () => this.p1.requireSession();
    const fechar = () => this.closeMenu();
    const aparencia = new AparenciaScreen({
      get: () => ({ aparencia: s().extras.aparencia, perfil: this.prof, genoma: this.heroGenome(this.p1, s().monster), nome: s().monster.name }),
      salvar: (ap: Aparencia | null) => this.salvarAparencia(ap),
      fechar,
    });
    // No jogo, o próprio herói é a prévia 3D: o painel vai para a direita e a câmera olha o monstro de frente.
    aparencia.root.classList.add('ap-3d');
    aparencia.root.querySelector('.ap-side')?.append(el('p', { class: 'ap-3d-dica' }, tr('jogo.conteudo.montarConteudo.previa_seu_monstro_ao')));
    const receitas = new ReceitasScreen({ get: () => ({ s: s(), estacao: this.estacaoAqui() }), cozinhar: (id) => this.cozinharAqui(id), fechar });
    const lore = new LoreScreen({ get: () => ({ s: s() }), fechar });
    const moradores = new MoradoresScreen({
      get: () => ({ s: s(), perto: this.moradorPerto() }),
      presentear: (npc, item) => this.presentear(npc, item),
      fechar,
    });
    const companheiro = new CompanheiroScreen({
      get: () => ({ s: s() }),
      convidar: (uid, trocar) => {
        const r = convidarCompanheiro(s(), uid, this.p1.body.x, this.p1.body.z, trocar);
        if (r.ok) {
          this.count('companheiros');
          this.saveNow();
        }
        return r;
      },
      dispensar: () => {
        dispensarCompanheiro(s());
        this.saveNow();
      },
      renomear: (nome) => {
        const c = s().extras.companheiro;
        const ok = !!c && renomearCompanheiro(c, nome);
        if (ok) this.saveNow();
        return ok;
      },
      fechar,
    });
    const desafios = new FimDeJogoScreen({
      get: () => ({ s: s(), agora: Date.now(), placar: this.conteudo.placar }),
      iniciarDesafio: (d, vale) => this.iniciarDesafioSemanal(d, vale),
      iniciarCorrida: () => this.iniciarCorridaDeChefes(),
      iniciarSemFim: () => this.iniciarSemFim(1, (Date.now() & 0x7fffffff) >>> 0),
      resgatar: (id: CreatureId) => {
        const r = resgatarMarco(s(), id);
        if (r.ok) {
          this.audio.fanfare();
          this.saveNow();
        }
        return r;
      },
      fechar,
    });
    const placar = new PlacarScreen({ get: () => ({ placar: this.conteudo.placar, semanaAtual: semanaDe(Date.now()) }), fechar });
    const cena = new CenaScreen(() => this.pularCenaAtual());
    const caldeirao = new Caldeirao();
    const spot = ESTACOES.find((e) => e.id === 'caldeiraoTomo');
    if (spot) {
      caldeirao.group.position.set(spot.x, this.world.heightAt(spot.x, spot.z), spot.z);
      this.gfx.scene.add(caldeirao.group);
    }
    this.conteudo = {
      telas: { aparencia, receitas, lore, moradores, companheiro, desafios, placar, cena },
      aparenciaTela: aparencia,
      moradoresTela: moradores,
      caldeirao,
      placar: carregarPlacar(this.store),
      cena: null,
      conversa: null,
      fala: null,
      modoFenda: null,
      corrida: null,
      ultimo: null,
    };
    const raiz = this.hud.root.parentElement ?? document.body;
    raiz.append(...Object.values(this.conteudo.telas).map((t) => t.root));
    // Menu de pausa: um bloco com as telas novas, logo depois do Diário.
    const botoes: Array<[TelaConteudo, string]> = [
      ['aparencia', tr('jogo.conteudo.montarConteudo.aparencia')],
      ['companheiro', tr('jogo.conteudo.montarConteudo.companheiro')],
      ['receitas', tr('jogo.conteudo.montarConteudo.receitas')],
      ['moradores', tr('jogo.conteudo.montarConteudo.moradores')],
      ['lore', tr('jogo.conteudo.montarConteudo.diario_lore')],
      ['desafios', tr('jogo.conteudo.montarConteudo.desafios')],
      ['placar', tr('jogo.conteudo.montarConteudo.placar')],
    ];
    const bloco = el(
      'div',
      { class: 'pausa-v4', role: 'group', 'aria-label': tr('jogo.conteudo.montarConteudo.aventura') },
      ...botoes.map(([t, nome]) => el('button', { class: 'btn', type: 'button', 'data-action': `abrir-${t}`, onclick: () => this.abrirTelaConteudo(t) }, nome)),
    );
    const depois = this.pause.root.querySelector('[data-action=diario]');
    if (depois) depois.after(bloco);
    else this.pause.root.querySelector('.menu-col')?.append(bloco);
  }

  /** Abre uma tela nova, da pausa ou do jogo (atalho). A mesma tecla fecha. */
  abrirTelaConteudo(this: Game, t: TelaConteudo): void {
    if (!this.session || this.net?.joined) return;
    const tela = this.conteudo.telas[t];
    if (this.mode === 'paused') this.openFromPause(tela);
    else if (this.mode === 'menu' && this.openMenu === tela) this.closeMenu();
    else this.openMenuScreen(tela);
  }

  // ---------- Aparência ----------

  salvarAparencia(this: Game, ap: Aparencia | null): void {
    const s = this.p1.requireSession();
    s.extras.aparencia = ap ? structuredClone(ap) : null;
    this.aplicarAparenciaNoHeroi(this.p1, s.extras.aparencia);
    this.count('aparencias');
    this.saveNow();
  }

  /** O modelo do herói com uma aparência: cores no genoma (heroGenome), padrão e acessórios no modelo. */
  aplicarAparenciaNoHeroi(this: Game, h: Hero, ap: Aparencia | null): void {
    const s = h.session;
    if (!s) return;
    const salva = s.extras.aparencia;
    // heroGenome lê a aparência do save; a prévia troca só durante a chamada.
    s.extras.aparencia = ap;
    h.model.setGenome(this.heroGenome(h, s.monster));
    s.extras.aparencia = salva;
    h.model.setAparencia(ap ? detalhesVisuais(ap) : null);
  }

  // ---------- Culinária ----------

  /** A estação em que o jogador está (fogueira da clareira, caldeirão do Tomo ou o forno da Geada construído). */
  estacaoAqui(this: Game): EstacaoId | null {
    const s = this.session;
    return s ? estacaoPerto(s, this.p1.body.x, this.p1.body.z) : null;
  }

  /** A estação ao alcance da mão (para o botão de interagir), com a distância. */
  estacaoInteragivel(this: Game): { estacao: EstacaoId; d: number } | null {
    const s = this.session;
    if (!s || this.rift || this.fight) return null;
    const p = this.p1.body;
    for (const e of ESTACOES) {
      if (e.obra && !(s.world.builds[e.obra.village] ?? []).includes(e.obra.build)) continue;
      const d = Math.hypot(p.x - e.x, p.z - e.z);
      if (d <= Math.min(e.raio, 2.6)) return { estacao: e.estacao, d };
    }
    return null;
  }

  cozinharAqui(this: Game, id: ReceitaId): CozinharResult {
    const s = this.p1.requireSession();
    const r = cozinhar(s, id, this.estacaoAqui());
    if (r.ok) {
      this.questEvents({ type: 'cook', receita: id });
      this.count('cozinhados');
      if (RECEITAS[id].estacao === 'caldeirao') this.count('pocoes');
      this.audio.build();
      const p = this.p1.body;
      const item = ITEMS[RECEITAS[id].resultado];
      this.overlay.float(`${item.icon} ${RECEITAS[id].nome}`, 'float-good', p.x, p.y + 2, p.z, 1.2);
      this.combat.effects.burst(p.x, p.y + 1, p.z, RECEITAS[id].estacao === 'caldeirao' ? 0x7dff8a : 0xffa53d, 0.6);
      this.saveNow();
    }
    return r;
  }

  /** Efeitos das comidas e poções no corpo (chamado no movimento de cada herói, depois do applyBase). */
  efeitosNoCorpo(this: Game, h: Hero, s: Session): void {
    if (!s.buffs.length) {
      h.body.jumpSpeed = 8.5;
      return;
    }
    const m = modificadoresDeEfeito(s);
    h.body.swimMultiplier *= m.nado;
    h.body.jumpSpeed = 8.5 * m.pulo;
    // Pluma: cai devagar.
    if (m.quedaLenta && h.body.vy < -3.2 && !h.body.grounded && !h.body.inWater) h.body.vy = -3.2;
  }

  /** Dano a mais pelos efeitos ativos (Fúria) e pela regra do desafio da semana (Só magia). */
  multDanoConteudo(this: Game, h: Hero, tipo: 'corpo' | 'magia'): number {
    const comida = h.session?.buffs.length ? modificadoresDeEfeito(h.session).dano : 1;
    const r = h === this.p1 ? this.conteudo?.modoFenda?.regra : null;
    return comida * (r ? (tipo === 'corpo' ? r.danoCorpo : r.danoMagia) : 1);
  }

  /** Defesa a mais pelos efeitos ativos (Casca-dura). */
  multDefesaConteudo(this: Game, h: Hero): number {
    return h.session?.buffs.length ? modificadoresDeEfeito(h.session).defesa : 1;
  }

  /** Quanto da queda de fome vale (Fartura) e quanto da volta da energia (Mente clara, Energia escassa). */
  necessidadesConteudo(this: Game, h: Hero, s: Session): { fome: number; energia: number } {
    const m = s.buffs.length ? modificadoresDeEfeito(s) : null;
    const r = h === this.p1 ? this.conteudo?.modoFenda?.regra : null;
    return { fome: m?.fome ?? 1, energia: (m?.energia ?? 1) * (r?.energia ?? 1) };
  }

  // ---------- Selvagens que precisam de ajuda ----------

  /** O selvagem necessitado mais perto (ferido, com fome ou com sede), se houver. */
  selvagemNecessitado(this: Game, raio = 3.5): { w: WildState; necessidade: Necessidade } | null {
    const s = this.session;
    if (!s || this.rift || this.fight || this.sandbox) return null;
    const p = this.p1.body;
    const dia = dayOf(s.clock);
    let best: { w: WildState; necessidade: Necessidade } | null = null;
    let bd = raio;
    for (const w of this.combat.inRadius(p.x, p.z, raio)) {
      if (w.boss || w.elite || w.mode === 'morto' || w.angry > 0 || !isWildSpecies(w.species)) continue;
      const n = necessidadeDe(w.id, dia);
      const d = Math.hypot(w.x - p.x, w.z - p.z);
      if (n && d < bd) {
        best = { w, necessidade: n };
        bd = d;
      }
    }
    return best;
  }

  ajudarSelvagemAqui(this: Game, wildId: number): AjudaResult {
    const s = this.p1.requireSession();
    const w = this.combat.find(wildId);
    const n = w ? necessidadeDe(w.id, dayOf(s.clock)) : null;
    if (!w || !n || !isWildSpecies(w.species)) return { ok: false, message: tr('jogo.conteudo.ajudarSelvagemAqui.esse_selvagem_ja_foi') };
    const r = ajudarSelvagem(s, { id: w.id, species: w.species, level: w.level }, n);
    if (!r.ok) {
      this.toast(r.message, 'warn');
      return r;
    }
    this.questEvents({ type: 'help', species: w.species });
    this.count('ajudados');
    this.audio.gulp();
    const y = this.world.heightAt(w.x, w.z);
    this.overlay.float('💗', 'float-good', w.x, y + 1.8, w.z, 1.2);
    this.combat.effects.burst(w.x, y + 1, w.z, 0xff8fb0, 0.8);
    this.combat.despawn(w.id);
    // Sem companheiro, o grato já vem junto; com um, fica na lista (tela Companheiro) para trocar quando quiser.
    const c = !s.extras.companheiro && r.ajudado ? convidarCompanheiro(s, r.ajudado.uid, this.p1.body.x, this.p1.body.z) : null;
    if (c?.ok) this.count('companheiros');
    this.toast(
      c?.ok
        ? tr('jogo.conteudo.ajudarSelvagemAqui.ficou_grato_agora_anda', { nome: r.ajudado!.nome })
        : tr('jogo.conteudo.ajudarSelvagemAqui.tela_companheiro', { message: r.message }),
      'good',
    );
    this.saveNow();
    return r;
  }

  /** Rótulos de interagir das coisas novas. */
  rotuloConteudo(this: Game, t: Interactable): { desktop: string; touch: string } {
    if (t.kind === 'estacao')
      return { desktop: tr('jogo.conteudo.rotuloConteudo.cozinhar', { valor: ESTACAO_LABEL[t.id] }), touch: tr('jogo.conteudo.rotuloConteudo.cozinhar2') };
    if (t.kind === 'selvagem') {
      const w = this.combat.find(t.id);
      const s = this.session;
      const n = w && s ? necessidadeDe(w.id, dayOf(s.clock)) : null;
      if (w && n && isWildSpecies(w.species))
        return {
          desktop: tr('jogo.conteudo.rotuloConteudo.ajudar', {
            toLowerCase: NECESSIDADE_LABEL[n].toLowerCase(),
            nome: ITEMS[itemParaNecessidade(w.species, n)].name,
          }),
          touch: tr('jogo.conteudo.rotuloConteudo.ajudar2'),
        };
      return { desktop: tr('jogo.conteudo.rotuloConteudo.ajudar2'), touch: tr('jogo.conteudo.rotuloConteudo.ajudar2') };
    }
    return { desktop: tr('jogo.conteudo.rotuloConteudo.usar'), touch: tr('jogo.conteudo.rotuloConteudo.usar') };
  }

  // ---------- Moradores: afinidade, presentes e voz ----------

  /** O morador ao lado do jogador (para dar presente na tela de moradores). */
  moradorPerto(this: Game): NpcId | null {
    const p = this.p1.body;
    let best: NpcId | null = null;
    let bd = 4;
    for (const npc of Object.values(NPCS)) {
      const at = this.npcSpot.get(npc.id) ?? npc;
      const d = Math.hypot(at.x - p.x, at.z - p.z);
      if (d < bd) {
        best = npc.id;
        bd = d;
      }
    }
    return best;
  }

  /** Começo de toda conversa: a conversa do dia conta para a afinidade. */
  aoConversarComMorador(this: Game, npc: NpcId): void {
    const s = this.p1.requireSession();
    this.conteudo.conversa = npc;
    const m = conversarHoje(s, npc);
    if (m) this.avisarAfinidade(npc, m);
  }

  avisarAfinidade(this: Game, npc: NpcId, m: MudancaAfinidade): void {
    if (m.coracoesNovos > 0) {
      this.toast(tr('jogo.conteudo.avisarAfinidade.amizade_subiu_5_coracoes', { nome: NPCS[npc].name, coracoes: coracoes(m.depois) }), 'good');
      this.audio.fanfare();
      this.count('coracoes', m.coracoesNovos);
    }
    if (m.historiasNovas.length) this.toast(tr('jogo.conteudo.avisarAfinidade.tem_historia_nova_contar', { nome: NPCS[npc].name }), 'info');
    for (const n of m.notas) this.toast(n, 'good');
  }

  /** A primeira fala de uma conversa ganha "Amizade" (afinidade, presentes e histórias do morador). */
  opcoesDaConversa(this: Game, npc: NpcId, options: DialogOption[]): DialogOption[] {
    if (!this.conteudo || this.conteudo.conversa !== npc) return options;
    this.conteudo.conversa = null;
    const amizade: DialogOption = { label: tr('jogo.conteudo.opcoesDaConversa.amizade'), action: 'amizade-v4' };
    const i = options.findIndex((o) => o.action === 'sair');
    return i >= 0 ? [...options.slice(0, i), amizade, ...options.slice(i)] : [...options, amizade];
  }

  escolhaDaConversa(this: Game, npc: NpcId, a: string, onPick: (action: string) => void): void {
    this.conteudo?.fala?.parar();
    if (a !== 'amizade-v4') {
      onPick(a);
      return;
    }
    this.openMenuScreen(this.conteudo.telas.moradores);
    this.conteudo.moradoresTela.escolher(npc);
  }

  presentear(this: Game, npc: NpcId, item: ItemId): PresenteResult {
    const s = this.p1.requireSession();
    const r = darPresente(s, npc, item);
    if (r.ok) {
      this.count('presentes');
      if (r.reacao === 'amado' || r.reacao === 'gosta') this.npcCreatures.get(npc)?.playEmote(r.reacao === 'amado' ? 'dancar' : 'acenar');
      if (r.mudanca) this.avisarAfinidade(npc, r.mudanca);
      this.falarComVoz(npc, r.message);
      this.saveNow();
    }
    return r;
  }

  /** O balbucio da fala (agente SOM) e a boca do morador mexendo a cada sílaba (rosto da ARTE). */
  falarComVoz(this: Game, npc: NpcId, texto: string): void {
    if (!this.conteudo) return;
    this.conteudo.fala?.parar();
    const modelo = this.npcCreatures.get(npc);
    const fala = this.audio.voz.say(npc, texto.slice(0, 180), {
      onSilaba: (sl) => {
        if (modelo) modelo.fala = sl.abertura;
      },
      onFim: () => {
        if (modelo) modelo.fala = 0;
        if (this.conteudo.fala?.npc === npc) this.conteudo.fala = null;
      },
    });
    this.conteudo.fala = {
      npc,
      parar: () => {
        fala.parar();
        if (modelo) modelo.fala = 0;
        this.conteudo.fala = null;
      },
    };
  }

  // ---------- Missões: escolhas, recompensas, cenas e final ----------

  /** As opções de uma escolha: as fechadas aparecem com o motivo e não podem ser escolhidas. */
  opcoesDaEscolha(this: Game, d: QuestDef): { options: DialogOption[]; fechadas: Map<number, string>; primeiraAberta: number } {
    const s = this.p1.requireSession();
    const todas = opcoesDisponiveis(s, d);
    const fechadas = new Map<number, string>();
    let primeira = -1;
    for (const o of todas) {
      if (!o.aberta) fechadas.set(o.index, o.motivo ?? tr('jogo.conteudo.opcoesDaEscolha.essa_escolha_ainda_nao'));
      else if (primeira < 0) primeira = o.index;
    }
    const options = todas.map((o) => ({
      label: o.aberta ? o.option.label : `🔒 ${o.option.label} (${o.motivo ?? 'fechada'})`,
      action: `c:${o.index}`,
      primary: o.index === primeira,
    }));
    return { options, fechadas, primeiraAberta: Math.max(0, primeira) };
  }

  /** Recompensas novas no texto da missão: afinidade e receita. */
  recompensasConteudo(this: Game, r: QuestRewards): string[] {
    const out: string[] = [];
    for (const [npc, n] of Object.entries(r.afinidade ?? {}) as Array<[NpcId, number]>)
      out.push(tr('jogo.conteudo.recompensasConteudo.afinidade', { n, nome: NPCS[npc].name }));
    if (r.receita) out.push(`receita: ${RECEITAS[r.receita].nome}`);
    return out;
  }

  aoAceitarMissao(this: Game, d: QuestDef): void {
    if (d.cena?.inicio) this.tocarCena(d.cena.inicio);
  }

  /** Depois da entrega: a cena da missão e, no fim da campanha, a cena do final e o epílogo. True se algo abriu. */
  aoEntregarMissao(this: Game, d: QuestDef): boolean {
    const s = this.p1.requireSession();
    if (d.id === QUEST_FINAL) {
      const f = finalAtual(s);
      const c = cenaDoFinal(s);
      this.count('finais');
      if (f) this.count(`final:${f}`);
      const fim = () => this.mostrarEpilogo();
      if (!c || !this.tocarCena(c.id, fim)) fim();
      return true;
    }
    return !!d.cena?.fim && this.tocarCena(d.cena.fim);
  }

  mostrarEpilogo(this: Game): void {
    const s = this.p1.requireSession();
    const f = finalAtual(s);
    const linhas = epilogo(s);
    const titulo = f ? FINAIS[f].nome : tr('jogo.conteudo.mostrarEpilogo.epilogo');
    const passo = (i: number) => {
      if (i >= linhas.length) {
        this.closeMenu();
        this.toast(tr('jogo.conteudo.passo.fim_campanha_mundo_continua'), 'good');
        this.saveNow();
        return;
      }
      this.openMenuScreen(this.dialog, () =>
        this.dialog.open(
          titulo,
          'Epílogo',
          linhas[i],
          [{ label: i === linhas.length - 1 ? tr('jogo.conteudo.passo.fim') : tr('jogo.conteudo.passo.continuar'), action: 'ok', primary: true }],
          () => passo(i + 1),
        ),
      );
    };
    passo(0);
  }

  /** Começa uma cena de câmera. O jogo congela (menu), a câmera segue as tomadas e a fala aparece embaixo. */
  tocarCena(this: Game, id: string, aoFim: (() => void) | null = null): boolean {
    const def = CENAS[id];
    if (!def || !this.session || this.conteudo.cena || this.net || this.players.length > 1) return false;
    if (this.mode === 'paused') this.resume();
    if (this.mode !== 'playing' && this.mode !== 'menu') return false;
    const cam = this.gfx.camera.position;
    const alvo = this.p1.rig.target;
    const rel = (x: number, y: number, z: number): [number, number, number] => [x, y - this.world.heightAt(x, z), z];
    const run = iniciarCena(def, rel(cam.x, cam.y, cam.z), rel(alvo.x, alvo.y, alvo.z));
    // Os blocos do mapa seguem o jogador: se a cena filma longe, o "foco" vai para lá e o herói some até o fim.
    const p = this.p1.body;
    const foco = def.tomadas[0]?.alvo;
    let volta: { x: number; z: number } | null = null;
    if (foco && Math.hypot(foco[0] - p.x, foco[2] - p.z) > 60) {
      volta = { x: p.x, z: p.z };
      p.x = foco[0];
      p.z = foco[2];
      this.p1.model.root.visible = false;
    }
    this.conteudo.cena = { run, aoFim, volta };
    document.documentElement.dataset.cena = '1';
    this.openMenuScreen(this.conteudo.telas.cena, () => this.conteudo.telas.cena.abrir(def.nome));
    this.count('cenas');
    return true;
  }

  /** Fim (ou pulo) da cena: o herói volta para onde estava e segue o que vinha depois. */
  terminarCena(this: Game): void {
    const c = this.conteudo.cena;
    if (!c) return;
    this.conteudo.cena = null;
    delete document.documentElement.dataset.cena;
    if (c.volta) {
      const p = this.p1.body;
      p.placeAt(c.volta.x, c.volta.z, this.world, p.facing);
      this.p1.model.root.visible = true;
    }
    this.conteudo.telas.cena.hide();
    if (this.openMenu === this.conteudo.telas.cena) this.closeMenu();
    this.p1.rig.snapBehind(this.p1.body.facing);
    c.aoFim?.();
  }

  /** Nome de quem fala numa tomada (o narrador não tem nome). */
  nomeDoFalante(this: Game, quem: string): string {
    if (quem === 'narrador') return '';
    if (quem === 'eco') return tr('jogo.conteudo.nomeDoFalante.eco');
    return quem in NPCS ? NPCS[quem as NpcId].name : '';
  }

  pularCenaAtual(this: Game): void {
    if (this.conteudo.cena) this.terminarCena();
  }

  // ---------- Fim de jogo ----------

  /** Totem da Fenda: a Fenda de sempre ou os desafios. */
  menuDaFenda(this: Game, proxima: number): void {
    this.openMenuScreen(this.dialog, () =>
      this.dialog.open(
        'Fenda',
        'portal',
        'A Fenda pulsa. Entrar na próxima, ou escolher um desafio (da semana, corrida de chefes, sem fim)?',
        [
          { label: tr('jogo.conteudo.menuDaFenda.entrar_fenda', { proxima }), action: 'fenda', primary: true },
          { label: tr('jogo.conteudo.menuDaFenda.desafios'), action: 'desafios' },
          { label: tr('jogo.conteudo.menuDaFenda.voltar'), action: 'sair' },
        ],
        (a) => {
          if (a === 'fenda') {
            this.closeMenu();
            this.startRift();
          } else if (a === 'desafios') this.openMenuScreen(this.conteudo.telas.desafios);
          else this.closeMenu();
        },
      ),
    );
  }

  /** Os modos da Fenda usam a arena das ondas: leva o jogador ao portal. */
  irParaAFenda(this: Game): void {
    const p = this.p1.body;
    if (Math.hypot(p.x - RIFT.x, p.z - RIFT.z) > RIFT.r * 0.5) {
      p.placeAt(RIFT.x + 4, RIFT.z + 4, this.world, p.facing);
      this.p1.rig.snapBehind(p.facing);
    }
  }

  /** Pode começar um modo de fim de jogo agora? */
  podeComecarModo(this: Game): boolean {
    if (this.net || this.players.length > 1) {
      this.toast(tr('jogo.conteudo.podeComecarModo.desafios_sao_jogador_so'), 'warn');
      return false;
    }
    if (this.rift || this.fight || this.conteudo.corrida) {
      this.toast(tr('jogo.conteudo.podeComecarModo.termine_luta_agora_primeiro'), 'warn');
      return false;
    }
    return true;
  }

  iniciarDesafioSemanal(this: Game, d: DesafioSemanal, vale: boolean): void {
    const s = this.p1.requireSession();
    if (!this.podeComecarModo()) return;
    if (this.mode === 'menu') this.closeMenu();
    this.irParaAFenda();
    const r = regrasDoDesafio(d);
    const m = s.monster;
    if (r.vidaMax < 1) m.hp = Math.max(1, Math.min(m.hp, Math.round(m.maxHp * r.vidaMax)));
    this.conteudo.modoFenda = {
      tipo: 'semana',
      desafio: d,
      regra: r,
      vale,
      andar: 0,
      semente: d.semente,
      premio: { xp: 0, brilhos: 0 },
      vidaPerdida: 0,
      desmaiou: false,
    };
    this.startRift(planoDoDesafio(d));
    this.toast(
      tr('jogo.conteudo.iniciarDesafioSemanal.desafio_semana_ondas_s', {
        icone: r.icone,
        nome: r.nome,
        texto: r.texto,
        ondasLength: d.ondas.length,
        segundos: d.segundos,
        valor: vale ? tr('jogo.conteudo.iniciarDesafioSemanal.vale_placar') : tr('jogo.conteudo.iniciarDesafioSemanal.treino_nao_conta'),
      }),
      'warn',
    );
  }

  iniciarSemFim(this: Game, andar: number, semente: number): void {
    const s = this.p1.requireSession();
    if (!semFimLiberada(s)) return;
    if (andar === 1 && !this.podeComecarModo()) return;
    if (this.rift || this.fight) return;
    if (this.mode === 'menu') this.closeMenu();
    this.irParaAFenda();
    const plano = planoSemFim(andar, semente, s.monster.level);
    this.conteudo.modoFenda = { tipo: 'semFim', desafio: null, regra: null, vale: true, andar, semente, premio: plano.reward, vidaPerdida: 0, desmaiou: false };
    this.startRift(plano);
    const mods = plano.modificadores.map((m) => `${m.icon} ${m.name}`).join(', ');
    this.toast(
      tr('jogo.conteudo.iniciarSemFim.fenda_sem_fim_andar', {
        andar,
        wavesLength: plano.waves.length,
        seconds: plano.seconds,
        valor: mods ? tr('jogo.conteudo.iniciarSemFim.regras', { mods }) : '',
      }),
      'warn',
    );
  }

  /** Nome na barra do alto durante um modo da Fenda. */
  nomeDoModoFenda(this: Game): string {
    const m = this.conteudo.modoFenda;
    if (!m) return tr('jogo.conteudo.nomeDoModoFenda.fenda');
    return m.tipo === 'semana'
      ? tr('jogo.conteudo.nomeDoModoFenda.desafio_semana', { valor: m.regra ? ` · ${m.regra.icone} ${m.regra.nome}` : '' })
      : tr('jogo.conteudo.nomeDoModoFenda.fenda_sem_fim_andar', { andar: m.andar });
  }

  /** Fim de um modo especial da Fenda (chamado pelo endRift). */
  fimDoModoFenda(this: Game, won: boolean, ondasVencidas: number, segundosSobrando: number): void {
    const m = this.conteudo.modoFenda;
    const s = this.session;
    this.conteudo.modoFenda = null;
    if (!m || !s) return;
    const nome = s.monster.name;
    if (m.tipo === 'semana' && m.desafio) {
      const pontos = pontuarDesafio({ ondasVencidas, segundosSobrando: won ? segundosSobrando : 0, desmaiou: m.desmaiou, vidaPerdida: m.vidaPerdida });
      if (m.vale) {
        const r = registrarTentativa(s, m.desafio.semana, pontos, nome, Date.now());
        const pos = r.recorde ? this.registrarRecorde(r.recorde) : null;
        this.conteudo.ultimo = { tipo: 'semana', pontos, posicao: pos };
        this.count('desafios');
        this.toast(
          tr('jogo.conteudo.fimDoModoFenda.desafio_semana_pontos', { pontos, valor: pos ? tr('jogo.conteudo.fimDoModoFenda.lugar_placar', { pos }) : '' }),
          'good',
        );
      } else {
        this.conteudo.ultimo = { tipo: 'treino', pontos, posicao: null };
        this.toast(tr('jogo.conteudo.fimDoModoFenda.treino_desafio_pontos_nao', { pontos }), 'info');
      }
      if (won) this.audio.fanfare();
    } else if (m.tipo === 'semFim') {
      if (won) {
        s.wallet += m.premio.brilhos;
        this.grantXp(this.p1, m.premio.xp);
        this.audio.defeat();
        this.toast(
          tr('jogo.conteudo.fimDoModoFenda.andar_vencido_xp_descendo', { andar: m.andar, xp: m.premio.xp, brilhos: m.premio.brilhos, valor: m.andar + 1 }),
          'good',
        );
        this.saveNow();
        window.setTimeout(() => {
          if (this.session === s && !this.rift && !this.fight) this.iniciarSemFim(m.andar + 1, m.semente);
        }, 2500);
        return;
      }
      const r = recordeSemFim(s, m.andar - 1, nome, Date.now());
      const pos = r ? this.registrarRecorde(r) : null;
      this.conteudo.ultimo = { tipo: 'semFim', pontos: m.andar - 1, posicao: pos };
      this.count('semFim');
      this.toast(
        m.andar > 1
          ? tr('jogo.conteudo.fimDoModoFenda.fenda_sem_fim_andar', {
              n: m.andar - 1,
              valor2: pos ? tr('jogo.conteudo.fimDoModoFenda.lugar_placar', { pos }) : '',
            })
          : tr('jogo.conteudo.fimDoModoFenda.fenda_sem_fim_caiu'),
        'info',
      );
    }
    this.saveNow();
  }

  iniciarCorridaDeChefes(this: Game): void {
    const s = this.p1.requireSession();
    if (!corridaLiberada(s) || !this.podeComecarModo()) return;
    if (this.mode === 'menu') this.closeMenu();
    this.conteudo.corrida = { c: iniciarCorrida(), t: 0, lutando: null, vitoriasAntes: 0, vitorias: 0 };
    this.toast(tr('jogo.conteudo.iniciarCorridaDeChefes.corrida_chefes_chefes_seguidos', { BOSS_IDSLength: BOSS_IDS.length }), 'warn');
    this.proximoDaCorrida();
  }

  /** Leva o jogador à arena do próximo chefe e acorda o chefe no nível da corrida. */
  proximoDaCorrida(this: Game): void {
    const k = this.conteudo.corrida;
    const s = this.session;
    if (!k || !s) return;
    const id = proximoChefe(k.c);
    if (!id) {
      this.fecharCorridaDeChefes();
      return;
    }
    const a = BOSS_ARENAS[id];
    const h = this.p1;
    h.body.placeAt(a.x, a.z + BOSSES[id].arena * 0.45, this.world, Math.PI);
    h.rig.snapBehind(h.body.facing);
    k.lutando = id;
    k.t = 0;
    k.vitoriasAntes = s.world.bossWins[id] ?? 0;
    this.startBoss(h, id, nivelNaCorrida(k.c.indice));
  }

  /** O sistema avisa quando a luta da corrida acabou (o chefe caiu, ou o jogador caiu ou saiu da arena). */
  fimDaLutaDaCorrida(this: Game, venceu: boolean): void {
    const k = this.conteudo.corrida;
    const s = this.session;
    if (!k || !s) return;
    const seg = Math.round(k.t);
    k.lutando = null;
    if (!venceu) {
      derrotaNaCorrida(k.c);
      this.fecharCorridaDeChefes();
      return;
    }
    vitoriaNaCorrida(k.c, seg);
    k.vitorias++;
    s.monster.hp = Math.round(vidaEntreChefes(s.monster.hp, s.monster.maxHp));
    if (k.c.terminada) this.fecharCorridaDeChefes();
    else {
      this.toast(tr('jogo.conteudo.fimDaLutaDaCorrida.chefe_s_proximo_vem', { indice: k.c.indice, ordemLength: k.c.ordem.length, seg }), 'good');
      window.setTimeout(() => this.proximoDaCorrida(), 3000);
    }
  }

  fecharCorridaDeChefes(this: Game): void {
    const k = this.conteudo.corrida;
    const s = this.session;
    this.conteudo.corrida = null;
    if (!k || !s) return;
    const r = fecharCorrida(s, k.c, s.monster.name, Date.now());
    const pos = r ? this.registrarRecorde(r) : null;
    this.conteudo.ultimo = { tipo: 'chefes', pontos: r?.pontos ?? 0, posicao: pos };
    this.count('corridas');
    if (r)
      this.toast(
        tr('jogo.conteudo.fecharCorridaDeChefes.corrida_chefes_completa', {
          n: Math.floor(r.pontos / 60),
          padStart: String(r.pontos % 60).padStart(2, '0'),
          valor: pos ? tr('jogo.conteudo.fecharCorridaDeChefes.lugar_placar', { pos }) : '',
        }),
        'good',
      );
    else this.toast(tr('jogo.conteudo.fecharCorridaDeChefes.corrida_chefes_encerrada_so', { vitorias: k.vitorias, ordemLength: k.c.ordem.length }), 'info');
    this.saveNow();
  }

  /** Um recorde novo no placar do aparelho. Devolve a posição (1 = primeiro) ou null. */
  registrarRecorde(this: Game, r: RecordeLocal): number | null {
    if (this.sandbox) return null;
    const pos = registrarNoPlacar(this.conteudo.placar, r);
    salvarPlacar(this.store, this.conteudo.placar);
    return pos;
  }

  /** Recordes que um save traz (importado ou de outro aparelho) entram no placar sem duplicar. */
  mesclarPlacarDoSave(this: Game, s: Session): number {
    const n = mesclarRecordesDoSave(this.conteudo.placar, s);
    if (n) salvarPlacar(this.store, this.conteudo.placar);
    return n;
  }
}
