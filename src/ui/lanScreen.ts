/**
 * Tela da rede local. Como a conexão é trocada: o convite e a resposta são códigos compactos (net/signal.ts),
 * mostrados como texto e como QR. A descoberta automática (procurar salas sem digitar nada) não existe no
 * navegador: não há mDNS nem broadcast UDP na web. Só o Electron (processo principal) e um plugin nativo do
 * Android podem fazer isso; o plano está em docs/conexao.md (fase 33b, opcional, depois da 33a).
 */
import { encodeQr } from '../net/qr';
import { unpackSignal } from '../net/signal';
import { el, Screen } from './dom';
import { QrScanner } from './qrScanner';

import { t, L } from '../i18n';
export interface LanHostActions {
  /** Starts an invitation: the code to send and the link a phone camera can open. */
  invite: () => Promise<{ code: string; link: string }>;
  /** Reads the partner's answer; returns an error message, or null when the link is being made. */
  connect: (answer: string) => Promise<string | null>;
  close: () => void;
}

export interface LanJoinActions {
  /** Save slots with a monster (the one that goes to the other game). */
  slots: () => Array<{ slot: 1 | 2 | 3; label: string }>;
  /** Reads the room code and returns the answer code, or an error message. */
  answer: (slot: 1 | 2 | 3, code: string) => Promise<{ code: string } | string>;
  cancel: () => void;
}

/** Draws a QR code on a canvas (dark modules on white, with the quiet border readers need). */
export function drawQr(canvas: HTMLCanvasElement, text: string): boolean {
  const qr = encodeQr(text, 'M');
  const ctx = canvas.getContext('2d');
  if (!qr || !ctx) return false;
  const quiet = 4;
  const scale = Math.max(2, Math.floor(232 / (qr.size + quiet * 2)));
  const px = (qr.size + quiet * 2) * scale;
  canvas.width = px;
  canvas.height = px;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, px, px);
  ctx.fillStyle = '#000000';
  for (let r = 0; r < qr.size; r++)
    for (let c = 0; c < qr.size; c++) if (qr.modules[r][c]) ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
  canvas.dataset.version = String(qr.version);
  return true;
}

/** Copies a code; plain http on a LAN has no clipboard API, so it falls back to selecting the text. */
async function copy(area: HTMLTextAreaElement): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(area.value);
    return true;
  } catch {
    area.focus();
    area.select();
    try {
      return document.execCommand('copy');
    } catch {
      return false;
    }
  }
}

function codeBox(kind: string, label: string): { box: HTMLElement; area: HTMLTextAreaElement; qr: HTMLCanvasElement; copyBtn: HTMLButtonElement } {
  const area = el('textarea', {
    class: 'lan-code',
    'data-code': kind,
    readonly: 'readonly',
    rows: '3',
    'aria-label': label,
    spellcheck: 'false',
  }) as HTMLTextAreaElement;
  const qr = el('canvas', { class: 'lan-qr', 'aria-label': t('interface.lanScreen.codeBox.qr', { label }), role: 'img' }) as HTMLCanvasElement;
  const copyBtn = el('button', { class: 'btn', type: 'button', 'data-action': `copiar-${kind}` }, t('interface.lanScreen.codeBox.copiar')) as HTMLButtonElement;
  const box = el('div', { class: 'lan-box hidden' }, el('div', { class: 'lan-code-col' }, el('label', {}, label), area, copyBtn), qr);
  return { box, area, qr, copyBtn };
}

/**
 * Pause › Co-op local › Rede: invite a player on another device (host), or, from the title,
 * join someone's room. The codes carry only network details, never names.
 */
export class LanScreen extends Screen {
  private readonly body: HTMLElement;
  private readonly status: HTMLElement;
  private readonly title: HTMLElement;
  /** Reads the QR codes of the invite and of the answer with the camera (or a photo). */
  private readonly scanner: QrScanner;
  private onCloseBtn: () => void = () => undefined;
  private busy = false;

