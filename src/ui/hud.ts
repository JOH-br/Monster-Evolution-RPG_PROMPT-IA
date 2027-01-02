import { xpToNext } from '../systems/progression';
import type { MonsterState } from '../systems/monster';
import { archetypeName } from '../systems/merge';
import { BAD_CONDITIONS, CONDITION_LABEL, thermalState, type Condition, type ThermalState } from '../systems/survival';
import type { Prompt } from '../input/prompts';
import { el } from './dom';
import { keyChip } from './keyChip';

import { t as tr, L, ativarTextos, fmtNum } from '../i18n';
const THERMAL_LABEL: Record<ThermalState, string> = {
  hipotermia: L('interface.hud.thermalLabel.hipotermia'),
  frio: L('interface.hud.thermalLabel.frio'),
  normal: L('interface.hud.thermalLabel.normal'),
  calor: L('interface.hud.thermalLabel.calor'),
  hipertermia: L('interface.hud.thermalLabel.hipertermia'),
};

const THERMAL: ReadonlySet<Condition> = new Set(['frio', 'hipotermia', 'calor', 'hipertermia']);

interface Bar {
  row: HTMLElement;
  fill: HTMLElement;
  value: HTMLElement;
}

function bar(kind: string, label: string, icon: string): Bar {
  const fill = el('span', { class: 'bar-fill' });
  const value = el('span', { class: 'bar-value' });
  const row = el(
    'div',
    { class: `hud-bar bar-${kind}`, role: 'meter', 'aria-label': label, 'aria-valuemin': 0, 'aria-valuemax': 100 },
    el('span', { class: 'bar-label' }, el('i', { class: 'bar-ico', 'aria-hidden': 'true' }, icon), el('span', { class: 'bar-txt' }, label)),
    el('span', { class: 'bar-track' }, fill),
    value,
  );
  return { row, fill, value };
}

/** HUD: status card (name, level, HP, XP, hunger, thirst, body temperature), location, FPS and pause. */
export class Hud {
  readonly root: HTMLElement;
  private readonly name: HTMLElement;
  private readonly level: HTMLElement;
  private readonly species: HTMLElement;
  private readonly hp = bar('hp', L('interface.hud.hp.vida'), '❤');
  private readonly xp = bar('xp', 'XP', '★');
  private readonly fome = bar('fome', L('interface.hud.fome.fome'), '🍖');
  private readonly sede = bar('sede', L('interface.hud.sede.sede'), '💧');
  private readonly energia = bar('energia', L('interface.hud.energia.energia'), '⚡');
  /** Fôlego de voo (fase 30): só aparece em quem pode voar ou está no ar. */
  private readonly folego = bar('folego', L('interface.hud.folego.folego'), '🪽');
  private readonly temp: HTMLElement;
  private readonly tempValue: HTMLElement;
  private readonly tempState: HTMLElement;
  private readonly conditions: HTMLElement;
  private readonly biomeDot: HTMLElement;
  private readonly biomeName: HTMLElement;
  private readonly ambient: HTMLElement;
  private readonly fps: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly wallet: HTMLElement;
  private readonly prompt: HTMLElement;
  private readonly badge: HTMLElement;
  private lastConditions = '';

  constructor(onPause: () => void, onBag: () => void = () => undefined) {
    this.name = el('span', { class: 'hud-name' });
    this.level = el('span', { class: 'hud-level' });
    this.species = el('span', { class: 'hud-species' });
    this.tempValue = el('span', { class: 'temp-value' });
    this.tempState = el('span', { class: 'temp-state' });
    this.temp = el(
      'div',
      { class: 'hud-temp-row', 'data-state': 'normal' },
      el(
        'span',
        { class: 'bar-label' },
        el('i', { class: 'bar-ico', 'aria-hidden': 'true' }, '🌡'),
        el('span', { class: 'bar-txt' }, L('interface.hud.fixo.corpo')),
      ),
      this.tempValue,
      this.tempState,
    );
    this.conditions = el('div', { class: 'hud-conditions' });
    this.biomeDot = el('span', { class: 'hud-dot' });
    this.biomeName = el('span', { class: 'hud-biome-name' });
    this.ambient = el('span', { class: 'hud-ambient' });
    this.fps = el('span', { class: 'hud-fps hidden' });
    this.hint = el('div', { class: 'hud-hint hidden' });
    this.wallet = el('span', { class: 'hud-wallet', title: L('interface.hud.fixo.brilhos') });
    this.prompt = el('div', { class: 'hud-prompt hidden' });
    this.badge = el('span', { class: 'hud-badge hidden' });
    this.root = el(
      'div',
      { class: 'hud hidden' },
      el(
        'div',
        { class: 'hud-status' },
        el('div', { class: 'hud-head' }, this.name, this.level),
        this.species,
        this.hp.row,
        this.energia.row,
        this.folego.row,
        this.xp.row,
        this.fome.row,
        this.sede.row,
        this.temp,
        this.conditions,
      ),
      el('div', { class: 'hud-location' }, this.biomeDot, this.biomeName, el('span', { class: 'hud-sep' }, '·'), this.ambient),
      el(
        'div',
        { class: 'hud-top-right' },
        this.badge,
        this.fps,
        this.wallet,
        el(
          'button',
          {
            class: 'hud-icon-btn hud-bag',
            type: 'button',
            'aria-label': L('interface.hud.fixo.bolsa'),
            title: L('interface.hud.fixo.bolsa'),
            'data-action': 'bolsa',
            onclick: () => onBag(),
          },
          '🎒',
        ),
        el(
          'button',
          { class: 'hud-pause', type: 'button', 'aria-label': L('interface.hud.fixo.pausar'), 'data-action': 'pausar', onclick: () => onPause() },
          el('span'),
          el('span'),
        ),
      ),
      this.hint,
      this.prompt,
    );
  }

