import '../styles/conteudo.css';
import { BOSS_IDS, CREATURES, type CreatureId } from '../data/bosses';
import { CORRIDA, DESAFIO, MARCO_LABEL, RECOMPENSA_MARCO, RECOMPENSA_MARCO_CHEFE, SEM_FIM } from '../data/fimDeJogo';
import { ITEMS } from '../data/items';
import { RIFT_MODIFIERS } from '../data/riftModifiers';
import {
  bestiarioProgresso,
  corridaLiberada,
  desafioDaSemana,
  jaTentou,
  marcosDoBestiario,
  modificadoresDoAndar,
  regrasDoDesafio,
  rotuloDaSemana,
  semanaDe,
  semFimLiberada,
  type DesafioSemanal,
  type MarcoBestiario,
} from '../systems/fimDeJogo';
import type { Placar } from '../systems/placar';
import type { Session } from '../systems/session';
import { el, Screen } from './dom';
import { fmtTempo, placarLista } from './placarScreen';
import { abas, medidor } from './v4comum';

import { t as tr, L, ativarTextos } from '../i18n';
/**
 * Fim de jogo (fase 38): o desafio da semana (a mesma Fenda para todo mundo), a corrida de chefes, a Fenda sem
 * fim, o bestiário com recompensas e o placar local. Os botões de começar só chamam o jogo; as regras estão em
 * systems/fimDeJogo.
 */
export type FimTab = 'semana' | 'chefes' | 'semFim' | 'bestiario' | 'placar';
const TAB_LABEL: Record<FimTab, string> = {
  semana: L('interface.fimDeJogoScreen.tabLabel.semana'),
  chefes: L('interface.fimDeJogoScreen.tabLabel.chefes'),
  semFim: L('interface.fimDeJogoScreen.tabLabel.semFim'),
  bestiario: L('interface.fimDeJogoScreen.tabLabel.bestiario'),
  placar: L('interface.fimDeJogoScreen.tabLabel.placar'),
};

export interface FimDeJogoActions {
  /** A sessão, a hora do aparelho (ms UTC) e o placar local. */
  get: () => { s: Session; agora: number; placar: Placar };
  iniciarDesafio: (d: DesafioSemanal, valeParaPlacar: boolean) => void;
  iniciarCorrida: () => void;
  iniciarSemFim: () => void;
  resgatar: (id: CreatureId) => { ok: boolean; message: string };
  fechar: () => void;
}

export class FimDeJogoScreen extends Screen {
  private readonly tabsEl: HTMLElement;
  private readonly bodyEl: HTMLElement;
  private readonly msgEl: HTMLElement;
  private tab: FimTab = 'semana';
  private modoPlacar = '';

  constructor(private readonly actions: FimDeJogoActions) {
    const tabsEl = el('div', { class: 'forge-tabs', role: 'tablist' });
    const bodyEl = el('div', { class: 'v4-body' });
    const msgEl = el('p', { class: 'v4-msg', role: 'status' });
    super(
      L('interface.fimDeJogoScreen.fixo.v4_screen_fim_screen'),
      el(
        'div',
        { class: 'panel panel-wide', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'fim-title' },
        el('div', { class: 'panel-head' }, el('h2', { id: 'fim-title' }, L('interface.fimDeJogoScreen.fixo.desafios'))),
        tabsEl,
        bodyEl,
        msgEl,
        el(
          'div',
          { class: 'panel-actions' },
          el(
            'button',
            { class: 'btn btn-primary', type: 'button', 'data-action': 'fechar-desafios', onclick: () => actions.fechar() },
            L('interface.fimDeJogoScreen.fixo.fechar'),
          ),
        ),
      ),
    );
    this.tabsEl = tabsEl;
    this.bodyEl = bodyEl;
    this.msgEl = msgEl;
  }

  override show(): void {
    this.msgEl.textContent = '';
    this.render();
    super.show();
  }

  setTab(t: FimTab): void {
    this.tab = t;
    this.msgEl.textContent = '';
    this.render();
  }

  render(): void {
    const { s, agora, placar } = this.actions.get();
    this.tabsEl.replaceChildren(...abas(TAB_LABEL, this.tab, (t) => this.setTab(t)));
    const semana = semanaDe(agora);
    const corpo =
      this.tab === 'semana'
        ? this.semana(s, semana, placar)
        : this.tab === 'chefes'
          ? this.chefes(s, placar)
          : this.tab === 'semFim'
            ? this.semFim(s, placar)
            : this.tab === 'bestiario'
              ? this.bestiario(s)
              : this.placar(placar, semana);
    this.bodyEl.replaceChildren(corpo);
  }

