import * as THREE from 'three';
import { circulosReservados } from '../world/reservas';
import { colisoresDasEntradas } from '../render/mapa31Render';
import { RIFT } from '../systems/endgame';
import { defaultSettings } from '../core/settings';
import { InputManager } from '../input/input';
import { KeyboardMouse } from '../input/keyboardMouse';
import { TouchControls } from '../input/touchControls';
import { type ActionId } from '../input/bindings';
import { GamepadSource } from '../input/gamepad';
import { DecorField, PropField } from '../render/scenery';
import { buildWaterMesh } from '../render/terrainMesh';
import { ChunkStreamer } from '../render/chunkStreamer';
import { loadRadiusFor } from '../world/chunks';
import { BushField, VeinField } from '../render/villageModels';
import { baseMods } from '../systems/body';
import { effectiveAffinity, useSlot } from '../systems/session';
import { CoreSelectScreen } from '../ui/coreSelect';
import { HatchScreen } from '../ui/hatchScreen';
import { Hud } from '../ui/hud';
import { InventoryScreen } from '../ui/inventoryScreen';
import { PauseMenu } from '../ui/pauseMenu';
import { SettingsPanel } from '../ui/settingsPanel';
import { ShopScreen } from '../ui/shopScreen';
import { TitleScreen } from '../ui/titleScreen';
import { CombatScene } from '../combatScene';
import { BOSS_IDS } from '../data/bosses';
import { DUEL_RING } from '../systems/coop';
import { CoopScreen } from '../ui/coopScreen';
import { TrainingField } from '../trainingField';
import { equip as equipSkill, learn as learnSkill, respec as respecSkills, respecCost } from '../systems/skills';
import { SkillScreen } from '../ui/skillScreen';
import { EquipScreen } from '../ui/equipScreen';
import { ForgeScreen } from '../ui/forgeScreen';
import { craft, equipGear, fuseRunes, salvage, socketRune, unequipGear, unsocketRune } from '../systems/gear';
import { generateVeins } from '../world/veins';
import { deviceOfPointer } from '../input/prompts';
import { ControlsScreen } from '../ui/controlsScreen';
import { TIPS_KEY } from '../systems/tips';
import { formHint } from '../systems/evolution';
import { deleteSave, importSave, listSlots, writeSave } from '../systems/save';
import { EvolutionScreen } from '../ui/evolutionScreen';
import { TreeScreen } from '../ui/treeScreen';
import { SlotScreen } from '../ui/slotScreen';
import { SandboxPanel } from '../ui/sandboxPanel';
import { generateBushes } from '../world/bushes';
import { generateProps, PropGrid } from '../world/props';
import { BOARD, BOSS_ARENAS, TOTEM_IDS, TOTEMS, VILLAGE_IDS, VILLAGES } from '../data/places';
import { abandonQuest, questTarget } from '../systems/quests';
import { profileSummary, timeline } from '../systems/achievements';
import { AchievementsScreen } from '../ui/achievementsScreen';
import { biomaMigratorioEm } from '../systems/ecologia';
import { QuestHud } from '../ui/questHud';
import { JournalScreen } from '../ui/journalScreen';
import { MapScreen } from '../ui/mapScreen';
import { SPAWN } from './comum';
import type { QualityPreset } from '../core/quality';
import type { Game } from '../game';

