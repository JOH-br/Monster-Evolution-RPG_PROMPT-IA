import { QUALITY_PRESETS } from '../core/quality';
import { glow } from '../render/effects';
import { DIFFICULTY_MODS, saveSettings, touchControlsVisible, type Settings } from '../core/settings';
import { ELEMENTS, STAT_LABEL, type ElementId, type StatId } from '../data/elements';
import { type ActionId } from '../input/bindings';
import { loadRadiusFor } from '../world/chunks';
import { bestConsumable } from '../systems/session';
import { el, type Screen } from '../ui/dom';
import { type ToastKind } from '../ui/toast';
import { INVESTIDA } from '../data/spells';
import { type ActionSlot, type SlotState } from '../ui/actionBar';
import { GROUNDS, MEDAL_ICON, MEDAL_LABEL, rewardRun, type GroundId } from '../systems/training';
import { setSculptQuality } from '../render/sculpt/sculptService';
import { nextTip, TIPS_KEY, type TipContext } from '../systems/tips';
import { thermalState } from '../systems/survival';
import { Hero } from '../hero';
import { isNight } from '../systems/worldtime';
import { DODGE } from './comum';
import type { Game } from '../game';

import { t as tr, fmtNum, L } from '../i18n';
/** Menus e telas: pausa, configurações, controles, habilidades, árvore, equipamento, forja, avisos. Parte da classe Game: os métodos rodam com `this` = o jogo (veja docs/planos/fase-35.md). */
export class MenusPart {
  openSkills(this: Game, from: 'pause' | 'play' = 'play'): void {
    if (!this.session) return;
    this.skillsFrom = from;
    this.refreshSpells(this.p1, true);
    if (from === 'pause') {
      this.pause.hide();
      this.skillScreen.show();
    } else {
      this.openMenuScreen(this.skillScreen);
    }
  }

  closeSkills(this: Game): void {
    if (this.skillsFrom === 'pause' && this.mode === 'paused') {
      this.skillScreen.hide();
      this.pause.show();
    } else {
      this.closeMenu();
    }
  }

