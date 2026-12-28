import * as THREE from 'three';
import { AudioEngine } from './audio/audioEngine';
import { FpsMeter, startLoop } from './core/loop';
import { damp, smoothstep, wrapAngle } from './core/math';
import { QUALITY_PRESETS } from './core/quality';
import {
  defaultSettings,
  saveSettings,
  touchControlsVisible,
  type DeviceInfo,
  type Settings,
} from './core/settings';
import type { KeyValueStore } from './core/storage';
import type { CoreId } from './data/cores';
import { STAT_LABEL, type StatId } from './data/elements';
import { BUFF_LABEL, isItemId, ITEMS } from './data/items';
import { LINEAGES } from './data/lineages';
import {
  CAMPFIRE,
  GUIDE_GIFT,
  GUIDE_INTRO,
  GUIDE_TIPS,
  MERCHANT_GREETING,
  NPCS,
  type NpcId,
} from './data/npcs';
import { CameraRig } from './entities/cameraRig';
import { PlayerBody } from './entities/player';
import { InputManager } from './input/input';
import { KeyboardMouse } from './input/keyboardMouse';
import { TouchControls } from './input/touchControls';
import { GameRenderer } from './render/gameRenderer';
import { MonsterModel, NEUTRAL_LOOK } from './render/monsterModel';
import { buildPropMeshes, DecorField } from './render/scenery';
import { buildTerrainMesh, buildWaterMesh } from './render/terrainMesh';
import { animateNpc, buildNpc, BushField, Campfire } from './render/villageModels';
import { addItem } from './systems/inventory';
import { hatch, speciesOf, walkSpeedFor, type MonsterState } from './systems/monster';
import { addXp, trackExploration } from './systems/progression';
import {
  bestConsumable,
  bushReady,
  consume,
  createSession,
  effectiveAffinity,
  effectiveStats,
  harvestBush,
  takeGuideGift,
  tickBuffs,
  toleranceMods,
  useSlot,
  type Session,
} from './systems/session';
import {
  reviveAfterFaint,
  speedMultiplier,
  stepSurvival,
  type Condition,
  type Environment,
} from './systems/survival';
import { CoreSelectScreen } from './ui/coreSelect';
import { DialogBox, type DialogOption } from './ui/dialogBox';
import { el, type Screen } from './ui/dom';
import { HatchScreen } from './ui/hatchScreen';
import { Hud } from './ui/hud';
import { InventoryScreen } from './ui/inventoryScreen';
import { PauseMenu } from './ui/pauseMenu';
import { SettingsPanel } from './ui/settingsPanel';
import { ShopScreen } from './ui/shopScreen';
import { TitleScreen } from './ui/titleScreen';
import { Toasts, type ToastKind } from './ui/toast';
import { WorldOverlay } from './ui/worldOverlay';
import { BIOMES } from './world/biomes';
import { CombatScene } from './combatScene';
import { mulberry32, type Rng } from './core/rng';
import { INVESTIDA, type SpellDef } from './data/spells';
import { WILD_SPECIES, WILD_IDS, type WildSpeciesId } from './data/wild';
import {
  castBlock,
  critChance,
  elementMultiplier,
  ENERGY_REGEN,
  growAffinity,
  knownSpells,
  maxEnergyFor,
  meleePower,
  REST,
  rollHit,
  rollRewards,
  spellPower,
  train,
  TRAINING,
} from './systems/combat';
import type { WildState } from './systems/wild';
import { ActionBar, type ActionSlot, type SlotState } from './ui/actionBar';
import { evolutionPlan, evolve, formHint, type EvolutionPlan } from './systems/evolution';
import { makeSave, readSave, saveSummary, writeSave } from './systems/save';
import { EvolutionScreen } from './ui/evolutionScreen';
import { TreeScreen } from './ui/treeScreen';
import { generateBushes, type Bush } from './world/bushes';
import { generateProps, PropGrid, type Prop } from './world/props';
import { DEFAULT_WORLD, WorldField } from './world/worldField';

export type GameMode = 'title' | 'creating' | 'playing' | 'paused' | 'menu';

const STEP_DISTANCE = 1.7;
const AUTOSAVE_EVERY = 20;
/** Model size per evolution stage. */
const STAGE_SCALE = [1, 1.35, 1.75];
const EVOLVE_REVEAL = 2.6;
/** Speed used to turn movement into "exertion" for hunger and thirst. */
const NOMINAL_WALK = 6;
const NPC_REACH = 3.2;
const CAMPFIRE_MAX_C = 28;
const BUSH_REACH = 2.4;
/** Where the monster hatches and wakes after fainting: facing the campfire. */
export const SPAWN = { x: 0, z: 4 };

/** Message shown when a condition starts. */
const CONDITION_TOAST: Partial<Record<Condition, [string, ToastKind]>> = {
  faminto: ['Está com fome. Coma algo da bolsa (F).', 'warn'],
  inanicao: ['Inanição! Está perdendo vida.', 'bad'],
  sedento: ['Está com sede. Beba (G) ou entre num lago.', 'warn'],
  desidratado: ['Desidratado! Está perdendo vida. Procure água.', 'bad'],
  frio: ['Está com frio. A regeneração caiu.', 'warn'],
  hipotermia: ['Hipotermia! Saia do frio.', 'bad'],
  calor: ['Está com calor. A sede aumenta.', 'warn'],
  hipertermia: ['Superaquecido! Procure água ou um lugar fresco.', 'bad'],
};

type Interactable = { kind: 'npc'; id: NpcId } | { kind: 'bush'; bush: Bush };

const randomSeed = (): number => {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0];
};

/** Air temperature with the campfire: it warms up to a cosy 28 °C, never hotter. */
export function airTemperature(ambientC: number, x: number, z: number): number {
  const d = Math.hypot(x - CAMPFIRE.x, z - CAMPFIRE.z);
  const warmth = CAMPFIRE.warmth * (1 - smoothstep(CAMPFIRE.radius * 0.4, CAMPFIRE.radius, d));
  return warmth > 0 && ambientC < CAMPFIRE_MAX_C ? Math.min(CAMPFIRE_MAX_C, ambientC + warmth) : ambientC;
}

