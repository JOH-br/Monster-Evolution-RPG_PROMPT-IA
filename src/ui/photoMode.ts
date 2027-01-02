import type { CardInfo } from '../systems/card';
import type { FrameDef } from '../data/cosmetics';
import { canShare, isAndroidApp, saveNative, shareImage } from '../platform/native';
import { el, Screen } from './dom';

import { t as tr, L, ativarTextos } from '../i18n';
/** Photo filters (phase 15): CSS on the screen, the same filter on the saved PNG. */
export const PHOTO_FILTERS: Record<string, { label: string; css: string }> = {
  normal: { label: L('interface.photoMode.photoFilters.normal.label'), css: 'none' },
  quente: { label: L('interface.photoMode.photoFilters.quente.label'), css: L('interface.photoMode.photoFilters.quente.css') },
  frio: { label: L('interface.photoMode.photoFilters.frio.label'), css: L('interface.photoMode.photoFilters.frio.css') },
  pb: { label: L('interface.photoMode.photoFilters.pb.label'), css: L('interface.photoMode.photoFilters.pb.css') },
  sepia: { label: L('interface.photoMode.photoFilters.sepia.label'), css: L('interface.photoMode.photoFilters.sepia.css') },
  vivido: { label: L('interface.photoMode.photoFilters.vivido.label'), css: L('interface.photoMode.photoFilters.vivido.css') },
};

export interface PhotoActions {
  /** Saves the current view as a PNG with the filter. */
  photo: (filter: string) => void;
  /** Builds the monster card from the current view. */
  card: (filter: string) => void;
  pose: () => void;
  rotate: (dx: number, dy: number) => void;
  zoom: (delta: number) => void;
  close: () => void;
}

/** Photo mode: no HUD, the world frozen, drag to turn the camera, wheel to zoom. */
export class PhotoMode extends Screen {
  filter = 'normal';
  private drag: { id: number; x: number; y: number } | null = null;
  private readonly preview: HTMLElement;
  private readonly previewImg: HTMLImageElement;
  private readonly previewLink: HTMLAnchorElement;
  private readonly shareBtn: HTMLButtonElement;
  private readonly previewNote: HTMLElement;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly actions: PhotoActions,
  ) {
    super('photo-screen');
    const filters = el(
      'div',
      { class: 'photo-filters', role: 'group', 'aria-label': L('interface.photoMode.fixo.filtro') },
      ...Object.entries(PHOTO_FILTERS).map(([id, f]) =>
        el(
          'button',
          { class: 'btn btn-small', type: 'button', 'data-filter': id, 'aria-pressed': String(id === 'normal'), onclick: () => this.setFilter(id) },
          f.label,
        ),
      ),
    );
    this.previewImg = el('img', { class: 'photo-preview-img', alt: L('interface.photoMode.fixo.previa_imagem_salva') }) as HTMLImageElement;
    this.previewLink = el(
      'a',
      { class: 'btn btn-primary', 'data-action': 'baixar-imagem' },
      isAndroidApp() ? tr('interface.photoMode.fixo.salvar_galeria') : tr('interface.photoMode.fixo.baixar_png'),
    ) as HTMLAnchorElement;
    // In the Android app a link cannot download: the shell saves to the gallery instead.
    this.previewLink.addEventListener('click', (e) => {
      const res = saveNative(this.previewLink.href, this.previewLink.download);
      if (!res) return;
      e.preventDefault();
      this.note(res.message, res.ok);
    });
    this.shareBtn = el(
      'button',
      { class: 'btn hidden', type: 'button', 'data-action': 'compartilhar-imagem' },
      L('interface.photoMode.fixo.compartilhar'),
    ) as HTMLButtonElement;
    this.shareBtn.addEventListener('click', () => {
      void shareImage(this.previewLink.href, this.previewLink.download).then((err) => {
        if (err) this.note(err, false);
      });
    });
    this.previewNote = el('p', { class: 'photo-note hidden', role: 'status' });
    this.preview = el(
      'div',
      { class: 'photo-preview hidden' },
      this.previewImg,
      this.previewNote,
      el(
        'div',
        { class: 'photo-row' },
        this.previewLink,
        this.shareBtn,
        el(
          'button',
          { class: 'btn', type: 'button', 'data-action': 'fechar-previa', onclick: () => this.preview.classList.add('hidden') },
          L('interface.photoMode.fixo.fechar'),
        ),
      ),
    );
    this.root.append(
      el(
        'div',
        { class: 'photo-panel' },
        el('p', { class: 'photo-hint' }, L('interface.photoMode.fixo.arraste_girar_camera_role')),
        filters,
        el(
          'div',
          { class: 'photo-row' },
          el('button', { class: 'btn', type: 'button', 'data-action': 'pose', onclick: () => this.actions.pose() }, L('interface.photoMode.fixo.pose')),
          el(
            'button',
            { class: 'btn btn-primary', type: 'button', 'data-action': 'salvar-foto', onclick: () => this.actions.photo(this.filter) },
            L('interface.photoMode.fixo.salvar_foto'),
          ),
          el(
            'button',
            { class: 'btn btn-primary', type: 'button', 'data-action': 'cartao', onclick: () => this.actions.card(this.filter) },
            L('interface.photoMode.fixo.cartao_monstro'),
          ),
          el('button', { class: 'btn', type: 'button', 'data-action': 'sair-foto', onclick: () => this.actions.close() }, L('interface.photoMode.fixo.sair')),
        ),
      ),
      this.preview,
    );
    canvas.addEventListener('pointerdown', (e) => {
      if (this.root.classList.contains('hidden')) return;
      this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.drag || e.pointerId !== this.drag.id) return;
      this.actions.rotate((e.clientX - this.drag.x) * 0.006, (e.clientY - this.drag.y) * 0.004);
      this.drag.x = e.clientX;
      this.drag.y = e.clientY;
    });
    window.addEventListener('pointerup', () => (this.drag = null));
    canvas.addEventListener(
      'wheel',
      (e) => {
        if (this.root.classList.contains('hidden')) return;
        this.actions.zoom(Math.sign(e.deltaY));
      },
      { passive: true },
    );
  }

  setFilter(id: string): void {
    if (!PHOTO_FILTERS[id]) return;
    this.filter = id;
    this.canvas.style.filter = PHOTO_FILTERS[id].css === 'none' ? '' : PHOTO_FILTERS[id].css;
    for (const b of this.root.querySelectorAll<HTMLElement>('[data-filter]')) b.setAttribute('aria-pressed', String(b.dataset.filter === id));
  }

  /** Shows the saved picture with a download button (also where a download is not allowed). */
  showPreview(url: string, fileName: string): void {
    this.previewImg.src = url;
    this.previewLink.href = url;
    this.previewLink.download = fileName;
    this.shareBtn.classList.toggle('hidden', !canShare());
    this.previewNote.classList.add('hidden');
    this.preview.classList.remove('hidden');
  }

  private note(text: string, ok: boolean): void {
    this.previewNote.textContent = text;
    this.previewNote.classList.toggle('bad', !ok);
    this.previewNote.classList.remove('hidden');
  }

  show(): void {
    super.show();
    document.body.classList.add('photo-mode');
    this.preview.classList.add('hidden');
    this.setFilter(this.filter);
  }

  hide(): void {
    super.hide();
    document.body.classList.remove('photo-mode');
    this.canvas.style.filter = '';
    this.drag = null;
  }
}

