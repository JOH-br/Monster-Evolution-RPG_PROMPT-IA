import * as THREE from 'three';
import { AudioEngine } from './audio/audioEngine';
import { FpsMeter, startLoop } from './core/loop';
import { damp } from './core/math';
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
import { LINEAGES } from './data/lineages';
import { CameraRig } from './entities/cameraRig';
import { PlayerBody } from './entities/player';
import { InputManager } from './input/input';
import { KeyboardMouse } from './input/keyboardMouse';
import { TouchControls } from './input/touchControls';
import { GameRenderer } from './render/gameRenderer';
import { MonsterModel, NEUTRAL_LOOK } from './render/monsterModel';
import { buildPropMeshes, DecorField } from './render/scenery';
import { buildTerrainMesh, buildWaterMesh } from './render/terrainMesh';
import { hatch, speciesOf, walkSpeedFor, type MonsterState } from './systems/monster';
import { addXp, trackExploration } from './systems/progression';
import {
  reviveAfterFaint,
  speedMultiplier,
  stepSurvival,
  type Condition,
  type Environment,
} from './systems/survival';
import { CoreSelectScreen } from './ui/coreSelect';
import { HatchScreen } from './ui/hatchScreen';
import { Hud } from './ui/hud';
import { PauseMenu } from './ui/pauseMenu';
import { SettingsPanel } from './ui/settingsPanel';
import { TitleScreen } from './ui/titleScreen';
import { Toasts, type ToastKind } from './ui/toast';
import { BIOMES } from './world/biomes';
import { generateProps, PropGrid } from './world/props';
import { DEFAULT_WORLD, WorldField } from './world/worldField';

export type GameMode = 'title' | 'creating' | 'playing' | 'paused';

const STEP_DISTANCE = 1.7;
/** Speed used to turn movement into "exertion" for hunger and thirst. */
const NOMINAL_WALK = 6;

/** Message shown when a condition starts. */
const CONDITION_TOAST: Partial<Record<Condition, [string, ToastKind]>> = {
  faminto: ['Está com fome. A regeneração caiu.', 'warn'],
  inanicao: ['Inanição! Está perdendo vida.', 'bad'],
  sedento: ['Está com sede. Beba água em um lago.', 'warn'],
  desidratado: ['Desidratado! Está perdendo vida. Procure água.', 'bad'],
  frio: ['Está com frio. A regeneração caiu.', 'warn'],
  hipotermia: ['Hipotermia! Saia do frio.', 'bad'],
  calor: ['Está com calor. A sede aumenta.', 'warn'],
  hipertermia: ['Superaquecido! Procure água ou um lugar fresco.', 'bad'],
};

