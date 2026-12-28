import { el } from './dom';

export interface RadarAxis {
  label: string;
  /** 0..1 of the chart radius. */
  value: number;
  /** Short text under the label (a value or a word). */
  detail: string;
  /** Identity colour of the axis (a small dot next to the label; text stays in text colour). */
  color?: string;
}

export interface RadarOptions {
  title: string;
  /** Dashed reference ring (0..1), e.g. an evolution threshold. */
  reference?: { value: number; label: string };
  /** Second shape, dashed (e.g. "with this piece"), 0..1 per axis, with its legend words. */
  compare?: { values: number[]; label: string; base: string };
  size?: number;
}

const NS = 'http://www.w3.org/2000/svg';

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>): SVGElementTagNameMap[K] {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

/**
 * One-series radar chart: thin outline, light fill, ≥8 px markers, recessive rings.
 * Each point has a hover/long-press description; the labels carry the values, so colour is never the only cue.
 */
export function radarChart(axes: RadarAxis[], opts: RadarOptions): HTMLElement {
  const size = opts.size ?? 220;
  const pad = 46;
  const c = size / 2;
  const r = c - pad;
  const n = axes.length;
  const angle = (i: number) => -Math.PI / 2 + (i / n) * Math.PI * 2;
  const at = (i: number, v: number) => [c + Math.cos(angle(i)) * r * v, c + Math.sin(angle(i)) * r * v] as const;
  const poly = (v: (i: number) => number) =>
    axes
      .map((_, i) =>
        at(i, v(i))
          .map((x) => x.toFixed(1))
          .join(','),
      )
      .join(' ');

  const root = svg('svg', { viewBox: `0 0 ${size} ${size}`, class: 'radar-svg', role: 'img', 'aria-label': opts.title });
  for (const ring of [0.25, 0.5, 0.75, 1]) root.append(svg('polygon', { points: poly(() => ring), class: 'radar-ring' }));
  axes.forEach((_, i) => {
    const [x, y] = at(i, 1);
    root.append(svg('line', { x1: c, y1: c, x2: x, y2: y, class: 'radar-spoke' }));
  });
  if (opts.reference) {
    const ref = svg('polygon', { points: poly(() => opts.reference!.value), class: 'radar-ref' });
    ref.append(Object.assign(svg('title', {}), { textContent: opts.reference.label }));
    root.append(ref);
  }
  const clamp01 = (v: number) => Math.max(0.03, Math.min(1, v));
  root.append(svg('polygon', { points: poly((i) => clamp01(axes[i].value)), class: 'radar-shape' }));
  if (opts.compare) root.append(svg('polygon', { points: poly((i) => clamp01(opts.compare!.values[i] ?? 0)), class: 'radar-compare' }));
  axes.forEach((a, i) => {
    const [x, y] = at(i, clamp01(a.value));
    // Hit target bigger than the mark.
    const hit = svg('circle', { cx: x, cy: y, r: 12, class: 'radar-hit' });
    hit.append(Object.assign(svg('title', {}), { textContent: `${a.label}: ${a.detail}` }));
    root.append(svg('circle', { cx: x, cy: y, r: 4.5, class: 'radar-dot' }), hit);

    const [lx, ly] = at(i, 1.22);
    const anchor = Math.abs(lx - c) < 6 ? 'middle' : lx < c ? 'end' : 'start';
    const label = svg('text', { x: lx, y: ly - 2, 'text-anchor': anchor, class: 'radar-label' });
    label.textContent = a.label;
    const detail = svg('text', { x: lx, y: ly + 11, 'text-anchor': anchor, class: 'radar-detail' });
    detail.textContent = a.detail;
    root.append(label, detail);
    if (a.color) {
      const w = a.label.length * 6.9;
      const dx = anchor === 'middle' ? -w / 2 - 8 : anchor === 'end' ? -w - 8 : -8;
      root.append(svg('circle', { cx: lx + dx, cy: ly - 6, r: 3.5, fill: a.color, class: 'radar-key' }));
    }
  });
  const legend = opts.compare
    ? el(
        'div',
        { class: 'radar-legend' },
        el('span', { class: 'radar-legend-item' }, el('i', { class: 'radar-swatch solid', 'aria-hidden': 'true' }), opts.compare.base),
        el('span', { class: 'radar-legend-item' }, el('i', { class: 'radar-swatch dashed', 'aria-hidden': 'true' }), opts.compare.label),
      )
    : null;
  return el('figure', { class: 'radar' }, root as unknown as Node, el('figcaption', {}, opts.title), legend);
}