/** Wires world, player, camera, rendering, input, audio and menus together. */
export class Game {
  mode: GameMode = 'title';
  private settings: Settings;
  private readonly world = new WorldField(DEFAULT_WORLD);
  private readonly grid: PropGrid;
  private readonly player = new PlayerBody();
  private readonly rig = new CameraRig();
  private readonly gfx: GameRenderer;
  private terrain: THREE.Mesh;
  private terrainSegments: number;
  private readonly decor: DecorField;
  private readonly model = new MonsterModel();
  private readonly blobShadow: THREE.Mesh;
  private readonly bushes: Bush[];
  private readonly bushField: BushField;
  private readonly campfire = new Campfire();
  private readonly npcModels = new Map<NpcId, THREE.Group>();
  private readonly input: InputManager;
  private readonly audio = new AudioEngine();
  private readonly title: TitleScreen;
  private readonly coreSelect: CoreSelectScreen;
  private readonly hatchScreen: HatchScreen;
  private readonly pause: PauseMenu;
  private readonly settingsPanel: SettingsPanel;
  private readonly inventoryScreen: InventoryScreen;
  private readonly shopScreen: ShopScreen;
  private readonly dialog = new DialogBox();
  private readonly evolutionScreen: EvolutionScreen;
  private readonly treeScreen: TreeScreen;
  private treeFrom: 'pause' | 'play' = 'play';
  private evo: { t: number; plan: EvolutionPlan; revealed: boolean; pulse: number } | null = null;
  private saveTimer = 0;
  private stageScale = 1;
  private readonly hud: Hud;
  private readonly overlay = new WorldOverlay();
  private readonly toasts = new Toasts();
  private readonly combat: CombatScene;
  private readonly actionBar = new ActionBar((a) => this.onAction(a));
  private readonly touchButtons = new Map<string, HTMLButtonElement>();
  private hitRng: Rng = mulberry32(7);
  private resting = false;
  private spells: SpellDef[] = [];
  private readonly fps = new FpsMeter();
  private session: Session | null = null;
  private openMenu: Screen | null = null;
  private interactTarget: Interactable | null = null;
  private newGameSeed = 0;
  private conditions: Condition[] = [];
  private settingsReturn: 'title' | 'pause' = 'title';
  private stepDistance = 0;
  private hudTimer = 0;
  private bushTimer = 0;
  private time = 0;
  private wasInWater = false;
  private everLocked = false;
  private pausedAt = 0;