  private semana(s: Session, semana: number, placar: Placar): HTMLElement {
    const d = desafioDaSemana(semana);
    const r = regrasDoDesafio(d);
    const tentou = jaTentou(s, semana);
    const meus = s.extras.fim.semanas[String(semana)];
    return el(
      'section',
      { 'data-semana': String(semana) },
      el('h3', {}, tr('interface.fimDeJogoScreen.semana.semana', { rotuloDaSemana: rotuloDaSemana(semana) })),
      el(
        'p',
        { class: 'muted' },
        tr('interface.fimDeJogoScreen.semana.mesma_fenda_todo_mundo', { nivel: d.nivel, ondasLength: d.ondas.length, tempo: fmtTempo(d.segundos) }),
      ),
      el(
        'div',
        { class: 'fim-rules' },
        el(
          'span',
          { class: 'fim-rule', 'data-regra': r.id, title: r.texto },
          el('span', { 'aria-hidden': 'true' }, r.icone),
          el('b', {}, r.nome),
          ` — ${r.texto}`,
        ),
        ...d.modificadores.map((id) =>
          el(
            'span',
            { class: 'fim-rule', 'data-mod': id, title: RIFT_MODIFIERS[id].text },
            el('span', { 'aria-hidden': 'true' }, RIFT_MODIFIERS[id].icon),
            RIFT_MODIFIERS[id].name,
          ),
        ),
      ),
      el(
        'div',
        { class: 'fim-waves' },
        ...d.ondas.map((onda, i) =>
          el(
            'div',
            {},
            el('b', {}, tr('interface.fimDeJogoScreen.semana.onda', { valor: i + 1 })),
            ...onda.map((f, k) => el('span', { class: f.elite ? 'elite' : '' }, `${k ? ', ' : ''}${f.elite ? '★ ' : ''}${CREATURES[f.species].name}`)),
          ),
        ),
      ),
      el(
        'small',
        { class: 'muted' },
        tr('interface.fimDeJogoScreen.semana.pontos_por_onda_por', {
          porOnda: DESAFIO.porOnda,
          porSegundo: DESAFIO.porSegundo,
          semDesmaio: DESAFIO.semDesmaio,
          porVidaPerdida: DESAFIO.porVidaPerdida,
        }),
      ),
      meus !== undefined ? el('p', {}, tr('interface.fimDeJogoScreen.semana.sua_pontuacao_desta_semana'), el('b', {}, `${meus} pts`)) : null,
      el(
        'div',
        { class: 'panel-actions' },
        el(
          'button',
          { class: 'btn btn-primary', type: 'button', 'data-action': 'iniciar-desafio', onclick: () => this.actions.iniciarDesafio(d, !tentou) },
          tentou ? tr('interface.fimDeJogoScreen.semana.treinar_nao_conta') : tr('interface.fimDeJogoScreen.semana.comecar_vale_placar'),
        ),
      ),
      el('h4', { class: 'mini-title' }, tr('interface.fimDeJogoScreen.semana.melhores_desta_semana')),
      placarLista(placar, `semana:${semana}`),
    );
  }

  private chefes(s: Session, placar: Placar): HTMLElement {
    const livre = corridaLiberada(s);
    const c = s.extras.fim.corrida;
    return el(
      'section',
      {},
      el('h3', {}, tr('interface.fimDeJogoScreen.chefes.corrida_chefes')),
      el(
        'p',
        { class: 'muted' },
        tr('interface.fimDeJogoScreen.chefes.chefes_atras_outro_sem', {
          BOSS_IDSLength: BOSS_IDS.length,
          nivelBase: CORRIDA.nivelBase,
          nivelPorChefe: CORRIDA.nivelPorChefe,
          n: Math.round(CORRIDA.curaEntreChefes * 100),
        }),
      ),
      el(
        'ol',
        { class: 'fim-waves' },
        ...BOSS_IDS.map((b, i) =>
          el('li', {}, tr('interface.fimDeJogoScreen.chefes.nivel', { nome: CREATURES[b].name, valor: CORRIDA.nivelBase + CORRIDA.nivelPorChefe * i })),
        ),
      ),
      el(
        'p',
        {},
        c.melhor !== null
          ? tr('interface.fimDeJogoScreen.chefes.seu_melhor_tempo', { tempo: fmtTempo(c.melhor) })
          : tr('interface.fimDeJogoScreen.chefes.ainda_sem_tempo_registrado'),
        el('small', { class: 'muted' }, tr('interface.fimDeJogoScreen.chefes.tentativa_s', { n: c.vezes })),
      ),
      el(
        'div',
        { class: 'panel-actions' },
        el(
          'button',
          {
            class: 'btn btn-primary',
            type: 'button',
            'data-action': 'iniciar-corrida',
            disabled: livre ? undefined : 'true',
            onclick: () => this.actions.iniciarCorrida(),
          },
          livre ? tr('interface.fimDeJogoScreen.chefes.comecar_corrida') : tr('interface.fimDeJogoScreen.chefes.venca_cada_chefe_vez'),
        ),
      ),
      el('h4', { class: 'mini-title' }, tr('interface.fimDeJogoScreen.chefes.melhores_tempos')),
      placarLista(placar, 'chefes'),
    );
  }

