import { canStartNgPlus, ngLevelBonus, startNgPlus } from '../systems/endgame';
import { type CoreId } from '../data/cores';
import { LINEAGES } from '../data/lineages';
import { hatch } from '../systems/monster';
import { baseMods, neutralGenome } from '../systems/body';
import { trackExploration } from '../systems/progression';
import { bushReady, createSession, type Session } from '../systems/session';
import { el } from '../ui/dom';
import { mulberry32 } from '../core/rng';
import { dayOf } from '../systems/training';
import { exportSave, freeSlot, latestSlot, makeSave, readSave, saveSummary, writeSave, type SlotId } from '../systems/save';
import { defaultCheats } from '../systems/sandbox';
import { expireDailies } from '../systems/quests';
import { addToSet, importLegacy } from '../systems/profile';
import { SPAWN, randomSeed } from './comum';
import type { Game } from '../game';

/** Fluxo da partida: título, slots, novo jogo, entrar no mundo, salvar, voltar ao título e Novo Jogo+. Parte da classe Game: os métodos rodam com `this` = o jogo (veja docs/planos/fase-35.md). */
export class FluxoPart {
  refreshTitle(this: Game): void {
    const latest = latestSlot(this.store);
    this.title.setContinue(latest ? saveSummary(readSave(this.store, latest)) : null);
  }

  showTitleScene(this: Game): void {
    const h = this.p1;
    h.body.applyBase(baseMods('bipede'));
    h.body.placeAt(SPAWN.x, SPAWN.z, this.world);
    h.model.setGenome(neutralGenome());
    h.model.root.scale.setScalar(1);
    h.stageScale = 1;
    h.rig.minDistance = 3.5;
    h.rig.maxDistance = 14;
    h.model.root.visible = true;
    h.rig.pitch = 0.22;
    h.rig.distance = 9;
    h.rig.targetHeight = 1.3;
  }

  /** Novo Jogo: the first empty slot; with all three in use, the slot screen asks which one to replace. */
  newGame(this: Game): void {
    const slot = freeSlot(this.store);
    if (slot === null) {
      this.openSlots();
      this.slotScreen.setMessage('Os três slots estão em uso. Escolha qual substituir com "Novo jogo".');
      return;
    }
    this.startNewGame(slot);
  }

  openSlots(this: Game): void {
    this.title.hide();
    this.slotScreen.setMessage('');
    this.slotScreen.show();
  }

  /** Sandbox: continues the sandbox monster, or hatches one. */
  openSandboxGame(this: Game): void {
    if (readSave(this.store, 'sandbox')) this.continueGame('sandbox');
    else this.startNewGame('sandbox');
  }

  startNewGame(this: Game, slot: SlotId): void {
    this.audio.unlock();
    this.pendingSlot = slot;
    this.newGameSeed = randomSeed();
    this.mode = 'creating';
    this.title.hide();
    const h = this.p1;
    h.model.root.visible = false;
    h.body.placeAt(SPAWN.x, SPAWN.z, this.world);
    // Portrait phones: the name panel covers the bottom half, so frame the monster in the top half.
    const portrait = window.innerHeight > window.innerWidth;
    h.rig.pitch = portrait ? 0.05 : 0.12;
    h.rig.distance = portrait ? 6.2 : 4.6;
    h.rig.targetHeight = portrait ? -0.9 : 0.8;
    this.coreSelect.show();
  }

  /** Same seed for the whole new game: going back and picking the same core hatches the same monster. */
  pickCore(this: Game, core: CoreId): void {
    const h = this.p1;
    const m = hatch(core, this.newGameSeed);
    h.session = createSession(m);
    h.slot = this.pendingSlot;
    h.model.setGenome(this.heroGenome(h, m));
    h.model.root.scale.setScalar(1);
    h.stageScale = 1;
    h.model.root.visible = true;
    h.model.celebrate();
    this.audio.jump();
    this.coreSelect.hide();
    this.hatchScreen.present(m);
  }

