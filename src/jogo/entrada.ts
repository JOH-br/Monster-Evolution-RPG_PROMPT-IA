import { actionForCode, type ActionId } from '../input/bindings';
import { GamepadSource } from '../input/gamepad';
import { bestConsumable, consume } from '../systems/session';
import { inRing, isDown } from '../systems/coop';
import { promptFor, promptText, type InputDevice, type Prompt } from '../input/prompts';
import { Hero } from '../hero';
import { GUEST_ACTIONS } from './comum';
import type { Game } from '../game';

import { t } from '../i18n';
/** Entrada: teclado, mouse, toque, controles, ações e dicas de tecla. Parte da classe Game: os métodos rodam com `this` = o jogo (veja docs/planos/fase-35.md). */
export class EntradaPart {
  /** Keyboard, pad or touch: prompts, the action bar and the tip follow the last one used. */
  setInputDevice(this: Game, d: InputDevice): void {
    if (d === this.inputDevice) return;
    this.inputDevice = d;
    document.documentElement.dataset.input = d;
    if (this.session) this.renderActionBar();
    if (this.tipBox.current) this.tipBox.render(d);
    if (this.controlsScreen?.visible) this.controlsScreen.render();
    this.updateHint();
  }

  promptOf(this: Game, a: ActionId): Prompt {
    return promptFor(this.inputDevice, this.settings.controls.bindings, a);
  }

  /** Replaces `{acao}` in a message with the cap of the device in use. */
  withKeys(this: Game, text: string): string {
    return text.replace(/\{(\w+)\}/g, (_, a: string) => this.keyText(a as ActionId));
  }

  keyText(this: Game, a: ActionId): string {
    return promptText(this.inputDevice, this.settings.controls.bindings, a);
  }

  onPointerLock(this: Game, locked: boolean): void {
    if (locked) this.everLocked = true;
    // A lock granted after a menu opened would swallow the menu's clicks.
    if (locked && this.mode !== 'playing') {
      this.input.keyboardMouse.releaseLock();
      return;
    }
    // Esc releases the pointer lock before we ever see the key: treat that as "pause".
    if (!locked && this.mode === 'playing' && this.everLocked) this.pauseGame();
    this.updateHint();
  }

  updateHint(this: Game): void {
    const padInUse = this.pads.size > 0;
    const needsClick = this.mode === 'playing' && !this.device.touch && !padInUse && !this.input.keyboardMouse.locked;
    this.hud.setHint(needsClick ? t('jogo.entrada.updateHint.clique_tela_controlar_camera') : null);
  }

  /** Esc / back button: closes the top menu, or pauses / resumes. */
  back(this: Game): void {
    if (this.mode === 'menu') {
      if (this.openMenu === this.evolutionScreen) {
        if (this.evo?.done) this.finishEvolution();
        return;
      }
      this.closeMenu();
      return;
    }
    if (this.controlsScreen.visible) this.closeControls();
    else if (this.settingsPanel.visible) this.closeSettings();
    else if (this.slotScreen.visible) {
      this.slotScreen.hide();
      this.title.show();
    } else if (this.mode === 'paused' && this.treeScreen.visible) this.closeTree();
    else if (this.mode === 'playing') this.pauseGame();
    // The same Esc that released the pointer lock (and paused) must not resume right away.
    else if (this.mode === 'paused' && this.pause.visible && performance.now() - this.pausedAt > 400) this.resume();
  }

