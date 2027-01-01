import '../styles/conteudo.css';
import { CREATURES } from '../data/bosses';
import { AJUDADOS_MAX, type Companheiro } from '../systems/extrasState';
import type { Session } from '../systems/session';
import { dayOf } from '../systems/training';
import { el, Screen } from './dom';
import { medidor } from './v4comum';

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

const ESTADO_LABEL: Record<Companheiro['estado'], string> = { segue: 'Seguindo você', luta: 'Lutando', desmaiado: 'Desmaiado (volta logo)' };

export class CompanheiroScreen extends Screen {
  private readonly bodyEl: HTMLElement;
  private readonly msgEl: HTMLElement;

  constructor(private readonly actions: CompanheiroActions) {
    const bodyEl = el('div', { class: 'v4-body' });
    const msgEl = el('p', { class: 'v4-msg', role: 'status' });
    super(
      'v4-screen companheiro-screen',
      el(
        'div',
        { class: 'panel panel-wide', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'comp-title' },
        el('div', { class: 'panel-head' }, el('h2', { id: 'comp-title' }, 'Companheiro')),
        bodyEl,
        msgEl,
        el(
          'div',
          { class: 'panel-actions' },
          el('button', { class: 'btn btn-primary', type: 'button', 'data-action': 'fechar-companheiro', onclick: () => actions.fechar() }, 'Fechar'),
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
      c
        ? this.atual(c)
        : el('p', { class: 'muted', 'data-sem-companheiro': '' }, 'Ninguém anda com você. Ajude um selvagem ferido, faminto ou com sede e ele pode vir junto.'),
      el('h3', { class: 'mini-title' }, `Selvagens que você ajudou (${s.extras.ajudados.length}/${AJUDADOS_MAX})`),
      s.extras.ajudados.length
        ? el(
            'div',
            { class: 'v4-grid' },
            ...s.extras.ajudados.map((a) =>
              el(
                'article',
                { class: 'v4-card', 'data-ajudado': String(a.uid) },
                el('strong', {}, a.nome),
                el('small', {}, `${CREATURES[a.especie].name} · nível ${a.nivel} · ajudado ${hoje - a.dia <= 0 ? 'hoje' : `há ${hoje - a.dia} dia(s)`}`),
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
                  c ? 'Trocar por este' : 'Chamar para o grupo',
                ),
              ),
            ),
          )
        : el('p', { class: 'muted' }, 'Ainda ninguém.'),
      el('small', { class: 'muted' }, `Ajudados no total: ${s.extras.ajudadosTotal}`),
    );
  }

  private atual(c: Companheiro): HTMLElement {
    const input = el('input', { type: 'text', maxlength: '20', value: c.nome, 'aria-label': 'Nome do companheiro', 'data-action': 'nome-companheiro' });
    return el(
      'article',
      { class: 'v4-card', 'data-companheiro': String(c.uid) },
      el('strong', {}, `${c.nome} `, el('small', {}, `${CREATURES[c.especie].name} · nível ${c.nivel}`)),
      el('small', {}, `${ESTADO_LABEL[c.estado]} · ${c.vitorias} vitória(s) juntos`),
      el('small', {}, `Vida ${Math.ceil(c.hp)}/${c.maxHp}`),
      medidor(c.maxHp > 0 ? c.hp / c.maxHp : 0),
      el('small', {}, `Ataque ${c.ataque} · Defesa ${c.defesa}`),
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
              this.msg(ok ? 'Nome trocado.' : 'Escreva um nome.', ok);
            },
          },
          'Renomear',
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
              this.msg(`${c.nome} voltou para casa. Dá para chamar de novo quando quiser.`, true);
            },
          },
          'Mandar para casa',
        ),
      ),
    );
  }
}
