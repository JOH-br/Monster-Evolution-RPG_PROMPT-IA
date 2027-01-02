import { STAT_IDS, STAT_LABEL } from '../data/elements';
import { FORGE_REFINO, fuseCost, GEAR_BASE_IDS, GEAR_BASES, RARITIES, RUNEWORDS, SLOT_LABEL, slotsFor, type GearBaseId } from '../data/gear';
import { ITEMS, type RuneId } from '../data/items';
import { countOf } from '../systems/inventory';
import { craftBlock, gearName, refinoOf } from '../systems/gear';
import type { Session } from '../systems/session';
import { BIOMES } from '../world/biomes';
import { el, Screen } from './dom';

import { t as tr, L, ativarTextos, fmtListaOu } from '../i18n';
export type ForgeTab = 'forjar' | 'runas' | 'desmontar';

export interface ForgeActions {
  get: () => { session: Session; free: boolean };
  craft: (id: GearBaseId) => void;
  fuse: (rune: RuneId) => void;
  salvage: (uid: number) => void;
  close: () => void;
}

const TAB_LABEL: Record<ForgeTab, string> = {
  forjar: L('interface.forgeScreen.tabLabel.forjar'),
  runas: L('interface.forgeScreen.tabLabel.runas'),
  desmontar: L('interface.forgeScreen.tabLabel.desmontar'),
};

/** The smith's forge: recipes with materials, rune fusion with the runeword list, and salvage. */
export class ForgeScreen extends Screen {
  private readonly tabsEl: HTMLElement;
  private readonly bodyEl: HTMLElement;
  private readonly noteEl: HTMLElement;
  private readonly walletEl: HTMLElement;
  private tab: ForgeTab = 'forjar';
  private confirmSalvage: number | null = null;

  constructor(private readonly actions: ForgeActions) {
    const tabsEl = el('div', { class: 'forge-tabs', role: 'tablist' });
    const bodyEl = el('div', { class: 'forge-body' });
    const noteEl = el('p', { class: 'forge-note', role: 'status', 'aria-live': 'polite' });
    const walletEl = el('span', { class: 'forge-wallet' });
    super(
      'forge-screen',
      el(
        'div',
        { class: 'panel panel-wide', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'forge-title' },
        el('div', { class: 'panel-head' }, el('h2', { id: 'forge-title' }, L('interface.forgeScreen.fixo.forja_malho')), walletEl),
        tabsEl,
        bodyEl,
        noteEl,
        el(
          'div',
          { class: 'panel-actions' },
          el(
            'button',
            { class: 'btn btn-primary', type: 'button', 'data-action': 'fechar-forja', onclick: () => actions.close() },
            L('interface.forgeScreen.fixo.fechar'),
          ),
        ),
      ),
    );
    this.tabsEl = tabsEl;
    this.bodyEl = bodyEl;
    this.noteEl = noteEl;
    this.walletEl = walletEl;
  }

  override show(): void {
    this.noteEl.textContent = '';
    this.confirmSalvage = null;
    this.render();
    super.show();
  }

  note(text: string): void {
    this.noteEl.textContent = text;
  }

  setTab(tab: ForgeTab): void {
    this.tab = tab;
    this.confirmSalvage = null;
    this.render();
  }

  render(): void {
    const { session: s, free } = this.actions.get();
    this.walletEl.textContent = `✦ ${s.wallet}${free ? tr('interface.forgeScreen.render.sandbox_gratis') : ''}`;
    this.tabsEl.replaceChildren(
      ...(Object.keys(TAB_LABEL) as ForgeTab[]).map((t) =>
        el(
          'button',
          {
            class: `tab ${t === this.tab ? 'active' : ''}`,
            type: 'button',
            role: 'tab',
            'aria-selected': t === this.tab ? 'true' : 'false',
            'data-tab': t,
            onclick: () => this.setTab(t),
          },
          TAB_LABEL[t],
        ),
      ),
    );
    if (this.tab === 'forjar') this.bodyEl.replaceChildren(this.recipes(s, free));
    else if (this.tab === 'runas') this.bodyEl.replaceChildren(...this.runes(s, free));
    else this.bodyEl.replaceChildren(this.salvageList(s));
  }

