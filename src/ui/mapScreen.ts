import { NPCS } from '../data/npcs';
import { BOSS_ARENAS, TOTEMS, VILLAGES, type TotemId } from '../data/places';
import { FOG_CELL, FOG_N, isExplored, WORLD_HALF, type WorldLog } from '../systems/quests';
import { el, Screen } from './dom';

import { t as tr, L } from '../i18n';
export interface MapView {
  world: WorldLog;
  player: { x: number; z: number; facing: number };
  target: { x: number; z: number; label: string } | null;
}

export interface MapActions {
  get: () => MapView;
  /** Paints the terrain (biomes and water) into a square canvas, once. */
  paintTerrain: (ctx: CanvasRenderingContext2D, size: number) => void;
  travel: (totem: TotemId) => void;
  close: () => void;
}

const SIZE = 480;
const toPx = (v: number) => ((v + WORLD_HALF) / (WORLD_HALF * 2)) * 100;

/** World map (M): terrain under a fog of war, villages, totems (click to travel), the quest target and the player. */
export class MapScreen extends Screen {
  private readonly canvas: HTMLCanvasElement;
  private readonly terrain: HTMLCanvasElement;
  private readonly marksEl: HTMLElement;
  private readonly noteEl: HTMLElement;
  private painted = false;

  constructor(private readonly actions: MapActions) {
    const canvas = el('canvas', { class: 'map-canvas', width: SIZE, height: SIZE, role: 'img', 'aria-label': L('interface.mapScreen.fixo.mapa_mundo') });
    const marksEl = el('div', { class: 'map-marks' });
    const noteEl = el('p', { class: 'map-note', role: 'status', 'aria-live': 'polite' });
    super(
      'map-screen',
      el(
        'div',
        { class: 'panel panel-wide', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'map-title' },
        el('div', { class: 'panel-head' }, el('h2', { id: 'map-title' }, L('interface.mapScreen.fixo.mapa'))),
        el('div', { class: 'map-wrap' }, canvas, marksEl),
        el('p', { class: 'muted map-legend' }, L('interface.mapScreen.fixo.voce_missao_totem_aceso')),
        noteEl,
        el(
          'div',
          { class: 'panel-actions' },
          el(
            'button',
            { class: 'btn btn-primary', type: 'button', 'data-action': 'fechar-mapa', onclick: () => actions.close() },
            L('interface.mapScreen.fixo.fechar'),
          ),
        ),
      ),
    );
    this.canvas = canvas;
    this.marksEl = marksEl;
    this.noteEl = noteEl;
    this.terrain = document.createElement('canvas');
    this.terrain.width = SIZE;
    this.terrain.height = SIZE;
  }

  override show(): void {
    this.noteEl.textContent = '';
    this.render();
    super.show();
  }

  note(t: string): void {
    this.noteEl.textContent = t;
  }

  render(): void {
    if (!this.painted) {
      const tctx = this.terrain.getContext('2d');
      if (tctx) this.actions.paintTerrain(tctx, SIZE);
      this.painted = true;
    }
    const v = this.actions.get();
    const ctx = this.canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(this.terrain, 0, 0);
      const cell = (FOG_CELL / (WORLD_HALF * 2)) * SIZE;
      ctx.fillStyle = 'rgba(10, 14, 24, 0.92)';
      for (let i = 0; i < FOG_N * FOG_N; i++) {
        if (isExplored(v.world, i)) continue;
        const cx = i % FOG_N;
        const cz = Math.floor(i / FOG_N);
        ctx.fillRect(Math.floor(cx * cell), Math.floor(cz * cell), Math.ceil(cell) + 1, Math.ceil(cell) + 1);
      }
    }
    const explored = (x: number, z: number) => {
      const cx = Math.floor((x + WORLD_HALF) / FOG_CELL);
      const cz = Math.floor((z + WORLD_HALF) / FOG_CELL);
      return isExplored(v.world, cz * FOG_N + cx);
    };
    const mark = (x: number, z: number, icon: string, label: string, cls: string, attrs: Record<string, string> = {}, onclick?: () => void) =>
      el(
        onclick ? 'button' : 'span',
        {
          class: `map-mark ${cls}`,
          style: `left:${toPx(x)}%;top:${toPx(z)}%`,
          title: label,
          'aria-label': label,
          ...(onclick ? { type: 'button', onclick } : {}),
          ...attrs,
        },
        icon,
      );
    const marks: HTMLElement[] = [];
    for (const vg of Object.values(VILLAGES))
      if (v.world.villages.includes(vg.id) || explored(vg.x, vg.z)) marks.push(mark(vg.x, vg.z, '🏘️', vg.name, 'village', { 'data-village': vg.id }));
    if (explored(0, 0)) for (const n of Object.values(NPCS)) if (Math.hypot(n.x, n.z) < 25) marks.push(mark(n.x, n.z, '•', n.name, 'npc'));
    for (const [id, a] of Object.entries(BOSS_ARENAS)) if (explored(a.x, a.z)) marks.push(mark(a.x, a.z, '☠', a.name, 'boss', { 'data-boss': id }));
    for (const t of Object.values(TOTEMS)) {
      const lit = v.world.totems.includes(t.id);
      if (lit)
        marks.push(
          mark(
            t.x,
            t.z,
            '🔥',
            tr('interface.mapScreen.render.viajar', { nome: t.name }),
            tr('interface.mapScreen.render.totem_lit'),
            { 'data-totem': t.id },
            () => this.actions.travel(t.id),
          ),
        );
      else if (explored(t.x, t.z))
        marks.push(mark(t.x, t.z, '❔', tr('interface.mapScreen.render.chegue_perto_acender', { nome: t.name }), 'totem', { 'data-totem': t.id }));
    }
    if (v.target) marks.push(mark(v.target.x, v.target.z, '◆', tr('interface.mapScreen.render.missao', { targetLabel: v.target.label }), 'target'));
    const me = mark(v.player.x, v.player.z, '▲', tr('interface.mapScreen.render.voce'), 'player');
    me.style.transform = `translate(-50%, -50%) rotate(${Math.PI - v.player.facing}rad)`;
    marks.push(me);
    this.marksEl.replaceChildren(...marks);
  }
}