  onGlobalKey(this: Game, e: KeyboardEvent): void {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    const code = e.code;
    // Rune minigame: 1-4 are runes, not skills.
    if (this.mode === 'playing' && this.training?.active === 'mente' && /^(Digit|Numpad)[1-4]$/.test(code)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      this.training.pressRune(Number(code.slice(-1)) - 1);
      return;
    }
    const action = actionForCode(this.settings.controls.bindings, code);
    if (this.mode === 'menu') {
      if (this.openMenu === this.evolutionScreen) {
        if ((code === 'Escape' || code === 'Enter' || code === 'Space') && this.evo?.done) {
          e.preventDefault();
          this.finishEvolution();
        }
        return;
      }
      const closesOwn =
        (action === 'bolsa' && this.openMenu === this.inventoryScreen) ||
        (action === 'arvore' && this.openMenu === this.treeScreen) ||
        (action === 'habilidades' && this.openMenu === this.skillScreen) ||
        (action === 'equipamento' && this.openMenu === this.equipScreen) ||
        (action === 'diario' && this.openMenu === this.journal) ||
        (action === 'mapa' && this.openMenu === this.mapScreen) ||
        (action === 'sandbox' && this.openMenu === this.sandboxPanel) ||
        (action === 'foto' && this.openMenu === this.photoMode) ||
        (action === 'receitas' && this.openMenu === this.conteudo.telas.receitas) ||
        (action === 'lore' && this.openMenu === this.conteudo.telas.lore) ||
        (action === 'companheiro' && this.openMenu === this.conteudo.telas.companheiro);
      if (code === 'Escape' || closesOwn) {
        e.preventDefault();
        this.closeMenu();
      } else if (this.openMenu === this.dialog && /^Digit[1-9]$/.test(code)) {
        this.dialog.pickByIndex(Number(code.slice(5)) - 1);
      }
      return;
    }
    if (this.mode === 'playing' && action && action !== 'pausar') {
      e.preventDefault();
      if (!e.repeat) this.onAction(action);
      return;
    }
    if (code === 'Escape' || action === 'pausar') this.back();
  }

  /** Gamepads: P1 uses every pad not taken by another player. Menus get d-pad navigation. */
  pollPads(this: Game, dt: number): { moveX: number; moveY: number; lookX: number; lookY: number; sprint: boolean; jump: boolean; fly: boolean } | null {
    for (const i of GamepadSource.connected()) if (!this.pads.has(i)) this.pads.set(i, new GamepadSource(i));
    let out: ReturnType<Game['pollPads']> = null;
    const key = [...this.pads.keys()].join(',');
    if (key !== this.padKey) {
      this.padKey = key;
      if (this.coopScreen.visible) this.coopScreen.render();
    }
    for (const [index, pad] of this.pads) {
      const f = pad.poll(dt, this.settings.controls.sensitivity);
      const guest = this.guestOnPad(index);
      if (guest) {
        const live = this.mode === 'playing';
        Object.assign(guest.input, {
          moveX: live ? f.moveX : 0,
          moveY: live ? f.moveY : 0,
          lookX: live ? f.lookX : 0,
          lookY: live ? f.lookY : 0,
          sprint: live && f.sprint,
          jump: live && f.jump,
          fly: live && f.fly,
        });
        if (live) for (const a of f.pressed) this.onGuestAction(guest, this.acaoDoControleC2(a, f.moveX, f.moveY, inRing(guest.body.x, guest.body.z)));
        // Start pauses and resumes for everyone; menus stay with J1.
        else if (f.buttons.includes(9)) this.back();
        continue;
      }
      if (f.buttons.length || Math.hypot(f.moveX, f.moveY) > 0.4 || Math.abs(f.rightY) > 0.4) this.setInputDevice('controle');
      if (this.mode === 'playing') {
        for (const a of f.pressed) this.onAction(this.acaoDoControleC2(a, f.moveX, f.moveY, !!this.interactTarget));
        if (f.moveX || f.moveY || f.lookX || f.lookY || f.jump) out = f;
        else out ??= f;
      } else {
        for (const b of f.buttons) this.padNav.button(b);
        this.padNav.sticks(f.moveX, f.moveY, f.rightY, dt);
      }
    }
    return out;
  }

