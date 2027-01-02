import type { Prompt } from '../input/prompts';
import { el } from './dom';

import { t } from '../i18n';
/** A key cap, a round pad button (A green, B red, X blue, Y yellow), a bumper pill or a touch hint. */
export function keyChip(p: Prompt): HTMLElement {
  const cls = p.kind === 'pad' ? t('interface.keyChip.keyChip.kc_kc_pad_kc', { pad: p.pad }) : t('interface.keyChip.keyChip.kc_kc', { kind: p.kind });
  return el('kbd', { class: cls, 'data-prompt': p.text }, p.text);
}

/** Replaces the content of `host` with the chip, only when it changed. */
export function setChip(host: HTMLElement, p: Prompt): void {
  if (host.dataset.prompt === `${p.kind}:${p.text}`) return;
  host.dataset.prompt = `${p.kind}:${p.text}`;
  host.replaceChildren(keyChip(p));
}