  constructor(
    canvas: HTMLCanvasElement,
    uiRoot: HTMLElement,
    private readonly store: KeyValueStore,
    private readonly device: DeviceInfo,
    initialSettings: Settings,
  ) {
    this.settings = initialSettings;
    const preset = QUALITY_PRESETS[initialSettings.graphics.quality];

    this.gfx = new GameRenderer(canvas, preset);
    this.terrainSegments = preset.terrainSegments;
    this.terrain = buildTerrainMesh(this.world, this.terrainSegments);
    const props = generateProps(this.world);
    this.bushes = generateBushes(this.world);
    this.bushField = new BushField(this.bushes);
    this.grid = new PropGrid([...props, ...this.villageColliders()]);
    this.decor = new DecorField(this.world, preset.decorRadiusCells);
    this.blobShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.75, 20).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false }),
    );
    this.gfx.scene.add(
      this.terrain,
      buildWaterMesh(this.world),
      buildPropMeshes(props),
      this.decor.group,
      this.bushField.group,
      this.model.root,
      this.blobShadow,
    );
    this.buildVillage();
    this.combat = new CombatScene(
      {
        heightAt: (x, z) => this.world.heightAt(x, z),
        slopeAt: (x, z) => this.world.slopeAt(x, z),
        biomeAt: (x, z) => this.world.biomeAt(x, z),
        waterLevel: this.world.waterLevel,
        limit: this.world.limit,
        resolve: (x, z, r) => this.grid.resolve(x, z, r),
      },
      this.overlay,
      { x: SPAWN.x, z: SPAWN.z },
      {
        spellHit: (spell, w) => this.spellHit(spell, w),
        bite: (w, raw) => this.onBite(w, raw),
        windup: () => this.audio.growl(),
        defeated: (w) => this.onDefeated(w),
        hitSound: (crit) => this.audio.hit(crit),
      },
    );
    this.gfx.scene.add(this.combat.group);

    const touch = new TouchControls((action) => this.onAction(action));
    for (const [cls, label, action] of [
      ['tc-attack', '💥', 'atacar'],
      ['tc-spell1', '✦', 'magia1'],
      ['tc-spell2', '✦', 'magia2'],
      ['tc-rest', '💤', 'descansar'],
    ] as const) {
      this.touchButtons.set(action, touch.addButton(cls, label, action));
    }
    // Mouse buttons while the pointer is captured: left = Investida, right = first spell.
    canvas.addEventListener('mousedown', (e) => {
      if (this.mode !== 'playing' || !this.input.keyboardMouse.locked) return;
      if (e.button === 0) this.onAction('atacar');
      else if (e.button === 2) this.onAction('magia1');
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    const km = new KeyboardMouse(canvas, (locked) => this.onPointerLock(locked));
    this.input = new InputManager(km, touch);

    this.title = new TitleScreen({
      onNewGame: () => this.newGame(),
      onContinue: () => this.continueGame(),
      onSettings: () => this.openSettings('title'),
    });
    this.title.setContinue(saveSummary(readSave(store)));
    this.coreSelect = new CoreSelectScreen({ onPick: (core) => this.pickCore(core), onBack: () => this.toTitle() });
    this.hatchScreen = new HatchScreen({
      onConfirm: (name) => this.beginAdventure(name),
      onBack: () => {
        this.hatchScreen.hide();
        this.model.root.visible = false;
        this.coreSelect.show();
      },
    });
    this.pause = new PauseMenu(
      {
        onResume: () => this.resume(),
        onSettings: () => this.openSettings('pause'),
        onTree: () => this.openTree('pause'),
        onQuit: () => this.toTitle(),
      },
      device.touch,
    );
    this.settingsPanel = new SettingsPanel({
      get: () => this.settings,
      change: (next) => this.applySettings(next),
      reset: () => {
        this.applySettings(defaultSettings(this.device));
        this.settingsPanel.render();
      },
      close: () => this.closeSettings(),
    });
    this.inventoryScreen = new InventoryScreen({
      get: () => this.requireSession(),
      use: (slot) => useSlot(this.requireSession(), slot),
      changed: () => this.audio.click(),
      close: () => this.closeMenu(),
    });
    this.shopScreen = new ShopScreen({
      get: () => this.requireSession(),
      changed: () => this.audio.click(),
      close: () => this.closeMenu(),
    });
    this.evolutionScreen = new EvolutionScreen(() => this.finishEvolution());
    this.treeScreen = new TreeScreen(
      () => this.requireSession(),
      (sp) => formHint(sp),
      () => this.closeTree(),
    );
    this.hud = new Hud(
      () => this.pauseGame(),
      () => this.onAction('bolsa'),
    );
    uiRoot.append(
      this.overlay.root,
      this.hud.root,
      this.toasts.root,
      this.actionBar.root,
      touch.root,
      this.title.root,
      this.coreSelect.root,
      this.hatchScreen.root,
      this.dialog.root,
      this.inventoryScreen.root,
      this.shopScreen.root,
      this.pause.root,
      this.settingsPanel.root,
      this.evolutionScreen.root,
      this.treeScreen.root,
    );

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
    window.addEventListener('resize', () => this.gfx.resize());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.mode === 'playing') this.pauseGame();
      if (document.hidden) this.saveNow();
    });
    window.addEventListener('pagehide', () => this.saveNow());

    this.applySettings(initialSettings);
    this.showTitleScene();
    this.title.show();
    startLoop((dt, rawDt) => this.frame(dt, rawDt));
  }

  private get monster(): MonsterState | null {
    return this.session?.monster ?? null;
  }

  private requireSession(): Session {
    if (!this.session) throw new Error('Sem partida em andamento');
    return this.session;
  }

  /** NPCs, the campfire and the bushes block movement like trees do. */
  private villageColliders(): Prop[] {
    const c = (x: number, z: number, radius: number): Prop => ({ kind: 'rocha', x, y: 0, z, scale: 1, rotation: 0, radius });
    return [
      ...Object.values(NPCS).map((n) => c(n.x, n.z, 0.9)),
      c(CAMPFIRE.x, CAMPFIRE.z, 0.8),
      ...this.bushes.map((b) => c(b.x, b.z, 0.7)),
    ];
  }

  private buildVillage(): void {
    for (const npc of Object.values(NPCS)) {
      const g = buildNpc(npc.id);
      g.position.set(npc.x, this.world.heightAt(npc.x, npc.z), npc.z);
      g.rotation.y = npc.facing;
      this.npcModels.set(npc.id, g);
      this.gfx.scene.add(g);
      this.overlay.set(`npc-${npc.id}`, el('div', { class: 'npc-tag' }, npc.name, el('small', {}, npc.role)), 32);
      this.overlay.move(`npc-${npc.id}`, npc.x, g.position.y + 2.5, npc.z);
    }
    this.campfire.group.position.set(CAMPFIRE.x, this.world.heightAt(CAMPFIRE.x, CAMPFIRE.z), CAMPFIRE.z);
    this.gfx.scene.add(this.campfire.group);
    this.bushField.setReady(() => true);
  }

  // ---------- Debug hooks (automated checks) ----------

  debugState(): Record<string, unknown> {
    const p = this.player;
    const s = this.session;
    return {
      mode: this.mode,
      player: { x: p.x, y: p.y, z: p.z, inWater: p.inWater, grounded: p.grounded, walkSpeed: p.walkSpeed },
      camera: { yaw: this.rig.yaw, pitch: this.rig.pitch, distance: this.rig.distance },
      biome: this.world.biomeAt(p.x, p.z),
      temperature: this.world.temperatureAt(p.x, p.z),
      monster: s ? structuredClone(s.monster) : null,
      session: s ? structuredClone({ ...s, monster: undefined }) : null,
      wilds: this.combat.wilds.map((w) => ({ id: w.id, species: w.species, level: w.level, x: w.x, z: w.z, hp: w.hp, maxHp: w.maxHp, mode: w.mode })),
      spells: this.spells.map((sp) => sp.element),
      resting: this.resting,
      interact: this.interactTarget ? (this.interactTarget.kind === 'npc' ? this.interactTarget.id : this.interactTarget.bush.id) : null,
      conditions: [...this.conditions],
      fps: this.fps.value,
      settings: this.settings,
      calls: this.gfx.renderer.info.render.calls,
      triangles: this.gfx.renderer.info.render.triangles,
    };
  }

  debugTeleport(x: number, z: number): void {
    this.player.placeAt(this.world.clampToBounds(x), this.world.clampToBounds(z), this.world, this.player.facing);
    this.rig.snapBehind(this.player.facing);
  }

  /** Runs survival for `seconds` of standing still where the player is. */
  debugSimulate(seconds: number): void {
    for (let t = 0; t < seconds; t += 0.25) this.updateMonster(0.25, 0);
  }

  debugSetSurvival(patch: Partial<MonsterState['survival']>): void {
    if (this.monster) Object.assign(this.monster.survival, patch);
  }

  /** Adds an item (or Brilhos with id 'brilhos') to the bag. Returns how many fit. */
  /** Puts a wild monster `dist` metres in front of the player. */
  debugSpawnWild(species: string, level: number, dist = 4): number | null {
    if (!WILD_IDS.includes(species as WildSpeciesId)) return null;
    const p = this.player;
    const x = p.x + Math.sin(p.facing) * dist;
    const z = p.z + Math.cos(p.facing) * dist;
    return this.combat.spawn(species as WildSpeciesId, level, x, z).id;
  }

  /** Adds XP through the normal level-up path. */
  debugXp(amount: number): void {
    const m = this.monster;
    if (!m) return;
    for (const up of addXp(m, amount)) this.toast(`${m.name} chegou ao nível ${up.level}!`, 'good');
  }

  debugPatchMonster(patch: { affinity?: Record<string, number>; desmaios?: number; care?: Record<string, number> }): void {
    const m = this.monster;
    if (!m) return;
    if (patch.affinity) Object.assign(m.affinity, patch.affinity);
    if (patch.desmaios !== undefined) m.care.desmaios = patch.desmaios;
    if (patch.care) Object.assign(m.care.seconds, patch.care);
  }

  debugSave(): void {
    this.saveNow();
  }

  debugSetEnergy(v: number): void {
    if (this.session) this.session.energy = v;
  }

  /** Removes every wild (quiet tests). */
  debugClearWilds(): void {
    const enabled = this.combat.enabled;
    this.combat.clear();
    this.combat.enabled = enabled;
  }

  debugGive(id: string, qty: number): number {
    const s = this.session;
    if (!s) return 0;
    if (id === 'brilhos') {
      s.wallet += qty;
      return qty;
    }
    return isItemId(id) ? addItem(s.inventory, id, qty) : 0;
  }

  /** Nearest shallow water to the spawn (a lake shore you can stand in). */
  debugFindWater(): { x: number; z: number } | null {
    for (let r = 10; r < 200; r += 2) {
      for (let a = 0; a < 64; a++) {
        const x = Math.cos((a / 64) * Math.PI * 2) * r;
        const z = Math.sin((a / 64) * Math.PI * 2) * r;
        const h = this.world.heightAt(x, z);
        if (h < this.world.waterLevel - 0.1 && h > this.world.waterLevel - 0.6) return { x, z };
      }
    }
    return null;
  }

  // ---------- Flow ----------

  private showTitleScene(): void {
    this.player.placeAt(SPAWN.x, SPAWN.z, this.world);
    this.model.setLook(NEUTRAL_LOOK);
    this.model.root.scale.setScalar(1);
    this.stageScale = 1;
    this.rig.minDistance = 3.5;
    this.rig.maxDistance = 14;
    this.model.root.visible = true;
    this.rig.pitch = 0.22;
    this.rig.distance = 9;
    this.rig.targetHeight = 1.3;
  }

  /** Novo Jogo: asks first when there is a saved monster, since it will be replaced. */
  newGame(): void {
    const saved = saveSummary(readSave(this.store));
    if (saved) {
      this.title.ask(
        `Já existe um monstro salvo: ${saved.name}, nível ${saved.level}. Um jogo novo vai substituir esse progresso quando o novo monstro nascer.`,
        'Começar de novo',
        () => this.startNewGame(),
      );
      return;
    }
    this.startNewGame();
  }

  private startNewGame(): void {
    this.audio.unlock();
    this.newGameSeed = randomSeed();
    this.mode = 'creating';
    this.title.hide();
    this.model.root.visible = false;
    this.player.placeAt(SPAWN.x, SPAWN.z, this.world);
    // Portrait phones: the name panel covers the bottom half, so frame the monster in the top half.
    const portrait = window.innerHeight > window.innerWidth;
    this.rig.pitch = portrait ? 0.05 : 0.12;
    this.rig.distance = portrait ? 6.2 : 4.6;
    this.rig.targetHeight = portrait ? -0.9 : 0.8;
    this.coreSelect.show();
  }

  /** Same seed for the whole new game: going back and picking the same core hatches the same monster. */
  private pickCore(core: CoreId): void {
    const m = hatch(core, this.newGameSeed);
    this.session = createSession(m);
    this.model.setLook(speciesOf(m).look);
    this.model.root.scale.setScalar(1);
    this.stageScale = 1;
    this.model.root.visible = true;
    this.model.celebrate();
    this.audio.jump();
    this.coreSelect.hide();
    this.hatchScreen.present(m);
  }

  private beginAdventure(name: string): void {
    const m = this.monster;
    if (!m) return;
    m.name = name;
    trackExploration(m, this.world.biomeAt(SPAWN.x, SPAWN.z), 0, true);
    this.hatchScreen.hide();
    this.player.placeAt(SPAWN.x, SPAWN.z, this.world);
    this.enterWorld(m.seed);
    const lineage = LINEAGES[m.lineage].name;
    this.toast(`${m.name} chegou ao mundo. Linhagem ${lineage}.`, 'good');
    this.toast('Fale com o Velho Tomo, à direita da fogueira.', 'info');
    this.saveNow();
  }

  /** Shared by a new adventure and Continuar: camera, wilds, spells, then play. */
  private enterWorld(seed: number): void {
    const s = this.requireSession();
    this.rig.pitch = 0.32;
    this.rig.distance = 7.5;
    this.applyStageScale();
    this.rig.snapBehind(this.player.facing);
    this.conditions = [];
    if (this.device.touch) document.documentElement.requestFullscreen?.().catch(() => undefined);
    this.combat.start(seed, this.player.x, this.player.z);
    this.hitRng = mulberry32(seed ^ 0xbeef);
    this.resting = false;
    this.evo = null;
    this.saveTimer = 0;
    this.spells = [];
    this.refreshSpells();
    this.bushField.setReady((id) => bushReady(s, id));
    this.startPlaying();
  }

  /** Continuar: loads the save (already validated by systems/save). */
  private continueGame(): void {
    const data = readSave(this.store);
    if (!data) {
      this.title.setContinue(null);
      return;
    }
    this.audio.unlock();
    this.session = data.session;
    const m = data.session.monster;
    this.title.hide();
    this.model.setLook(speciesOf(m).look);
    this.model.root.visible = true;
    this.player.placeAt(this.world.clampToBounds(data.player.x), this.world.clampToBounds(data.player.z), this.world, data.player.facing);
    this.enterWorld((m.seed ^ Math.floor(data.session.clock)) >>> 0);
    this.toast(`Bem-vindo de volta, ${m.name}!`, 'good');
  }

  /** Writes the save. Safe to call any time: it only saves a monster that is out in the world. */
  saveNow(): void {
    const s = this.session;
    if (!s || this.mode === 'title' || this.mode === 'creating') return;
    const p = this.player;
    writeSave(this.store, makeSave(s, { x: p.x, z: p.z, facing: p.facing }, Date.now()));
    this.saveTimer = 0;
  }

  /** Bigger body for later stages; the camera looks a bit higher. */
  private applyStageScale(): void {
    const stage = this.session ? speciesOf(this.session.monster).stage : 1;
    this.stageScale = STAGE_SCALE[stage - 1];
    this.model.root.scale.setScalar(this.stageScale);
    this.rig.targetHeight = 1.3 * this.stageScale;
    // Pull the camera back for bigger forms (zoom limits grow too).
    this.rig.minDistance = 3.5 * this.stageScale;
    this.rig.maxDistance = 14 + 4 * (this.stageScale - 1);
    this.rig.distance = Math.max(this.rig.distance, 7.5 * this.stageScale * 0.85);
  }

  // ---------- Evolution ----------

  private startEvolution(plan: EvolutionPlan): void {
    const m = this.requireSession().monster;
    this.resting = false;
    this.evo = { t: 0, plan, revealed: false, pulse: 0 };
    this.openMenuScreen(this.evolutionScreen, () => this.evolutionScreen.begin(m.name));
    this.audio.cast('luz');
  }

  private updateEvolution(dt: number): void {
    const e = this.evo;
    const s = this.session;
    if (!e || !s) return;
    e.t += dt;
    this.rig.rotate(dt * 0.9, 0);
    if (e.revealed) return;
    e.pulse -= dt;
    if (e.pulse <= 0) {
      e.pulse = 0.55;
      this.model.celebrate();
    }
    const wobble = 1 + Math.sin(e.t * 14) * 0.06 * Math.min(1, e.t);
    this.model.root.scale.setScalar(this.stageScale * wobble);
    if (e.t >= EVOLVE_REVEAL) {
      e.revealed = true;
      const result = evolve(s.monster, e.plan);
      if (!s.codex.includes(result.to.id)) s.codex.push(result.to.id);
      this.model.setLook(result.to.look);
      this.applyStageScale();
      this.model.celebrate();
      this.audio.defeat();
      this.evolutionScreen.reveal(result, e.plan.reasons);
      this.refreshSpells();
      this.saveNow();
    }
  }

  private finishEvolution(): void {
    if (!this.evo?.revealed) return;
    const name = this.requireSession().monster.name;
    this.evo = null;
    this.closeMenu();
    this.toast(`${name} está mais forte. Veja a árvore de evolução (T).`, 'good');
  }

  // ---------- Evolution tree ----------

  private openTree(from: 'pause' | 'play'): void {
    if (!this.session) return;
    this.treeFrom = from;
    if (from === 'pause') {
      this.pause.hide();
      this.treeScreen.show();
    } else {
      this.openMenuScreen(this.treeScreen);
    }
  }

  private closeTree(): void {
    if (this.treeFrom === 'pause') {
      this.treeScreen.hide();
      this.pause.show();
    } else {
      this.closeMenu();
    }
  }

  private startPlaying(): void {
    this.mode = 'playing';
    this.input.setEnabled(true);
    this.hud.setVisible(true);
    this.refreshTouchVisibility();
    if (!this.device.touch) this.input.keyboardMouse.requestLock();
    this.updateHint();
  }

  pauseGame(): void {
    if (this.mode !== 'playing') return;
    this.saveNow();
    this.mode = 'paused';
    this.pausedAt = performance.now();
    this.input.setEnabled(false);
    this.input.keyboardMouse.releaseLock();
    this.refreshTouchVisibility();
    this.hud.setHint(null);
    this.pause.show();
  }

  resume(): void {
    if (this.mode !== 'paused') return;
    this.pause.hide();
    this.settingsPanel.hide();
    this.startPlaying();
  }

  /** Inventory, shop and dialogs pause the world while open. */
  private openMenuScreen(screen: Screen, show: () => void = () => screen.show()): void {
    if (this.mode !== 'playing' && this.mode !== 'menu') return;
    if (this.openMenu && this.openMenu !== screen) this.openMenu.hide();
    this.mode = 'menu';
    this.openMenu = screen;
    this.input.setEnabled(false);
    this.input.keyboardMouse.releaseLock();
    this.refreshTouchVisibility();
    this.hud.setHint(null);
    this.hud.setPrompt(null);
    show();
  }

  private closeMenu(): void {
    if (this.mode !== 'menu') return;
    this.openMenu?.hide();
    this.openMenu = null;
    this.startPlaying();
  }

  toTitle(): void {
    this.saveNow();
    this.evo = null;
    this.mode = 'title';
    this.session = null;
    this.conditions = [];
    this.openMenu = null;
    this.input.setEnabled(false);
    this.input.keyboardMouse.releaseLock();
    for (const s of [
      this.pause,
      this.settingsPanel,
      this.coreSelect,
      this.hatchScreen,
      this.dialog,
      this.inventoryScreen,
      this.shopScreen,
      this.evolutionScreen,
      this.treeScreen,
    ])
      s.hide();
    this.hud.setVisible(false);
    this.hud.setPrompt(null);
    this.toasts.clear();
    this.combat.clear();
    this.resting = false;
    this.refreshTouchVisibility();
    this.bushField.setReady(() => true);
    this.showTitleScene();
    this.title.setContinue(saveSummary(readSave(this.store)));
    this.title.show();
  }

  private openSettings(from: 'title' | 'pause'): void {
    this.settingsReturn = from;
    (from === 'title' ? this.title : this.pause).hide();
    this.settingsPanel.show();
  }

  private closeSettings(): void {
    this.settingsPanel.hide();
    (this.settingsReturn === 'title' ? this.title : this.pause).show();
  }

  applySettings(next: Settings): void {
    const prevQuality = this.settings.graphics.quality;
    this.settings = next;
    saveSettings(this.store, next);
    this.audio.setVolumes(next.audio);
    this.input.sensitivity = next.controls.sensitivity;
    const preset = QUALITY_PRESETS[next.graphics.quality];
    if (next.graphics.quality !== prevQuality || preset.terrainSegments !== this.terrainSegments) {
      this.gfx.applyQuality(preset);
      this.decor.setRadius(preset.decorRadiusCells);
      if (preset.terrainSegments !== this.terrainSegments) {
        this.gfx.scene.remove(this.terrain);
        this.terrain.geometry.dispose();
        (this.terrain.material as THREE.Material).dispose();
        this.terrainSegments = preset.terrainSegments;
        this.terrain = buildTerrainMesh(this.world, this.terrainSegments);
        this.gfx.scene.add(this.terrain);
      }
    }
    if (!next.graphics.showFps) this.hud.setFps(null);
    this.refreshTouchVisibility();
  }

  private refreshTouchVisibility(): void {
    const touch = touchControlsVisible(this.settings, this.device);
    this.input.touch.setVisible(this.mode === 'playing' && touch);
    this.actionBar.setVisible(this.mode === 'playing' && !touch);
  }

  private onPointerLock(locked: boolean): void {
    if (locked) this.everLocked = true;
    // Esc releases the pointer lock before we ever see the key: treat that as "pause".
    if (!locked && this.mode === 'playing' && this.everLocked) this.pauseGame();
    this.updateHint();
  }

  private updateHint(): void {
    const needsClick = this.mode === 'playing' && !this.device.touch && !this.input.keyboardMouse.locked;
    this.hud.setHint(needsClick ? 'Clique na tela para controlar a câmera' : null);
  }

  private onGlobalKey(e: KeyboardEvent): void {
    if (e.target instanceof HTMLInputElement) return;
    const code = e.code;
    if (this.mode === 'menu') {
      if (this.openMenu === this.evolutionScreen) {
        if ((code === 'Escape' || code === 'Enter' || code === 'Space') && this.evo?.revealed) {
          e.preventDefault();
          this.finishEvolution();
        }
        return;
      }
      if (code === 'Escape' || (code === 'KeyI' && this.openMenu === this.inventoryScreen) || (code === 'KeyT' && this.openMenu === this.treeScreen) || code === 'Tab') {
        e.preventDefault();
        this.closeMenu();
      } else if (this.openMenu === this.dialog && /^Digit[1-9]$/.test(code)) {
        this.dialog.pickByIndex(Number(code.slice(5)) - 1);
      }
      return;
    }
    if (this.mode === 'playing') {
      const map: Record<string, string> = {
        KeyE: 'interagir',
        KeyI: 'bolsa',
        Tab: 'bolsa',
        KeyF: 'comer',
        KeyG: 'beber',
        Digit1: 'atacar',
        Digit2: 'magia1',
        Digit3: 'magia2',
        KeyR: 'descansar',
        KeyT: 'arvore',
      };
      const action = map[code];
      if (action) {
        e.preventDefault();
        if (!e.repeat) this.onAction(action);
        return;
      }
    }
    if (code !== 'Escape' && code !== 'KeyP') return;
    if (this.settingsPanel.visible && code === 'Escape') this.closeSettings();
    else if (this.mode === 'paused' && this.treeScreen.visible && code === 'Escape') this.closeTree();
    else if (this.mode === 'playing') this.pauseGame();
    // The same Esc that released the pointer lock (and paused) must not resume right away.
    else if (this.mode === 'paused' && this.pause.visible && performance.now() - this.pausedAt > 400) this.resume();
  }

  /** Actions from keys, touch buttons and the HUD. */
  private onAction(action: string): void {
    const s = this.session;
    if (!s || this.mode !== 'playing') return;
    switch (action) {
      case 'interagir':
        this.interact();
        break;
      case 'bolsa':
        this.openMenuScreen(this.inventoryScreen);
        break;
      case 'atacar':
        this.melee();
        break;
      case 'magia1':
      case 'magia2':
        this.cast(action === 'magia1' ? 0 : 1);
        break;
      case 'descansar':
        this.toggleRest();
        break;
      case 'arvore':
        this.openTree('play');
        break;
      case 'comer':
      case 'beber': {
        const need = action === 'comer' ? 'fome' : 'sede';
        const id = bestConsumable(s, need);
        if (!id) {
          this.toast(action === 'comer' ? 'Nada para comer na bolsa.' : 'Nada para beber na bolsa.', 'warn');
          break;
        }
        const r = consume(s, id);
        this.toast(r.message, r.ok ? 'good' : 'info');
        if (r.ok) this.audio.click();
        break;
      }
    }
  }

  private toast(text: string, kind: ToastKind = 'info'): void {
    this.toasts.show(text, kind);
  }

  // ---------- Interaction ----------

  private findInteractable(): Interactable | null {
    const s = this.session;
    if (!s) return null;
    const p = this.player;
    let best: Interactable | null = null;
    let bestD = Infinity;
    for (const npc of Object.values(NPCS)) {
      const d = Math.hypot(npc.x - p.x, npc.z - p.z);
      if (d < NPC_REACH && d < bestD) {
        best = { kind: 'npc', id: npc.id };
        bestD = d;
      }
    }
    if (best) return best;
    for (const b of this.bushes) {
      const d = Math.hypot(b.x - p.x, b.z - p.z);
      if (d < BUSH_REACH && d < bestD && bushReady(s, b.id)) {
        best = { kind: 'bush', bush: b };
        bestD = d;
      }
    }
    return best;
  }

  private interactLabel(t: Interactable): { desktop: string; touch: string } {
    if (t.kind === 'npc') return { desktop: `E · Falar com ${NPCS[t.id].name}`, touch: 'Falar' };
    return { desktop: 'E · Colher frutas', touch: 'Colher' };
  }

  private interact(): void {
    const t = this.interactTarget;
    const s = this.session;
    if (!t || !s) return;
    if (t.kind === 'bush') {
      const got = harvestBush(s, t.bush.id);
      if (got > 0) {
        this.toast(`+${got} Fruta-doce`, 'good');
        this.overlay.float(`+${got} 🍑`, 'float-good', t.bush.x, t.bush.y + 1.4, t.bush.z);
        this.audio.click();
        this.bushField.setReady((id) => bushReady(s, id));
      } else {
        this.toast('A bolsa está cheia.', 'warn');
      }
      return;
    }
    if (t.id === 'guia') this.talkToGuide(0);
    else this.talkToMerchant();
  }

  private say(npc: NpcId, text: string, options: DialogOption[], onPick: (action: string) => void): void {
    const def = NPCS[npc];
    this.openMenuScreen(this.dialog, () => this.dialog.open(def.name, def.role, text, options, onPick));
  }

  private talkToGuide(step: number): void {
    const s = this.requireSession();
    if (!s.flags.guideGift) {
      const last = step >= GUIDE_INTRO.length - 1;
      this.say('guia', GUIDE_INTRO[step], [{ label: last ? 'Obrigado!' : 'Continuar', action: 'next', primary: true }], () => {
        if (!last) {
          this.talkToGuide(step + 1);
          return;
        }
        takeGuideGift(s);
        const items = GUIDE_GIFT.items.map(([id, q]) => `${q}× ${ITEMS[id].name}`).join(', ');
        this.closeMenu();
        this.toast(`Recebeu ${items} e ${GUIDE_GIFT.brilhos} Brilhos.`, 'good');
        this.audio.jump();
      });
      return;
    }
    const tip = GUIDE_TIPS[s.flags.guideTip % GUIDE_TIPS.length];
    s.flags.guideTip++;
    this.say(
      'guia',
      tip,
      [
        { label: 'Mais uma dica', action: 'dica', primary: true },
        { label: 'Tchau', action: 'sair' },
      ],
      (a) => (a === 'dica' ? this.talkToGuide(0) : this.closeMenu()),
    );
  }

  private talkToMerchant(): void {
    const s = this.requireSession();
    const text = MERCHANT_GREETING[s.flags.metMerchant ? 1 : 0];
    s.flags.metMerchant = true;
    this.say(
      'mercador',
      text,
      [
        { label: 'Ver mercadorias', action: 'loja', primary: true },
        { label: 'Tchau', action: 'sair' },
      ],
      (a) => {
        if (a === 'loja') this.openMenuScreen(this.shopScreen);
        else this.closeMenu();
      },
    );
  }

  // ---------- Simulation ----------

  /** Survival, exploration XP and fainting for one step. `metres` is the distance walked in it. */
  private updateMonster(dt: number, metres: number): void {
    const s = this.session;
    if (!s) return;
    const m = s.monster;
    const p = this.player;
    s.clock += dt;
    for (const id of tickBuffs(s, dt)) this.toast(`${BUFF_LABEL[id]}: o efeito acabou.`, 'info');

    const wading = this.world.heightAt(p.x, p.z) < this.world.waterLevel;
    const env: Environment = {
      ambientC: airTemperature(this.world.temperatureAt(p.x, p.z), p.x, p.z),
      inWater: p.inWater || wading,
      drinking: wading,
      exertion: p.speed / NOMINAL_WALK,
    };
    const tick = stepSurvival(m, env, dt, {
      affinity: effectiveAffinity(s),
      mods: toleranceMods(s),
      restRegen: this.resting ? REST.regen : 1,
      restDrain: this.resting ? REST.drain : 1,
    });
    const maxEnergy = maxEnergyFor(effectiveStats(s));
    s.energy = Math.min(maxEnergy, s.energy + ENERGY_REGEN * (this.resting ? REST.energy : 1) * dt);
    for (const k of Object.keys(s.cooldowns)) {
      s.cooldowns[k] -= dt;
      if (s.cooldowns[k] <= 0) delete s.cooldowns[k];
    }

    for (const c of tick.conditions) {
      if (this.conditions.includes(c)) continue;
      const msg = CONDITION_TOAST[c];
      if (msg) this.toast(msg[0], msg[1]);
    }
    this.conditions = tick.conditions;

    if (tick.fainted) {
      this.faint();
      return;
    }

    const biome = this.world.biomeAt(p.x, p.z);
    const explore = trackExploration(m, biome, metres);
    if (explore.newBiome) this.toast(`Descobriu: ${BIOMES[explore.newBiome].name} (+${explore.xp} XP)`, 'good');
    for (const up of addXp(m, explore.xp)) {
      this.model.celebrate();
      this.audio.jump();
      this.toast(`${m.name} chegou ao nível ${up.level}!`, 'good');
    }
  }

  private faint(): void {
    const s = this.session;
    if (!s) return;
    const m = s.monster;
    reviveAfterFaint(m);
    const lost = Math.floor(s.wallet * 0.1);
    s.wallet -= lost;
    this.player.placeAt(SPAWN.x, SPAWN.z, this.world);
    this.rig.snapBehind(this.player.facing);
    this.conditions = [];
    this.resting = false;
    this.combat.calmAll();
    this.toast(`${m.name} desmaiou e acordou na clareira${lost ? ` (perdeu ${lost} Brilhos)` : ''}.`, 'bad');
  }

  // ---------- Combat ----------

  private refreshSpells(): void {
    const s = this.session;
    if (!s) return;
    const next = knownSpells(effectiveAffinity(s));
    const changed = next.map((x) => x.element).join() !== this.spells.map((x) => x.element).join();
    if (changed && this.spells.length) this.toast(`Magias agora: ${next.map((x) => x.name).join(' e ')}.`, 'good');
    this.spells = next;
    const slots: ActionSlot[] = [
      { action: 'atacar', key: '1', icon: INVESTIDA.icon, label: INVESTIDA.name },
      ...next.map((sp, i) => ({ action: `magia${i + 1}`, key: String(i + 2), icon: sp.icon, label: sp.name, cost: sp.cost })),
      { action: 'descansar', key: 'R', icon: '💤', label: 'Descansar' },
      { action: 'comer', key: 'F', icon: '🍑', label: 'Comer' },
      { action: 'beber', key: 'G', icon: '💧', label: 'Beber' },
      { action: 'interagir', key: 'E', icon: '💬', label: 'Interagir' },
    ];
    this.actionBar.setSlots(slots);
    next.forEach((sp, i) => {
      const b = this.touchButtons.get(`magia${i + 1}`);
      if (b && b.textContent !== sp.icon) b.textContent = sp.icon;
    });
  }

  private stopResting(): void {
    if (this.resting) this.resting = false;
  }

  private toggleRest(): void {
    if (this.resting) {
      this.resting = false;
      this.toast('Parou de descansar.', 'info');
      return;
    }
    if (this.combat.threatNear(this.player.x, this.player.z, 18)) {
      this.toast('Não dá para descansar com um monstro por perto.', 'warn');
      this.audio.denied();
      return;
    }
    this.resting = true;
    this.toast('Descansando: cura 3x mais rápido. Mexa-se para parar.', 'info');
  }

  private trainStat(stat: StatId, amount: number): void {
    const s = this.session;
    if (!s) return;
    const ups = train(s.monster, stat, amount);
    if (ups) this.toast(`Treino: ${STAT_LABEL[stat]} +${ups}`, 'good');
  }

  /** Turns the monster toward a point (attacks aim where they hit). */
  private faceTo(x: number, z: number): void {
    const p = this.player;
    p.facing = Math.atan2(x - p.x, z - p.z);
  }

  private melee(): void {
    const s = this.session;
    if (!s || (s.cooldowns.investida ?? 0) > 0) return;
    this.stopResting();
    s.cooldowns.investida = INVESTIDA.cooldown;
    const p = this.player;
    // Auto-turn toward the nearest wild in reach, so it works without precise aiming.
    const near = this.combat.inCone(p.x, p.z, p.facing, INVESTIDA.range, Math.PI)[0];
    if (near) this.faceTo(near.x, near.z);
    this.model.attack();
    this.audio.swing();
    const stats = effectiveStats(s);
    const targets = this.combat.inCone(p.x, p.z, p.facing, INVESTIDA.range, INVESTIDA.arc);
    for (const w of targets) {
      const hit = rollHit(meleePower(stats, s.monster.level), w.defense, 1, critChance(stats), this.hitRng);
      this.combat.hit(w, hit, { fromX: p.x, fromZ: p.z, knock: 3 });
      this.trainStat('forca', TRAINING.meleeHit);
    }
  }

  private spellHit(spell: SpellDef, w: WildState): ReturnType<typeof rollHit> {
    const s = this.requireSession();
    const stats = effectiveStats(s);
    const mult = elementMultiplier(spell.element, WILD_SPECIES[w.species].element);
    return rollHit(spellPower(stats, s.monster.level) * spell.power, w.defense, mult, critChance(stats), this.hitRng);
  }

  private cast(index: number): void {
    const s = this.session;
    const spell = this.spells[index];
    if (!s || !spell) return;
    const block = castBlock(s.energy, s.cooldowns[spell.id] ?? 0, spell);
    if (block) {
      if (block === 'energia') this.toast(`Sem energia para ${spell.name}. Descanse (R) ou espere.`, 'warn');
      this.audio.denied();
      return;
    }
    const p = this.player;
    const y = p.y + 0.8;
    if (spell.kind === 'dreno') {
      const target = this.combat.inCone(p.x, p.z, p.facing, spell.range, Math.PI)[0];
      if (!target) {
        this.toast('Nenhum alvo perto para morder.', 'info');
        this.audio.denied();
        return;
      }
      this.faceTo(target.x, target.z);
      const hit = this.spellHit(spell, target);
      this.combat.hit(target, hit);
      this.combat.burst(spell, target.x, y, target.z);
      this.heal(hit.amount * (spell.heal ?? 0));
    } else if (spell.kind === 'projetil') {
      // Soft aim: the nearest wild within 35° of the camera, else straight ahead of the camera.
      const camYaw = this.rig.yaw + Math.PI;
      const target = this.combat.inCone(p.x, p.z, camYaw, spell.range, 0.6)[0];
      const yaw = target ? Math.atan2(target.x - p.x, target.z - p.z) : camYaw;
      p.facing = yaw;
      this.combat.launch(spell, p.x + Math.sin(yaw) * 0.8, y, p.z + Math.cos(yaw) * 0.8, yaw);
    } else {
      this.combat.ring(spell, p.x, p.y, p.z, spell.radius);
      for (const w of this.combat.inRadius(p.x, p.z, spell.radius)) {
        this.combat.hit(w, this.spellHit(spell, w), { effect: spell.effect, fromX: p.x, fromZ: p.z });
      }
      if (spell.kind === 'cura') this.heal(s.monster.maxHp * (spell.heal ?? 0));
    }
    this.stopResting();
    s.energy -= spell.cost;
    s.cooldowns[spell.id] = spell.cooldown;
    growAffinity(s.monster, spell.element);
    this.trainStat('mente', TRAINING.spellCast);
    this.model.attack();
    this.audio.cast(spell.element);
    this.refreshSpells();
  }

  private heal(amount: number): void {
    const m = this.monster;
    if (!m || amount <= 0) return;
    const before = m.hp;
    m.hp = Math.min(m.maxHp, m.hp + amount);
    const got = Math.round(m.hp - before);
    if (got > 0) this.overlay.float(`+${got}`, 'float-heal', this.player.x, this.player.y + 1.8, this.player.z);
  }

  private onBite(w: WildState, raw: number): void {
    const s = this.session;
    if (!s || this.mode !== 'playing') return;
    const m = s.monster;
    const stats = effectiveStats(s);
    const mult = elementMultiplier(WILD_SPECIES[w.species].element, speciesOf(m).element);
    const hit = rollHit(raw, stats.defesa, mult, 0.05, this.hitRng);
    m.hp = Math.max(0, m.hp - hit.amount);
    this.stopResting();
    this.model.hurt();
    this.audio.hurt();
    this.overlay.float(`-${hit.amount}`, 'float-bad', this.player.x, this.player.y + 1.8, this.player.z);
    this.trainStat('defesa', hit.amount * TRAINING.hurtPerHp);
    if (m.hp <= 0) this.faint();
  }

  private onDefeated(w: WildState): void {
    const s = this.session;
    if (!s) return;
    const def = WILD_SPECIES[w.species];
    const r = rollRewards(def, w.level, s.monster.level, this.hitRng);
    s.wallet += r.brilhos;
    s.kills[w.species] = (s.kills[w.species] ?? 0) + 1;
    const got: string[] = [`+${r.xp} XP`, `+${r.brilhos} ✦`];
    let full = false;
    for (const [id, qty] of r.items) {
      const n = addItem(s.inventory, id, qty);
      if (n > 0) got.push(`${n}× ${ITEMS[id].name}`);
      if (n < qty) full = true;
    }
    this.audio.defeat();
    this.toast(`${def.name} Nv ${w.level} derrotado: ${got.join(', ')}${full ? ' (bolsa cheia)' : ''}`, 'good');
    this.overlay.float(`+${r.xp} XP`, 'float-good', w.x, this.world.heightAt(w.x, w.z) + 1.6, w.z, 1.4);
    for (const up of addXp(s.monster, r.xp)) {
      this.model.celebrate();
      this.audio.jump();
      this.toast(`${s.monster.name} chegou ao nível ${up.level}!`, 'good');
    }
  }

  private updateActionStates(): void {
    const s = this.session;
    if (!s) return;
    const states: Record<string, SlotState> = {
      atacar: { cooldown: (s.cooldowns.investida ?? 0) / INVESTIDA.cooldown },
      descansar: { cooldown: 0, active: this.resting },
      comer: { cooldown: 0, disabled: !bestConsumable(s, 'fome') },
      beber: { cooldown: 0, disabled: !bestConsumable(s, 'sede') },
      interagir: { cooldown: 0, disabled: !this.interactTarget },
    };
    this.spells.forEach((sp, i) => {
      states[`magia${i + 1}`] = { cooldown: (s.cooldowns[sp.id] ?? 0) / sp.cooldown, disabled: s.energy < sp.cost };
    });
    this.actionBar.update(states);
    for (const [action, b] of this.touchButtons) {
      const st = states[action];
      if (!st) continue;
      b.style.setProperty('--cd', st.cooldown.toFixed(3));
      b.classList.toggle('disabled', !!st.disabled);
      b.classList.toggle('active', !!st.active);
    }
  }

  private frame(dt: number, rawDt: number): void {
    this.fps.tick(rawDt);
    this.time += dt;
    const p = this.player;
    const s = this.session;

    if (this.mode === 'playing' && s) {
      const inp = this.input.read();
      const invert = this.settings.controls.invertY ? -1 : 1;
      this.rig.rotate(inp.lookX, inp.lookY * invert);
      this.rig.zoom(inp.zoom);
      p.walkSpeed = walkSpeedFor(effectiveStats(s)) * speedMultiplier(s.monster.survival);
      const x0 = p.x;
      const z0 = p.z;
      p.update(dt, { x: inp.moveX, y: inp.moveY, sprint: inp.sprint, jump: inp.jump }, this.rig.yaw, this.world, (x, z, r) =>
        this.grid.resolve(x, z, r),
      );
      const metres = Math.hypot(p.x - x0, p.z - z0);
      if (this.resting && (metres > 0.02 || inp.jump)) {
        this.resting = false;
        this.toast('Parou de descansar.', 'info');
      }
      if (inp.sprint && metres > 0) this.trainStat('velocidade', metres * TRAINING.sprintPerMetre);
      this.updateMonster(dt, metres);
      this.playMovementSounds(dt);

      this.interactTarget = this.findInteractable();
      const label = this.interactTarget ? this.interactLabel(this.interactTarget) : null;
      this.hud.setPrompt(label && !this.device.touch ? label.desktop : null);
      this.input.touch.setInteract(label ? label.touch : null);

      this.saveTimer += dt;
      if (this.saveTimer >= AUTOSAVE_EVERY) this.saveNow();

      this.bushTimer -= dt;
      if (this.bushTimer <= 0) {
        this.bushTimer = 1;
        this.bushField.setReady((id) => bushReady(s, id));
      }
    } else if (this.mode === 'title' || this.mode === 'creating') {
      this.rig.rotate(dt * (this.mode === 'title' ? 0.12 : 0.25), 0);
    }
    if (this.evo) this.updateEvolution(dt);

    this.rig.update(dt, p.x, p.y, p.z, (x, z) => this.world.heightAt(x, z), this.world.waterLevel);
    this.gfx.camera.position.set(this.rig.position.x, this.rig.position.y, this.rig.position.z);
    this.gfx.camera.lookAt(this.rig.target.x, this.rig.target.y, this.rig.target.z);

    this.model.root.position.set(p.x, p.y, p.z);
    this.model.root.rotation.y = p.facing;
    const frozen = (this.mode === 'paused' || this.mode === 'menu') && !this.evo;
    this.model.animate(frozen ? 0 : dt, {
      speedNorm: p.speed / p.walkSpeed,
      grounded: p.grounded,
      swimming: p.inWater,
      landed: p.landed,
    });

    for (const npc of Object.values(NPCS)) {
      const g = this.npcModels.get(npc.id);
      if (!g) continue;
      const d = Math.hypot(p.x - npc.x, p.z - npc.z);
      const yawTo = Math.atan2(p.x - npc.x, p.z - npc.z);
      animateNpc(g, this.time, d < 10 && this.session ? wrapAngle(yawTo - npc.facing) : null);
    }
    this.campfire.animate(this.time);
    this.combat.update(dt, p.x, p.z, this.mode === 'playing', this.mode !== 'playing');

    const ground = Math.max(this.world.heightAt(p.x, p.z), this.world.waterLevel);
    this.blobShadow.visible = !this.gfx.shadowsEnabled && this.model.root.visible;
    this.blobShadow.position.set(p.x, ground + 0.06, p.z);
    const lift = Math.min(1, Math.max(0, p.y - ground) / 4);
    this.blobShadow.scale.setScalar((1 - lift * 0.5) * this.stageScale);

    this.decor.update(p.x, p.z);
    this.gfx.setAtmosphere(this.world.biomeWeightsAt(p.x, p.z), damp(2, dt));
    this.gfx.followFocus(p.x, p.y, p.z);

    this.hudTimer -= dt;
    if (this.hudTimer <= 0 && s && this.mode !== 'title' && this.mode !== 'creating') {
      this.hudTimer = 0.1;
      const biome = BIOMES[this.world.biomeAt(p.x, p.z)];
      this.hud.setLocation(biome.name, biome.uiColor, airTemperature(this.world.temperatureAt(p.x, p.z), p.x, p.z));
      this.hud.setMonster(
        s.monster,
        this.conditions,
        s.buffs.map((b) => ({ label: BUFF_LABEL[b.id], seconds: b.remaining })),
      );
      this.hud.setWallet(s.wallet);
      this.hud.setEnergy(s.energy, maxEnergyFor(effectiveStats(s)));
      this.refreshSpells();
      this.updateActionStates();
      this.hud.setFps(this.settings.graphics.showFps ? this.fps.value : null);
      if (this.mode === 'playing' && !this.evo) {
        const plan = evolutionPlan(s.monster);
        if (plan) this.startEvolution(plan);
      }
    }

    this.gfx.render();
    const panelOpen = this.mode === 'paused' || (this.mode === 'menu' && this.openMenu !== this.dialog && this.openMenu !== this.evolutionScreen);
    this.overlay.root.classList.toggle('hidden', this.mode === 'title' || this.mode === 'creating' || panelOpen);
    this.overlay.update(this.gfx.camera, dt);
  }

  private playMovementSounds(dt: number): void {
    const p = this.player;
    if (p.jumped) this.audio.jump();
    if (p.landed) this.audio.land();
    if (p.inWater && !this.wasInWater) this.audio.splash();
    this.wasInWater = p.inWater;
    if (p.grounded && !p.inWater && p.speed > 0.5) {
      this.stepDistance += p.speed * dt;
      if (this.stepDistance >= STEP_DISTANCE) {
        this.stepDistance = 0;
        this.audio.step();
      }
    }
  }
}