import { t as tr } from '../i18n';
/** Montagem do jogo: o que o construtor de Game cria, em etapas, na mesma ordem de antes (fase 35). */
export class MontagemPart {
  /** O mundo fixo: árvores e pedras (menos onde há lugares), arbustos, veios, blocos do mapa, aldeias, Fenda e altares. */
  montarMundo(this: Game, preset: QualityPreset): void {
    // Trees and rocks give way to the villages, the totems and the board.
    const clear = [
      ...VILLAGE_IDS.map((id) => ({ x: VILLAGES[id].x, z: VILLAGES[id].z, r: VILLAGES[id].radius + 2 })),
      ...TOTEM_IDS.map((id) => ({ ...TOTEMS[id], r: 3.5 })),
      { ...BOARD, r: 3 },
      ...BOSS_IDS.map((id) => ({ ...BOSS_ARENAS[id], r: 5 })),
      { ...DUEL_RING, r: DUEL_RING.r + 1.5 },
      { x: RIFT.x, z: RIFT.z, r: 7 },
      // Fase 31: entradas de masmorra, Toca, arenas e ninhos (src/world/reservas.ts).
      ...circulosReservados(),
    ];
    const props = generateProps(this.world).filter((pr) => !clear.some((c) => Math.hypot(pr.x - c.x, pr.z - c.z) < c.r));
    this.bushes = generateBushes(this.world);
    this.bushField = new BushField(this.bushes);
    this.veins = generateVeins(this.world);
    this.veinField = new VeinField(this.veins);
    // Fase 31: os pilares das masmorras e o monte da Toca também barram o corpo.
    const bocas = colisoresDasEntradas().map((c) => ({ kind: 'rocha' as const, x: c.x, y: 0, z: c.z, scale: 1, rotation: 0, radius: c.r }));
    this.grid = new PropGrid([...props, ...this.villageColliders(), ...bocas]);
    this.streamer = new ChunkStreamer(this.world, this.grid, {
      loadRadius: loadRadiusFor(preset.viewDistance),
      propDetail: preset.propDetail,
      view: preset.viewDistance,
      keepOut: (x, z) => clear.some((c) => Math.hypot(x - c.x, z - c.z) < c.r),
    });
    this.decor = new DecorField(this.world, preset.decorRadiusCells);
    this.propField = new PropField(props, preset.propDetail, preset.viewDistance);
    this.blobShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.75, 20).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false }),
    );
    this.gfx.scene.add(
      this.streamer.group,
      buildWaterMesh(this.world),
      this.propField.group,
      this.decor.group,
      this.bushField.group,
      this.veinField.group,
      this.forgeModel,
      this.p1.model.root,
      this.blobShadow,
    );
    this.buildVillage();
    this.riftModel.position.set(RIFT.x, this.world.heightAt(RIFT.x, RIFT.z), RIFT.z);
    this.gfx.scene.add(this.riftModel);
    this.buildWorldPlaces();
  }

  /** A cena de combate (selvagens, magias, efeitos) e os ganchos dela para o jogo. */
  montarCombate(this: Game): void {
    this.combat = new CombatScene(
      {
        heightAt: (x, z) => this.world.heightAt(x, z),
        slopeAt: (x, z) => this.world.slopeAt(x, z),
        biomeAt: (x, z) => this.world.biomeAt(x, z),
        spawnBiomeAt: (x, z) => biomaMigratorioEm(this.world, x, z, this.session?.clock ?? 0),
        waterLevel: this.world.waterLevel,
        limit: this.world.limit,
        resolve: (x, z, r) => this.grid.resolve(x, z, r),
      },
      this.overlay,
      { x: SPAWN.x, z: SPAWN.z },
      {
        spellHit: (spell, w, owner) => this.spellHit(this.heroAt(owner), spell, w),
        bite: (w, raw, target) => this.onBite(this.heroAt(target), w, raw),
        windup: (w) => {
          this.audio.growl();
          this.avisoDoSelvagemC2(w);
        },
        defeated: (w, by) => this.onWildDefeated(w, by),
        hitSound: (crit) => this.audio.hit(crit),
        bossStep: (w, dt) => this.bossStep(w, dt),
        heroHit: (spell, owner, target) => this.duelSpell(owner, target, spell),
        fx: (fx) => {
          if (this.remoteLinks.size && this.lanFx.length < 80) this.lanFx.push(fx);
        },
        // Fase 32 (Combate 2.0): bandos, chefes novos e a guarda do escudeiro.
        wildCtx: (w, base) => this.contextoDaIaC2(w, base),
        beforeHit: (w, hit, by) => this.antesDoGolpeC2(w, hit, by),
        spawned: (w) => this.aoNascerC2(w),
      },
    );
    this.gfx.scene.add(this.combat.group);
    this.combat.zones = VILLAGE_IDS.map((id) => ({ x: VILLAGES[id].x, z: VILLAGES[id].z, r: VILLAGES[id].radius }));
  }

  /** Botões de toque, mouse e teclado. */
  montarEntrada(this: Game, canvas: HTMLCanvasElement): void {
    const touch = new TouchControls((action) => this.onAction(action));
    for (const [cls, label, action] of [
      ['tc-attack', '💥', 'atacar'],
      ['tc-spell1', '✦', 'magia1'],
      ['tc-spell2', '✦', 'magia2'],
      ['tc-skill1', '✦', 'habilidade1'],
      ['tc-skill2', '✦', 'habilidade2'],
      ['tc-dodge', '💨', 'esquivar'],
      ['tc-parry', '🛡', 'aparar'],
      ['tc-heavy', '🔨', 'golpePesado'],
      ['tc-rest', '💤', 'descansar'],
      ['tc-emote', '😀', 'emote'],
    ] as const) {
      this.touchButtons.set(action, touch.addButton(cls, label, action));
    }
    // Mouse buttons while the pointer is captured: left = golpe leve, middle = golpe pesado, right = first spell.
    canvas.addEventListener('mousedown', (e) => {
      if (this.mode !== 'playing' || !this.input.keyboardMouse.locked) return;
      if (e.button === 0) this.onAction('atacar');
      else if (e.button === 1) this.onAction('golpePesado');
      else if (e.button === 2) this.onAction('magia1');
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    const km = new KeyboardMouse(canvas, (locked) => this.onPointerLock(locked));
    this.input = new InputManager(km, touch);
  }

  /** Todas as telas e o HUD, na ordem de camadas da interface, e o campo de treino. */
  montarTelas(this: Game, uiRoot: HTMLElement): void {
    this.title = new TitleScreen({
      onNewGame: () => this.newGame(),
      onContinue: () => this.continueGame(),
      onSettings: () => this.openSettings('title'),
      onControls: () => this.openControls('title'),
      onSlots: () => this.openSlots(),
      onSandbox: () => this.openSandboxGame(),
      onJoinRoom: () => this.openLanJoin(),
    });
    this.slotScreen = new SlotScreen({
      list: () => listSlots(this.store),
      play: (slot) => {
        this.slotScreen.hide();
        this.continueGame(slot);
      },
      fresh: (slot) => {
        this.slotScreen.hide();
        this.startNewGame(slot);
      },
      remove: (slot) => {
        deleteSave(this.store, slot);
        this.refreshTitle();
      },
      exportSlot: (slot) => this.exportSlot(slot),
      importInto: (slot, text) => {
        const data = importSave(text);
        if (!data) return false;
        writeSave(this.store, data, slot);
        // Fase 38: os recordes que o save traz entram no placar do aparelho.
        this.mesclarPlacarDoSave(data.session);
        this.refreshTitle();
        return true;
      },
      back: () => {
        this.slotScreen.hide();
        this.title.show();
      },
    });
    this.refreshTitle();
    this.coreSelect = new CoreSelectScreen({ onPick: (core) => this.pickCore(core), onBack: () => this.toTitle() });
    this.hatchScreen = new HatchScreen({
      onConfirm: (name) => this.beginAdventure(name),
      onBody: () => {
        const h = this.p1;
        const m = h.monster;
        if (!m) return;
        h.model.setGenome(this.heroGenome(h, m));
        h.body.applyBase(baseMods(m.base));
        h.model.celebrate();
      },
      onBack: () => {
        this.hatchScreen.hide();
        this.p1.model.root.visible = false;
        this.coreSelect.show();
      },
    });
    this.pause = new PauseMenu({
      onResume: () => this.resume(),
      onSettings: () => this.openSettings('pause'),
      onTree: () => this.openTree('pause'),
      onSkills: () => this.openSkills('pause'),
      onEquip: () => this.openEquip('pause'),
      onJournal: () => this.openFromPause(this.journal),
      onAchievements: () => this.openFromPause(this.achievementsScreen),
      onMap: () => this.openFromPause(this.mapScreen),
      onPhoto: () => this.openFromPause(this.photoMode),
      onNgPlus: () => this.askNgPlus(),
      onCoop: () => this.openFromPause(this.coopScreen),
      onQuit: () => this.toTitle(),
      onControls: () => this.openControls('pause'),
      onEmotes: () => {
        this.resume();
        if (!this.emoteBar.open) this.onAction('emote');
      },
      onSandbox: () => {
        if (this.sandbox && this.session) this.openFromPause(this.sandboxPanel);
      },
    });
    this.settingsPanel = new SettingsPanel({
      get: () => this.settings,
      change: (next) => this.applySettings(next),
      reset: () => {
        this.applySettings(defaultSettings(this.device));
        this.settingsPanel.render();
      },
      close: () => this.closeSettings(),
      openControls: () => this.openControls('settings'),
      resetTips: () => {
        this.tipsSeen.clear();
        this.store.set(TIPS_KEY, '[]');
        this.playSeconds = 0;
        this.toast(tr('jogo.montagem.montarTelas.dicas_vao_aparecer_novo'), 'info');
      },
    });
    this.controlsScreen = new ControlsScreen({
      bindings: () => this.settings.controls.bindings,
      device: () => this.inputDevice,
      onRemap: () => {
        this.controlsScreen.hide();
        this.controlsReturn = 'settings';
        this.settingsPanel.show();
      },
      close: () => this.closeControls(),
    });
    this.inventoryScreen = new InventoryScreen({
      get: () => this.p1.requireSession(),
      use: (slot) => useSlot(this.p1.requireSession(), slot),
      changed: () => this.audio.click(),
      close: () => this.closeMenu(),
    });
    this.shopScreen = new ShopScreen({
      get: () => this.p1.requireSession(),
      changed: () => this.audio.click(),
      close: () => this.closeMenu(),
    });
    this.evolutionScreen = new EvolutionScreen(() => this.finishEvolution());
    this.treeScreen = new TreeScreen(
      () => this.p1.requireSession(),
      (sp) => formHint(sp),
      () => this.closeTree(),
    );
    this.skillScreen = new SkillScreen({
      get: () => {
        const s = this.p1.requireSession();
        return { monster: s.monster, affinity: effectiveAffinity(s), free: this.sandbox, wallet: s.wallet };
      },
      keys: () => (['magia1', 'magia2', 'habilidade1', 'habilidade2'] as ActionId[]).map((a) => this.promptOf(a).text),
      learn: (id) => {
        const s = this.p1.requireSession();
        if (learnSkill(s.monster, id, effectiveAffinity(s))) {
          this.audio.click();
          this.refreshSpells(this.p1, true);
          this.skillScreen.render();
          this.skillScreen.note(tr('jogo.montagem.montarTelas.aprendido'));
          this.saveNow();
        }
      },
      equip: (id, slot) => {
        const s = this.p1.requireSession();
        if (equipSkill(s.monster, id, slot, effectiveAffinity(s))) {
          this.audio.click();
          this.refreshSpells(this.p1, true);
          this.skillScreen.render();
        }
      },
      respec: () => {
        const s = this.p1.requireSession();
        const cost = this.sandbox ? 0 : respecCost(s.monster);
        if (s.wallet < cost) return;
        s.wallet -= cost;
        const back = respecSkills(s.monster, effectiveAffinity(s));
        this.refreshSpells(this.p1, true);
        this.skillScreen.render();
        this.skillScreen.note(
          tr('jogo.montagem.montarTelas.ponto_s_devolvido_s', { n: back, valor: cost ? tr('jogo.montagem.montarTelas.por_brilhos', { cost }) : '' }),
        );
        this.audio.click();
        this.saveNow();
      },
      close: () => this.closeSkills(),
    });
    this.equipScreen = new EquipScreen({
      get: () => ({ session: this.p1.requireSession(), free: this.sandbox, dual: baseMods(this.p1.requireSession().monster.base).dualWeapon }),
      equip: (uid, slot) => this.gearAction(equipGear(this.p1.requireSession().gear, uid, slot)),
      unequip: (slot) => this.gearAction(unequipGear(this.p1.requireSession().gear, slot)),
      socket: (uid, i, rune) => this.gearAction(socketRune(this.p1.requireSession(), uid, i, rune)),
      unsocket: (uid, i) => this.gearAction(unsocketRune(this.p1.requireSession(), uid, i, this.sandbox)),
      close: () => this.closeEquip(),
    });
    this.forgeScreen = new ForgeScreen({
      get: () => ({ session: this.p1.requireSession(), free: this.sandbox }),
      craft: (id) => {
        const r = craft(this.p1.requireSession(), id, this.hitRng, this.sandbox);
        this.forgeAction(r);
        if (r.item) {
          this.audio.defeat();
          this.questEvents({ type: 'forge', rarity: r.item.rarity });
        }
      },
      fuse: (rune) => this.forgeAction(fuseRunes(this.p1.requireSession(), rune, this.sandbox)),
      salvage: (uid) => this.forgeAction(salvage(this.p1.requireSession(), uid)),
      close: () => this.closeMenu(),
    });
    this.questHud = new QuestHud(() => this.onAction('diario'));
    this.journal = new JournalScreen({
      get: () => this.p1.requireSession(),
      track: (id) => {
        this.p1.requireSession().world.tracked = id;
        this.journal.render();
        this.refreshQuestHud(this.p1);
      },
      abandon: (id) => {
        if (abandonQuest(this.p1.requireSession(), id)) {
          this.toast(tr('jogo.montagem.montarTelas.missao_abandonada_pode_aceitar'), 'info');
          this.journal.render();
          this.saveNow();
        }
      },
      openAchievements: () => this.openMenuScreen(this.achievementsScreen),
      recent: () => {
        const sum = profileSummary(this.prof);
        const last = timeline(this.prof)
          .slice(-5)
          .reverse()
          .map((e) => ({ icon: e.def.icon, name: e.def.name }));
        return { count: sum.count, total: sum.total, points: sum.points, last };
      },
      close: () => this.closeMenu(),
    });
    this.achievementsScreen = new AchievementsScreen({
      get: () => ({ s: this.p1.session, p: this.prof }),
      choose: (kind, id) => this.chooseCosmetic(kind, id),
      close: () => this.closeMenu(),
    });
    this.coopScreen = new CoopScreen({
      get: () => this.coopView(),
      join: (source, pad) => this.joinGuest(source, pad),
      leave: (index) => this.leaveGuest(index),
      lan: () => this.openLanHost(),
      close: () => this.closeMenu(),
    });
    this.mapScreen = new MapScreen({
      get: () => {
        const s = this.p1.requireSession();
        const p = this.p1.body;
        return { world: s.world, player: { x: p.x, z: p.z, facing: p.facing }, target: s.world.tracked ? questTarget(s, s.world.tracked) : null };
      },
      paintTerrain: (ctx, size) => this.paintMap(ctx, size),
      travel: (t) => this.fastTravel(t),
      close: () => this.closeMenu(),
    });
    this.sandboxPanel = new SandboxPanel(
      () => this.sandboxSections(),
      () => this.closeMenu(),
    );
    this.hud = new Hud(
      () => this.pauseGame(),
      () => this.onAction('bolsa'),
    );
    uiRoot.append(
      this.overlay.root,
      this.emoteBar.root,
      this.hud.root,
      this.questHud.root,
      this.bossBar.root,
      this.coopHud.root,
      this.toasts.root,
      this.tipBox.root,
      this.lanScreen.root,
      this.photoMode.root,
      this.confirmBox.root,
      this.actionBar.root,
      this.input.touch.root,
      this.title.root,
      this.slotScreen.root,
      this.coreSelect.root,
      this.hatchScreen.root,
      this.dialog.root,
      this.inventoryScreen.root,
      this.shopScreen.root,
      this.pause.root,
      this.settingsPanel.root,
      this.controlsScreen.root,
      this.evolutionScreen.root,
      this.treeScreen.root,
      this.skillScreen.root,
      this.equipScreen.root,
      this.forgeScreen.root,
      this.journal.root,
      this.achievementsScreen.root,
      this.mapScreen.root,
      this.coopScreen.root,
      this.sandboxPanel.root,
    );
    this.questHud.setVisible(false);
    this.training = new TrainingField(
      {
        heightAt: (x, z) => this.world.heightAt(x, z),
        overlay: this.overlay,
        sound: (k) => (k === 'good' ? this.audio.click() : k === 'bad' ? this.audio.denied() : k === 'start' ? this.audio.jump() : this.audio.step()),
        finish: (id, score, element) => this.finishTraining(id, score, element),
      },
      uiRoot,
      (k) => this.training?.pressRune(k),
    );
    this.gfx.scene.add(this.training.group);
  }

  /** Eventos da janela: áudio no primeiro gesto, teclas, dispositivo de entrada, controles, visibilidade. */
  ligarEventos(this: Game, uiRoot: HTMLElement): void {
    // Audio may only start after a user gesture.
    const unlock = () => {
      this.audio.unlock();
      this.audio.startMusic();
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    uiRoot.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('button')) this.audio.click();
    });

    window.addEventListener('keydown', (e) => this.onGlobalKey(e));
    window.addEventListener('keydown', () => this.setInputDevice('teclado'), true);
    window.addEventListener(
      'pointerdown',
      (e) => {
        const d = deviceOfPointer(e.pointerType);
        if (d) this.setInputDevice(d);
      },
      true,
    );
    window.addEventListener('mousemove', (e) => {
      if (Math.abs(e.movementX) + Math.abs(e.movementY) > 8) this.setInputDevice('teclado');
    });
    window.addEventListener('resize', () => this.gfx.resize());
    window.addEventListener('gamepadconnected', (e) => {
      this.pads.set(e.gamepad.index, this.pads.get(e.gamepad.index) ?? new GamepadSource(e.gamepad.index));
      this.toast(tr('jogo.montagem.ligarEventos.controle_conectado', { valor: e.gamepad.index + 1 }), 'info');
    });
    window.addEventListener('gamepaddisconnected', (e) => {
      this.pads.delete(e.gamepad.index);
      if (this.mode === 'playing') this.pauseGame();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.mode === 'playing') this.pauseGame();
      if (document.hidden) this.saveNow();
    });
    window.addEventListener('pagehide', () => this.saveNow());
  }
}
