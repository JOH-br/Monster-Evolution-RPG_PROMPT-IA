import '../styles/conteudo.css';
import { CREATURES } from '../data/bosses';
import { AJUDADOS_MAX, type Companheiro } from '../systems/extrasState';
import type { Session } from '../systems/session';
import { dayOf } from '../systems/training';
import { el, Screen } from './dom';
import { medidor } from './v4comum';

import { t as tr, L, ativarTextos } from '../i18n';
/**
 * Companheiro (fase 36): quem anda com você agora e os selvagens que você ajudou, prontos para chamar.
 * Só um por vez; trocar devolve o antigo para a lista. As regras estão em systems/companheiro.
 */
export interface CompanheiroActions {
  get: () => { s: Session };
  convidar: (uid: number, trocar: boolean) => { ok: boolean; message: string };
  dispensar: () => void;
  renomear: (nome: string) => boolean;
  fechar: () => void;
}

const ESTADO_LABEL: Record<Companheiro['estado'], string> = {
  segue: L('interface.companheiroScreen.estadoLabel.segue'),
  luta: L('interface.companheiroScreen.estadoLabel.luta'),
  desmaiado: L('interface.companheiroScreen.estadoLabel.desmaiado'),
};

export class CompanheiroScreen extends Screen {
  private readonly bodyEl: HTMLElement;
  private readonly msgEl: HTMLElement;

  constructor(private readonly actions: CompanheiroActions) {
    const bodyEl = el('div', { class: 'v4-body' });
    const msgEl = el('p', { class: 'v4-msg', role: 'status' });
    super(
      L('interface.companheiroScreen.fixo.v4_screen_companheiro_screen'),
      el(
        'div',
        { class: 'panel panel-wide', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'comp-title' },
        el('div', { class: 'panel-head' }, el('h2', { id: 'comp-title' }, L('interface.companheiroScreen.fixo.companheiro'))),
        bodyEl,
        msgEl,
        el(
          'div',
          { class: 'panel-actions' },
          el(
            'button',
            { class: 'btn btn-primary', type: 'button', 'data-action': 'fechar-companheiro', onclick: () => actions.fechar() },
            L('interface.companheiroScreen.fixo.fechar'),
          ),
        ),
      ),
    );
    this.bodyEl = bodyEl;
    this.msgEl = msgEl;
  }

  override show(): void {
    this.msgEl.textContent = '';
    this.render();
    super.show();
  }

  private msg(t: string, ok: boolean): void {
    this.msgEl.textContent = t;
    this.msgEl.classList.toggle('ok', ok);
  }

  render(): void {
    const { s } = this.actions.get();
    const c = s.extras.companheiro;
    const hoje = dayOf(s.clock);
    this.bodyEl.replaceChildren(
      c ? this.atual(c) : el('p', { class: 'muted', 'data-sem-companheiro': '' }, tr('interface.companheiroScreen.render.ninguem_anda_voce_ajude')),
      el(
        'h3',
        { class: 'mini-title' },
        tr('interface.companheiroScreen.render.selvagens_voce_ajudou', { ajudadosLength: s.extras.ajudados.length, AJUDADOS_MAX }),
      ),
      s.extras.ajudados.length
        ? el(
            'div',
            { class: 'v4-grid' },
            ...s.extras.ajudados.map((a) =>
              el(
                'article',
                { class: 'v4-card', 'data-ajudado': String(a.uid) },
                el('strong', {}, a.nome),
                el(
                  'small',
                  {},
                  tr('interface.companheiroScreen.render.nivel_ajudado', {
                    nome: CREATURES[a.especie].name,
                    nivel: a.nivel,
                    valor:
                      hoje - a.dia <= 0
                        ? tr('interface.companheiroScreen.render.hoje')
                        : tr('interface.companheiroScreen.render.ha_dia_s', { n: hoje - a.dia }),
                  }),
                ),
                el(
                  'button',
                  {
                    class: 'btn',
                    type: 'button',
                    'data-action': 'convidar',
                    onclick: () => {
                      const out = this.actions.convidar(a.uid, !!c);
                      this.render();
                      this.msg(out.message, out.ok);
                    },
                  },
                  c ? tr('interface.companheiroScreen.render.trocar_por_este') : tr('interface.companheiroScreen.render.chamar_grupo'),
                ),
              ),
            ),
          )
        : el('p', { class: 'muted' }, tr('interface.companheiroScreen.render.ainda_ninguem')),
      el('small', { class: 'muted' }, tr('interface.companheiroScreen.render.ajudados_total', { ajudadosTotal: s.extras.ajudadosTotal })),
    );
  }

  private atual(c: Companheiro): HTMLElement {
    const input = el('input', {
      type: 'text',
      maxlength: '20',
      value: c.nome,
      'aria-label': tr('interface.companheiroScreen.atual.nome_companheiro'),
      'data-action': 'nome-companheiro',
    });
    return el(
      'article',
      { class: 'v4-card', 'data-companheiro': String(c.uid) },
      el('strong', {}, `${c.nome} `, el('small', {}, tr('interface.companheiroScreen.atual.nivel', { nome: CREATURES[c.especie].name, nivel: c.nivel }))),
      el('small', {}, tr('interface.companheiroScreen.atual.vitoria_s_juntos', { estado: ESTADO_LABEL[c.estado], n: c.vitorias })),
      el('small', {}, tr('interface.companheiroScreen.atual.vida', { n: Math.ceil(c.hp), maxHp: c.maxHp })),
      medidor(c.maxHp > 0 ? c.hp / c.maxHp : 0),
      el('small', {}, tr('interface.companheiroScreen.atual.ataque_defesa', { ataque: c.ataque, defesa: c.defesa })),
      el(
        'div',
        { class: 'v4-row' },
        input,
        el(
          'button',
          {
            class: 'btn',
            type: 'button',
            'data-action': 'renomear',
            onclick: () => {
              const ok = this.actions.renomear(input.value);
              this.render();
              this.msg(ok ? tr('interface.companheiroScreen.atual.nome_trocado') : tr('interface.companheiroScreen.atual.escreva_nome'), ok);
            },
          },
          tr('interface.companheiroScreen.atual.renomear'),
        ),
        el(
          'button',
          {
            class: 'btn btn-ghost',
            type: 'button',
            'data-action': 'dispensar',
            onclick: () => {
              this.actions.dispensar();
              this.render();
              this.msg(tr('interface.companheiroScreen.atual.voltou_casa_chamar_novo', { nome: c.nome }), true);
            },
          },
          tr('interface.companheiroScreen.atual.mandar_casa'),
        ),
      ),
    );
  }
}

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(ESTADO_LABEL);
