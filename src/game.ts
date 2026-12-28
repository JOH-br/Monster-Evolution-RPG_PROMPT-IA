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
import { generateBushes, type Bush } from './world/bushes';
import { generateProps, PropGrid, type Prop } from './world/props';
import { DEFAULT_WORLD, WorldField } from './world/worldField';

export type GameMode = 'title' | 'creating' | 'playing' | 'paused' | 'menu';

const STEP_DISTANCE = 1.7;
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
  private readonly hud: Hud;
  private readonly overlay = new WorldOverlay();
  private readonly toasts = new Toasts();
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

    const touch = new TouchControls((action) => this.onAction(action));
    const km = new KeyboardMouse(canvas, (locked) => this.onPointerLock(locked));
    this.input = new InputManager(km, touch);

    this.title = new TitleScreen({
      onNewGame: () => this.newGame(),
      onContinue: () => undefined,
      onSettings: () => this.openSettings('title'),
    });
    this.title.setCanContinue(false);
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
      { onResume: () => this.resume(), onSettings: () => this.openSettings('pause'), onQuit: () => this.toTitle() },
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
    this.hud = new Hud(
      () => this.pauseGame(),
      () => this.onAction('bolsa'),
    );
    uiRoot.append(
      this.overlay.root,
      this.hud.root,
      this.toasts.root,
      touch.root,
      this.title.root,
      this.coreSelect.root,
      this.hatchScreen.root,
      this.dialog.root,
      this.inventoryScreen.root,
      this.shopScreen.root,
      this.pause.root,
      this.settingsPanel.root,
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
    });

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
    this.model.root.visible = true;
    this.rig.pitch = 0.22;
    this.rig.distance = 9;
    this.rig.targetHeight = 1.3;
  }

  newGame(): void {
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
    this.rig.pitch = 0.32;
    this.rig.distance = 7.5;
    this.rig.targetHeight = 1.3;
    this.rig.snapBehind(this.player.facing);
    this.conditions = [];
    if (this.device.touch) document.documentElement.requestFullscreen?.().catch(() => undefined);
    this.startPlaying();
    const lineage = LINEAGES[m.lineage].name;
    this.toast(`${m.name} chegou ao mundo. Linhagem ${lineage}.`, 'good');
    this.toast('Fale com o Velho Tomo, à direita da fogueira.', 'info');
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
    this.mode = 'title';
    this.session = null;
    this.conditions = [];
    this.openMenu = null;
    this.input.setEnabled(false);
    this.input.keyboardMouse.releaseLock();
    for (const s of [this.pause, this.settingsPanel, this.coreSelect, this.hatchScreen, this.dialog, this.inventoryScreen, this.shopScreen]) s.hide();
    this.hud.setVisible(false);
    this.hud.setPrompt(null);
    this.toasts.clear();
    this.refreshTouchVisibility();
    this.bushField.setReady(() => true);
    this.showTitleScene();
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
    this.input.touch.setVisible(this.mode === 'playing' && touchControlsVisible(this.settings, this.device));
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
      if (code === 'Escape' || (code === 'KeyI' && this.openMenu === this.inventoryScreen) || code === 'Tab') {
        e.preventDefault();
        this.closeMenu();
      } else if (this.openMenu === this.dialog && /^Digit[1-9]$/.test(code)) {
        this.dialog.pickByIndex(Number(code.slice(5)) - 1);
      }
      return;
    }
    if (this.mode === 'playing') {
      const map: Record<string, string> = { KeyE: 'interagir', KeyI: 'bolsa', Tab: 'bolsa', KeyF: 'comer', KeyG: 'beber' };
      const action = map[code];
      if (action) {
        e.preventDefault();
        if (!e.repeat) this.onAction(action);
        return;
      }
    }
    if (code !== 'Escape' && code !== 'KeyP') return;
    if (this.settingsPanel.visible && code === 'Escape') this.closeSettings();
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
    const tick = stepSurvival(m, env, dt, { affinity: effectiveAffinity(s), mods: toleranceMods(s) });

    for (const c of tick.conditions) {
      if (this.conditions.includes(c)) continue;
      const msg = CONDITION_TOAST[c];
      if (msg) this.toast(msg[0], msg[1]);
    }
    this.conditions = tick.conditions;

    if (tick.fainted) {
      reviveAfterFaint(m);
      const lost = Math.floor(s.wallet * 0.1);
      s.wallet -= lost;
      this.player.placeAt(SPAWN.x, SPAWN.z, this.world);
      this.rig.snapBehind(this.player.facing);
      this.conditions = [];
      this.toast(`${m.name} desmaiou e acordou na clareira${lost ? ` (perdeu ${lost} Brilhos)` : ''}.`, 'bad');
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
      this.updateMonster(dt, Math.hypot(p.x - x0, p.z - z0));
      this.playMovementSounds(dt);

      this.interactTarget = this.findInteractable();
      const label = this.interactTarget ? this.interactLabel(this.interactTarget) : null;
      this.hud.setPrompt(label && !this.device.touch ? label.desktop : null);
      this.input.touch.setInteract(label ? label.touch : null);

      this.bushTimer -= dt;
      if (this.bushTimer <= 0) {
        this.bushTimer = 1;
        this.bushField.setReady((id) => bushReady(s, id));
      }
    } else if (this.mode === 'title' || this.mode === 'creating') {
      this.rig.rotate(dt * (this.mode === 'title' ? 0.12 : 0.25), 0);
    }

    this.rig.update(dt, p.x, p.y, p.z, (x, z) => this.world.heightAt(x, z), this.world.waterLevel);
    this.gfx.camera.position.set(this.rig.position.x, this.rig.position.y, this.rig.position.z);
    this.gfx.camera.lookAt(this.rig.target.x, this.rig.target.y, this.rig.target.z);

    this.model.root.position.set(p.x, p.y, p.z);
    this.model.root.rotation.y = p.facing;
    const frozen = this.mode === 'paused' || this.mode === 'menu';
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

    const ground = Math.max(this.world.heightAt(p.x, p.z), this.world.waterLevel);
    this.blobShadow.visible = !this.gfx.shadowsEnabled && this.model.root.visible;
    this.blobShadow.position.set(p.x, ground + 0.06, p.z);
    const lift = Math.min(1, Math.max(0, p.y - ground) / 4);
    this.blobShadow.scale.setScalar(1 - lift * 0.5);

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
      this.hud.setFps(this.settings.graphics.showFps ? this.fps.value : null);
    }

    this.gfx.render();
    const panelOpen = this.mode === 'paused' || (this.mode === 'menu' && this.openMenu !== this.dialog);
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