  constructor() {
    const title = el('h2', { id: 'lan-title' }, L('interface.lanScreen.fixo.rede_local'));
    const body = el('div', { class: 'lan-body' });
    const status = el('p', { class: 'lan-status', role: 'status', 'aria-live': 'polite' });
    const closeBtn = el('button', { class: 'btn btn-ghost', type: 'button', 'data-action': 'fechar-rede' }, L('interface.lanScreen.fixo.fechar'));
    super(
      'lan-screen',
      el(
        'div',
        { class: 'panel panel-wide', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'lan-title' },
        el('div', { class: 'panel-head' }, title, el('span', { class: 'lan-badge' }, L('interface.lanScreen.fixo.experimental'))),
        body,
        status,
        el('div', { class: 'panel-actions' }, closeBtn),
      ),
    );
    this.body = body;
    this.status = status;
    this.title = title;
    this.scanner = new QrScanner();
    this.root.append(this.scanner.root);
    closeBtn.addEventListener('click', () => this.onCloseBtn());
  }

  setStatus(text: string): void {
    this.status.textContent = text;
  }

  /** Closing this screen also turns the camera off. */
  override hide(): void {
    this.scanner.close();
    super.hide();
  }

  /** Host: invite one more player. */
  openHost(a: LanHostActions): void {
    this.title.textContent = t('interface.lanScreen.openHost.convidar_pela_rede_local');
    this.onCloseBtn = a.close;
    this.busy = false;
    const invite = codeBox('convite', t('interface.lanScreen.openHost.codigo_convite'));
    const answer = el('textarea', {
      class: 'lan-input',
      'data-field': 'resposta',
      rows: '3',
      placeholder: t('interface.lanScreen.openHost.cole_aqui_resposta_parceiro'),
      spellcheck: 'false',
    }) as HTMLTextAreaElement;
    const connectBtn = el(
      'button',
      { class: 'btn btn-primary', type: 'button', 'data-action': 'conectar', disabled: true },
      t('interface.lanScreen.openHost.conectar'),
    ) as HTMLButtonElement;
    const scanAnswer = el(
      'button',
      { class: 'btn', type: 'button', 'data-action': 'ler-qr-resposta' },
      t('interface.lanScreen.openHost.ler_qr_resposta'),
    ) as HTMLButtonElement;
    scanAnswer.addEventListener('click', () =>
      this.scanner.open({
        title: t('interface.lanScreen.openHost.ler_resposta_parceiro'),
        accept: (text) => unpackSignal(text)?.kind === 'resposta',
        onFound: (text) => {
          answer.value = text;
          connectBtn.disabled = answer.value.trim().length < 20;
          this.setStatus(t('interface.lanScreen.openHost.resposta_lida_toque_conectar'));
        },
      }),
    );
    const step2 = el(
      'div',
      { class: 'lan-step hidden' },
      el('h3', {}, t('interface.lanScreen.openHost.2_resposta')),
      answer,
      el('div', { class: 'lan-row' }, scanAnswer, connectBtn),
    );
    const startBtn = el(
      'button',
      { class: 'btn btn-primary', type: 'button', 'data-action': 'gerar-convite' },
      t('interface.lanScreen.openHost.gerar_convite'),
    ) as HTMLButtonElement;
    invite.copyBtn.addEventListener(
      'click',
      () =>
        void copy(invite.area).then((ok) =>
          this.setStatus(ok ? t('interface.lanScreen.openHost.codigo_copiado') : t('interface.lanScreen.openHost.selecione_codigo_copie')),
        ),
    );
    startBtn.addEventListener('click', () => {
      if (this.busy) return;
      this.busy = true;
      startBtn.disabled = true;
      this.setStatus(t('interface.lanScreen.openHost.preparando_convite'));
      a.invite()
        .then(({ code, link }) => {
          invite.area.value = code;
          drawQr(invite.qr, link);
          invite.box.classList.remove('hidden');
          step2.classList.remove('hidden');
          this.setStatus(t('interface.lanScreen.openHost.mande_codigo_ou_mostre'));
        })
        .catch(() => {
          startBtn.disabled = false;
          this.setStatus(t('interface.lanScreen.openHost.nao_deu_criar_convite'));
        })
        .finally(() => {
          this.busy = false;
        });
    });
    answer.addEventListener('input', () => {
      connectBtn.disabled = answer.value.trim().length < 20;
    });
    connectBtn.addEventListener('click', () => {
      if (this.busy) return;
      this.busy = true;
      connectBtn.disabled = true;
      this.setStatus(t('interface.lanScreen.openHost.conectando'));
      a.connect(answer.value)
        .then((err) => {
          if (err) {
            connectBtn.disabled = false;
            this.setStatus(err);
          } else this.setStatus(t('interface.lanScreen.openHost.conectando_parceiro_aparece_mundo'));
        })
        .finally(() => {
          this.busy = false;
        });
    });
    this.body.replaceChildren(
      el('p', { class: 'muted' }, t('interface.lanScreen.openHost.outro_computador_ou_celular')),
      el('div', { class: 'lan-step' }, el('h3', {}, t('interface.lanScreen.openHost.1_convite')), startBtn, invite.box),
      step2,
    );
    this.setStatus('');
    this.show();
  }

