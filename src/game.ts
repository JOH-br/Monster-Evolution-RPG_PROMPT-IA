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
import { CameraRig } from './entities/cameraRig';
import { PlayerBody } from './entities/player';
import { InputManager } from './input/input';
import { KeyboardMouse } from './input/keyboardMouse';
import { TouchControls } from './input/touchControls';
import { GameRenderer } from './render/gameRenderer';
import { MonsterModel } from './render/monsterModel';
import { buildPropMeshes, DecorField } from './render/scenery';
import { buildTerrainMesh, buildWaterMesh } from './render/terrainMesh';
import { Hud } from './ui/hud';
import { PauseMenu } from './ui/pauseMenu';
import { SettingsPanel } from './ui/settingsPanel';
import { TitleScreen } from './ui/titleScreen';
import { BIOMES } from './world/biomes';
import { generateProps, PropGrid } from './world/props';
import { DEFAULT_WORLD, WorldField } from './world/worldField';

export type GameMode = 'title' | 'playing' | 'paused';

const STEP_DISTANCE = 1.7;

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
  private readonly monster = new MonsterModel();
  private readonly blobShadow: THREE.Mesh;
  private readonly input: InputManager;
  private readonly audio = new AudioEngine();
  private readonly title: TitleScreen;
  private readonly pause: PauseMenu;
  private readonly settingsPanel: SettingsPanel;
  private readonly hud: Hud;
  private readonly fps = new FpsMeter();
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
    this.gfx.scene.add(this.terrain, buildWaterMesh(this.world), buildPropMeshes(props), this.decor.group, this.monster.root, this.blobShadow);

    const touch = new TouchControls();
    const km = new KeyboardMouse(canvas, (locked) => this.onPointerLock(locked));
    this.input = new InputManager(km, touch);

    this.title = new TitleScreen({
      onNewGame: () => this.newGame(),
      onContinue: () => undefined,
      onSettings: () => this.openSettings('title'),
    });
    this.title.setCanContinue(false);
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
    uiRoot.append(this.hud.root, touch.root, this.title.root, this.pause.root, this.settingsPanel.root);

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
    this.player.placeAt(0, 0, this.world);
    this.rig.pitch = 0.22;
    this.rig.distance = 9;
    this.title.show();
    startLoop((dt, rawDt) => this.frame(dt, rawDt));
  }

  /** Read-only snapshot for automated checks and debugging. */
  debugState(): Record<string, unknown> {
    return {
      mode: this.mode,
      player: { x: this.player.x, y: this.player.y, z: this.player.z, inWater: this.player.inWater, grounded: this.player.grounded },
      camera: { yaw: this.rig.yaw, pitch: this.rig.pitch, distance: this.rig.distance },
      biome: this.world.biomeAt(this.player.x, this.player.z),
      temperature: this.world.temperatureAt(this.player.x, this.player.z),
      fps: this.fps.value,
      settings: this.settings,
      calls: this.gfx.renderer.info.render.calls,
      triangles: this.gfx.renderer.info.render.triangles,
    };
  }

  /** Teleport for testing a biome quickly (used by automated checks). */
  debugTeleport(x: number, z: number): void {
    this.player.placeAt(this.world.clampToBounds(x), this.world.clampToBounds(z), this.world, this.player.facing);
    this.rig.snapBehind(this.player.facing);
  }

  newGame(): void {
    this.audio.unlock();
    this.player.placeAt(0, 0, this.world);
    this.rig.pitch = 0.32;
    this.rig.distance = 7.5;
    this.rig.snapBehind(this.player.facing);
    this.title.hide();
    if (this.device.touch) document.documentElement.requestFullscreen?.().catch(() => undefined);
    this.startPlaying();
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
    this.input.setEnabled(false);
    this.input.keyboardMouse.releaseLock();
    this.pause.hide();
    this.settingsPanel.hide();
    this.hud.setVisible(false);
    this.refreshTouchVisibility();
    this.player.placeAt(0, 0, this.world);
    this.rig.pitch = 0.22;
    this.rig.distance = 9;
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
    if (this.settingsPanel.visible && e.code === 'Escape') this.closeSettings();
    else if (this.mode === 'playing') this.pauseGame();
    // The same Esc that released the pointer lock (and paused) must not resume right away.
    else if (this.mode === 'paused' && this.pause.visible && performance.now() - this.pausedAt > 400) this.resume();
  }

  private frame(dt: number, rawDt: number): void {
    this.fps.tick(rawDt);
    const p = this.player;

    if (this.mode === 'playing') {
      const inp = this.input.read();
      const invert = this.settings.controls.invertY ? -1 : 1;
      this.rig.rotate(inp.lookX, inp.lookY * invert);
      this.rig.zoom(inp.zoom);
      p.update(dt, { x: inp.moveX, y: inp.moveY, sprint: inp.sprint, jump: inp.jump }, this.rig.yaw, this.world, (x, z, r) =>
        this.grid.resolve(x, z, r),
      );
      this.playMovementSounds(dt);
    } else if (this.mode === 'title') {
      this.rig.rotate(dt * 0.12, 0);
    }

    this.rig.update(dt, p.x, p.y, p.z, (x, z) => this.world.heightAt(x, z), this.world.waterLevel);
    this.gfx.camera.position.set(this.rig.position.x, this.rig.position.y, this.rig.position.z);
    this.gfx.camera.lookAt(this.rig.target.x, this.rig.target.y, this.rig.target.z);

    this.monster.root.position.set(p.x, p.y, p.z);
    this.monster.root.rotation.y = p.facing;
    this.monster.animate(this.mode === 'paused' ? 0 : dt, {
      speedNorm: p.speed / p.walkSpeed,
      grounded: p.grounded,
      swimming: p.inWater,
      landed: p.landed,
    });

    const ground = Math.max(this.world.heightAt(p.x, p.z), this.world.waterLevel);
    this.blobShadow.visible = !this.gfx.shadowsEnabled;
    this.blobShadow.position.set(p.x, ground + 0.06, p.z);
    const lift = Math.min(1, Math.max(0, p.y - ground) / 4);
    this.blobShadow.scale.setScalar(1 - lift * 0.5);

    this.decor.update(p.x, p.z);
    this.gfx.setAtmosphere(this.world.biomeWeightsAt(p.x, p.z), damp(2, dt));
    this.gfx.followFocus(p.x, p.y, p.z);

    this.hudTimer -= dt;
    if (this.hudTimer <= 0 && this.mode !== 'title') {
      this.hudTimer = 0.25;
      const biome = BIOMES[this.world.biomeAt(p.x, p.z)];
      this.hud.setLocation(biome.name, biome.uiColor, this.world.temperatureAt(p.x, p.z));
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