const CARD_W = 720;
const CARD_H = 1000;

/** Draws the monster card: portrait from the game view, then the save's numbers. */
/** Phase 22: a photo frame (achievement reward) around a picture, ornaments on the border. */
export function drawFrame(g: CanvasRenderingContext2D, w: number, h: number, frame: FrameDef): void {
  const t = Math.round(Math.max(14, Math.min(w, h) * 0.035));
  g.save();
  g.fillStyle = frame.colors[0];
  g.fillRect(0, 0, w, t);
  g.fillRect(0, h - t, w, t);
  g.fillRect(0, 0, t, h);
  g.fillRect(w - t, 0, t, h);
  g.strokeStyle = frame.colors[1];
  g.lineWidth = Math.max(3, t * 0.25);
  g.strokeRect(t - g.lineWidth / 2, t - g.lineWidth / 2, w - 2 * t + g.lineWidth, h - 2 * t + g.lineWidth);
  if (frame.ornament !== 'nenhum') {
    const step = t * 3.2;
    const marks: Array<[number, number]> = [];
    for (let x = step / 2; x < w; x += step) marks.push([x, t / 2], [x, h - t / 2]);
    for (let y = step * 1.5; y < h - step; y += step) marks.push([t / 2, y], [w - t / 2, y]);
    marks.forEach(([x, y], i) => {
      g.fillStyle = frame.colors[i % 2];
      g.beginPath();
      const r = t * 0.36;
      if (frame.ornament === 'estrelas') {
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2 - Math.PI / 2;
          const rr = k % 2 ? r * 0.45 : r;
          g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
        }
      } else if (frame.ornament === 'folhas') {
        g.ellipse(x, y, r, r * 0.5, (i % 4) * 0.8, 0, Math.PI * 2);
      } else if (frame.ornament === 'cristais') {
        g.moveTo(x, y - r);
        g.lineTo(x + r * 0.55, y);
        g.lineTo(x, y + r);
        g.lineTo(x - r * 0.55, y);
      } else {
        g.moveTo(x, y - r);
        g.quadraticCurveTo(x + r * 0.8, y + r * 0.2, x, y + r * 0.7);
        g.quadraticCurveTo(x - r * 0.8, y + r * 0.2, x, y - r);
      }
      g.closePath();
      g.fill();
    });
  }
  g.restore();
}