  finishTraining(this: Game, id: GroundId, score: number, element: ElementId | null): void {
    const h = this.p1;
    const s = h.session;
    if (!s) return;
    const r = rewardRun(s.monster, id, score, s.clock, element);
    const ups = Object.entries(r.ups).map(([st, n]) => `+${n} ${STAT_LABEL[st as StatId]}`);
    const aff = r.affinity
      ? tr('jogo.menus.finishTraining.afinidade', {
          nome: ELEMENTS[r.affinity.element].name,
          n: fmtNum(r.affinity.amount, { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
        })
      : '';
    const g = GROUNDS[id];
    this.toast(
      tr('jogo.menus.finishTraining.xp', {
        valor: MEDAL_ICON[r.medal],
        valor2: MEDAL_LABEL[r.medal],
        nome: g.name,
        n: Math.floor(score),
        unit: g.unit,
        valor3: ups.join(', ') || tr('jogo.menus.finishTraining.treino_guardado'),
        aff,
        xp: r.xp,
        valor4: r.mult < 1 ? tr('jogo.menus.finishTraining.hoje', { n: Math.round(r.mult * 100) }) : '',
      }),
      r.medal ? 'good' : 'info',
    );
    if (r.xp) this.grantXp(h, r.xp);
    this.questEvents({ type: 'train', ground: id, medal: r.medal }, h);
    this.audio.defeat();
    this.refreshSpells(h, true);
    this.saveNow();
  }

  openTree(this: Game, from: 'pause' | 'play'): void {
    if (!this.session) return;
    this.treeFrom = from;
    if (from === 'pause') {
      this.pause.hide();
      this.treeScreen.show();
    } else {
      this.openMenuScreen(this.treeScreen);
    }
  }

  closeTree(this: Game): void {
    if (this.treeFrom === 'pause') {
      this.treeScreen.hide();
      this.pause.show();
    } else {
      this.closeMenu();
    }
  }

  pauseGame(this: Game): void {
    if (this.mode !== 'playing') return;
    if (this.training?.active) {
      this.training.cancel();
      this.toast(tr('jogo.menus.pauseGame.treino_cancelado'), 'info');
    }
    this.saveNow();
    this.mode = 'paused';
    this.pausedAt = performance.now();
    this.input.setEnabled(false);
    this.input.keyboardMouse.releaseLock();
    this.refreshTouchVisibility();
    this.hud.setHint(null);
    this.pause.show();
  }

  resume(this: Game): void {
    if (this.mode !== 'paused') return;
    this.pause.hide();
    this.settingsPanel.hide();
    this.startPlaying();
  }

  /** Inventory, shop and dialogs pause the world while open. */
  openMenuScreen(this: Game, screen: Screen, show: () => void = () => screen.show()): void {
    if (this.mode !== 'playing' && this.mode !== 'menu') return;
    if (this.openMenu && this.openMenu !== screen) this.openMenu.hide();
    if (!this.openMenu) this.audio.open();
    this.mode = 'menu';
    this.openMenu = screen;
    this.input.setEnabled(false);
    this.input.keyboardMouse.releaseLock();
    this.refreshTouchVisibility();
    this.hud.setHint(null);
    this.hud.setPrompt(null, null);
    // A first-time tip never sits on top of a menu (it was already marked as seen).
    this.tipBox.close();
    show();
    this.ligarFecharDoMenu(screen);
  }

  /**
   * Todo menu fecha sem rolar até o "Sair": um ✕ fixo no canto da tela e um toque fora do painel. A conversa e a
   * evolução ficam de fora (ali fechar sem querer atrapalha). Liga uma vez por tela.
   */
  ligarFecharDoMenu(this: Game, screen: Screen): void {
    if (screen === this.dialog || screen === this.evolutionScreen) return;
    const root = screen.root;
    if (root.dataset.fechar) return;
    root.dataset.fechar = '1';
    const botao = el(
      'button',
      { class: 'menu-fechar', type: 'button', 'aria-label': L('jogo.menus.ligarFecharDoMenu.fechar'), title: L('jogo.menus.ligarFecharDoMenu.fechar_esc') },
      '✕',
    );
    botao.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.openMenu === screen) this.closeMenu();
    });
    root.append(botao);
    root.addEventListener('click', (e) => {
      if (e.target === root && this.openMenu === screen) this.closeMenu();
    });
  }

  /** Pause → a menu, without asking for the pointer lock in between (a late lock would eat the menu's clicks). */
  openFromPause(this: Game, screen: Screen): void {
    if (this.mode !== 'paused' || !this.session) return;
    this.pause.hide();
    this.mode = 'playing';
    this.openMenuScreen(screen);
  }

  closeMenu(this: Game): void {
    if (this.mode !== 'menu') return;
    this.openMenu?.hide();
    this.openMenu = null;
    this.startPlaying();
  }

  openSettings(this: Game, from: 'title' | 'pause'): void {
    this.settingsReturn = from;
    (from === 'title' ? this.title : this.pause).hide();
    this.settingsPanel.show();
  }

  closeSettings(this: Game): void {
    this.settingsPanel.hide();
    (this.settingsReturn === 'pause' ? this.pause : this.title).show();
  }

  /** Phase 20: every control on keyboard, pad and touch. */
  openControls(this: Game, from: 'title' | 'pause' | 'settings'): void {
    this.controlsReturn = from;
    (from === 'title' ? this.title : from === 'pause' ? this.pause : this.settingsPanel).hide();
    this.controlsScreen.show();
  }

  closeControls(this: Game): void {
    this.controlsScreen.hide();
    if (this.controlsReturn === 'settings') this.settingsPanel.show();
    else (this.controlsReturn === 'pause' && this.mode === 'paused' ? this.pause : this.mode === 'title' ? this.title : this.pause).show();
  }

  applySettings(this: Game, next: Settings): void {
    const prevQuality = this.settings.graphics.quality;
    this.settings = next;
    saveSettings(this.store, next);
    this.audio.setVolumes(next.audio);
    this.input.sensitivity = next.controls.sensitivity;
    this.input.keyboardMouse.bindings = next.controls.bindings;
    this.input.keyboardMouse.sprintToggle = next.controls.sprintToggle;
    const root = document.documentElement;
    root.style.setProperty('--ui-scale', String(next.access.textScale));
    root.classList.toggle('reduce-motion', next.access.reduceMotion);
    root.classList.toggle('high-contrast', next.access.highContrast);
    root.dataset.hud = next.ui.hud;
    if (!next.ui.tips) this.tipBox?.close();
    this.combat.wildHpMult = DIFFICULTY_MODS[next.game.difficulty].wildHp;
    const preset = QUALITY_PRESETS[next.graphics.quality];
    setSculptQuality(next.graphics.quality === 'alta' ? 'alto' : next.graphics.quality === 'media' ? 'medio' : 'baixo');
    for (const h of this.players ?? []) h.model.refreshDetail();
    this.combat.refreshDetail();
    this.propField.setRange(preset.propDetail, preset.viewDistance);
    this.streamer.setRange(preset.propDetail, preset.viewDistance);
    // Bloom: magic is drawn brighter than white so it alone crosses the threshold.
    const bloom = next.graphics.bloom;
    this.gfx.setBloom(bloom);
    glow.boost = bloom ? 2.4 : 1;
    const parts = this.combat.effects.particles;
    parts.setCapacity(preset.particles);
    parts.setBoost(bloom ? 2.4 : 1);
    parts.density = next.access.reduceMotion ? 0.5 : 1;
    this.sistemas.emitir('aoMudarConfiguracoes', this);
    if (next.graphics.quality !== prevQuality) {
      this.gfx.applyQuality(preset);
      this.decor.setRadius(preset.decorRadiusCells);
      this.streamer.setLoadRadius(loadRadiusFor(preset.viewDistance));
    }
    if (!next.graphics.showFps) this.hud.setFps(null);
    this.refreshTouchVisibility();
    if (this.session) this.refreshSpells(this.p1, true);
  }

  /**
   * Fase 39: arrastar os botões de toque para onde o polegar alcança. As Configurações somem enquanto
   * arruma; "Pronto" salva o layout (vale para o jogo todo, inclusive depois de recarregar).
   */
  organizarToque(this: Game): void {
    const toque = this.input.touch;
    if (toque.arrumando) return;
    this.settingsPanel.hide();
    toque.setVisible(true);
    toque.arrumar(this.settings.controls.touchLayout, (layout) => {
      if (layout) {
        this.applySettings({ ...this.settings, controls: { ...this.settings.controls, touchLayout: layout } });
        this.toast(tr('interface.toque.salvo'), 'good');
      }
      this.refreshTouchVisibility();
      this.settingsPanel.show();
    });
  }

  /** Fase 39: os botões de toque voltam ao lugar de fábrica. */
  voltarToquePadrao(this: Game): void {
    this.applySettings({ ...this.settings, controls: { ...this.settings.controls, touchLayout: {} } });
    this.toast(tr('interface.toque.voltouPadrao'), 'info');
  }

  refreshTouchVisibility(this: Game): void {
    const touch = touchControlsVisible(this.settings, this.device);
    if (this.input.touch.arrumando) return;
    this.input.touch.setVisible(this.mode === 'playing' && touch);
    this.actionBar.setVisible(this.mode === 'playing' && !touch);
  }

  /**
   * `to`: a remote player gets it on their own screen (and not here); 'todos' shows it here and on
   * every remote screen. Without `to`, a toast raised while acting for a remote player goes to them.
   */
  /** `destaque`: o aviso não é empurrado para fora pelos outros (vitória sobre chefe). */
  toast(this: Game, text: string, kind: ToastKind = 'info', to: Hero | 'todos' | null = null, destaque = false): void {
    const target = to ?? this.toastFor;
    if (target instanceof Hero && target.remote) {
      this.remoteLinks.get(target)?.peer.send({ t: 'aviso', text, kind });
      return;
    }
    this.toasts.show(text, kind, 3200, destaque);
    if (target === 'todos') for (const l of this.remoteLinks.values()) l.peer.send({ t: 'aviso', text, kind });
  }

  /** Runs `fn` with the toasts going to `h` (see toast). */
  asFor<T>(this: Game, h: Hero, fn: () => T): T {
    const prev = this.toastFor;
    this.toastFor = h;
    try {
      return fn();
    } finally {
      this.toastFor = prev;
    }
  }

  openEquip(this: Game, from: 'pause' | 'play'): void {
    if (!this.session) return;
    this.equipFrom = from;
    if (from === 'pause') {
      this.pause.hide();
      this.equipScreen.show();
    } else {
      this.openMenuScreen(this.equipScreen);
    }
  }

  closeEquip(this: Game): void {
    if (this.equipFrom === 'pause' && this.mode === 'paused') {
      this.equipScreen.hide();
      this.pause.show();
    } else {
      this.closeMenu();
    }
  }

  gearAction(this: Game, r: { ok: boolean; message: string }): void {
    if (r.ok) this.audio.click();
    else this.audio.denied();
    this.refreshSpells(this.p1, true);
    this.equipScreen.render();
    this.equipScreen.note(r.message);
    if (r.ok) this.saveNow();
  }

  forgeAction(this: Game, r: { ok: boolean; message: string }): void {
    if (r.ok) this.audio.click();
    else this.audio.denied();
    this.forgeScreen.render();
    this.forgeScreen.note(r.message);
    if (r.ok) this.saveNow();
  }

  /** The desktop action bar, with the caps of the device in use. */
  renderActionBar(this: Game): void {
    const k = (a: ActionId) => this.promptOf(a);
    const next = this.p1.spells;
    const slotAction: ActionId[] = ['magia1', 'magia2', 'habilidade1', 'habilidade2'];
    const slots: ActionSlot[] = [
      { action: 'atacar', key: k('atacar'), icon: INVESTIDA.icon, label: tr('jogo.menus.renderActionBar.golpe_leve') },
      { action: 'golpePesado', key: k('golpePesado'), icon: '🔨', label: tr('jogo.menus.renderActionBar.golpe_pesado') },
      ...next.map((sp, i) =>
        sp
          ? { action: slotAction[i], key: k(slotAction[i]), icon: sp.icon, label: sp.name, cost: sp.cost }
          : { action: slotAction[i], key: k(slotAction[i]), icon: '·', label: tr('jogo.menus.renderActionBar.vazio') },
      ),
      { action: 'esquivar', key: k('esquivar'), icon: '💨', label: tr('jogo.menus.renderActionBar.esquivar') },
      { action: 'aparar', key: k('aparar'), icon: '🛡', label: tr('jogo.menus.renderActionBar.aparar') },
      { action: 'descansar', key: k('descansar'), icon: '💤', label: tr('jogo.menus.renderActionBar.descansar') },
      { action: 'comer', key: k('comer'), icon: '🍑', label: tr('jogo.menus.renderActionBar.comer') },
      { action: 'beber', key: k('beber'), icon: '💧', label: tr('jogo.menus.renderActionBar.beber') },
      { action: 'interagir', key: k('interagir'), icon: '💬', label: tr('jogo.menus.renderActionBar.interagir') },
    ];
    this.actionBar.setSlots(slots);
  }

  /** Face from the monster's state: hurt, hungry, fighting, sleepy at night. */
  /** Phase 20: one first-time tip at a time, when its moment comes. */
  updateTips(this: Game, dt: number): void {
    const s = this.p1.session;
    if (!s || this.mode !== 'playing' || this.sandbox || !this.settings.ui.tips || this.net?.joined) return;
    this.playSeconds += dt;
    this.tipCheck -= dt;
    if (this.tipCheck > 0 || this.tipBox.current) return;
    this.tipCheck = 1;
    const m = s.monster;
    const p = this.p1.body;
    const near = this.combat.inRadius(p.x, p.z, 14);
    const th = thermalState(m.survival.temperatura);
    const ctx: TipContext = {
      playSeconds: this.playSeconds,
      wildNear: near.length > 0,
      engaged: near.some((w) => w.mode === 'perseguir' || w.mode === 'preparar'),
      hpRatio: m.hp / m.maxHp,
      fome: m.survival.fome,
      sede: m.survival.sede,
      night: isNight(s.clock),
      cold: th === 'frio' || th === 'hipotermia',
      interact: !!this.interactTarget,
      level: m.level,
    };
    const tip = nextTip(this.tipsSeen, ctx);
    if (!tip) return;
    this.tipsSeen.add(tip.id);
    this.store.set(TIPS_KEY, JSON.stringify([...this.tipsSeen]));
    this.tipBox.show(tip, this.inputDevice);
  }

  /** Phase 20: the minimal HUD hides the action bar while nothing is going on. */
  updateCalm(this: Game, dt: number): void {
    const s = this.p1.session;
    if (!s || this.settings.ui.hud !== 'minimo') {
      if (document.documentElement.dataset.calm) delete document.documentElement.dataset.calm;
      return;
    }
    const m = s.monster;
    const p = this.p1.body;
    const busy =
      this.mode !== 'playing' ||
      m.hp < m.maxHp * 0.98 ||
      m.survival.fome < 30 ||
      m.survival.sede < 30 ||
      this.p1.resting ||
      !!this.interactTarget ||
      this.combat.inRadius(p.x, p.z, 16).some((w) => w.mode === 'perseguir' || w.mode === 'preparar');
    this.calmFor = busy ? 0 : this.calmFor + dt;
    const calm = this.calmFor > 3 ? '1' : '0';
    if (document.documentElement.dataset.calm !== calm) document.documentElement.dataset.calm = calm;
  }

  updateActionStates(this: Game): void {
    const h = this.p1;
    const s = h.session;
    if (!s) return;
    const states: Record<string, SlotState> = {
      atacar: { cooldown: (s.cooldowns.investida ?? 0) / INVESTIDA.cooldown },
      descansar: { cooldown: 0, active: h.resting },
      comer: { cooldown: 0, disabled: !bestConsumable(s, 'fome') },
      beber: { cooldown: 0, disabled: !bestConsumable(s, 'sede') },
      interagir: { cooldown: 0, disabled: !this.interactTarget },
    };
    const slotAction = ['magia1', 'magia2', 'habilidade1', 'habilidade2'];
    h.spells.forEach((sp, i) => {
      states[slotAction[i]] = sp ? { cooldown: (s.cooldowns[sp.id] ?? 0) / sp.cooldown, disabled: s.energy < sp.cost } : { cooldown: 0, disabled: true };
    });
    states.esquivar = { cooldown: h.dodgeCd / DODGE.cooldown };
    this.actionBar.update(states);
    for (const [action, b] of this.touchButtons) {
      const st = states[action];
      if (!st) continue;
      b.style.setProperty('--cd', st.cooldown.toFixed(3));
      b.classList.toggle('disabled', !!st.disabled);
      b.classList.toggle('active', !!st.active);
    }
  }
}