  /** Actions from keys, gamepads, touch buttons and the HUD. */
  onAction(this: Game, action: string, h: Hero = this.p1): void {
    const s = h.session;
    if (!s || this.mode !== 'playing') return;
    if (h === this.p1) this.calmFor = 0;
    if (this.net?.joined && h === this.p1) {
      this.netAction(action);
      return;
    }
    // Downed: only menus and pause.
    if (isDown(h.downState) && (GUEST_ACTIONS.has(action) || action === 'interagir')) return;
    // Emote bar open: the number keys pick an emote instead of attacking.
    const slot = ['atacar', 'magia1', 'magia2', 'habilidade1', 'habilidade2'].indexOf(action);
    if (h === this.p1 && this.emoteBar.open && slot >= 0) {
      this.emoteBar.pick(slot);
      return;
    }
    switch (action as ActionId) {
      case 'emote':
        if (h === this.p1)
          this.emoteBar.toggle(
            this.unlockedEmotes(),
            this.inputDevice === 'toque' ? [] : (['atacar', 'magia1', 'magia2', 'habilidade1', 'habilidade2'] as ActionId[]).map((a) => this.promptOf(a).text),
          );
        else this.playEmote(h, 'acenar');
        break;
      case 'interagir':
        this.interact();
        break;
      case 'bolsa':
        this.openMenuScreen(this.inventoryScreen);
        break;
      case 'atacar':
        this.comandarC2(h, 'L');
        break;
      case 'golpePesado':
        this.comandarC2(h, 'P');
        break;
      case 'aparar':
        this.comandarC2(h, 'aparar');
        break;
      case 'magia1':
      case 'magia2':
      case 'habilidade1':
      case 'habilidade2':
        this.cast(h, ['magia1', 'magia2', 'habilidade1', 'habilidade2'].indexOf(action));
        break;
      case 'esquivar':
        this.comandarC2(h, 'esquivar');
        break;
      case 'travarAlvo':
        this.toggleLock(h);
        h.lockHeld = !!h.lock && h === this.p1 && this.input.keyboardMouse.holding(this.settings.controls.bindings.travarAlvo);
        break;
      case 'foto':
        if (h === this.p1) this.openMenuScreen(this.photoMode);
        break;
      case 'habilidades':
        this.openSkills();
        break;
      case 'equipamento':
        this.openEquip('play');
        break;
      case 'descansar':
        this.toggleRest(h);
        break;
      case 'arvore':
        this.openTree('play');
        break;
      case 'diario':
        this.openMenuScreen(this.journal);
        break;
      case 'mapa':
        this.openMenuScreen(this.mapScreen);
        break;
      case 'receitas':
      case 'lore':
      case 'companheiro':
        this.abrirTelaConteudo(action as 'receitas' | 'lore' | 'companheiro');
        break;
      case 'sandbox':
        if (this.sandbox) this.openSandboxPanel();
        break;
      case 'pausar':
        this.pauseGame();
        break;
      case 'comer':
      case 'beber': {
        const need = action === 'comer' ? 'fome' : 'sede';
        const id = bestConsumable(s, need);
        if (!id) {
          this.toast(action === 'comer' ? t('jogo.entrada.onAction.nada_comer_bolsa') : t('jogo.entrada.onAction.nada_beber_bolsa'), 'warn');
          break;
        }
        const r = consume(s, id);
        this.toast(r.message, r.ok ? 'good' : 'info');
        if (r.ok) this.audio.gulp();
        if (r.ok && h === this.p1) this.count(action === 'comer' ? 'comidas' : 'bebidas');
        break;
      }
      default:
        break;
    }
  }

  /**
   * Fase 32 no controle (todos os 16 botões já têm dono): B parado apara e B com direção esquiva;
   * Y sem nada para interagir é o golpe pesado.
   */
  acaoDoControleC2(this: Game, a: ActionId, moveX: number, moveY: number, temInteracao: boolean): ActionId {
    if (a === 'esquivar' && Math.hypot(moveX, moveY) < 0.25) return 'aparar';
    if (a === 'interagir' && !temInteracao) return 'golpePesado';
    return a;
  }

  /** Accessibility (phase 15): hold-to-lock releases with the key; holding an attack repeats it. */
  updateHolds(this: Game, dt: number): void {
    const h = this.p1;
    const c = this.settings.controls;
    const kb = this.input.keyboardMouse;
    if (h.lockHeld && (!c.lockHold || !h.lock || !kb.holding(c.bindings.travarAlvo))) {
      h.lockHeld = false;
      if (c.lockHold && h.lock) this.toggleLock(h);
    }
    if (!c.holdRepeat || this.mode !== 'playing' || !h.session) return;
    const held = (['atacar', 'magia1', 'magia2', 'habilidade1', 'habilidade2'] as const).find((a) => kb.holding(c.bindings[a]));
    if (!held) {
      this.repeatT = 0.4;
      return;
    }
    this.repeatT -= dt;
    if (this.repeatT <= 0) {
      this.repeatT = 0.4;
      this.onAction(held);
    }
  }
}
