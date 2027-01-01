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

/**
 * Fim de jogo (fase 38): o desafio da semana (a mesma Fenda para todo mundo), a corrida de chefes, a Fenda sem
 * fim, o bestiário com recompensas e o placar local. Os botões de começar só chamam o jogo; as regras estão em
 * systems/fimDeJogo.
 */
export type FimTab = 'semana' | 'chefes' | 'semFim' | 'bestiario' | 'placar';
const TAB_LABEL: Record<FimTab, string> = {
  semana: 'Desafio da semana',
  chefes: 'Corrida de chefes',
  semFim: 'Fenda sem fim',
  bestiario: 'Bestiário',
  placar: 'Placar',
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
      'v4-screen fim-screen',
      el(
        'div',
        { class: 'panel panel-wide', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'fim-title' },
        el('div', { class: 'panel-head' }, el('h2', { id: 'fim-title' }, 'Desafios')),
        tabsEl,
        bodyEl,
        msgEl,
        el(
          'div',
          { class: 'panel-actions' },
          el('button', { class: 'btn btn-primary', type: 'button', 'data-action': 'fechar-desafios', onclick: () => actions.fechar() }, 'Fechar'),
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
      el('h3', {}, `Semana de ${rotuloDaSemana(semana)}`),
      el(
        'p',
        { class: 'muted' },
        `A mesma Fenda para todo mundo nesta semana: selvagens nível ${d.nivel}, ${d.ondas.length} ondas, ${fmtTempo(d.segundos)} de relógio.`,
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
            el('b', {}, `Onda ${i + 1}: `),
            ...onda.map((f, k) => el('span', { class: f.elite ? 'elite' : '' }, `${k ? ', ' : ''}${f.elite ? '★ ' : ''}${CREATURES[f.species].name}`)),
          ),
        ),
      ),
      el(
        'small',
        { class: 'muted' },
        `Pontos: ${DESAFIO.porOnda} por onda, ${DESAFIO.porSegundo} por segundo que sobrar, ${DESAFIO.semDesmaio} sem desmaiar, menos ${DESAFIO.porVidaPerdida} por ponto de vida perdido. Só a primeira tentativa da semana vale; as outras são treino.`,
      ),
      meus !== undefined ? el('p', {}, `Sua pontuação desta semana: `, el('b', {}, `${meus} pts`)) : null,
      el(
        'div',
        { class: 'panel-actions' },
        el(
          'button',
          { class: 'btn btn-primary', type: 'button', 'data-action': 'iniciar-desafio', onclick: () => this.actions.iniciarDesafio(d, !tentou) },
          tentou ? 'Treinar (não conta)' : 'Começar (vale para o placar)',
        ),
      ),
      el('h4', { class: 'mini-title' }, 'Melhores desta semana'),
      placarLista(placar, `semana:${semana}`),
    );
  }

  private chefes(s: Session, placar: Placar): HTMLElement {
    const livre = corridaLiberada(s);
    const c = s.extras.fim.corrida;
    return el(
      'section',
      {},
      el('h3', {}, 'Corrida de chefes'),
      el(
        'p',
        { class: 'muted' },
        `Os ${BOSS_IDS.length} chefes, um atrás do outro, sem voltar à aldeia. O primeiro começa no nível ${CORRIDA.nivelBase} e cada um sobe ${CORRIDA.nivelPorChefe}; entre as lutas você recupera ${Math.round(CORRIDA.curaEntreChefes * 100)}% da vida. Vale o menor tempo somado.`,
      ),
      el(
        'ol',
        { class: 'fim-waves' },
        ...BOSS_IDS.map((b, i) => el('li', {}, `${CREATURES[b].name} (nível ${CORRIDA.nivelBase + CORRIDA.nivelPorChefe * i})`)),
      ),
      el(
        'p',
        {},
        c.melhor !== null ? `Seu melhor tempo: ${fmtTempo(c.melhor)}` : 'Ainda sem tempo registrado.',
        el('small', { class: 'muted' }, ` · ${c.vezes} tentativa(s)`),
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
          livre ? 'Começar a corrida' : '🔒 Vença cada chefe uma vez',
        ),
      ),
      el('h4', { class: 'mini-title' }, 'Melhores tempos'),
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
      el('h3', {}, 'Fenda sem fim'),
      el(
        'p',
        { class: 'muted' },
        `Andar após andar, até cair. A cada ${SEM_FIM.andaresPorModificador} andares entra mais um modificador (${exemplos.map((e) => `andar ${e.a}: ${e.n}`).join(' · ')}). O recorde é o andar mais alto vencido.`,
      ),
      el('p', {}, f.melhor > 0 ? `Seu recorde: andar ${f.melhor}` : 'Ainda sem recorde.', el('small', { class: 'muted' }, ` · ${f.vezes} descida(s)`)),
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
          livre ? 'Descer' : `🔒 Chegue ao nível ${SEM_FIM.liberaNaFenda} da Fenda`,
        ),
      ),
      el('h4', { class: 'mini-title' }, 'Andares mais fundos'),
      placarLista(placar, 'semFim'),
    );
  }

  private bestiario(s: Session): HTMLElement {
    const prog = bestiarioProgresso(s);
    const marcos = marcosDoBestiario(s);
    return el(
      'section',
      {},
      el('p', {}, `${prog.feitos} de ${prog.total} marcos alcançados`),
      medidor(prog.feitos / prog.total),
      el('div', { class: 'v4-grid' }, ...marcos.map((m) => this.criatura(m))),
    );
  }

  private criatura(m: MarcoBestiario): HTMLElement {
    const visto = m.alcancados > 0 || m.valor > 0;
    const rec = (m.chefe ? RECOMPENSA_MARCO_CHEFE : RECOMPENSA_MARCO)[Math.min(2, m.resgatados)];
    const pode = m.resgatados < m.alcancados;
    const unidade = m.chefe ? 'vitórias' : 'derrotados';
    return el(
      'article',
      { class: `v4-card ${visto ? '' : 'locked'}`, 'data-criatura': m.id },
      el('strong', {}, visto ? CREATURES[m.id].name : '???', m.chefe ? ' 👑' : ''),
      el(
        'div',
        { class: 'best-marks', 'aria-label': `${m.alcancados} de 3 marcos` },
        ...MARCO_LABEL.map((l, i) => el('i', { class: i < m.resgatados ? 'claimed' : i < m.alcancados ? 'on' : '', title: l }, l)),
      ),
      el('small', {}, m.proximo !== null ? `${m.valor} ${unidade} · próximo marco: ${m.proximo}` : `${m.valor} ${unidade} · completo`),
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
            `Resgatar: ${rec.brilhos} Brilhos${(rec.items ?? []).map(([i, n]) => ` + ${n}× ${ITEMS[i].name}`).join('')}`,
          )
        : null,
    );
  }

  private placar(placar: Placar, semana: number): HTMLElement {
    const modos: Record<string, string> = { [`semana:${semana}`]: 'Semana', chefes: 'Chefes', semFim: 'Sem fim' };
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
      el('small', { class: 'muted' }, 'Só deste aparelho. O placar online ficou para depois.'),
    );
  }
}
