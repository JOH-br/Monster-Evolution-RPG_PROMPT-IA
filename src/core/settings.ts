import { DEFAULT_BINDINGS, sanitizeBindings, type Bindings } from '../input/bindings';
import { clamp } from './math';
import type { KeyValueStore } from './storage';
import { IDIOMAS, idiomaDoSistema, type Idioma } from '../i18n/i18n';
import { MODOS_DALTONISMO, type ModoDaltonismo } from './daltonismo';

import { L, ativarTextos } from '../i18n';
export type Quality = 'baixa' | 'media' | 'alta';
export type TouchMode = 'auto' | 'sempre' | 'nunca';
export type Difficulty = 'facil' | 'normal' | 'dificil';
export const DIFFICULTIES: readonly Difficulty[] = ['facil', 'normal', 'dificil'];
export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  facil: L('sistemas.settings.difficultyLabel.facil'),
  normal: L('sistemas.settings.difficultyLabel.normal'),
  dificil: L('sistemas.settings.difficultyLabel.dificil'),
};
/** Damage the player takes and wild HP, per difficulty. */
export const DIFFICULTY_MODS: Record<Difficulty, { damageTaken: number; wildHp: number }> = {
  facil: { damageTaken: 0.6, wildHp: 0.85 },
  normal: { damageTaken: 1, wildHp: 1 },
  dificil: { damageTaken: 1.4, wildHp: 1.25 },
};
export const TEXT_SCALE_MIN = 0.85;
export const TEXT_SCALE_MAX = 1.75;

export const QUALITIES: readonly Quality[] = ['baixa', 'media', 'alta'];
/** HUD layout (phase 20): everything, a slimmer card, or only what matters right now. */
export type HudMode = 'completo' | 'compacto' | 'minimo';
export const HUD_MODES: readonly HudMode[] = ['completo', 'compacto', 'minimo'];
export const HUD_MODE_LABEL: Record<HudMode, string> = {
  completo: L('sistemas.settings.hudModeLabel.completo'),
  compacto: L('sistemas.settings.hudModeLabel.compacto'),
  minimo: L('sistemas.settings.hudModeLabel.minimo'),
};
export const TOUCH_MODES: readonly TouchMode[] = ['auto', 'sempre', 'nunca'];

/** Perfil de saída do som (fase 29): automático pelo aparelho, PC (fones e caixas) ou alto-falante do celular. */
export type SaidaDeSom = 'auto' | 'pc' | 'celular';
export const SAIDAS_DE_SOM: readonly SaidaDeSom[] = ['auto', 'pc', 'celular'];
export const SAIDA_DE_SOM_LABEL: Record<SaidaDeSom, string> = {
  auto: L('sistemas.settings.saidaDeSomLabel.auto'),
  pc: L('sistemas.settings.saidaDeSomLabel.pc'),
  celular: L('sistemas.settings.saidaDeSomLabel.celular'),
};

export interface Settings {
  /**
   * Volumes de 0 a 1. `ambience`, `voice` e `ui` entraram na v4 (fase 29): um settings da v3 não os tem, e a
   * migração copia o antigo `sfx` para eles, porque antes o volume de efeitos valia também para o ambiente, as
   * vozes e a interface. `saida` escolhe o perfil de mixagem (o celular ganha compressão e corte de graves).
   */
  audio: { master: number; music: number; sfx: number; ambience: number; voice: number; ui: number; saida: SaidaDeSom };
  graphics: { quality: Quality; showFps: boolean; bloom: boolean; autoQuality: boolean };
  controls: {
    sensitivity: number;
    invertY: boolean;
    touchControls: TouchMode;
    sprintToggle: boolean;
    /** Lock-on lasts only while the key is held (phase 15). */
    lockHold: boolean;
    /** Holding attack or an active repeats it. */
    holdRepeat: boolean;
    bindings: Bindings;
    /** Fase 39: posição de cada botão de toque arrastado (fração da tela, 0 a 1). Vazio = posição padrão. */
    touchLayout: TouchLayout;
  };
  access: {
    /** Size of the interface text (1 = normal). */
    textScale: number;
    /** Fewer animations, no camera spin or shake. */
    reduceMotion: boolean;
    screenShake: boolean;
    /** Assist mode: half the damage taken and wider auto-aim. */
    assist: boolean;
    /** Solid dark panels, white borders (phase 15). */
    highContrast: boolean;
    /** Fase 39: paleta para daltonismo (cores de status, barras, elementos, avisos de golpe e mapa). */
    daltonismo: ModoDaltonismo;
    /** Fase 39: legenda dos sons importantes (aviso de golpe, chefe, inimigo fora da tela, vitória, descoberta). */
    legendas: boolean;
    /** Fase 39: vibração no controle (gamepad) e no celular. */
    vibracao: boolean;
  };
  game: { difficulty: Difficulty };
  /** Phase 20: HUD layout and first-time tips. */
  ui: { hud: HudMode; tips: boolean; idioma: Idioma };
}