  beginAdventure(this: Game, name: string): void {
    const h = this.p1;
    const m = h.monster;
    if (!m) return;
    m.name = name;
    trackExploration(m, this.world.biomeAt(SPAWN.x, SPAWN.z), 0, true);
    if (!this.sandbox) {
      this.count('chocados');
      addToSet(this.prof, 'nucleos', m.coreId);
      addToSet(this.prof, 'bases', m.base);
      this.storeProfile();
    }
    this.hatchScreen.hide();
    h.body.placeAt(SPAWN.x, SPAWN.z, this.world);
    this.enterWorld(m.seed);
    const lineage = LINEAGES[m.lineage].name;
    this.toast(`${m.name} chegou ao mundo. Linhagem ${lineage}.`, 'good');
    if (this.sandbox) this.toast('Sandbox: aperte F1 (ou Pausa › Painel) para mudar qualquer coisa.', 'info');
    else this.toast('Fale com o Velho Tomo, à direita da fogueira.', 'info');
    this.saveNow();
  }

  /** Shared by a new adventure and Continuar: camera, wilds, spells, then play. */
  enterWorld(this: Game, seed: number): void {
    this.endFight(false);
    this.bossHinted.clear();
    this.mutationOffer = null;
    const h = this.p1;
    const s = h.requireSession();
    h.rig.pitch = 0.32;
    h.rig.distance = 7.5;
    this.applyStageScale(h);
    h.rig.snapBehind(h.body.facing);
    h.conditions = [];
    if (this.device.touch) document.documentElement.requestFullscreen?.().catch(() => undefined);
    this.combat.start(seed, h.body.x, h.body.z);
    this.hitRng = mulberry32(seed ^ 0xbeef);
    h.resting = false;
    this.evo = null;
    this.saveTimer = 0;
    h.spells = [];
    this.cheats = defaultCheats();
    this.combat.setHitboxes(false);
    this.pause.setSandbox(this.sandbox);
    this.hud.setBadge(this.sandbox ? 'SANDBOX' : null);
    this.refreshSpells(h);
    this.setBushReady((id) => bushReady(s, id));
    this.enterLivingWorld(s);
    this.sistemas.emitir('aoEntrarNoMundo', this);
    this.startPlaying();
  }

  /** Resets the phase 11 trackers for the session that just entered. */
  enterLivingWorld(this: Game, s: Session): void {
    expireDailies(s);
    if (!this.sandbox && importLegacy(this.prof, s.world.achievements, s.monster.name)) this.storeProfile();
    this.wave = null;
    this.syncUpgrades(s);
    this.lastFog = -1;
    this.lastDay = dayOf(s.clock);
    this.nightShown = null;
    this.weatherShown = null;
    this.weatherOverride = null;
    this.escortWarned = false;
    this.worldTimer = 0;
    for (const [id, t] of this.totems) t.setLit(s.world.totems.includes(id));
    this.refreshQuestHud(this.p1);
  }

  /** Continuar: loads a slot (the most recent one by default). */
  continueGame(this: Game, slot: SlotId | null = latestSlot(this.store)): void {
    const data = slot === null ? null : readSave(this.store, slot);
    if (!data || slot === null) {
      this.refreshTitle();
      return;
    }
    this.audio.unlock();
    const h = this.p1;
    h.session = data.session;
    h.slot = slot;
    const m = data.session.monster;
    this.title.hide();
    h.model.setGenome(this.heroGenome(h, m));
    h.model.root.visible = true;
    h.body.applyBase(baseMods(m.base));
    h.body.placeAt(this.world.clampToBounds(data.player.x), this.world.clampToBounds(data.player.z), this.world, data.player.facing);
    this.enterWorld((m.seed ^ Math.floor(data.session.clock)) >>> 0);
    this.toast(`Bem-vindo de volta, ${m.name}!`, 'good');
  }

  /** Writes the save. Safe to call any time: it only saves a monster that is out in the world. */
  saveNow(this: Game): void {
    if (this.mode === 'title' || this.mode === 'creating') return;
    for (const h of this.heroes) {
      const s = h.session;
      if (!s || !h.saves) continue;
      // Fase 31: dentro de um espaço, o save guarda a porta dele no mundo.
      writeSave(this.store, makeSave(s, this.posicaoParaSalvar(h), Date.now()), h.slot);
    }
    this.saveTimer = 0;
  }

