import '../styles/conteudo.css';
import { ITEMS, type ItemId } from '../data/items';
import { CORACOES_HISTORIA, CORACOES_MAX, CORACOES_PEDIDO, DIAS_SEMANA, MORADOR_IDS, MORADORES, PONTOS_POR_CORACAO, QUESTS_PESSOAIS } from '../data/moradores';
import { NPCS, type NpcId } from '../data/npcs';
import { RECEITAS } from '../data/receitas';
import { coracoesDe, resumoMorador, type PresenteResult } from '../systems/afinidade';
import { summary } from '../systems/inventory';
import type { Session } from '../systems/session';
import { el, Screen } from './dom';
import { coracoesEl, medidor } from './v4comum';

import { t, L } from '../i18n';
/**
 * Moradores (fase 37): a afinidade com cada um, os gostos que já se descobriu, as três histórias e o pedido
 * pessoal. Quando o monstro está perto de um morador, dá para escolher um presente da bolsa.
 */
export interface MoradoresActions {
  /** A sessão e o morador com quem se está falando agora (null = de longe, pelo menu). */
  get: () => { s: Session; perto: NpcId | null };
  presentear?: (npc: NpcId, item: ItemId) => PresenteResult;
  fechar: () => void;
}

/** Os gostos aparecem aos poucos: o que ele não gosta com 1 coração, o que gosta com 1, o que ama com 2. */
export function gostosRevelados(coracoes: number, npc: NpcId): { amados: ItemId[]; gosta: ItemId[]; naoGosta: ItemId[] } {
  const d = MORADORES[npc];
  return { amados: coracoes >= 2 ? d.amados : [], gosta: coracoes >= 1 ? d.gosta : [], naoGosta: coracoes >= 1 ? d.naoGosta : [] };
}

export class MoradoresScreen extends Screen {
  private readonly listEl: HTMLElement;
  private readonly bodyEl: HTMLElement;
  private readonly msgEl: HTMLElement;
  private atual: NpcId = MORADOR_IDS[0];

  constructor(private readonly actions: MoradoresActions) {
    const listEl = el('nav', { class: 'lore-caps', 'aria-label': L('interface.moradoresScreen.fixo.moradores') });
    const bodyEl = el('div', { class: 'v4-body' });
    const msgEl = el('p', { class: 'v4-msg', role: 'status' });
    super(
      L('interface.moradoresScreen.fixo.v4_screen_moradores_screen'),
      el(
        'div',
        { class: 'panel panel-wide', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'mor-title' },
        el('div', { class: 'panel-head' }, el('h2', { id: 'mor-title' }, L('interface.moradoresScreen.fixo.moradores'))),
        el('div', { class: 'v4-cols' }, el('div', { class: 'v4-body' }, listEl), el('div', {}, bodyEl, msgEl)),
        el(
          'div',
          { class: 'panel-actions' },
          el(
            'button',
            { class: 'btn btn-primary', type: 'button', 'data-action': 'fechar-moradores', onclick: () => actions.fechar() },
            L('interface.moradoresScreen.fixo.fechar'),
          ),
        ),
      ),
    );
    this.listEl = listEl;
    this.bodyEl = bodyEl;
    this.msgEl = msgEl;
  }

  override show(): void {
    const { perto } = this.actions.get();
    if (perto) this.atual = perto;
    this.msgEl.textContent = '';
    this.render();
    super.show();
  }

  escolher(npc: NpcId): void {
    this.atual = npc;
    this.msgEl.textContent = '';
    this.render();
  }

  render(): void {
    const { s, perto } = this.actions.get();
    this.listEl.replaceChildren(
      ...MORADOR_IDS.map((id) =>
        el(
          'button',
          { class: `lore-cap ${id === this.atual ? 'active' : ''}`, type: 'button', 'data-morador': id, onclick: () => this.escolher(id) },
          el('span', {}, NPCS[id].name),
          coracoesEl(coracoesDe(s, id), CORACOES_MAX),
        ),
      ),
    );
    this.bodyEl.replaceChildren(this.detalhe(s, this.atual, perto === this.atual));
  }