export const SETTINGS_KEY = 'mer.settings.v1';
export const SENSITIVITY_MIN = 0.2;
export const SENSITIVITY_MAX = 3;

export interface DeviceInfo {
  touch: boolean;
  /** Fase 39: idiomas preferidos do sistema (navigator.languages), para o idioma da primeira vez. */
  idiomas?: readonly string[];
}

/**
 * Posição dos botões de toque arrastados (fase 39): a chave é a classe do botão (`tc-jump`, `tc-spell1`...)
 * e a posição é o centro, em fração da tela (0 a 1). Vazio = posição padrão.
 */
export type TouchLayout = Record<string, { x: number; y: number }>;
const TOUCH_KEY = /^tc-[a-z0-9-]{1,24}$/;
const TOUCH_MAX = 24;

function sanitizeTouchLayout(v: unknown): TouchLayout {
  const out: TouchLayout = {};
  if (!isRecord(v)) return out;
  for (const [b, p] of Object.entries(v).slice(0, TOUCH_MAX)) {
    if (!TOUCH_KEY.test(b)) continue;
    if (isRecord(p) && typeof p.x === 'number' && typeof p.y === 'number' && Number.isFinite(p.x) && Number.isFinite(p.y))
      out[b] = { x: clamp(p.x, 0, 1), y: clamp(p.y, 0, 1) };
  }
  return out;
}

export function defaultSettings(device: DeviceInfo): Settings {
  return {
    audio: { master: 0.8, music: 0.5, sfx: 0.8, ambience: 0.8, voice: 0.8, ui: 0.7, saida: 'auto' },
    graphics: { quality: device.touch ? 'baixa' : 'media', showFps: false, bloom: !device.touch, autoQuality: device.touch },
    controls: {
      sensitivity: 1,
      invertY: false,
      touchControls: 'auto',
      sprintToggle: false,
      lockHold: false,
      holdRepeat: false,
      bindings: structuredClone(DEFAULT_BINDINGS),
      touchLayout: {},
    },
    access: { textScale: 1, reduceMotion: false, screenShake: true, assist: false, highContrast: false, daltonismo: 'nenhum', legendas: false, vibracao: true },
    game: { difficulty: 'normal' },
    ui: { hud: 'completo', tips: true, idioma: idiomaDoSistema(device.idiomas) },
  };
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

function volume(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? clamp(v, 0, 1) : fallback;
}

function oneOf<T extends string>(v: unknown, options: readonly T[], fallback: T): T {
  return typeof v === 'string' && (options as readonly string[]).includes(v) ? (v as T) : fallback;
}

const bool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);

