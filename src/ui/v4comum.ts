import { BUFF_EFFECT, BUFF_LABEL, ITEMS, type ItemId } from '../data/items';
import { el } from './dom';

/** Pedaços repetidos das telas das fases 36 a 38. */

/** Uma fileira de abas no estilo das telas da v3 (.forge-tabs .tab). */
export function abas<T extends string>(rotulos: Record<T, string>, atual: T, escolher: (t: T) => void): HTMLElement[] {
  return (Object.keys(rotulos) as T[]).map((t) =>
    el(
      'button',
      {
        class: `tab ${t === atual ? 'active' : ''}`,
        type: 'button',
        role: 'tab',
        'aria-selected': String(t === atual),
        'data-tab': t,
        onclick: () => escolher(t),
      },
      rotulos[t],
    ),
  );
}

/** ♥♥♥♡♡ com os apagados marcados. */
export function coracoesEl(n: number, max: number): HTMLElement {
  return el(
    'span',
    { class: 'mor-hearts', 'aria-label': `${n} de ${max} corações` },
    ...Array.from({ length: max }, (_, i) => el('span', { class: i < n ? '' : 'off' }, '♥')),
  );
}

/** Barra de progresso de 0 a 1. */
export function medidor(frac: number): HTMLElement {
  const p = Math.round(Math.max(0, Math.min(1, frac)) * 100);
  return el(
    'div',
    { class: 'v4-meter', role: 'progressbar', 'aria-valuenow': String(p), 'aria-valuemin': '0', 'aria-valuemax': '100' },
    el('span', { style: `width:${p}%` }),
  );
}

const pct = (n: number): string => `${n > 0 ? '+' : ''}${Math.round(n * 100)}%`;

/** "Fome +30 · Aquecido (4 min): +10° de frio" — o que um item de consumo faz, para os livros. */
export function textoEfeito(id: ItemId): string {
  const e = ITEMS[id].effect;
  if (!e) return ITEMS[id].description;
  const partes: string[] = [];
  if (e.fome) partes.push(`Fome +${e.fome}`);
  if (e.sede) partes.push(`Sede +${e.sede}`);
  if (e.hp) partes.push(`Vida +${e.hp}`);
  if (e.energia) partes.push(`Energia +${e.energia}`);
  if (e.buff) {
    const b = BUFF_EFFECT[e.buff.id];
    const o: string[] = [];
    if (b?.cold) o.push(`+${b.cold}° no frio`);
    if (b?.heat) o.push(`+${b.heat}° no calor`);
    if (b?.nado) o.push(`nado ${pct(b.nado)}`);
    if (b?.dano) o.push(`dano ${pct(b.dano)}`);
    if (b?.defesa) o.push(`defesa ${pct(b.defesa)}`);
    if (b?.pulo) o.push(`pulo ${pct(b.pulo)}`);
    if (b?.fome) o.push(`fome cai ${pct(-b.fome).replace('+', '')} mais devagar`);
    if (b?.energia) o.push(`energia ${pct(b.energia)}`);
    if (b?.regen) o.push(`+${b.regen} de vida por segundo`);
    if (b?.visao) o.push('enxerga no escuro');
    if (b?.quedaLenta) o.push('cai devagar');
    const min = Math.round(e.buff.seconds / 60);
    partes.push(`${BUFF_LABEL[e.buff.id]} (${min} min)${o.length ? `: ${o.join(', ')}` : ''}`);
  }
  return partes.join(' · ');
}