export function drawCard(info: CardInfo, portrait: CanvasImageSource | null, filterCss: string, frame: FrameDef | null = null): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = CARD_W;
  c.height = CARD_H;
  const g = c.getContext('2d')!;
  const bg = g.createLinearGradient(0, 0, 0, CARD_H);
  bg.addColorStop(0, info.color);
  bg.addColorStop(1, '#141a2b');
  g.fillStyle = bg;
  g.fillRect(0, 0, CARD_W, CARD_H);
  g.fillStyle = '#0d1220';
  roundRect(g, 24, 24, CARD_W - 48, CARD_H - 48, 28);
  g.fill();
  // Portrait.
  const px = 48;
  const py = 120;
  const ps = CARD_W - 96;
  const ph = 470;
  g.save();
  roundRect(g, px, py, ps, ph, 18);
  g.clip();
  g.fillStyle = '#26314a';
  g.fillRect(px, py, ps, ph);
  if (portrait) {
    const w = (portrait as HTMLCanvasElement).width;
    const h = (portrait as HTMLCanvasElement).height;
    const scale = Math.max(ps / w, ph / h);
    if (filterCss !== 'none') g.filter = filterCss;
    g.drawImage(portrait, px + (ps - w * scale) / 2, py + (ph - h * scale) / 2, w * scale, h * scale);
    g.filter = 'none';
  }
  g.restore();
  g.strokeStyle = info.color;
  g.lineWidth = 4;
  roundRect(g, px, py, ps, ph, 18);
  g.stroke();
  // Header.
  g.fillStyle = '#ffffff';
  g.font = 'bold 44px system-ui, sans-serif';
  g.fillText(info.name, 48, 84, 470);
  if (info.honor) {
    g.fillStyle = '#ffd36b';
    g.font = 'italic 20px system-ui, sans-serif';
    g.fillText(`« ${info.honor} »`, 50, 109, 470);
  }
  g.textAlign = 'right';
  g.fillStyle = '#ffd36b';
  g.font = 'bold 36px system-ui, sans-serif';
  g.fillText(tr('interface.photoMode.drawCard.nv', { level: info.level }), CARD_W - 48, 84);
  g.textAlign = 'left';
  // Identity line.
  g.fillStyle = '#cfd8ea';
  g.font = '24px system-ui, sans-serif';
  g.fillText(`${info.title} · ${info.lineage} · ${info.base} · ${info.elementName}`, 48, 630, CARD_W - 96);
  // Stats.
  let y = 680;
  g.font = '22px system-ui, sans-serif';
  for (const s of info.stats) {
    g.fillStyle = '#cfd8ea';
    g.fillText(s.label, 48, y + 18);
    g.fillStyle = '#26314a';
    roundRect(g, 200, y, 380, 22, 11);
    g.fill();
    g.fillStyle = info.color;
    roundRect(g, 200, y, Math.max(22, 380 * s.share), 22, 11);
    g.fill();
    g.fillStyle = '#ffffff';
    g.textAlign = 'right';
    g.fillText(String(s.value), CARD_W - 48, y + 18);
    g.textAlign = 'left';
    y += 40;
  }
  // Affinities.
  y += 10;
  let x = 48;
  g.font = 'bold 20px system-ui, sans-serif';
  for (const a of info.affinity) {
    const label = `${a.name} ${a.value}`;
    const w = g.measureText(label).width + 28;
    g.fillStyle = a.color;
    roundRect(g, x, y, w, 34, 17);
    g.fill();
    g.fillStyle = '#0d1220';
    g.fillText(label, x + 14, y + 24);
    x += w + 10;
  }
  // Record.
  const record = [
    `${info.merges} mesclagens`,
    tr('interface.photoMode.drawCard.vitorias', { kills: info.kills }),
    `${info.bosses} chefes`,
    `${info.achievements} conquistas`,
  ];
  if (info.cycle > 0) record.push(tr('interface.photoMode.drawCard.ng', { cycle: info.cycle }));
  if (info.rift > 0) record.push(tr('interface.photoMode.drawCard.fenda', { rift: info.rift }));
  g.fillStyle = '#9fb0cf';
  g.font = '20px system-ui, sans-serif';
  g.fillText(record.join(' · '), 48, CARD_H - 70, CARD_W - 96);
  g.fillStyle = '#5d6b88';
  g.font = '16px system-ui, sans-serif';
  g.fillText(tr('interface.photoMode.drawCard.monster_evolution'), 48, CARD_H - 42);
  if (frame) drawFrame(g, CARD_W, CARD_H, frame);
  return c;
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(PHOTO_FILTERS, CARD_W, CARD_H);
