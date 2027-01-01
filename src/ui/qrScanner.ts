import { decodeQrRgba, type RgbaImage } from '../net/qrScan';
import { el, Screen } from './dom';

export interface QrScanRequest {
  title: string;
  /** Only the texts that are really for this screen end the reading; other QR codes are skipped. */
  accept: (text: string) => boolean;
  onFound: (text: string) => void;
}

/** Camera frames are read at this size (the decoder is the slow part). */
const FRAME_SIDE = 720;
/** A photo gets a bit more room, so a QR taken from a distance still has detail. */
const PHOTO_SIDE = 1280;
const FRAME_INTERVAL_MS = 150;

/** Pixels of an image or video frame, scaled so the longest side is at most `max`. */
function rgbaOf(source: CanvasImageSource, w: number, h: number, max: number): RgbaImage | null {
  const k = Math.min(1, max / Math.max(w, h));
  const width = Math.max(1, Math.round(w * k));
  const height = Math.max(1, Math.round(h * k));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(source, 0, 0, width, height);
  return { data: ctx.getImageData(0, 0, width, height).data, width, height };
}

function cameraError(e: unknown): string {
  const name = e instanceof DOMException ? e.name : '';
  if (name === 'NotAllowedError') return 'Permissão da câmera negada. Libere a câmera para este site ou escolha uma foto do QR.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'Nenhuma câmera encontrada. Escolha uma foto do QR.';
  return 'Não deu para abrir a câmera. Escolha uma foto do QR.';
}

/**
 * Reads a join QR inside the app: the camera when the browser allows it (HTTPS, localhost or the
 * Android app), and a photo or screenshot otherwise. The camera is only on while this layer is open.
 * The decoding itself is in net/qrScan.ts (pure).
 */
export class QrScanner extends Screen {
  private readonly title: HTMLElement;
  private readonly video: HTMLVideoElement;
  private readonly note: HTMLElement;
  private readonly photo: HTMLInputElement;
  private request: QrScanRequest | null = null;
  private stream: MediaStream | null = null;
  private timer = 0;
  /** Bumped on every open, so a camera that answers late is not left running. */
  private session = 0;
  private lastMiss = '';

  constructor() {
    const title = el('h2', { id: 'qr-scan-title' }, 'Ler QR');
    const video = el('video', { class: 'qr-video', 'aria-label': 'Imagem da câmera' }) as HTMLVideoElement;
    video.muted = true;
    video.setAttribute('playsinline', '');
    const note = el('p', { class: 'qr-note', role: 'status', 'aria-live': 'polite' });
    const photo = el('input', { type: 'file', accept: 'image/*', class: 'hidden', 'data-field': 'foto-qr', 'aria-label': 'Foto com o QR' }) as HTMLInputElement;
    const photoBtn = el('button', { class: 'btn', type: 'button', 'data-action': 'escolher-foto-qr' }, 'Escolher foto do QR');
    const cancelBtn = el('button', { class: 'btn btn-ghost', type: 'button', 'data-action': 'cancelar-qr' }, 'Cancelar');
    super(
      'qr-scan',
      el(
        'div',
        { class: 'panel qr-panel', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'qr-scan-title' },
        title,
        video,
        note,
        photo,
        el('div', { class: 'panel-actions' }, photoBtn, cancelBtn),
      ),
    );
    this.title = title;
    this.video = video;
    this.note = note;
    this.photo = photo;
    photoBtn.addEventListener('click', () => this.photo.click());
    cancelBtn.addEventListener('click', () => this.close());
    photo.addEventListener('change', () => {
      const file = this.photo.files?.[0];
      this.photo.value = '';
      if (file) void this.fromPhoto(file);
    });
  }

  open(req: QrScanRequest): void {
    this.close();
    this.request = req;
    this.session++;
    this.lastMiss = '';
    this.title.textContent = req.title;
    this.show();
    void this.startCamera(this.session);
  }

  /** Stops the camera and hides the layer. Safe to call when nothing is open. */
  close(): void {
    this.request = null;
    this.stopCamera();
    this.hide();
  }

  private setNote(text: string): void {
    this.note.textContent = text;
  }

  private async startCamera(session: number): Promise<void> {
    const media = navigator.mediaDevices;
    // Browsers open the camera only in a secure context: HTTPS, localhost, or the app itself.
    if (!window.isSecureContext || !media?.getUserMedia) {
      this.setNote('A câmera não abre neste endereço (o navegador só libera a câmera em HTTPS ou no próprio aparelho). Escolha uma foto do QR.');
      return;
    }
    this.setNote('Abrindo a câmera…');
    try {
      const stream = await media.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      if (session !== this.session || !this.request) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      this.stream = stream;
      this.video.srcObject = stream;
      await this.video.play().catch(() => undefined);
      this.setNote('Aponte a câmera para o QR da sala.');
      this.schedule();
    } catch (e) {
      if (session === this.session) this.setNote(cameraError(e));
    }
  }

  private schedule(): void {
    this.timer = window.setTimeout(() => this.tick(), FRAME_INTERVAL_MS);
  }

  private tick(): void {
    if (!this.stream || !this.request) return;
    const v = this.video;
    if (v.readyState >= 2 && v.videoWidth > 0) {
      const img = rgbaOf(v, v.videoWidth, v.videoHeight, FRAME_SIDE);
      const text = img ? decodeQrRgba(img) : null;
      if (text) this.found(text);
    }
    if (this.stream && this.request) this.schedule();
  }

  /** Returns true when the text was accepted (and the request is finished). */
  private found(text: string): boolean {
    const req = this.request;
    if (!req) return false;
    if (!req.accept(text)) {
      if (this.lastMiss !== text) this.setNote('Esse QR não é o desta tela. Continue procurando ou escolha outro.');
      this.lastMiss = text;
      return false;
    }
    this.close();
    req.onFound(text);
    return true;
  }

  private async fromPhoto(file: File): Promise<void> {
    if (!this.request) return;
    this.stopCamera();
    this.setNote('Lendo a foto…');
    try {
      const bmp = await createImageBitmap(file);
      const img = rgbaOf(bmp, bmp.width, bmp.height, PHOTO_SIDE);
      bmp.close();
      const text = img ? decodeQrRgba(img) : null;
      if (!text) this.setNote('Não achei um QR nesta foto. Tente de mais perto, sem reflexo e com o código inteiro.');
      else if (!this.found(text)) this.setNote('A foto tem um QR, mas não é o desta tela. Escolha outra foto.');
    } catch {
      this.setNote('Não consegui abrir esta imagem. Escolha outra foto.');
    }
  }

  private stopCamera(): void {
    window.clearTimeout(this.timer);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
  }
}