  exportSlot(this: Game, slot: SlotId): void {
    const data = readSave(this.store, slot);
    if (!data) return;
    const blob = new Blob([exportSave(data)], { type: 'application/json' });
    const a = el('a', { href: URL.createObjectURL(blob), download: `monster-evolution-slot${slot}.json` });
    document.body.append(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    this.slotScreen.setMessage(`Slot ${slot} exportado.`);
  }

  startPlaying(this: Game): void {
    this.mode = 'playing';
    this.input.setEnabled(true);
    this.hud.setVisible(true);
    this.questHud.setVisible(true);
    this.refreshTouchVisibility();
    if (!this.device.touch) this.input.keyboardMouse.requestLock();
    this.updateHint();
  }

  toTitle(this: Game, showTitle = true): void {
    if (this.session) this.sistemas.emitir('aoSairDoMundo', this);
    if (this.net) this.leaveRoom(true);
    this.closeRemotes('Quem hospeda saiu do jogo.');
    this.saveNow();
    for (const g of this.guests) this.leaveGuest(g.index, true);
    this.duel = null;
    this.evo = null;
    this.mode = 'title';
    for (const h of this.heroes) {
      h.session = null;
      h.conditions = [];
      h.resting = false;
    }
    this.openMenu = null;
    this.input.setEnabled(false);
    this.input.keyboardMouse.releaseLock();
    for (const s of [
      this.pause,
      this.settingsPanel,
      this.controlsScreen,
      this.slotScreen,
      this.coreSelect,
      this.hatchScreen,
      this.dialog,
      this.inventoryScreen,
      this.shopScreen,
      this.evolutionScreen,
      this.treeScreen,
      this.skillScreen,
      this.equipScreen,
      this.forgeScreen,
      this.journal,
      this.achievementsScreen,
      this.mapScreen,
      this.sandboxPanel,
    ])
      s.hide();
    this.questHud.setVisible(false);
    this.pipo.visible = false;
    this.weatherFx.set('limpo');
    for (const t of this.totems.values()) t.setLit(false);
    this.training?.cancel();
    this.hud.setVisible(false);
    this.hud.setPrompt(null, null);
    this.tipBox.close();
    this.toasts.clear();
    this.combat.clear();
    this.cheats = defaultCheats();
    this.combat.setHitboxes(false);
    this.refreshTouchVisibility();
    this.setBushReady(() => true);
    this.showTitleScene();
    this.refreshTitle();
    if (showTitle) this.title.show();
  }

  /** Novo Jogo+: asked in the game's own box, from the pause menu. */
  askNgPlus(this: Game): void {
    const s = this.p1.session;
    if (!s || !canStartNgPlus(s)) return;
    this.confirmBox.ask(
      `Novo Jogo+ (ciclo ${s.world.ng + 1})`,
      `As missões, a reputação e os chefes recomeçam, com selvagens ${ngLevelBonus(s.world.ng + 1)} níveis acima e mais vida. ${s.monster.name} mantém nível, corpo, habilidades, equipamento, bolsa e Brilhos; o mapa, os totens, o bestiário, as conquistas, o recorde das Fendas e as obras das aldeias ficam.`,
      'Começar o Novo Jogo+',
      () => this.beginNgPlus(),
    );
    this.openFromPause(this.confirmBox);
  }

  beginNgPlus(this: Game): void {
    const h = this.p1;
    const s = h.session;
    if (!s || !canStartNgPlus(s)) return;
    this.closeMenu();
    this.endFight(false);
    this.endRift(false, null);
    const cycle = startNgPlus(s);
    this.cancelWave(null);
    this.syncUpgrades(s);
    this.debugClearWilds();
    h.body.placeAt(SPAWN.x, SPAWN.z, this.world);
    h.warp++;
    const p = h.body;
    this.combat.effects.ring(p.x, p.y, p.z, 6, 0xffd36b, 0.9);
    this.combat.effects.particles.emit({
      x: p.x,
      y: p.y,
      z: p.z,
      color: 0xffd36b,
      count: 70,
      speed: 2.6,
      shape: 'espiral',
      radius: 1.5,
      life: [1.2, 1.8],
      size: [0.16, 0.3],
    });
    this.refreshQuestHud(h);
    this.toast(`Novo Jogo+ ${cycle}: o mundo ficou mais forte. Fale com o Velho Tomo para recomeçar a história.`, 'good', 'todos');
    this.saveNow();
  }
}