  private recipes(s: Session, free: boolean): HTMLElement {
    return el(
      'div',
      { class: 'recipe-list' },
      ...GEAR_BASE_IDS.map((id) => {
        const b = GEAR_BASES[id];
        const known = s.gear.recipes.includes(id);
        if (!known) {
          return el(
            'div',
            { class: 'recipe unknown', 'data-recipe': id },
            el('span', { class: 'gear-icon', 'aria-hidden': 'true' }, '❔'),
            el(
              'div',
              { class: 'recipe-text' },
              el('strong', {}, tr('interface.forgeScreen.recipes.molde_desconhecido')),
              el(
                'small',
                {},
                tr('interface.forgeScreen.recipes.cai_monstros', {
                  lista: fmtListaOu(slotsFor(b.type).map((x) => SLOT_LABEL[x])),
                  valor: b.biome ? BIOMES[b.biome].name : tr('interface.forgeScreen.recipes.qualquer_lugar'),
                }),
              ),
            ),
          );
        }
        const block = craftBlock(s, id, free);
        const stats = STAT_IDS.filter((k) => b.stats[k]).map((k) => `+${b.stats[k]} ${STAT_LABEL[k]}`);
        return el(
          'div',
          { class: `recipe ${block ? 'blocked' : 'ready'}`, 'data-recipe': id },
          el('span', { class: 'gear-icon', 'aria-hidden': 'true' }, b.icon),
          el(
            'div',
            { class: 'recipe-text' },
            el('strong', {}, b.name),
            el(
              'small',
              {},
              tr('interface.forgeScreen.recipes.nivel', {
                lista: fmtListaOu(slotsFor(b.type).map((x) => SLOT_LABEL[x])),
                lista2: stats.join(', '),
                level: b.level,
              }),
            ),
            el(
              'ul',
              { class: 'mat-list' },
              ...b.materials.map(([m, q]) => {
                const have = countOf(s.inventory, m);
                return el('li', { class: have >= q ? 'have' : 'lack' }, `${ITEMS[m].icon} ${ITEMS[m].name} ${Math.min(have, q)}/${q}${have >= q ? ' ✓' : ''}`);
              }),
              el('li', { class: s.wallet >= b.brilhos || free ? 'have' : 'lack' }, tr('interface.forgeScreen.recipes.brilhos', { brilhos: b.brilhos })),
              // Phase 32: a refining material in the bag makes the piece of its grade.
              FORGE_REFINO[id]
                ? el(
                    'li',
                    { class: refinoOf(s, id) ? 'have' : 'lack' },
                    tr('interface.forgeScreen.recipes.refino_peca_melhor', { qty: FORGE_REFINO[id]!.qty, nome: ITEMS[FORGE_REFINO[id]!.item].name }),
                  )
                : null,
            ),
          ),
          el(
            'button',
            {
              class: 'btn btn-small btn-primary',
              type: 'button',
              'data-forge': id,
              disabled: !!block,
              title: block ?? tr('interface.forgeScreen.recipes.forjar'),
              onclick: () => this.actions.craft(id),
            },
            block ? tr('interface.forgeScreen.recipes.falta') : tr('interface.forgeScreen.recipes.forjar'),
          ),
        );
      }),
      el(
        'p',
        { class: 'muted' },
        tr('interface.forgeScreen.recipes.chances_quanto_maior_nivel', {
          lista: (['comum', 'incomum', 'raro', 'epico', 'lendario'] as const).map((r) => RARITIES[r].name).join(' → '),
        }),
      ),
    );
  }

  private runes(s: Session, free: boolean): HTMLElement[] {
    const stacks = new Map<RuneId, number>();
    for (const st of s.inventory.slots) if (st && ITEMS[st.id].kind === 'runa') stacks.set(st.id as RuneId, (stacks.get(st.id as RuneId) ?? 0) + st.qty);
    const list = [...stacks.entries()].map(([id, q]) => {
      const d = ITEMS[id];
      const can = (d.tier ?? 3) < 3 && q >= 3;
      return el(
        'div',
        { class: 'rune-row', 'data-rune': id },
        el('span', { class: 'gear-icon', 'aria-hidden': 'true' }, d.icon),
        el('div', { class: 'recipe-text' }, el('strong', {}, `${d.name} ×${q}`), el('small', {}, d.description)),
        (d.tier ?? 3) < 3
          ? el(
              'button',
              { class: 'btn btn-small', type: 'button', 'data-fuse': id, disabled: !can, onclick: () => this.actions.fuse(id) },
              can
                ? tr('interface.forgeScreen.runes.fundir_3', { valor: free ? '' : ` (${fuseCost(d.tier ?? 1)} ✦)` })
                : tr('interface.forgeScreen.runes.precisa_3'),
            )
          : el('small', { class: 'muted' }, tr('interface.forgeScreen.runes.nivel_maximo')),
      );
    });
    return [
      el('div', { class: 'rune-list' }, ...(list.length ? list : [el('p', { class: 'muted' }, tr('interface.forgeScreen.runes.nenhuma_runa_bolsa'))])),
      el('h3', { class: 'mini-title' }, tr('interface.forgeScreen.runes.palavras_runicas')),
      el(
        'ul',
        { class: 'runeword-list' },
        ...RUNEWORDS.map((w) =>
          el(
            'li',
            {},
            el('strong', {}, w.name),
            ` · ${w.runes.map((r) => ITEMS[r].icon + ' ' + ITEMS[r].name.replace('Runa d', '').replace(/^[aeo] /, '')).join(' + ')}: ${w.description}`,
          ),
        ),
      ),
    ];
  }

  private salvageList(s: Session): HTMLElement {
    if (!s.gear.bag.length) return el('p', { class: 'muted' }, tr('interface.forgeScreen.salvageList.nada_guardado_desmontar_pecas'));
    return el(
      'div',
      { class: 'recipe-list' },
      ...s.gear.bag.map((it) => {
        const b = GEAR_BASES[it.base];
        const confirming = this.confirmSalvage === it.uid;
        return el(
          'div',
          { class: `recipe rar-${it.rarity}`, 'data-salvage-row': String(it.uid) },
          el('span', { class: 'gear-icon', 'aria-hidden': 'true' }, b.icon),
          el(
            'div',
            { class: 'recipe-text' },
            el('strong', {}, gearName(it)),
            el(
              'small',
              {},
              tr('interface.forgeScreen.salvageList.devolve', {
                nome: RARITIES[it.rarity].name,
                lista: b.materials.map(([m, q]) => `${Math.max(1, Math.floor(q / 2))}× ${ITEMS[m].name}`).join(', '),
                valor: it.sockets.some(Boolean) ? tr('interface.forgeScreen.salvageList.runas') : '',
              }),
            ),
          ),
          el(
            'button',
            {
              class: `btn btn-small ${confirming ? 'btn-danger' : ''}`,
              type: 'button',
              'data-salvage': String(it.uid),
              onclick: () => {
                if (confirming) this.actions.salvage(it.uid);
                else {
                  this.confirmSalvage = it.uid;
                  this.render();
                }
              },
            },
            confirming ? tr('interface.forgeScreen.salvageList.confirmar') : tr('interface.forgeScreen.salvageList.desmontar'),
          ),
        );
      }),
    );
  }
}

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(TAB_LABEL);