  private detalhe(s: Session, npc: NpcId, perto: boolean): HTMLElement {
    const d = MORADORES[npc];
    const r = resumoMorador(s, npc);
    const g = gostosRevelados(r.coracoes, npc);
    const lista = (ids: ItemId[]) => (ids.length ? ids.map((i) => `${ITEMS[i].icon} ${ITEMS[i].name}`).join(', ') : '???');
    const proximo = r.coracoes >= CORACOES_MAX ? null : (r.coracoes + 1) * PONTOS_POR_CORACAO;
    const pedido = QUESTS_PESSOAIS.find((q) => q.giver === npc);
    const estado = pedido ? s.world.quests[pedido.id]?.state : undefined;
    return el(
      'section',
      { 'data-morador-detalhe': npc },
      el('h3', {}, NPCS[npc].name, ' ', el('small', { class: 'muted' }, NPCS[npc].role)),
      el(
        'div',
        { class: 'v4-row' },
        coracoesEl(r.coracoes, CORACOES_MAX),
        el(
          'small',
          { class: 'muted' },
          proximo
            ? t('interface.moradoresScreen.detalhe.proximo_coracao', { pontos: r.pontos, proximo })
            : t('interface.moradoresScreen.detalhe.amizade_completa'),
        ),
      ),
      medidor(r.pontos / r.max),
      el(
        'div',
        { class: 'v4-card' },
        el(
          'small',
          {},
          t('interface.moradoresScreen.detalhe.dia_favorito', {
            valor: DIAS_SEMANA[d.diaFavorito],
            valor2: r.favoritoHoje ? t('interface.moradoresScreen.detalhe.hoje_presentes_valem_dobro') : '',
          }),
        ),
        el('small', {}, t('interface.moradoresScreen.detalhe.ama', { lista: lista(g.amados) })),
        el('small', {}, t('interface.moradoresScreen.detalhe.gosta', { lista: lista(g.gosta) })),
        el('small', {}, t('interface.moradoresScreen.detalhe.nao_gosta', { lista: lista(g.naoGosta) })),
        el(
          'small',
          {},
          r.presenteHoje ? t('interface.moradoresScreen.detalhe.ja_ganhou_presente_hoje') : t('interface.moradoresScreen.detalhe.aceita_presente_hoje'),
        ),
      ),
      el('h4', { class: 'mini-title' }, t('interface.moradoresScreen.detalhe.historias')),
      ...d.historias.map((h, i) =>
        r.coracoes >= CORACOES_HISTORIA[i]
          ? el('p', { class: 'mor-story', 'data-historia': String(i) }, h)
          : el(
              'p',
              { class: 'mor-story locked', 'data-historia': String(i) },
              t('interface.moradoresScreen.detalhe.com', {
                valor: CORACOES_HISTORIA[i],
                valor2: CORACOES_HISTORIA[i] === 1 ? t('interface.moradoresScreen.detalhe.coracao') : t('interface.moradoresScreen.detalhe.coracoes'),
              }),
            ),
      ),
      el(
        'small',
        { class: 'muted' },
        t('interface.moradoresScreen.detalhe.3_coracoes_5', {
          valor: d.marco3.receita
            ? t('interface.moradoresScreen.detalhe.receita', { nome: RECEITAS[d.marco3.receita].nome })
            : `${d.marco3.item[1]}× ${ITEMS[d.marco3.item[0]].name}`,
          valor2: d.marco5[1],
          nome: ITEMS[d.marco5[0]].name,
        }),
      ),
      pedido
        ? el(
            'p',
            { class: 'muted', 'data-pedido': pedido.id },
            t('interface.moradoresScreen.detalhe.pedido_pessoal', {
              valor:
                r.coracoes < CORACOES_PEDIDO
                  ? t('interface.moradoresScreen.detalhe.coracoes2', { CORACOES_PEDIDO })
                  : estado === 'entregue'
                    ? t('interface.moradoresScreen.detalhe.feito', { pedidoTitle: pedido.title })
                    : estado
                      ? t('interface.moradoresScreen.detalhe.andamento', { pedidoTitle: pedido.title })
                      : t('interface.moradoresScreen.detalhe.fale', { pedidoTitle: pedido.title, nome: NPCS[npc].name }),
            }),
          )
        : null,
      perto && this.actions.presentear && !r.presenteHoje ? this.presentes(s, npc) : null,
    );
  }

  private presentes(s: Session, npc: NpcId): HTMLElement {
    const itens = summary(s.inventory).filter((st) => ITEMS[st.id].kind !== 'runa');
    return el(
      'div',
      {},
      el('h4', { class: 'mini-title' }, t('interface.moradoresScreen.presentes.dar_presente')),
      itens.length
        ? el(
            'div',
            { class: 'v4-row' },
            ...itens.map((st) =>
              el(
                'button',
                {
                  class: 'chip',
                  type: 'button',
                  'data-presente': st.id,
                  onclick: () => {
                    const out = this.actions.presentear!(npc, st.id);
                    this.render();
                    this.msgEl.textContent = out.mudanca?.notas.length ? `${out.message} ${out.mudanca.notas.join(' ')}` : out.message;
                    this.msgEl.classList.toggle('ok', out.ok && (out.ganho ?? 0) > 0);
                  },
                },
                `${ITEMS[st.id].icon} ${ITEMS[st.id].name} ×${st.qty}`,
              ),
            ),
          )
        : el('p', { class: 'muted' }, t('interface.moradoresScreen.presentes.bolsa_esta_vazia')),
    );
  }
}