  /** "[E] Falar com Velho Tomo" near something you can interact with; the cap follows the device. */
  setPrompt(key: Prompt | null, text: string | null): void {
    this.prompt.classList.toggle('hidden', !text);
    if (!text || !key) return;
    const id = `${key.kind}:${key.text}|${text}`;
    if (this.prompt.dataset.id === id) return;
    this.prompt.dataset.id = id;
    this.prompt.replaceChildren(keyChip(key), el('span', {}, text));
  }

  /** Small label like "SANDBOX" next to the wallet. */
  setBadge(text: string | null): void {
    this.badge.classList.toggle('hidden', !text);
    this.badge.textContent = text ?? '';
  }

  setWallet(brilhos: number): void {
    const t = `✦ ${brilhos}`;
    if (this.wallet.textContent !== t) this.wallet.textContent = t;
  }

  setVisible(visible: boolean): void {
    this.root.classList.toggle('hidden', !visible);
  }

  private setBar(b: Bar, ratio: number, text: string): void {
    const pct = Math.max(0, Math.min(1, ratio)) * 100;
    b.fill.style.width = `${pct.toFixed(1)}%`;
    b.value.textContent = text;
    b.row.setAttribute('aria-valuenow', pct.toFixed(0));
    b.row.classList.toggle('low', pct < 25);
  }

  setEnergy(energy: number, max: number): void {
    this.setBar(this.energia, energy / max, `${Math.floor(energy)}/${max}`);
  }

  /** Fôlego de voo em segundos: a barra some quando o monstro não pode voar (fase 30). `corrente`: dentro de uma corrente de ar, a barra brilha (não gasta). */
  setFolego(visible: boolean, folego: number, max: number, corrente = false): void {
    this.folego.row.classList.toggle('hidden', !visible);
    this.folego.row.classList.toggle('na-corrente', visible && corrente);
    if (visible) this.setBar(this.folego, folego / Math.max(0.1, max), `${fmtNum(folego, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`);
  }

  setMonster(m: MonsterState, conditions: Condition[], buffs: Array<{ label: string; seconds: number }> = []): void {
    if (this.name.textContent !== m.name) this.name.textContent = m.name;
    this.level.textContent = tr('interface.hud.setMonster.nv', { level: m.level });
    const species = archetypeName(m);
    this.species.textContent = species;
    this.species.classList.toggle('hidden', species === m.name);
    this.setBar(this.hp, m.hp / m.maxHp, `${Math.ceil(m.hp)}/${m.maxHp}`);
    const need = xpToNext(m.level);
    this.setBar(this.xp, m.xp / need, `${Math.floor(m.xp)}/${need}`);
    this.xp.row.classList.remove('low');
    this.setBar(this.fome, m.survival.fome / 100, `${Math.round(m.survival.fome)}`);
    this.setBar(this.sede, m.survival.sede / 100, `${Math.round(m.survival.sede)}`);
    const th = thermalState(m.survival.temperatura);
    this.temp.dataset.state = th;
    this.tempValue.textContent = `${fmtNum(m.survival.temperatura, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} °C`;
    this.tempState.textContent = THERMAL_LABEL[th];

    // Thermal states already show on the body temperature row.
    const pills = conditions.filter((c) => !THERMAL.has(c));
    const buffText = buffs.map((b) => `${b.label} ${Math.ceil(b.seconds)}s`);
    const key = pills.join(',') + '|' + buffs.map((b) => b.label).join(',');
    if (key !== this.lastConditions) {
      this.lastConditions = key;
      this.conditions.replaceChildren(
        ...pills.map((c) =>
          el('span', { class: `cond ${BAD_CONDITIONS.has(c) ? 'cond-bad' : c === 'bebendo' ? 'cond-good' : 'cond-warn'}` }, CONDITION_LABEL[c]),
        ),
        ...buffText.map((t) => el('span', { class: 'cond cond-buff' }, t)),
      );
    } else if (buffs.length) {
      const nodes = this.conditions.querySelectorAll('.cond-buff');
      buffText.forEach((t, i) => {
        if (nodes[i] && nodes[i].textContent !== t) nodes[i].textContent = t;
      });
    }
  }

  setLocation(name: string, color: string, temperatureC: number): void {
    if (this.biomeName.textContent !== name) {
      this.biomeName.textContent = name;
      this.biomeDot.style.background = color;
    }
    this.ambient.textContent = tr('interface.hud.setLocation.ar_c', { n: Math.round(temperatureC) });
  }

  setFps(value: number | null): void {
    this.fps.classList.toggle('hidden', value === null);
    if (value !== null) this.fps.textContent = `${value} FPS`;
  }

  setHint(text: string | null): void {
    this.hint.classList.toggle('hidden', !text);
    if (text) this.hint.textContent = text;
  }
}

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(THERMAL_LABEL, THERMAL);