  private semFim(s: Session, placar: Placar): HTMLElement {
    const livre = semFimLiberada(s);
    const f = s.extras.fim.semFim;
    const exemplos = [1, 6, 11, 16].map((a) => ({ a, n: modificadoresDoAndar(a, 1).length }));
    return el(
      'section',
      {},
      el('h3', {}, tr('interface.fimDeJogoScreen.semFim.fenda_sem_fim')),
      el(
        'p',
        { class: 'muted' },
        tr('interface.fimDeJogoScreen.semFim.andar_apos_andar_ate', {
          andaresPorModificador: SEM_FIM.andaresPorModificador,
          lista: exemplos.map((e) => tr('interface.fimDeJogoScreen.semFim.andar', { a: e.a, n: e.n })).join(' · '),
        }),
      ),
      el(
        'p',
        {},
        f.melhor > 0
          ? tr('interface.fimDeJogoScreen.semFim.seu_recorde_andar', { melhor: f.melhor })
          : tr('interface.fimDeJogoScreen.semFim.ainda_sem_recorde'),
        el('small', { class: 'muted' }, tr('interface.fimDeJogoScreen.semFim.descida_s', { n: f.vezes })),
      ),
      el(
        'div',
        { class: 'panel-actions' },
        el(
          'button',
          {
            class: 'btn btn-primary',
            type: 'button',
            'data-action': 'iniciar-semfim',
            disabled: livre ? undefined : 'true',
            onclick: () => this.actions.iniciarSemFim(),
          },
          livre
            ? tr('interface.fimDeJogoScreen.semFim.descer')
            : tr('interface.fimDeJogoScreen.semFim.chegue_ao_nivel_fenda', { liberaNaFenda: SEM_FIM.liberaNaFenda }),
        ),
      ),
      el('h4', { class: 'mini-title' }, tr('interface.fimDeJogoScreen.semFim.andares_mais_fundos')),
      placarLista(placar, 'semFim'),
    );
  }

  private bestiario(s: Session): HTMLElement {
    const prog = bestiarioProgresso(s);
    const marcos = marcosDoBestiario(s);
    return el(
      'section',
      {},
      el('p', {}, tr('interface.fimDeJogoScreen.bestiario.marcos_alcancados', { feitos: prog.feitos, total: prog.total })),
      medidor(prog.feitos / prog.total),
      el('div', { class: 'v4-grid' }, ...marcos.map((m) => this.criatura(m))),
    );
  }

  private criatura(m: MarcoBestiario): HTMLElement {
    const visto = m.alcancados > 0 || m.valor > 0;
    const rec = (m.chefe ? RECOMPENSA_MARCO_CHEFE : RECOMPENSA_MARCO)[Math.min(2, m.resgatados)];
    const pode = m.resgatados < m.alcancados;
    const unidade = m.chefe ? tr('interface.fimDeJogoScreen.criatura.vitorias') : 'derrotados';
    return el(
      'article',
      { class: `v4-card ${visto ? '' : 'locked'}`, 'data-criatura': m.id },
      el('strong', {}, visto ? CREATURES[m.id].name : '???', m.chefe ? ' 👑' : ''),
      el(
        'div',
        { class: 'best-marks', 'aria-label': tr('interface.fimDeJogoScreen.criatura.3_marcos', { alcancados: m.alcancados }) },
        ...MARCO_LABEL.map((l, i) => el('i', { class: i < m.resgatados ? 'claimed' : i < m.alcancados ? 'on' : '', title: l }, l)),
      ),
      el(
        'small',
        {},
        m.proximo !== null
          ? tr('interface.fimDeJogoScreen.criatura.proximo_marco', { valor: m.valor, unidade, proximo: m.proximo })
          : tr('interface.fimDeJogoScreen.criatura.completo', { valor: m.valor, unidade }),
      ),
      pode
        ? el(
            'button',
            {
              class: 'btn btn-primary',
              type: 'button',
              'data-action': 'resgatar-marco',
              onclick: () => {
                const out = this.actions.resgatar(m.id);
                this.render();
                this.msgEl.textContent = out.message;
                this.msgEl.classList.toggle('ok', out.ok);
              },
            },
            tr('interface.fimDeJogoScreen.criatura.resgatar_brilhos', {
              brilhos: rec.brilhos,
              lista: (rec.items ?? []).map(([i, n]) => ` + ${n}× ${ITEMS[i].name}`).join(''),
            }),
          )
        : null,
    );
  }

  private placar(placar: Placar, semana: number): HTMLElement {
    const modos: Record<string, string> = {
      [`semana:${semana}`]: tr('interface.fimDeJogoScreen.placar.semana'),
      chefes: tr('interface.fimDeJogoScreen.placar.chefes'),
      semFim: tr('interface.fimDeJogoScreen.placar.sem_fim'),
    };
    if (!(this.modoPlacar in modos)) this.modoPlacar = `semana:${semana}`;
    return el(
      'section',
      {},
      el(
        'div',
        { class: 'v4-row' },
        ...Object.entries(modos).map(([m, l]) =>
          el(
            'button',
            {
              class: `chip ${m === this.modoPlacar ? 'active' : ''}`,
              type: 'button',
              'data-modo': m,
              onclick: () => {
                this.modoPlacar = m;
                this.render();
              },
            },
            l,
          ),
        ),
      ),
      placarLista(placar, this.modoPlacar),
      el('small', { class: 'muted' }, tr('interface.fimDeJogoScreen.placar.so_deste_aparelho_placar')),
    );
  }
}

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(TAB_LABEL);