/** Accepts anything (old saves, hand-edited storage) and returns valid settings. */
export function sanitizeSettings(raw: unknown, fallback: Settings): Settings {
  const r = isRecord(raw) ? raw : {};
  const a = isRecord(r.audio) ? r.audio : {};
  const g = isRecord(r.graphics) ? r.graphics : {};
  const c = isRecord(r.controls) ? r.controls : {};
  const ac = isRecord(r.access) ? r.access : {};
  const gm = isRecord(r.game) ? r.game : {};
  const ui = isRecord(r.ui) ? r.ui : {};
  const sens =
    typeof c.sensitivity === 'number' && Number.isFinite(c.sensitivity)
      ? Math.round(clamp(c.sensitivity, SENSITIVITY_MIN, SENSITIVITY_MAX) * 20) / 20
      : fallback.controls.sensitivity;
  const sfx = volume(a.sfx, fallback.audio.sfx);
  // Migração da v3: sem o campo novo, vale o que o jogador tinha escolhido para os efeitos.
  const herdado = (v: unknown, padrao: number): number => (v === undefined && a.sfx !== undefined ? sfx : volume(v, padrao));
  return {
    audio: {
      master: volume(a.master, fallback.audio.master),
      music: volume(a.music, fallback.audio.music),
      sfx,
      ambience: herdado(a.ambience, fallback.audio.ambience),
      voice: herdado(a.voice, fallback.audio.voice),
      ui: herdado(a.ui, fallback.audio.ui),
      saida: oneOf(a.saida, SAIDAS_DE_SOM, fallback.audio.saida),
    },
    graphics: {
      quality: oneOf(g.quality, QUALITIES, fallback.graphics.quality),
      showFps: bool(g.showFps, fallback.graphics.showFps),
      bloom: bool(g.bloom, fallback.graphics.bloom),
      autoQuality: bool(g.autoQuality, fallback.graphics.autoQuality),
    },
    controls: {
      sensitivity: sens,
      invertY: bool(c.invertY, fallback.controls.invertY),
      touchControls: oneOf(c.touchControls, TOUCH_MODES, fallback.controls.touchControls),
      sprintToggle: bool(c.sprintToggle, fallback.controls.sprintToggle),
      lockHold: bool(c.lockHold, fallback.controls.lockHold),
      holdRepeat: bool(c.holdRepeat, fallback.controls.holdRepeat),
      bindings: c.bindings === undefined ? structuredClone(fallback.controls.bindings) : sanitizeBindings(c.bindings),
      touchLayout: c.touchLayout === undefined ? structuredClone(fallback.controls.touchLayout) : sanitizeTouchLayout(c.touchLayout),
    },
    access: {
      textScale:
        typeof ac.textScale === 'number' && Number.isFinite(ac.textScale)
          ? Math.round(clamp(ac.textScale, TEXT_SCALE_MIN, TEXT_SCALE_MAX) * 20) / 20
          : fallback.access.textScale,
      reduceMotion: bool(ac.reduceMotion, fallback.access.reduceMotion),
      screenShake: bool(ac.screenShake, fallback.access.screenShake),
      assist: bool(ac.assist, fallback.access.assist),
      highContrast: bool(ac.highContrast, fallback.access.highContrast),
      daltonismo: oneOf(ac.daltonismo, MODOS_DALTONISMO, fallback.access.daltonismo),
      legendas: bool(ac.legendas, fallback.access.legendas),
      vibracao: bool(ac.vibracao, fallback.access.vibracao),
    },
    game: { difficulty: oneOf(gm.difficulty, DIFFICULTIES, fallback.game.difficulty) },
    // Um settings antigo (sem idioma) fica com o idioma do sistema: é a "primeira vez" do idioma.
    ui: { hud: oneOf(ui.hud, HUD_MODES, fallback.ui.hud), tips: bool(ui.tips, fallback.ui.tips), idioma: oneOf(ui.idioma, IDIOMAS, fallback.ui.idioma) },
  };
}

export function loadSettings(store: KeyValueStore, device: DeviceInfo): Settings {
  const fallback = defaultSettings(device);
  const text = store.get(SETTINGS_KEY);
  if (!text) return fallback;
  try {
    return sanitizeSettings(JSON.parse(text), fallback);
  } catch {
    return fallback;
  }
}

export function saveSettings(store: KeyValueStore, settings: Settings): void {
  store.set(SETTINGS_KEY, JSON.stringify(settings));
}

/** Whether the virtual joystick and buttons should be shown. */
export function touchControlsVisible(settings: Settings, device: DeviceInfo): boolean {
  const mode = settings.controls.touchControls;
  return mode === 'sempre' || (mode === 'auto' && device.touch);
}

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(
  DIFFICULTIES,
  DIFFICULTY_LABEL,
  DIFFICULTY_MODS,
  TEXT_SCALE_MIN,
  TEXT_SCALE_MAX,
  QUALITIES,
  HUD_MODES,
  HUD_MODE_LABEL,
  TOUCH_MODES,
  SAIDAS_DE_SOM,
  SAIDA_DE_SOM_LABEL,
  SETTINGS_KEY,
  SENSITIVITY_MIN,
  SENSITIVITY_MAX,
);