  /** Remote player (from the title): pick the monster, read the room code, send the answer back. */
  openJoin(a: LanJoinActions, prefill = ''): void {
    this.title.textContent = t('interface.lanScreen.openJoin.entrar_numa_sala');
    this.onCloseBtn = a.cancel;
    this.busy = false;
    const slots = a.slots();
    let slot: 1 | 2 | 3 | null = slots[0]?.slot ?? null;
    const slotRow = el('div', { class: 'coop-row' });
    const paintSlots = () =>
      slotRow.replaceChildren(
        ...slots.map((s) =>
          el(
            'button',
            {
              class: `btn coop-pick${slot === s.slot ? t('interface.lanScreen.paintSlots.selected') : ''}`,
              type: 'button',
              'data-slot': String(s.slot),
              'aria-pressed': slot === s.slot ? 'true' : 'false',
              onclick: () => {
                slot = s.slot;
                paintSlots();
              },
            },
            t('interface.lanScreen.paintSlots.slot', { slot: s.slot, sLabel: s.label }),
          ),
        ),
      );
    paintSlots();
    const room = el('textarea', {
      class: 'lan-input',
      'data-field': 'sala',
      rows: '3',
      placeholder: t('interface.lanScreen.openJoin.cole_aqui_codigo_sala'),
      spellcheck: 'false',
    }) as HTMLTextAreaElement;
    room.value = prefill;
    const answerBtn = el(
      'button',
      { class: 'btn btn-primary', type: 'button', 'data-action': 'gerar-resposta' },
      t('interface.lanScreen.openJoin.gerar_resposta'),
    ) as HTMLButtonElement;
    const scanInvite = el(
      'button',
      { class: 'btn', type: 'button', 'data-action': 'ler-qr-convite' },
      t('interface.lanScreen.openJoin.ler_qr_convite'),
    ) as HTMLButtonElement;
    scanInvite.addEventListener('click', () =>
      this.scanner.open({
        title: t('interface.lanScreen.openJoin.ler_convite_sala'),
        accept: (text) => unpackSignal(text)?.kind === 'oferta',
        onFound: (text) => {
          room.value = text;
          this.setStatus(t('interface.lanScreen.openJoin.convite_lido_escolha_monstro'));
        },
      }),
    );
    const reply = codeBox('resposta', t('interface.lanScreen.openJoin.codigo_resposta'));
    reply.copyBtn.addEventListener(
      'click',
      () =>
        void copy(reply.area).then((ok) =>
          this.setStatus(ok ? t('interface.lanScreen.openJoin.resposta_copiada') : t('interface.lanScreen.openJoin.selecione_resposta_copie')),
        ),
    );
    answerBtn.addEventListener('click', () => {
      if (this.busy || slot === null) return;
      this.busy = true;
      answerBtn.disabled = true;
      this.setStatus(t('interface.lanScreen.openJoin.lendo_convite'));
      a.answer(slot, room.value)
        .then((r) => {
          if (typeof r === 'string') {
            answerBtn.disabled = false;
            this.setStatus(r);
            return;
          }
          reply.area.value = r.code;
          drawQr(reply.qr, r.code);
          reply.box.classList.remove('hidden');
          this.setStatus(t('interface.lanScreen.openJoin.mande_esta_resposta_quem'));
        })
        .finally(() => {
          this.busy = false;
        });
    });
    this.body.replaceChildren(
      slots.length
        ? el(
            'div',
            {},
            el('p', { class: 'muted' }, t('interface.lanScreen.openJoin.seu_monstro_vai_jogo')),
            el('h3', {}, t('interface.lanScreen.openJoin.monstro')),
            slotRow,
            el('h3', {}, t('interface.lanScreen.openJoin.convite')),
            room,
            el('div', { class: 'lan-row' }, scanInvite, answerBtn),
            reply.box,
          )
        : el('p', {}, t('interface.lanScreen.openJoin.crie_monstro_primeiro_novo')),
    );
    this.setStatus('');
    this.show();
  }
}