const randomSeed = (): number => {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0];
};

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
  private readonly input: InputManager;
  private readonly audio = new AudioEngine();
  private readonly title: TitleScreen;
  private readonly coreSelect: CoreSelectScreen;
  private readonly hatchScreen: HatchScreen;
  private readonly pause: PauseMenu;
  private readonly settingsPanel: SettingsPanel;
  private readonly hud: Hud;
  private readonly toasts = new Toasts();
  private readonly fps = new FpsMeter();
  private monster: MonsterState | null = null;
  private newGameSeed = 0;
  private conditions: Condition[] = [];
  private settingsReturn: 'title' | 'pause' = 'title';
  private stepDistance = 0;
  private hudTimer = 0;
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
    this.grid = new PropGrid(props);
    this.decor = new DecorField(this.world, preset.decorRadiusCells);
    this.blobShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.75, 20).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false }),
    );
    this.gfx.scene.add(this.terrain, buildWaterMesh(this.world), buildPropMeshes(props), this.decor.group, this.model.root, this.blobShadow);

    const touch = new TouchControls();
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
    this.hud = new Hud(() => this.pauseGame());
    uiRoot.append(
      this.hud.root,
      this.toasts.root,
      touch.root,
      this.title.root,
      this.coreSelect.root,
      this.hatchScreen.root,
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

  // ---------- Debug hooks (automated checks) ----------

  debugState(): Record<string, unknown> {
    const p = this.player;
    return {
      mode: this.mode,
      player: { x: p.x, y: p.y, z: p.z, inWater: p.inWater, grounded: p.grounded, walkSpeed: p.walkSpeed },
      camera: { yaw: this.rig.yaw, pitch: this.rig.pitch, distance: this.rig.distance },
      biome: this.world.biomeAt(p.x, p.z),
      temperature: this.world.temperatureAt(p.x, p.z),
      monster: this.monster ? structuredClone(this.monster) : null,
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

  debugSetSurvival(patch: Partial<MonsterState['survival']>): void {
    if (this.monster) Object.assign(this.monster.survival, patch);
  }

  // ---------- Flow ----------

  private showTitleScene(): void {
    this.player.placeAt(0, 0, this.world);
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
    this.player.placeAt(0, 0, this.world);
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
    this.monster = m;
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
    trackExploration(m, this.world.biomeAt(0, 0), 0, true);
    this.hatchScreen.hide();
    this.player.placeAt(0, 0, this.world);
    this.rig.pitch = 0.32;
    this.rig.distance = 7.5;
    this.rig.targetHeight = 1.3;
    this.rig.snapBehind(this.player.facing);
    this.conditions = [];
    if (this.device.touch) document.documentElement.requestFullscreen?.().catch(() => undefined);
    this.startPlaying();
    const lineage = LINEAGES[m.lineage].name;
    this.toast(`${m.name} chegou ao mundo. Linhagem ${lineage}.`, 'good');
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

  toTitle(): void {
    this.mode = 'title';
    this.monster = null;
    this.conditions = [];
    this.input.setEnabled(false);
    this.input.keyboardMouse.releaseLock();
    for (const s of [this.pause, this.settingsPanel, this.coreSelect, this.hatchScreen]) s.hide();
    this.hud.setVisible(false);
    this.toasts.clear();
    this.refreshTouchVisibility();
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
    if (e.code !== 'Escape' && e.code !== 'KeyP') return;
    if (e.target instanceof HTMLInputElement && e.code === 'KeyP') return;
    if (this.settingsPanel.visible && e.code === 'Escape') this.closeSettings();
    else if (this.mode === 'playing') this.pauseGame();
    // The same Esc that released the pointer lock (and paused) must not resume right away.
    else if (this.mode === 'paused' && this.pause.visible && performance.now() - this.pausedAt > 400) this.resume();
  }

  private toast(text: string, kind: ToastKind = 'info'): void {
    this.toasts.show(text, kind);
  }

  // ---------- Simulation ----------

  /** Survival, exploration XP and fainting for one step. `metres` is the distance walked in it. */
  private updateMonster(dt: number, metres: number): void {
    const m = this.monster;
    if (!m) return;
    const p = this.player;
    const wading = this.world.heightAt(p.x, p.z) < this.world.waterLevel;
    const env: Environment = {
      ambientC: this.world.temperatureAt(p.x, p.z),
      inWater: p.inWater || wading,
      drinking: wading,
      exertion: p.speed / NOMINAL_WALK,
    };
    const tick = stepSurvival(m, env, dt);

    for (const c of tick.conditions) {
      if (this.conditions.includes(c)) continue;
      const msg = CONDITION_TOAST[c];
      if (msg) this.toast(msg[0], msg[1]);
    }
    this.conditions = tick.conditions;

    if (tick.fainted) {
      reviveAfterFaint(m);
      this.player.placeAt(0, 0, this.world);
      this.rig.snapBehind(this.player.facing);
      this.conditions = [];
      this.toast(`${m.name} desmaiou e acordou na clareira.`, 'bad');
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
    const p = this.player;

    if (this.mode === 'playing' && this.monster) {
      const inp = this.input.read();
      const invert = this.settings.controls.invertY ? -1 : 1;
      this.rig.rotate(inp.lookX, inp.lookY * invert);
      this.rig.zoom(inp.zoom);
      p.walkSpeed = walkSpeedFor(this.monster) * speedMultiplier(this.monster.survival);
      const x0 = p.x;
      const z0 = p.z;
      p.update(dt, { x: inp.moveX, y: inp.moveY, sprint: inp.sprint, jump: inp.jump }, this.rig.yaw, this.world, (x, z, r) =>
        this.grid.resolve(x, z, r),
      );
      this.updateMonster(dt, Math.hypot(p.x - x0, p.z - z0));
      this.playMovementSounds(dt);
    } else if (this.mode === 'title' || this.mode === 'creating') {
      this.rig.rotate(dt * (this.mode === 'title' ? 0.12 : 0.25), 0);
    }

    this.rig.update(dt, p.x, p.y, p.z, (x, z) => this.world.heightAt(x, z), this.world.waterLevel);
    this.gfx.camera.position.set(this.rig.position.x, this.rig.position.y, this.rig.position.z);
    this.gfx.camera.lookAt(this.rig.target.x, this.rig.target.y, this.rig.target.z);

    this.model.root.position.set(p.x, p.y, p.z);
    this.model.root.rotation.y = p.facing;
    this.model.animate(this.mode === 'paused' ? 0 : dt, {
      speedNorm: p.speed / p.walkSpeed,
      grounded: p.grounded,
      swimming: p.inWater,
      landed: p.landed,
    });

    const ground = Math.max(this.world.heightAt(p.x, p.z), this.world.waterLevel);
    this.blobShadow.visible = !this.gfx.shadowsEnabled && this.model.root.visible;
    this.blobShadow.position.set(p.x, ground + 0.06, p.z);
    const lift = Math.min(1, Math.max(0, p.y - ground) / 4);
    this.blobShadow.scale.setScalar(1 - lift * 0.5);

    this.decor.update(p.x, p.z);
    this.gfx.setAtmosphere(this.world.biomeWeightsAt(p.x, p.z), damp(2, dt));
    this.gfx.followFocus(p.x, p.y, p.z);

    this.hudTimer -= dt;
    if (this.hudTimer <= 0 && (this.mode === 'playing' || this.mode === 'paused')) {
      this.hudTimer = 0.1;
      const biome = BIOMES[this.world.biomeAt(p.x, p.z)];
      this.hud.setLocation(biome.name, biome.uiColor, this.world.temperatureAt(p.x, p.z));
      if (this.monster) this.hud.setMonster(this.monster, this.conditions);
      this.hud.setFps(this.settings.graphics.showFps ? this.fps.value : null);
    }

    this.gfx.render();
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
