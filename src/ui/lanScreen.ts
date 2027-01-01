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
  const qr = el('canvas', { class: 'lan-qr', 'aria-label': `QR: ${label}`, role: 'img' }) as HTMLCanvasElement;
  const copyBtn = el('button', { class: 'btn', type: 'button', 'data-action': `copiar-${kind}` }, 'Copiar') as HTMLButtonElement;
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
    const title = el('h2', { id: 'lan-title' }, 'Rede local');
    const body = el('div', { class: 'lan-body' });
    const status = el('p', { class: 'lan-status', role: 'status', 'aria-live': 'polite' });
    const closeBtn = el('button', { class: 'btn btn-ghost', type: 'button', 'data-action': 'fechar-rede' }, 'Fechar');
    super(
      'lan-screen',
      el(
        'div',
        { class: 'panel panel-wide', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'lan-title' },
        el('div', { class: 'panel-head' }, title, el('span', { class: 'lan-badge' }, 'experimental')),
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
    this.title.textContent = 'Convidar pela rede local';
    this.onCloseBtn = a.close;
    this.busy = false;
    const invite = codeBox('convite', 'Código do convite');
    const answer = el('textarea', {
      class: 'lan-input',
      'data-field': 'resposta',
      rows: '3',
      placeholder: 'Cole aqui a resposta do parceiro',
      spellcheck: 'false',
    }) as HTMLTextAreaElement;
    const connectBtn = el('button', { class: 'btn btn-primary', type: 'button', 'data-action': 'conectar', disabled: true }, 'Conectar') as HTMLButtonElement;
    const scanAnswer = el('button', { class: 'btn', type: 'button', 'data-action': 'ler-qr-resposta' }, 'Ler QR da resposta') as HTMLButtonElement;
    scanAnswer.addEventListener('click', () =>
      this.scanner.open({
        title: 'Ler a resposta do parceiro',
        accept: (text) => unpackSignal(text)?.kind === 'resposta',
        onFound: (text) => {
          answer.value = text;
          connectBtn.disabled = answer.value.trim().length < 20;
          this.setStatus('Resposta lida. Toque em Conectar.');
        },
      }),
    );
    const step2 = el('div', { class: 'lan-step hidden' }, el('h3', {}, '2. A resposta'), answer, el('div', { class: 'lan-row' }, scanAnswer, connectBtn));
    const startBtn = el('button', { class: 'btn btn-primary', type: 'button', 'data-action': 'gerar-convite' }, 'Gerar convite') as HTMLButtonElement;
    invite.copyBtn.addEventListener('click', () => void copy(invite.area).then((ok) => this.setStatus(ok ? 'Código copiado.' : 'Selecione o código e copie.')));
    startBtn.addEventListener('click', () => {
      if (this.busy) return;
      this.busy = true;
      startBtn.disabled = true;
      this.setStatus('Preparando o convite…');
      a.invite()
        .then(({ code, link }) => {
          invite.area.value = code;
          drawQr(invite.qr, link);
          invite.box.classList.remove('hidden');
          step2.classList.remove('hidden');
          this.setStatus('Mande o código (ou mostre o QR) para quem vai entrar. Depois cole a resposta abaixo.');
        })
        .catch(() => {
          startBtn.disabled = false;
          this.setStatus('Não deu para criar o convite neste navegador.');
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
      this.setStatus('Conectando…');
      a.connect(answer.value)
        .then((err) => {
          if (err) {
            connectBtn.disabled = false;
            this.setStatus(err);
          } else this.setStatus('Conectando… o parceiro aparece no mundo em instantes.');
        })
        .finally(() => {
          this.busy = false;
        });
    });
    this.body.replaceChildren(
      el(
        'p',
        { class: 'muted' },
        'Outro computador ou celular na mesma rede (Wi-Fi ou cabo) joga junto, cada um na sua tela. Sem servidor: o convite é um código que vocês trocam.',
      ),
      el('div', { class: 'lan-step' }, el('h3', {}, '1. O convite'), startBtn, invite.box),
      step2,
    );
    this.setStatus('');
    this.show();
  }

  /** Remote player (from the title): pick the monster, read the room code, send the answer back. */
  openJoin(a: LanJoinActions, prefill = ''): void {
    this.title.textContent = 'Entrar numa sala';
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
              class: `btn coop-pick${slot === s.slot ? ' selected' : ''}`,
              type: 'button',
              'data-slot': String(s.slot),
              'aria-pressed': slot === s.slot ? 'true' : 'false',
              onclick: () => {
                slot = s.slot;
                paintSlots();
              },
            },
            `Slot ${s.slot}: ${s.label}`,
          ),
        ),
      );
    paintSlots();
    const room = el('textarea', {
      class: 'lan-input',
      'data-field': 'sala',
      rows: '3',
      placeholder: 'Cole aqui o código da sala (ou abra o link do convite)',
      spellcheck: 'false',
    }) as HTMLTextAreaElement;
    room.value = prefill;
    const answerBtn = el('button', { class: 'btn btn-primary', type: 'button', 'data-action': 'gerar-resposta' }, 'Gerar resposta') as HTMLButtonElement;
    const scanInvite = el('button', { class: 'btn', type: 'button', 'data-action': 'ler-qr-convite' }, 'Ler QR do convite') as HTMLButtonElement;
    scanInvite.addEventListener('click', () =>
      this.scanner.open({
        title: 'Ler o convite da sala',
        accept: (text) => unpackSignal(text)?.kind === 'oferta',
        onFound: (text) => {
          room.value = text;
          this.setStatus('Convite lido. Escolha o monstro e toque em Gerar resposta.');
        },
      }),
    );
    const reply = codeBox('resposta', 'Código de resposta');
    reply.copyBtn.addEventListener(
      'click',
      () => void copy(reply.area).then((ok) => this.setStatus(ok ? 'Resposta copiada.' : 'Selecione a resposta e copie.')),
    );
    answerBtn.addEventListener('click', () => {
      if (this.busy || slot === null) return;
      this.busy = true;
      answerBtn.disabled = true;
      this.setStatus('Lendo o convite…');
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
          this.setStatus('Mande esta resposta para quem hospeda. Esperando a conexão…');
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
            el(
              'p',
              { class: 'muted' },
              'Seu monstro vai para o jogo de quem hospeda: o mundo, as missões e a hora são de lá, e o seu save é atualizado aqui enquanto joga.',
            ),
            el('h3', {}, 'Monstro'),
            slotRow,
            el('h3', {}, 'Convite'),
            room,
            el('div', { class: 'lan-row' }, scanInvite, answerBtn),
            reply.box,
          )
        : el('p', {}, 'Crie um monstro primeiro (Novo Jogo): é ele que entra na sala.'),
    );
    this.setStatus('');
    this.show();
  }
}
