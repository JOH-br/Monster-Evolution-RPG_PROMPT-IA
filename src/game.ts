import * as THREE from 'three';
import { AudioEngine } from './audio/audioEngine';
import { FpsMeter, startLoop } from './core/loop';
import { damp, smoothstep, wrapAngle } from './core/math';
import { AutoQuality, QUALITY_LABEL, QUALITY_PRESETS } from './core/quality';
import { glow } from './render/effects';
import { ambienceFor, MoodTracker, threatCount } from './systems/music';
import { cardInfo, pictureName } from './systems/card';
import {
  canStartNgPlus,
  nextRiftTier,
  ngHpMult,
  ngLevelBonus,
  recordRift,
  RIFT,
  RIFT_WAVES,
  riftModifierOf,
  riftPlan,
  riftSpawnPoints,
  riftUnlocked,
  startNgPlus,
  type RiftPlan,
} from './systems/endgame';
import { ConfirmBox } from './ui/confirmBox';
import { drawCard, drawFrame, PHOTO_FILTERS, PhotoMode } from './ui/photoMode';
import { EmoteBar } from './ui/emoteBar';
import type { EmoteId } from './render/sculpt/sculptCreature';
import { defaultSettings, DIFFICULTY_MODS, saveSettings, touchControlsVisible, type DeviceInfo, type Settings } from './core/settings';
import type { KeyValueStore } from './core/storage';
import { CORE_IDS, type CoreId } from './data/cores';
import { ELEMENT_IDS, ELEMENTS, STAT_IDS, STAT_LABEL, type ElementId, type StatId } from './data/elements';
import { BUFF_LABEL, isItemId, ITEM_IDS, ITEMS, RUNE_FAMILIES, runeId } from './data/items';
import { LINEAGES } from './data/lineages';
import {
  CAMPFIRE,
  CHIEF_GREETING,
  GUIDE_GIFT,
  GUIDE_INTRO,
  GUIDE_TIPS,
  MERCHANT_GREETING,
  NPCS,
  FORGE,
  SMITH_GREETING,
  SMITH_TIPS,
  isVillager,
  type NpcId,
  type VillagerId,
} from './data/npcs';
import { InputManager } from './input/input';
import { KeyboardMouse } from './input/keyboardMouse';
import { TouchControls } from './input/touchControls';
import { actionForCode, type ActionId } from './input/bindings';
import { GamepadSource } from './input/gamepad';
import { GameRenderer } from './render/gameRenderer';
import { DecorField, PropField } from './render/scenery';
import { buildWaterMesh } from './render/terrainMesh';
import { ChunkStreamer } from './render/chunkStreamer';
import { loadRadiusFor } from './world/chunks';
import { buildForge, BushField, Campfire, VeinField } from './render/villageModels';
import { SculptCreature } from './render/sculpt/sculptCreature';
import { addItem } from './systems/inventory';
import { bodyStage, genomeOf, hatch, maxHpFor, speciesOf, walkSpeedFor, type MonsterState } from './systems/monster';
import { baseMods, neutralGenome } from './systems/body';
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
  gearOf,
  mineVein,
  veinReady,
} from './systems/session';
import { reviveAfterFaint, speedMultiplier, stepSurvival, type Condition, type Environment } from './systems/survival';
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
import { ARENA_LEASH, BOSS_IDS, BOSSES, CREATURES, ELITE_REWARD, isBossId, isWildSpecies, rematchHp, THORNS, type BossId } from './data/bosses';
import { bossLevel, bossReward, bossSkillMult, checkpoint, noteBossSkill, startFight, stepBoss, type BossFight } from './systems/boss';
import { BossFx, buildAltar, buildDuelRing } from './render/bossFx';
import {
  coopBossMult,
  DUEL_RING,
  duelForfeit,
  duelHit,
  duelLive,
  goDown,
  inRing,
  isDown,
  lootShare,
  MAX_PLAYERS,
  pairComboMult,
  REVIVE_GRACE,
  REVIVE_HP,
  REVIVE_RANGE,
  splitLayout,
  splitViewports,
  startDuel,
  stepDown,
  type CoopTarget,
  type Duel,
  type ViewRect,
} from './systems/coop';
import { CoopScreen, type CoopView, type GuestSource } from './ui/coopScreen';
import { LanScreen } from './ui/lanScreen';
import { LanPeer } from './net/peer';
import {
  INPUT_HZ,
  NET_VERSION,
  plausibleMove,
  readClientMsg,
  readHostMsg,
  SNAPSHOT_HZ,
  takeToken,
  MAX_ACTIONS_PER_SECOND,
  type ClientMsg,
  type HostMsg,
  type NetBoss,
  type NetFx,
  type NetHero,
} from './net/protocol';
import { joinLink, unpackSignal } from './net/signal';
import { CoopHud, type CoopCardView } from './ui/coopHud';
import { BossBar } from './ui/bossBar';
import {
  castBlock,
  critChance,
  elementMultiplier,
  ENERGY_REGEN,
  growAffinity,
  maxEnergyFor,
  meleePower,
  REST,
  rollHit,
  rollRewards,
  spellPower,
  train,
  TRAINING,
  emitirCombate,
  ouvirCombate,
} from './systems/combat';
import { visualDeHabilidade } from './data/vfx';
import { applyEffect, hasAffix, type WildState } from './systems/wild';
import { elementCombo, SPREAD_RADIUS } from './systems/status';
import { ensureEquipped, equippedActives, pruneSkills, skillMods, treeBranches } from './systems/skills';
import { alcancaCorpoACorpo, bloqueioDoVoo, capacidadeFolego, corpoPodeVoar, estaVoando, FLIGHT } from './systems/flight';
import { monsterResists, resistMult, wildResists } from './systems/resistance';
import { ActionBar, type ActionSlot, type SlotState } from './ui/actionBar';
import { TrainingField } from './trainingField';
import { DAY_SECONDS, dayOf, GROUNDS, MEDAL_ICON, MEDAL_LABEL, rewardRun, runSeed, runsToday, type GroundId } from './systems/training';
import { equip as equipSkill, learn as learnSkill, respec as respecSkills, respecCost } from './systems/skills';
import { SkillScreen } from './ui/skillScreen';
import { EquipScreen } from './ui/equipScreen';
import { ForgeScreen } from './ui/forgeScreen';
import { GEAR_BAG, GEAR_BASE_IDS, GEAR_BASES, GEAR_DROP, GEAR_SLOTS, PATTERN_DROP, RARITIES, RARITY_IDS, isGearBaseId, type Rarity } from './data/gear';
import {
  addMods,
  craft,
  dropGear,
  equipGear,
  fuseRunes,
  gearName,
  learnRecipe,
  patternFor,
  rollGear,
  salvage,
  socketRune,
  unequipGear,
  unsocketRune,
} from './systems/gear';
import { generateVeins, VEIN_REACH, type Vein } from './world/veins';
import type { GearVisual } from './render/creatureModel';
import { serviceStats, setSculptQuality } from './render/sculpt/sculptService';
import { deviceOfPointer, promptFor, promptText, type InputDevice, type Prompt } from './input/prompts';
import { ControlsScreen } from './ui/controlsScreen';
import { TipBox } from './ui/tipBox';
import { PadNavigator } from './ui/padNav';
import { nextTip, parseSeen, TIPS_KEY, type TipContext } from './systems/tips';
import { thermalState } from './systems/survival';
import { formHint } from './systems/evolution';
import { applyArchetype, applyMerge, MAX_MERGES, MERGE_LEVELS, mergePlan, offersFor, type MergeOffer, type MergePlan } from './systems/merge';
import { PART_SLOT_LABEL, PARTS, type PartSlot } from './data/body';
import {
  deleteSave,
  exportSave,
  freeSlot,
  importSave,
  latestSlot,
  listSlots,
  makeSave,
  migrateLegacy,
  parseSave,
  readSave,
  sanitizeSession,
  saveSummary,
  slotKey,
  writeSave,
  type SlotId,
} from './systems/save';
import { defaultCheats, setAffinity, setCare, setLevel, setStat, type Cheats } from './systems/sandbox';
import { EvolutionScreen } from './ui/evolutionScreen';
import { TreeScreen } from './ui/treeScreen';
import { SlotScreen } from './ui/slotScreen';
import { SandboxPanel, sbButton, sbNumber, sbPicker, sbRange, sbRow, sbToggle, type SandboxSection } from './ui/sandboxPanel';
import { generateBushes, type Bush } from './world/bushes';
import { generateProps, PropGrid, type Prop } from './world/props';
import { DEFAULT_WORLD, WorldField } from './world/worldField';
import { Hero } from './hero';
import { MAX_LEVEL } from './systems/progression';
import {
  BOARD,
  BOSS_ARENAS,
  REP_MAX,
  repRank,
  TOTEM_IDS,
  TOTEM_REACH,
  TOTEMS,
  TRAVEL_SAFE,
  VILLAGE_IDS,
  VILLAGES,
  type TotemId,
  type VillageId,
} from './data/places';
import type { QuestDef, QuestGiver } from './data/quests';
import {
  abandonQuest,
  acceptQuest,
  activeQuests,
  addRep,
  deliverableTo,
  discover,
  expireDailies,
  exploredShare,
  fogIndex,
  giverName,
  goalOf,
  offersFrom,
  progressText,
  questDef,
  questEvent,
  questTarget,
  questTick,
  revealAround,
  stepEscort,
  turnInOf,
  turnInQuest,
  type QuestEvent,
} from './systems/quests';
import { checkAchievements, earnedRewards, hasReward, profileSummary, timeline } from './systems/achievements';
import { addToSet, bump, emptyProfile, importLegacy, loadProfile, saveProfile, type Profile } from './systems/profile';
import { TIER_LABEL } from './data/achievements';
import { COSMETIC_PALETTES, FRAMES, TITLES } from './data/cosmetics';
import {
  BOARD_OF,
  BOARD_SPOT,
  BUILD_INFO,
  BUILD_SPOT,
  routineAt,
  VILLAGE_BUILDS,
  VILLAGE_OF_BOARD,
  VILLAGER_HOME,
  VILLAGER_LINES,
  isVillageBoard,
  type RoutineAct,
  type VillageBoardId,
} from './data/villageLife';
import { AchievementsScreen, type ChoosableKind } from './ui/achievementsScreen';
import { buildVillageBoard, buildVillageUpgrade, type VillageUpgrade } from './render/worldModels';
import { clockText, hourOf, isNight, nightChill, skyLook, START_HOUR, WEATHER, type WeatherId } from './systems/worldtime';
import { biomaMigratorio, climaDoSetor, setorDe } from './systems/ecologia';
import { subidaEmPonto } from './world/vento';
import { buildBoard, buildVillage as buildVillageModel, Totem, WeatherFx } from './render/worldModels';
import { QuestHud, type CompassMarker } from './ui/questHud';
import { JournalScreen } from './ui/journalScreen';
import { MapScreen } from './ui/mapScreen';

export type GameMode = 'title' | 'creating' | 'playing' | 'paused' | 'menu';

const STEP_DISTANCE = 1.7;
const AUTOSAVE_EVERY = 20;
/** Model size per evolution stage. */
const STAGE_SCALE = [1, 1.35, 1.75, 1.9, 2.05];

/** LAN host (phase 14): one link per remote player. */
interface RemoteLink {
  peer: LanPeer;
  /** Last accepted position and when (ms). */
  last: { x: number; z: number; at: number };
  /** Metres walked since the last frame (training and survival). */
  metres: number;
  bucket: { tokens: number; at: number };
  mergeWarned: boolean;
  /** The hero's warp count last seen: a host-side teleport resets the movement check. */
  warp: number;
}

/** LAN remote: the link to the host and what it showed last. */
interface NetClient {
  peer: LanPeer;
  slot: 1 | 2 | 3;
  /** Our place in the host's game (1-3). */
  index: number;
  joined: boolean;
  warp: number;
  sendT: number;
  paused: boolean;
  others: Map<number, { hero: Hero; to: NetHero; lookKey: string }>;
  looks: Map<number, string>;
  boss: NetBoss | null;
  music: string;
  lookKey: string;
}
const EVOLVE_REVEAL = 2.6;
/** Dodge: metres, seconds of dash, seconds of invulnerability, cooldown. */
const DODGE = { distance: 4.6, time: 0.22, iframes: 0.36, cooldown: 1.1 };
const LOCK_RANGE = 26;
/** Speed used to turn movement into "exertion" for hunger and thirst. */
const NOMINAL_WALK = 6;
const NPC_REACH = 3.2;
const CAMPFIRE_MAX_C = 28;
const BUSH_REACH = 2.4;
/** Where the monster hatches and wakes after fainting: facing the campfire. */
export const SPAWN = { x: 0, z: 4 };

/** Places the sandbox can teleport to. */
const SANDBOX_POINTS: Array<{ id: string; label: string; x: number; z: number }> = [
  { id: 'clareira', label: 'Clareira (início)', x: SPAWN.x, z: SPAWN.z },
  { id: 'campos', label: 'Campos de Verdelume', x: 60, z: 20 },
  { id: 'gelido', label: 'Ermos Gélidos', x: 0, z: -150 },
  { id: 'brasa', label: 'Dunas de Brasa', x: 0, z: 150 },
];

/** Message shown when a condition starts. */
const CONDITION_TOAST: Partial<Record<Condition, [string, ToastKind]>> = {
  faminto: ['Está com fome. Coma algo da bolsa ({comer}).', 'warn'],
  inanicao: ['Inanição! Está perdendo vida.', 'bad'],
  sedento: ['Está com sede. Beba ({beber}) ou entre num lago.', 'warn'],
  desidratado: ['Desidratado! Está perdendo vida. Procure água.', 'bad'],
  frio: ['Está com frio. A regeneração caiu.', 'warn'],
  hipotermia: ['Hipotermia! Saia do frio.', 'bad'],
  calor: ['Está com calor. A sede aumenta.', 'warn'],
  hipertermia: ['Superaquecido! Procure água ou um lugar fresco.', 'bad'],
};

type Interactable =
  | { kind: 'npc'; id: NpcId }
  | { kind: 'bush'; bush: Bush }
  | { kind: 'ground'; id: GroundId }
  | { kind: 'vein'; vein: Vein }
  | { kind: 'forge'; id: 'forja' }
  | { kind: 'board'; id: 'quadro' }
  | { kind: 'vboard'; id: VillageBoardId }
  | { kind: 'totem'; id: TotemId }
  | { kind: 'altar'; id: BossId }
  | { kind: 'duelo'; id: 'ringue' }
  | { kind: 'fenda'; id: 'fenda' };

/** Seconds into a day for an hour (the sandbox clock slider). */
const clockAtHour = (clock: number, hour: number): number => dayOf(clock) * DAY_SECONDS + (((hour - START_HOUR + 24) % 24) / 24) * DAY_SECONDS;
/** Noon on day 0: the title screen sky. */
const TITLE_CLOCK = clockAtHour(0, 12);
const BOARD_SPEAKER = { name: 'Quadro de avisos', role: 'Pedidos do dia' };
/** What a co-op guest's pad can do; menus stay with J1. */
const GUEST_ACTIONS = new Set<string>(['atacar', 'magia1', 'magia2', 'habilidade1', 'habilidade2', 'esquivar', 'travarAlvo', 'descansar', 'comer', 'beber']);
const MENU_ACTIONS = new Set<string>(['bolsa', 'mapa', 'diario', 'arvore', 'habilidades', 'equipamento', 'sandbox']);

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

/** Wires world, heroes, camera, rendering, input, audio and menus together. */
export class Game {
  mode: GameMode = 'title';
  private settings: Settings;
  private readonly world = new WorldField(DEFAULT_WORLD);
  /** Phase 11: the three villages (huts are colliders), totems, the board, weather and the escort. */
  private readonly villageBuilds = VILLAGE_IDS.map((id) => buildVillageModel(VILLAGES[id], (x, z) => this.world.heightAt(x, z)));
  private readonly totems = new Map<TotemId, Totem>();
  private readonly boardModel = buildBoard();
  private readonly pipo = new THREE.Group();
  private readonly pipoModel = new SculptCreature(undefined, { role: 'wild' });
  private pipoLast: { x: number; z: number } | null = null;
  private readonly npcCreatures = new Map<NpcId, SculptCreature>();
  private readonly weatherFx = new WeatherFx();
  /** Phase 12: the boss fight in progress, its ground marks, the top bar and the arena altars. */
  private fight: BossFight | null = null;
  private readonly bossFx = new BossFx();
  private readonly bossBar = new BossBar();
  private readonly altars = new Map<BossId, ReturnType<typeof buildAltar>>();
  private readonly bossHinted = new Set<BossId>();
  /** A won mutation to offer as soon as the player is back in play (after level-up screens). */
  private mutationOffer: { id: BossId; at: number } | null = null;
  /** Phase 13: local co-op screen, guest cards, the duel and its ring. */
  private readonly coopScreen: CoopScreen;
  private readonly coopHud = new CoopHud();
  private duel: Duel | null = null;
  private readonly duelRing = buildDuelRing(DUEL_RING.r);
  private splitKey = 'single';
  private padKey = '';
  /** Phase 20: the device last used drives every key prompt. */
  private inputDevice: InputDevice = 'teclado';
  private readonly tipBox = new TipBox((a) => this.promptOf(a));
  private tipsSeen = new Set<string>();
  private tipCheck = 2;
  private playSeconds = 0;
  /** Seconds of quiet (no fight, full bars, no input): the minimal HUD fades. */
  private calmFor = 0;
  private readonly padNav = new PadNavigator(() => this.back());
  private controlsScreen!: ControlsScreen;
  private controlsReturn: 'title' | 'pause' | 'settings' = 'pause';
  /** Phase 14, LAN: as host, the open invitation and the remote players; as remote, the link to the host. */
  private readonly lanScreen = new LanScreen();
  private readonly photoMode: PhotoMode;
  private readonly emoteBar = new EmoteBar((id) => this.playEmote(this.p1, id));
  /** Last picture saved (for tests): kind, size and file name. */
  private lastPicture: { kind: string; width: number; height: number; name: string } | null = null;
  private repeatT = 0;
  /** Phase 15: the Fenda portal and the run in progress. */
  private readonly riftModel = buildRiftModel();
  private rift: { plan: RiftPlan; wave: number; ids: number[]; left: number } | null = null;
  private riftPuff = 0;
  private readonly confirmBox = new ConfirmBox(() => this.closeMenu());
  private lanInvite: LanPeer | null = null;
  private readonly remoteLinks = new Map<Hero, RemoteLink>();
  private lanSnapT = 0;
  private lanSaveT = 0;
  private lanRosterKey = '';
  private readonly lanFx: NetFx[] = [];
  private net: NetClient | null = null;
  /** Toasts raised while acting for a remote player go to that player's screen. */
  private toastFor: Hero | null = null;
  private weather: WeatherId = 'limpo';
  private weatherOverride: WeatherId | null = null;
  private worldTimer = 0;
  private lastFog = -1;
  private lastDay = -1;
  private nightShown: boolean | null = null;
  private weatherShown: WeatherId | null = null;
  private escortWarned = false;
  private readonly grid: PropGrid;
  /** Player 1 is heroes[0]; co-op adds more. */
  private readonly heroes: Hero[] = [new Hero(0)];
  private readonly gfx: GameRenderer;
  /** The map in blocks of 64 m (fase 31): terrain, props, bushes and veins around the player. */
  private readonly streamer: ChunkStreamer;
  private readonly decor: DecorField;
  private readonly blobShadow: THREE.Mesh;
  private readonly bushes: Bush[];
  private readonly bushField: BushField;
  private readonly veins: Vein[];
  private readonly veinField: VeinField;
  private readonly forgeModel = buildForge();
  private readonly campfire = new Campfire();
  private readonly npcModels = new Map<NpcId, THREE.Group>();
  /** Phase 22: where each NPC stands now (villagers walk their routine). */
  private readonly npcSpot = new Map<NpcId, { x: number; z: number; facing: number; act: RoutineAct | null; walking: boolean }>();
  private readonly npcMarks = new Map<NpcId, HTMLElement>();
  private readonly villageBoards = new Map<VillageId, THREE.Group>();
  private readonly boardMarks = new Map<VillageId, HTMLElement>();
  /** Village upgrades on screen, keyed "village:build". */
  private readonly upgrades = new Map<string, VillageUpgrade>();
  private readonly upgradeColliders = new Map<string, Prop[]>();
  /** The achievement profile (phase 22): kept across every save of this device. */
  private profile: Profile;
  /** The sandbox counts in a throwaway profile. */
  private readonly sandboxProfile = emptyProfile();
  private readonly achievementsScreen: AchievementsScreen;
  /** A village defense in progress. */
  private wave: { village: VillageId; quest: string; n: number; ids: number[]; pause: number } | null = null;
  private profileDirty = false;
  private readonly input: InputManager;
  private readonly pads = new Map<number, GamepadSource>();
  private readonly audio = new AudioEngine();
  private readonly title: TitleScreen;
  private readonly slotScreen: SlotScreen;
  private readonly coreSelect: CoreSelectScreen;
  private readonly hatchScreen: HatchScreen;
  private readonly pause: PauseMenu;
  private readonly settingsPanel: SettingsPanel;
  private readonly inventoryScreen: InventoryScreen;
  private readonly shopScreen: ShopScreen;
  private readonly dialog = new DialogBox();
  private readonly evolutionScreen: EvolutionScreen;
  private readonly treeScreen: TreeScreen;
  private readonly skillScreen: SkillScreen;
  private readonly equipScreen: EquipScreen;
  private readonly forgeScreen: ForgeScreen;
  private readonly questHud: QuestHud;
  private readonly journal: JournalScreen;
  private readonly mapScreen: MapScreen;
  private training: TrainingField | null = null;
  private readonly sandboxPanel: SandboxPanel;
  private treeFrom: 'pause' | 'play' = 'play';
  /**
   * Merge in progress. revealed: the cutscene ended and the offers are up; done: a mutation was picked.
   * The offers come from a probe copy that already has the new archetype: the real monster changes only on the pick.
   */
  private evo: {
    t: number;
    plan: MergePlan;
    revealed: boolean;
    done: boolean;
    pulse: number;
    hero: Hero;
    probe: MonsterState | null;
    slot: PartSlot | null;
    offers: MergeOffer[];
  } | null = null;
  private saveTimer = 0;
  private readonly hud: Hud;
  private readonly overlay = new WorldOverlay();
  private readonly toasts = new Toasts();
  private readonly combat: CombatScene;
  private readonly actionBar = new ActionBar((a) => this.onAction(a));
  private readonly touchButtons = new Map<string, HTMLButtonElement>();
  private hitRng: Rng = mulberry32(7);
  private readonly fps = new FpsMeter();
  /** Phase 15: props with level of detail, music mood, automatic quality. */
  private readonly propField: PropField;
  private readonly moodTracker = new MoodTracker();
  private readonly autoQuality = new AutoQuality();
  private openMenu: Screen | null = null;
  private interactTarget: Interactable | null = null;
  private newGameSeed = 0;
  /** Slot the next new game is created in. */
  private pendingSlot: SlotId = 1;
  private settingsReturn: 'title' | 'pause' | 'slots' = 'title';
  private hudTimer = 0;
  private bushTimer = 0;
  private time = 0;
  private everLocked = false;
  private pausedAt = 0;
  private cheats: Cheats = defaultCheats();

  constructor(
    canvas: HTMLCanvasElement,
    uiRoot: HTMLElement,
    private readonly store: KeyValueStore,
    private readonly device: DeviceInfo,
    initialSettings: Settings,
  ) {
    this.settings = initialSettings;
    this.ligarAnimacaoDeCombate();
    this.inputDevice = device.touch ? 'toque' : 'teclado';
    document.documentElement.dataset.input = this.inputDevice;
    this.tipsSeen = parseSeen(store.get(TIPS_KEY));
    this.profile = loadProfile(store);
    const preset = QUALITY_PRESETS[initialSettings.graphics.quality];
    if (migrateLegacy(store)) console.info('Save da versão 1 movido para o slot 1.');

    this.gfx = new GameRenderer(canvas, preset);
    this.photoMode = new PhotoMode(canvas, {
      photo: (f) => this.savePhoto(f),
      card: (f) => this.saveCard(f),
      pose: () => this.p1.model.celebrate(),
      rotate: (dx, dy) => this.p1.rig.rotate(dx, dy),
      zoom: (d) => this.p1.rig.zoom(d),
      close: () => this.closeMenu(),
    });
    // Trees and rocks give way to the villages, the totems and the board.
    const clear = [
      ...VILLAGE_IDS.map((id) => ({ x: VILLAGES[id].x, z: VILLAGES[id].z, r: VILLAGES[id].radius + 2 })),
      ...TOTEM_IDS.map((id) => ({ ...TOTEMS[id], r: 3.5 })),
      { ...BOARD, r: 3 },
      ...BOSS_IDS.map((id) => ({ ...BOSS_ARENAS[id], r: 5 })),
      { ...DUEL_RING, r: DUEL_RING.r + 1.5 },
      { x: RIFT.x, z: RIFT.z, r: 7 },
    ];
    const props = generateProps(this.world).filter((pr) => !clear.some((c) => Math.hypot(pr.x - c.x, pr.z - c.z) < c.r));
    this.bushes = generateBushes(this.world);
    this.bushField = new BushField(this.bushes);
    this.veins = generateVeins(this.world);
    this.veinField = new VeinField(this.veins);
    this.grid = new PropGrid([...props, ...this.villageColliders()]);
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
    this.combat = new CombatScene(
      {
        heightAt: (x, z) => this.world.heightAt(x, z),
        slopeAt: (x, z) => this.world.slopeAt(x, z),
        biomeAt: (x, z) => this.world.biomeAt(x, z),
        spawnBiomeAt: (x, z) => biomaMigratorio(this.world.config.seed, this.world.climateAt(x, z), setorDe(x, z), this.session?.clock ?? 0),
        waterLevel: this.world.waterLevel,
        limit: this.world.limit,
        resolve: (x, z, r) => this.grid.resolve(x, z, r),
      },
      this.overlay,
      { x: SPAWN.x, z: SPAWN.z },
      {
        spellHit: (spell, w, owner) => this.spellHit(this.heroAt(owner), spell, w),
        bite: (w, raw, target) => this.onBite(this.heroAt(target), w, raw),
        windup: () => this.audio.growl(),
        defeated: (w, by) => this.onWildDefeated(w, by),
        hitSound: (crit) => this.audio.hit(crit),
        bossStep: (w, dt) => this.bossStep(w, dt),
        heroHit: (spell, owner, target) => this.duelSpell(owner, target, spell),
        fx: (fx) => {
          if (this.remoteLinks.size && this.lanFx.length < 80) this.lanFx.push(fx);
        },
      },
    );
    this.gfx.scene.add(this.combat.group);
    this.combat.zones = VILLAGE_IDS.map((id) => ({ x: VILLAGES[id].x, z: VILLAGES[id].z, r: VILLAGES[id].radius }));

    const touch = new TouchControls((action) => this.onAction(action));
    for (const [cls, label, action] of [
      ['tc-attack', '💥', 'atacar'],
      ['tc-spell1', '✦', 'magia1'],
      ['tc-spell2', '✦', 'magia2'],
      ['tc-skill1', '✦', 'habilidade1'],
      ['tc-skill2', '✦', 'habilidade2'],
      ['tc-dodge', '💨', 'esquivar'],
      ['tc-rest', '💤', 'descansar'],
      ['tc-emote', '😀', 'emote'],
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
        this.toast('As dicas vão aparecer de novo.', 'info');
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
          this.skillScreen.note('Aprendido.');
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
        this.skillScreen.note(`${back} ponto(s) devolvido(s)${cost ? ` por ${cost} Brilhos` : ''}.`);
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
          this.toast('Missão abandonada. Pode aceitar de novo com quem a deu.', 'info');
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
      touch.root,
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
      this.toast(`Controle ${e.gamepad.index + 1} conectado.`, 'info');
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

    this.applySettings(initialSettings);
    this.showTitleScene();
    this.title.show();
    startLoop((dt, rawDt) => this.frame(dt, rawDt));
  }

  private get p1(): Hero {
    return this.heroes[0];
  }

  private get session(): Session | null {
    return this.p1.session;
  }

  private get monster(): MonsterState | null {
    return this.p1.monster;
  }

  private get sandbox(): boolean {
    return this.p1.slot === 'sandbox';
  }

  /** NPCs, the campfire and the bushes block movement like trees do. */
  private villageColliders(): Prop[] {
    const c = (x: number, z: number, radius: number): Prop => ({ kind: 'rocha', x, y: 0, z, scale: 1, rotation: 0, radius });
    return [
      ...Object.values(NPCS)
        .filter((n) => !isVillager(n.id))
        .map((n) => c(n.x, n.z, 0.9)),
      ...VILLAGE_IDS.map((v) => c(BOARD_SPOT[v].x, BOARD_SPOT[v].z, 0.8)),
      c(CAMPFIRE.x, CAMPFIRE.z, 0.8),
      c(FORGE.x, FORGE.z, 0.7),
      ...this.bushes.map((b) => c(b.x, b.z, 0.7)),
      ...generateVeins(this.world).map((v) => c(v.x, v.z, 0.9)),
      ...this.villageBuilds.flatMap((v) => v.huts.map((hut) => c(hut.x, hut.z, hut.r))),
      ...TOTEM_IDS.map((id) => c(TOTEMS[id].x, TOTEMS[id].z, 0.7)),
      c(BOARD.x, BOARD.z, 0.9),
    ];
  }

  private buildVillage(): void {
    for (const npc of Object.values(NPCS)) {
      const c = new SculptCreature(undefined, { role: 'wild' });
      c.setVillager(npc.id);
      this.npcCreatures.set(npc.id, c);
      const g = c.root;
      g.name = `npc-${npc.id}`;
      g.position.set(npc.x, this.world.heightAt(npc.x, npc.z), npc.z);
      g.rotation.y = npc.facing;
      this.npcModels.set(npc.id, g);
      this.npcSpot.set(npc.id, { x: npc.x, z: npc.z, facing: npc.facing, act: null, walking: false });
      this.gfx.scene.add(g);
      const mark = el('span', { class: 'npc-mark', 'aria-hidden': 'true' });
      this.npcMarks.set(npc.id, mark);
      this.overlay.set(`npc-${npc.id}`, el('div', { class: 'npc-tag' }, mark, npc.name, el('small', {}, npc.role)), 32);
      this.overlay.move(`npc-${npc.id}`, npc.x, g.position.y + 2.5, npc.z);
    }
    this.campfire.group.position.set(CAMPFIRE.x, this.world.heightAt(CAMPFIRE.x, CAMPFIRE.z), CAMPFIRE.z);
    this.gfx.scene.add(this.campfire.group);
    this.setBushReady(() => true);
    this.forgeModel.position.set(FORGE.x, this.world.heightAt(FORGE.x, FORGE.z), FORGE.z);
    this.forgeModel.rotation.y = 0.5;
    this.overlay.set('forja', el('div', { class: 'npc-tag forge-tag' }, '⚒️ Bancada', el('small', {}, 'Forja')), 24);
    this.overlay.move('forja', FORGE.x, this.forgeModel.position.y + 1.9, FORGE.z);
    this.setVeinReady(() => true);
  }

  /** Bushes and veins: the map's own and the ones of the loaded blocks. */
  private setBushReady(isReady: (id: string) => boolean): void {
    this.bushField.setReady(isReady);
    this.streamer.setBushReady(isReady);
  }

  private setVeinReady(isReady: (id: string) => boolean): void {
    this.veinField.setReady(isReady);
    this.streamer.setVeinReady(isReady);
  }

  /** Weather of the sector the player is in (fase 31): a regional event can cover this sector alone. */
  private weatherHere(x: number, z: number, clock: number): WeatherId {
    return climaDoSetor(this.world.config.seed, this.world.biomeAt(x, z), setorDe(x, z), clock);
  }

  /** Villages, totems, the quest board, the escort follower and the weather particles. */
  private buildWorldPlaces(): void {
    for (const v of this.villageBuilds) this.gfx.scene.add(v.group);
    for (const id of TOTEM_IDS) {
      const t = TOTEMS[id];
      const y = this.world.heightAt(t.x, t.z);
      const totem = new Totem(t.x, y, t.z);
      this.totems.set(id, totem);
      this.gfx.scene.add(totem.group);
      this.overlay.set(`totem-${id}`, el('div', { class: 'place-tag' }, `🔥 ${t.name}`), 26);
      this.overlay.move(`totem-${id}`, t.x, y + 4, t.z);
    }
    this.boardModel.position.set(BOARD.x, this.world.heightAt(BOARD.x, BOARD.z), BOARD.z);
    this.boardModel.rotation.y = Math.atan2(SPAWN.x - BOARD.x, SPAWN.z - BOARD.z);
    this.overlay.set('quadro', el('div', { class: 'place-tag' }, '📜 Quadro de avisos'), 24);
    this.overlay.move('quadro', BOARD.x, this.boardModel.position.y + 2.8, BOARD.z);
    for (const v of VILLAGE_IDS) {
      const b = buildVillageBoard(VILLAGES[v].roof);
      const at = BOARD_SPOT[v];
      b.position.set(at.x, this.world.heightAt(at.x, at.z), at.z);
      b.rotation.y = Math.atan2(VILLAGES[v].x - at.x, VILLAGES[v].z - at.z) + Math.PI * 0.15;
      this.villageBoards.set(v, b);
      this.gfx.scene.add(b);
      const mark = el('span', { class: 'npc-mark', 'aria-hidden': 'true' });
      this.boardMarks.set(v, mark);
      this.overlay.set(`vboard-${v}`, el('div', { class: 'place-tag' }, mark, '📋 Pedidos'), 22);
      this.overlay.move(`vboard-${v}`, at.x, b.position.y + 2.4, at.z);
    }
    this.pipo.visible = false;
    this.pipo.name = 'pipo';
    this.pipoModel.setVillager('pipo');
    this.pipo.add(this.pipoModel.root);
    this.gfx.scene.add(this.boardModel, this.pipo, this.weatherFx.points);
    for (const id of BOSS_IDS) {
      const a = BOSS_ARENAS[id];
      const altar = buildAltar(new THREE.Color(ELEMENTS[BOSSES[id].element].color).getHex());
      altar.group.position.set(a.x, this.world.heightAt(a.x, a.z), a.z);
      this.altars.set(id, altar);
      this.gfx.scene.add(altar.group);
      this.overlay.set(`altar-${id}`, el('div', { class: 'place-tag boss-place' }, `☠ ${a.name}`), 34);
      this.overlay.move(`altar-${id}`, a.x, altar.group.position.y + 3.6, a.z);
    }
    this.gfx.scene.add(this.bossFx.group);
    this.duelRing.position.set(DUEL_RING.x, this.world.heightAt(DUEL_RING.x, DUEL_RING.z), DUEL_RING.z);
    this.gfx.scene.add(this.duelRing);
    this.overlay.set('ringue', el('div', { class: 'place-tag' }, '⚔ Ringue de duelo'), 30);
    this.overlay.move('ringue', DUEL_RING.x, this.duelRing.position.y + 2.6, DUEL_RING.z);
  }

  // ---------- Debug hooks (automated checks) ----------

  debugState(): Record<string, unknown> {
    const h = this.p1;
    const p = h.body;
    const s = h.session;
    return {
      mode: this.mode,
      slot: h.slot,
      model: { ...h.model.debugInfo(), emoteBar: this.emoteBar.open, gear: h.model.gearCount, service: serviceStats() },
      ui: {
        input: this.inputDevice,
        hud: this.settings.ui.hud,
        calm: document.documentElement.dataset.calm ?? null,
        tip: this.tipBox.current?.id ?? null,
        tipsSeen: [...this.tipsSeen],
      },
      villagers: [...this.npcCreatures.entries()].map(([id, c]) => ({ id, tris: c.debugInfo().tris, bones: c.debugInfo().bones })),
      pipoModel: { tris: this.pipoModel.debugInfo().tris, bones: this.pipoModel.debugInfo().bones },
      npcSpots: Object.fromEntries(
        [...this.npcSpot.entries()].map(([id, n]) => [id, { x: +n.x.toFixed(2), z: +n.z.toFixed(2), act: n.act, walking: n.walking }]),
      ),
      profile: {
        unlocked: Object.keys(this.prof.unlocked).length,
        counters: { ...this.prof.counters },
        sets: { ...this.prof.sets },
        title: this.prof.title,
        frame: this.prof.frame,
        palette: this.prof.palette,
        emotes: this.unlockedEmotes(),
      },
      village: s
        ? {
            builds: JSON.parse(JSON.stringify(s.world.builds)),
            defended: [...s.world.defended],
            choices: { ...s.world.choices },
            upgrades: [...this.upgrades.keys()],
            wave: this.wave ? { village: this.wave.village, n: this.wave.n, alive: this.waveAlive().length, pause: this.wave.pause } : null,
            marks: Object.fromEntries([...this.npcMarks.entries()].filter(([, m]) => m.textContent).map(([id, m]) => [id, m.textContent])),
            boardMarks: Object.fromEntries([...this.boardMarks.entries()].map(([id, m]) => [id, m.textContent])),
          }
        : null,
      sandbox: this.sandbox,
      cheats: { ...this.cheats },
      perf: {
        quality: this.settings.graphics.quality,
        bloom: this.gfx.bloom,
        glow: glow.boost,
        particles: this.combat.effects.particles.count,
        props: { ...this.propField.counts },
        fps: this.fps.value,
        ...this.gfx.stats,
      },
      music: { mood: this.moodTracker.mood, ambience: this.audio.ambienceKey, combat: this.audio.combatOn },
      shake: this.p1.shake,
      photo: { open: this.openMenu === this.photoMode, filter: this.photoMode.filter, last: this.lastPicture },
      endgame: s
        ? {
            ng: s.world.ng,
            rift: { ...s.world.rift },
            unlocked: riftUnlocked(s),
            canNg: canStartNgPlus(s),
            portal: this.riftModel.visible,
            levelBonus: this.combat.levelBonus,
            run: this.rift ? { tier: this.rift.plan.tier, wave: this.rift.wave, left: this.rift.left, ids: [...this.rift.ids] } : null,
          }
        : null,
      player: { x: p.x, y: p.y, z: p.z, inWater: p.inWater, grounded: p.grounded, walkSpeed: p.walkSpeed },
      camera: { yaw: h.rig.yaw, pitch: h.rig.pitch, distance: h.rig.distance },
      biome: this.world.biomeAt(p.x, p.z),
      temperature: this.world.temperatureAt(p.x, p.z),
      monster: s ? structuredClone(s.monster) : null,
      body: {
        base: this.p1.model.currentGenome?.base ?? null,
        waterWalk: this.p1.body.waterWalk,
        maxSlope: this.p1.body.maxSlope,
        sprint: this.p1.body.sprintMultiplier,
      },
      session: s ? structuredClone({ ...s, monster: undefined }) : null,
      wilds: this.combat.wilds.map((w) => ({
        id: w.id,
        species: w.species,
        level: w.level,
        x: w.x,
        z: w.z,
        hp: w.hp,
        maxHp: w.maxHp,
        mode: w.mode,
        elite: w.elite ? [...w.elite] : null,
        boss: w.boss,
        attack: w.attack,
        defense: w.defense,
      })),
      boss: this.fight
        ? {
            id: this.fight.boss,
            wildId: this.fight.wildId,
            phase: this.fight.phase,
            wins: this.fight.wins,
            telegraphs: this.fight.telegraphs.map((t) => ({ attack: t.attack, kind: t.kind, x: t.x, z: t.z, r: t.r, t: t.t })),
            hazards: this.fight.hazards.map((z) => ({ kind: z.kind, x: z.x, z: z.z, r: z.r })),
            fx: this.bossFx.count,
            bar: !this.bossBar.root.classList.contains('hidden'),
            music: this.audio.inBattle,
          }
        : null,
      spells: h.spells.filter((sp) => sp).map((sp) => sp!.element),
      actives: h.spells.map((sp) => sp?.id ?? null),
      combat: { dodgeCd: h.dodgeCd, invuln: h.invuln, lock: h.lock?.id ?? null, casco: h.casco, aura: h.aura, dashing: h.body.dashing },
      training: this.training?.debug() ?? null,
      gear: s
        ? {
            equipped: Object.fromEntries(
              Object.entries(s.gear.equipped).map(([k, v]) => [k, v ? { uid: v.uid, base: v.base, rarity: v.rarity, sockets: v.sockets } : null]),
            ),
            bag: s.gear.bag.map((v) => ({ uid: v.uid, base: v.base, rarity: v.rarity, sockets: v.sockets })),
            recipes: [...s.gear.recipes],
            meshes: h.model.gearCount,
            mods: { crit: h.mods?.crit ?? 0, defense: h.mods?.defense ?? 0, lifesteal: h.mods?.lifesteal ?? 0 },
          }
        : null,
      world: s
        ? {
            quests: structuredClone(s.world.quests),
            tracked: s.world.tracked,
            rep: { ...s.world.rep },
            totems: [...s.world.totems],
            villages: [...s.world.villages],
            achievements: [...s.world.achievements],
            seen: [...s.world.seen],
            explored: exploredShare(s.world),
            escort: s.world.escort ? { ...s.world.escort } : null,
            hour: hourOf(s.clock),
            day: dayOf(s.clock),
            weather: this.weather,
            night: isNight(s.clock),
            aggroMult: this.combat.aggroMult,
            markers: this.questHud.markerCount(),
            pipoVisible: this.pipo.visible,
            weatherFx: this.weatherFx.points.visible,
            litTotems: [...this.totems.values()].filter((t) => t.isLit).length,
            bossWins: { ...s.world.bossWins },
            mutations: [...s.world.mutations],
            elites: s.world.stats.elites,
            bosses: [...s.world.stats.bosses],
          }
        : null,
      coop: {
        players: this.players.map((x) => ({
          index: x.index,
          name: x.monster!.name,
          level: x.monster!.level,
          x: x.body.x,
          z: x.body.z,
          hp: x.monster!.hp,
          maxHp: x.monster!.maxHp,
          down: x.downState.down,
          revive: x.downState.revive,
          pad: x.pad,
          saves: x.saves,
          slot: x.slot,
          spells: x.spells.filter(Boolean).length,
          wallet: x.session!.wallet,
          kills: Object.values(x.session!.kills).reduce((a, n) => a + (n ?? 0), 0),
          bossWins: { ...x.session!.world.bossWins },
          clock: x.session!.clock,
          invuln: x.invuln,
        })),
        split: this.splitKey,
        duel: this.duel
          ? { players: [...this.duel.players], hp: [...this.duel.hp], max: [...this.duel.max], countdown: this.duel.countdown, winner: this.duel.winner }
          : null,
        heroTargets: this.combat.heroTargets?.length ?? 0,
      },
      net: this.net
        ? {
            role: 'remoto',
            joined: this.net.joined,
            index: this.net.index,
            others: [...this.net.others.keys()],
            boss: this.net.boss?.id ?? null,
            paused: this.net.paused,
          }
        : { role: this.remoteLinks.size ? 'anfitriao' : null, remotes: [...this.remoteLinks.keys()].map((h) => h.index), inviting: !!this.lanInvite },
      resting: h.resting,
      interact: this.interactTarget
        ? this.interactTarget.kind === 'bush'
          ? this.interactTarget.bush.id
          : this.interactTarget.kind === 'vein'
            ? this.interactTarget.vein.id
            : this.interactTarget.id
        : null,
      conditions: [...h.conditions],
      fps: this.fps.value,
      settings: this.settings,
      pads: [...this.pads.keys()],
      heroes: this.heroes.length,
      calls: this.gfx.renderer.info.render.calls,
      triangles: this.gfx.renderer.info.render.triangles,
    };
  }

  debugTeleport(x: number, z: number): void {
    const p = this.p1.body;
    p.placeAt(this.world.clampToBounds(x), this.world.clampToBounds(z), this.world, p.facing);
    this.p1.rig.snapBehind(p.facing);
  }

  /** Runs survival for `seconds` of standing still where the player is. */
  debugSimulate(seconds: number): void {
    for (let t = 0; t < seconds; t += 0.25) this.updateMonster(this.p1, 0.25, 0);
  }

  debugSetSurvival(patch: Partial<MonsterState['survival']>): void {
    if (this.monster) Object.assign(this.monster.survival, patch);
  }

  /** Puts a wild monster `dist` metres in front of the player. */
  debugSpawnWild(species: string, level: number, dist = 4, elite = false): number | null {
    if (!WILD_IDS.includes(species as WildSpeciesId)) return null;
    const p = this.p1.body;
    const x = p.x + Math.sin(p.facing) * dist;
    const z = p.z + Math.cos(p.facing) * dist;
    return this.combat.spawn(species as WildSpeciesId, level, x, z, elite).id;
  }

  /** Phase 12: go to a boss arena and start its fight (wins sets the rematch count); null ends the fight. */
  debugBoss(id: string | null, wins?: number): boolean {
    const s = this.session;
    if (!s) return false;
    this.endFight(false);
    if (id === null) return true;
    if (!isBossId(id)) return false;
    if (wins !== undefined) {
      if (wins > 0) s.world.bossWins[id] = Math.floor(wins);
      else delete s.world.bossWins[id];
    }
    this.goToArena(id);
    this.startBoss(this.p1, id);
    return !!this.fight;
  }

  /** Stands at the arena edge facing the altar. */
  private goToArena(id: BossId, gap = 12): void {
    const a = BOSS_ARENAS[id];
    const h = this.p1;
    h.body.placeAt(a.x, a.z + gap, this.world, Math.PI);
    h.rig.snapBehind(Math.PI);
    this.worldTimer = 0;
  }

  /** Adds XP through the normal level-up path. */
  debugXp(amount: number): void {
    if (this.monster) this.grantXp(this.p1, amount);
  }

  debugPatchMonster(patch: { affinity?: Record<string, number>; desmaios?: number; care?: Record<string, number> }): void {
    const m = this.monster;
    if (!m) return;
    if (patch.affinity) Object.assign(m.affinity, patch.affinity);
    if (patch.desmaios !== undefined) m.care.desmaios = patch.desmaios;
    if (patch.care) Object.assign(m.care.seconds, patch.care);
  }

  /** Phase 11: set the clock (seconds) or force a weather (null = automatic). */
  debugWorld(patch: { clock?: number; hour?: number; weather?: WeatherId | null }): void {
    const s = this.session;
    if (!s) return;
    if (patch.clock !== undefined) s.clock = patch.clock;
    if (patch.hour !== undefined) s.clock = clockAtHour(s.clock, patch.hour);
    if (patch.weather !== undefined) this.weatherOverride = patch.weather;
    this.worldTimer = 0;
  }

  /** Forces a quest state (tests): 'ativa' also places the escort follower; null removes the quest. */
  debugSetQuest(id: string, state: 'ativa' | 'concluida' | 'entregue' | null): boolean {
    const s = this.session;
    const d = questDef(id);
    if (!s || !d) return false;
    if (state === null) {
      abandonQuest(s, id);
      return true;
    }
    s.world.quests[id] = { id, state, progress: state === 'ativa' ? 0 : goalOf(d.objective) };
    if (state === 'ativa' && d.objective.type === 'escoltar') s.world.escort = { quest: id, x: d.objective.fromX, z: d.objective.fromZ };
    if (state === 'ativa') s.world.tracked = id;
    this.worldTimer = 0;
    return true;
  }

  /** Feeds a quest event (bosses come in phase 12; tests use this). */
  debugQuestEvent(ev: QuestEvent): void {
    this.questEvents(ev);
  }

  debugSave(): void {
    this.saveNow();
  }

  debugSetEnergy(v: number): void {
    if (this.session) this.session.energy = v;
  }

  /** Removes every wild (quiet tests). */
  /** Phase 13: adds a guest (slot 1-3, or 'teste' in the sandbox) on a gamepad index. Returns an error or null. */
  debugCoopJoin(source: GuestSource, pad: number): string | null {
    return this.joinGuest(source, pad);
  }

  debugCoopLeave(index: number): void {
    this.leaveGuest(index);
  }

  /** Moves or hurts any player (hp 0 knocks them out through the normal path). */
  debugHero(index: number, patch: { x?: number; z?: number; hp?: number }): boolean {
    const h = this.heroes[index];
    if (!h?.session) return false;
    if (patch.x !== undefined && patch.z !== undefined) {
      h.body.placeAt(patch.x, patch.z, this.world, h.body.facing);
      h.warp++;
    }
    if (patch.hp !== undefined) {
      h.session.monster.hp = Math.max(0, Math.round(patch.hp));
      if (h.session.monster.hp <= 0) this.knockOut(h);
    }
    return true;
  }

  /** A guest presses an action (as if on their pad). */
  debugGuestAction(index: number, action: string): void {
    const h = this.heroes[index];
    if (index > 0 && h?.session) this.onGuestAction(h, action as ActionId);
  }

  /** Phase 15: endgame setup for tests (cycle, Fenda record, every boss beaten, level). */
  debugEndgame(patch: { ng?: number; best?: number; bosses?: boolean; oneBoss?: boolean; level?: number }): void {
    const s = this.p1.session;
    if (!s) return;
    if (patch.ng !== undefined) s.world.ng = Math.max(0, Math.floor(patch.ng));
    if (patch.best !== undefined) s.world.rift.best = Math.max(0, Math.floor(patch.best));
    if (patch.bosses) {
      for (const b of BOSS_IDS) s.world.bossWins[b] = Math.max(1, s.world.bossWins[b] ?? 0);
      s.world.stats.bosses = [...BOSS_IDS];
      s.world.mutations = [];
    }
    if (patch.level !== undefined) s.monster.level = Math.max(1, Math.min(30, Math.floor(patch.level)));
    if (patch.oneBoss && !s.world.stats.bosses.length) s.world.stats.bosses = [BOSS_IDS[0]];
  }

  debugDuel(): boolean {
    this.tryStartDuel();
    return !!this.duel;
  }

  /** Hits a wild for an exact amount (through the normal hit path: immunity, defeat, rewards). */
  debugHitWild(id: number, amount: number): boolean {
    const w = this.combat.find(id);
    if (!w || w.mode === 'morto') return false;
    this.combat.hit(w, { amount: Math.max(1, Math.round(amount)), crit: false, mult: 1 });
    return true;
  }

  /** Faints the monster now (checkpoint tests). */
  /** Phase 20: pretend the last input came from this device. */
  debugInputDevice(d: string): void {
    if (d === 'teclado' || d === 'controle' || d === 'toque') this.setInputDevice(d);
  }

  /** Phase 20: jumps the tip clock (time-based tips). */
  debugPlaySeconds(sec: number): void {
    this.playSeconds = sec;
    this.tipCheck = 0;
  }

  /** Phase 23: sets what each village has built (perf and look checks). */
  debugVillage(patch: { builds?: Partial<Record<VillageId, string[]>> }): boolean {
    const s = this.session;
    if (!s) return false;
    if (patch.builds)
      for (const v of VILLAGE_IDS) s.world.builds[v] = (patch.builds[v] ?? s.world.builds[v] ?? []).filter((b) => VILLAGE_BUILDS[v].includes(b));
    this.syncUpgrades(s);
    return true;
  }

  debugEmote(id: string): void {
    this.playEmote(this.p1, id as EmoteId);
  }

  debugFaint(): void {
    const m = this.monster;
    if (!m || this.mode !== 'playing') return;
    m.hp = 0;
    this.faint(this.p1);
  }

  debugClearWilds(): void {
    const enabled = this.combat.enabled;
    this.combat.clear();
    this.combat.enabled = enabled;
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

  /** Imports save text into the slot screen's chosen slot (no file dialog in tests). */
  debugImport(slot: SlotId, text: string): boolean {
    this.slotScreen.setImportTarget(slot);
    this.slotScreen.finishImport(text);
    return !!readSave(this.store, slot);
  }

  debugExport(slot: SlotId): string | null {
    const data = readSave(this.store, slot);
    return data ? exportSave(data) : null;
  }

  // ---------- Flow ----------

  private refreshTitle(): void {
    const latest = latestSlot(this.store);
    this.title.setContinue(latest ? saveSummary(readSave(this.store, latest)) : null);
  }

  private showTitleScene(): void {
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
  newGame(): void {
    const slot = freeSlot(this.store);
    if (slot === null) {
      this.openSlots();
      this.slotScreen.setMessage('Os três slots estão em uso. Escolha qual substituir com "Novo jogo".');
      return;
    }
    this.startNewGame(slot);
  }

  private openSlots(): void {
    this.title.hide();
    this.slotScreen.setMessage('');
    this.slotScreen.show();
  }

  /** Sandbox: continues the sandbox monster, or hatches one. */
  private openSandboxGame(): void {
    if (readSave(this.store, 'sandbox')) this.continueGame('sandbox');
    else this.startNewGame('sandbox');
  }

  private startNewGame(slot: SlotId): void {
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
  private pickCore(core: CoreId): void {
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

  private beginAdventure(name: string): void {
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
  private enterWorld(seed: number): void {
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
    this.startPlaying();
  }

  /** Resets the phase 11 trackers for the session that just entered. */
  private enterLivingWorld(s: Session): void {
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
  private continueGame(slot: SlotId | null = latestSlot(this.store)): void {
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
  saveNow(): void {
    if (this.mode === 'title' || this.mode === 'creating') return;
    for (const h of this.heroes) {
      const s = h.session;
      if (!s || !h.saves) continue;
      const p = h.body;
      writeSave(this.store, makeSave(s, { x: p.x, z: p.z, facing: p.facing }, Date.now()), h.slot);
    }
    this.saveTimer = 0;
  }

  private exportSlot(slot: SlotId): void {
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

  /** Bigger body for later stages; the camera looks a bit higher. */
  private applyStageScale(h: Hero): void {
    const stage = h.session ? bodyStage(h.session.monster) : 1;
    h.stageScale = STAGE_SCALE[stage - 1];
    h.model.root.scale.setScalar(h.stageScale);
    h.rig.targetHeight = 1.3 * h.stageScale;
    // Pull the camera back for bigger forms (zoom limits grow too).
    h.rig.minDistance = 3.5 * h.stageScale;
    h.rig.maxDistance = 14 + 4 * (h.stageScale - 1);
    h.rig.distance = Math.max(h.rig.distance, 7.5 * h.stageScale * 0.85);
  }

  // ---------- Evolution ----------

  private startEvolution(h: Hero, plan: MergePlan): void {
    const m = h.requireSession().monster;
    h.resting = false;
    this.evo = { t: 0, plan, revealed: false, done: false, pulse: 0, hero: h, probe: null, slot: null, offers: [] };
    this.openMenuScreen(this.evolutionScreen, () => this.evolutionScreen.begin(m.name));
    this.audio.evolve();
  }

  private updateEvolution(dt: number): void {
    const e = this.evo;
    if (!e) return;
    const h = e.hero;
    const s = h.session;
    if (!s) return;
    e.t += dt;
    if (!this.settings.access.reduceMotion) h.rig.rotate(dt * 0.9, 0);
    if (e.revealed) return;
    e.pulse -= dt;
    if (e.pulse <= 0) {
      e.pulse = 0.55;
      h.model.celebrate();
      const p = h.body;
      this.combat.effects.particles.emit({
        x: p.x,
        y: p.y,
        z: p.z,
        color: this.elementColor(h),
        count: 26,
        speed: 1.8 + e.t,
        shape: 'espiral',
        radius: 1.3 * h.stageScale,
        life: [1, 1.6],
        size: [0.14, 0.3],
      });
    }
    const wobble = 1 + Math.sin(e.t * 14) * 0.06 * Math.min(1, e.t);
    h.model.root.scale.setScalar(h.stageScale * wobble);
    if (e.t >= EVOLVE_REVEAL) {
      e.revealed = true;
      h.model.root.scale.setScalar(h.stageScale);
      const probe = structuredClone(s.monster);
      applyArchetype(probe, e.plan);
      e.probe = probe;
      this.showOffers(null);
    }
  }

  /** The offers of the merge in progress, for the suggested mix (null) or one slot. */
  private showOffers(slot: PartSlot | null): void {
    const e = this.evo;
    if (!e?.probe || e.done) return;
    const m = e.hero.requireSession().monster;
    e.slot = slot;
    e.offers = offersFor(e.probe, slot ?? undefined);
    const sp = e.plan.species;
    const becomes = sp ? speciesOf(e.probe).name : null;
    this.evolutionScreen.choose({
      name: m.name,
      index: e.plan.index,
      level: e.plan.level,
      becomes,
      lineageChange: sp && sp.lineage !== m.lineage ? `Muda para a linhagem ${LINEAGES[sp.lineage].name}.` : null,
      reasons: sp?.reasons ?? [],
      monster: e.probe,
      slot,
      offers: e.offers,
      onSlot: (next) => {
        this.audio.click();
        this.showOffers(next);
      },
      onPick: (i) => this.pickMutation(i),
    });
  }

  private pickMutation(i: number): void {
    const e = this.evo;
    if (!e?.revealed || e.done) return;
    const offer = e.offers[i];
    if (!offer) return;
    const h = e.hero;
    const s = h.requireSession();
    const evolution = applyArchetype(s.monster, e.plan);
    if (evolution && !s.codex.includes(evolution.to.id)) s.codex.push(evolution.to.id);
    const result = applyMerge(s.monster, e.plan, offer, evolution);
    e.done = true;
    // A replaced part may close a skill branch: its points come back.
    const pruned = pruneSkills(s.monster, effectiveAffinity(s));
    if (pruned.refund > 0) this.toast(`Ramo ${pruned.closed.join(', ')} fechou: ${pruned.refund} ponto(s) de volta.`, 'info');
    h.model.setGenome(this.heroGenome(h, s.monster));
    this.applyStageScale(h);
    h.model.celebrate();
    this.audio.defeat();
    // The transformation: a flash, a shock ring and a burst of sparks in the new colour.
    const p = h.body;
    const c = this.elementColor(h);
    const fx = this.combat.effects;
    fx.burst(p.x, p.y + 1, p.z, 0xffffff, 2.6);
    fx.ring(p.x, p.y, p.z, 5, c, 0.8);
    fx.particles.emit({ x: p.x, y: p.y + 1, z: p.z, color: c, count: 90, speed: 7, gravity: 3, drag: 1.2, life: [0.8, 1.4], size: [0.16, 0.34] });
    fx.particles.emit({ x: p.x, y: p.y + 1, z: p.z, color: 0xffffff, count: 30, speed: 4, life: [0.5, 0.9], size: [0.2, 0.3] });
    h.shake = Math.max(h.shake, 0.5);
    this.evolutionScreen.reveal(result, s.monster.name, offer.reasons);
    this.refreshSpells(h);
    this.saveNow();
  }

  private finishEvolution(): void {
    if (!this.evo?.done) return;
    const name = this.evo.hero.requireSession().monster.name;
    this.evo = null;
    this.closeMenu();
    this.toast(`${name} está mais forte. Veja a genealogia (${this.keyText('arvore')}).`, 'good');
  }

  // ---------- Skills (K) ----------

  private skillsFrom: 'pause' | 'play' = 'play';

  private openSkills(from: 'pause' | 'play' = 'play'): void {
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

  private closeSkills(): void {
    if (this.skillsFrom === 'pause' && this.mode === 'paused') {
      this.skillScreen.hide();
      this.pause.show();
    } else {
      this.closeMenu();
    }
  }

  // ---------- Training grounds ----------

  private finishTraining(id: GroundId, score: number, element: ElementId | null): void {
    const h = this.p1;
    const s = h.session;
    if (!s) return;
    const r = rewardRun(s.monster, id, score, s.clock, element);
    const ups = Object.entries(r.ups).map(([st, n]) => `+${n} ${STAT_LABEL[st as StatId]}`);
    const aff = r.affinity ? ` · afinidade com ${ELEMENTS[r.affinity.element].name} +${r.affinity.amount.toFixed(1)}` : '';
    const g = GROUNDS[id];
    this.toast(
      `${MEDAL_ICON[r.medal]} ${MEDAL_LABEL[r.medal]} em ${g.name}: ${Math.floor(score)} ${g.unit}. ${ups.join(', ') || 'Treino guardado'}${aff} · +${r.xp} XP${r.mult < 1 ? ` (${Math.round(r.mult * 100)}% hoje)` : ''}.`,
      r.medal ? 'good' : 'info',
    );
    if (r.xp) this.grantXp(h, r.xp);
    this.questEvents({ type: 'train', ground: id, medal: r.medal }, h);
    this.audio.defeat();
    this.refreshSpells(h, true);
    this.saveNow();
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

  // ---------- Sandbox ----------

  private openSandboxPanel(): void {
    if (!this.sandbox || !this.session) return;
    this.openMenuScreen(this.sandboxPanel);
  }

  /** Every control of the sandbox panel. Later phases add their own sections here. */
  private sandboxSections(): SandboxSection[] {
    const h = this.p1;
    const s = h.requireSession();
    const m = s.monster;
    const note = (t: string) => {
      this.sandboxPanel.note(t);
      this.saveNow();
    };
    const redraw = (t: string) => {
      note(t);
      this.applyStageScale(h);
      this.refreshSpells(h);
      this.sandboxPanel.render();
    };
    return [
      {
        title: 'Monstro',
        rows: [
          sbNumber('Nível', 'nivel', m.level, 1, MAX_LEVEL, (v) => {
            setLevel(m, v);
            redraw(`Nível ${m.level} aplicado (stats recalculados).`);
          }),
          ...STAT_IDS.map((st) =>
            sbNumber(STAT_LABEL[st], `stat-${st}`, m.stats[st], 1, 999, (v) => {
              setStat(m, st, v);
              redraw(`${STAT_LABEL[st]} = ${m.stats[st]}.`);
            }),
          ),
          sbRow(
            sbButton('Curar tudo', 'curar', () => {
              m.hp = m.maxHp;
              m.survival = { fome: 100, sede: 100, temperatura: 37 };
              s.energy = maxEnergyFor(effectiveStats(s));
              note('Vida, energia, fome, sede e temperatura cheias.');
            }),
            sbButton('Forçar evolução agora', 'forcar-evolucao', () => this.sandboxForceEvolution(), true),
          ),
        ],
      },
      {
        title: 'Afinidade elemental',
        rows: ELEMENT_IDS.map((e) =>
          sbRange(
            ELEMENTS[e].name,
            `afin-${e}`,
            Math.round(m.affinity[e]),
            0,
            100,
            1,
            (v) => String(v),
            (v) => {
              setAffinity(m, e, v);
              this.refreshSpells(h);
            },
          ),
        ),
      },
      {
        title: 'Essências (para a próxima mesclagem)',
        rows: ELEMENT_IDS.map((e) =>
          sbNumber(ELEMENTS[e].name, `essencia-${e}`, m.essences[e] ?? 0, 0, 9, (v) => {
            const n = Math.round(v);
            if (n > 0) m.essences[e] = n;
            else delete m.essences[e];
            note(`Essência de ${ELEMENTS[e].name} = ${n}.`);
          }),
        ),
      },
      {
        title: 'Cuidado e desmaios',
        rows: [
          sbRange(
            'Cuidado',
            'cuidado',
            Math.round(careRatio(m) * 100),
            0,
            100,
            1,
            (v) => `${v}%`,
            (v) => setCare(m, v / 100),
          ),
          sbNumber('Desmaios', 'desmaios', m.care.desmaios, 0, 99, (v) => {
            m.care.desmaios = Math.round(v);
            note(`Desmaios = ${m.care.desmaios}.`);
          }),
        ],
      },
      {
        title: 'Itens e Brilhos',
        rows: [
          sbNumber('Brilhos', 'brilhos', s.wallet, 0, 9_999_999, (v) => {
            s.wallet = Math.round(v);
            note(`Brilhos = ${s.wallet}.`);
          }),
          sbPicker(
            'dar-item',
            ITEM_IDS.map((id) => ({ value: id, label: `${ITEMS[id].icon} ${ITEMS[id].name}` })),
            'Qtd.',
            5,
            99,
            'Dar',
            (id, qty) => {
              const got = isItemId(id) ? addItem(s.inventory, id, qty) : 0;
              note(got ? `+${got}× ${ITEMS[id as keyof typeof ITEMS].name}.` : 'A bolsa está cheia.');
            },
          ),
        ],
      },
      {
        title: 'Equipamento e forja',
        rows: [
          sbPicker(
            'dar-peca',
            GEAR_BASE_IDS.flatMap((id) =>
              RARITY_IDS.map((r) => ({ value: `${id}:${r}`, label: `${GEAR_BASES[id].icon} ${GEAR_BASES[id].name} · ${RARITIES[r].name}` })),
            ),
            'Nível',
            Math.max(1, m.level),
            30,
            'Dar peça',
            (v, level) => {
              const [id, r] = v.split(':');
              if (!isGearBaseId(id) || !RARITY_IDS.includes(r as Rarity)) return;
              if (s.gear.bag.length >= 30) return note('A mochila de equipamentos está cheia.');
              const it = rollGear(id, level, r as Rarity, s.gear.nextUid++, this.hitRng);
              s.gear.bag.push(it);
              note(`+ ${gearName(it)} (${RARITIES[it.rarity].name}, ${it.sockets.length} encaixe(s)).`);
            },
          ),
          sbRow(
            sbButton('Aprender todos os moldes', 'todos-moldes', () => {
              let n = 0;
              for (const id of GEAR_BASE_IDS) if (learnRecipe(s.gear, id)) n++;
              note(n ? `${n} molde(s) aprendido(s).` : 'Já conhece todos.');
            }),
            sbButton('Materiais da forja (10 de cada)', 'materiais', () => {
              for (const id of ['fibra', 'couro', 'pedraFerro', 'cristalGelo', 'escama', 'areiaVitrea', 'ambar'] as const) addItem(s.inventory, id, 10);
              note('+10 de cada material.');
            }),
            sbButton('Ir à forja', 'ir-forja', () => {
              this.debugTeleport(FORGE.x + 1.5, FORGE.z + 1.5);
              note('Na bancada do Malho.');
            }),
          ),
        ],
      },
      {
        title: 'Monstros selvagens',
        rows: [
          sbPicker(
            'criar-selvagem',
            WILD_IDS.map((id) => ({ value: id, label: WILD_SPECIES[id].name })),
            'Nível',
            Math.max(1, m.level),
            30,
            'Criar na frente',
            (id, level) => {
              this.debugSpawnWild(id, level, 6);
              note(`${WILD_SPECIES[id as WildSpeciesId].name} nível ${level} criado.`);
            },
          ),
          sbRow(
            sbButton('Remover todos', 'limpar-selvagens', () => {
              this.debugClearWilds();
              note('Selvagens removidos.');
            }),
          ),
        ],
      },
      {
        title: 'Elites e chefes',
        rows: [
          sbPicker(
            'criar-elite',
            WILD_IDS.map((id) => ({ value: id, label: WILD_SPECIES[id].name })),
            'Nível',
            Math.max(3, m.level),
            30,
            'Criar elite',
            (id, level) => {
              const wid = this.debugSpawnWild(id, level, 7, true);
              const w = wid === null ? null : this.combat.find(wid);
              note(w?.elite ? `Elite: ${WILD_SPECIES[id as WildSpeciesId].name} (${w.elite.join(', ')}).` : 'Não deu para criar.');
            },
          ),
          sbRow(
            ...BOSS_IDS.map((id) =>
              sbButton(`☠ ${BOSSES[id].name}`, `chefe-${id}`, () => {
                this.closeMenu();
                this.debugBoss(id);
              }),
            ),
          ),
          sbRow(
            ...BOSS_IDS.map((id) =>
              sbButton(`Ir: ${BOSS_ARENAS[id].name}`, `arena-${id}`, () => {
                this.endFight(false);
                this.goToArena(id, BOSSES[id].arena + 6);
                note(`Na beira de ${BOSS_ARENAS[id].name}.`);
              }),
            ),
          ),
          sbRow(
            sbButton('Encerrar luta', 'chefe-fim', () => {
              this.endFight(false);
              note('Luta encerrada.');
            }),
            sbButton('Zerar vitórias', 'chefe-zerar', () => {
              this.endFight(false);
              s.world.bossWins = {};
              s.world.mutations = [];
              note('Vitórias e mutações pendentes zeradas.');
            }),
          ),
        ],
      },
      {
        title: 'Mundo e trapaças',
        rows: [
          sbRow(
            ...SANDBOX_POINTS.map((pt) =>
              sbButton(pt.label, `ir-${pt.id}`, () => {
                this.debugTeleport(pt.x, pt.z);
                note(`Teleportado: ${pt.label}.`);
              }),
            ),
          ),
          sbToggle('Modo deus (não toma dano)', 'deus', this.cheats.god, (v) => (this.cheats.god = v)),
          sbToggle('Congelar fome, sede e temperatura', 'congelar', this.cheats.freezeSurvival, (v) => (this.cheats.freezeSurvival = v)),
          sbToggle('Mostrar área de acerto dos selvagens', 'hitbox', this.cheats.hitboxes, (v) => {
            this.cheats.hitboxes = v;
            this.combat.setHitboxes(v);
          }),
          sbToggle('Mostrar FPS', 'fps', this.settings.graphics.showFps, (v) =>
            this.applySettings({ ...this.settings, graphics: { ...this.settings.graphics, showFps: v } }),
          ),
          sbRange(
            'Velocidade do tempo',
            'tempo',
            this.cheats.timeScale,
            0.25,
            4,
            0.25,
            (v) => `${v}×`,
            (v) => (this.cheats.timeScale = v),
          ),
        ],
      },
      {
        title: 'Mundo vivo (missões, tempo, aldeias)',
        rows: [
          sbRange(
            'Hora do dia',
            'hora',
            Math.floor(hourOf(s.clock) * 2) / 2,
            0,
            23.5,
            0.5,
            (v) => `${Math.floor(v)}:${v % 1 ? '30' : '00'}`,
            (v) => {
              s.clock = clockAtHour(s.clock, v);
              this.worldTimer = 0;
            },
          ),
          sbRow(
            sbButton('Clima automático', 'clima-auto', () => {
              this.weatherOverride = null;
              this.worldTimer = 0;
              note('Clima automático (muda a cada 4 minutos por bioma).');
            }),
            ...(Object.keys(WEATHER) as WeatherId[]).map((id) =>
              sbButton(`${WEATHER[id].icon} ${WEATHER[id].name}`, `clima-${id}`, () => {
                this.weatherOverride = id;
                this.worldTimer = 0;
                note(`Clima: ${WEATHER[id].name}.`);
              }),
            ),
          ),
          ...VILLAGE_IDS.map((v) =>
            sbNumber(`Reputação: ${VILLAGES[v].name}`, `rep-${v}`, s.world.rep[v], 0, REP_MAX, (n) => {
              const notes = addRep(s, v, Math.round(n) - s.world.rep[v]);
              this.refreshSpells(h, true);
              note([`${VILLAGES[v].name}: ${s.world.rep[v]} (${repRank(s.world.rep[v])}).`, ...notes].join(' '));
            }),
          ),
          sbRow(
            sbButton('Completar missões ativas', 'completar-missoes', () => {
              let n = 0;
              for (const { def, st } of activeQuests(s)) {
                if (st.state !== 'ativa') continue;
                const o = def.objective;
                if (o.type === 'entregar' || o.type === 'coletar') addItem(s.inventory, o.item, o.count);
                st.state = 'concluida';
                st.progress = goalOf(o);
                if (s.world.escort?.quest === def.id) s.world.escort = null;
                n++;
              }
              this.refreshQuestHud(h);
              note(n ? `${n} missão(ões) pronta(s): entregue para quem pediu.` : 'Nenhuma missão ativa.');
            }),
            sbButton('Revelar o mapa', 'revelar-mapa', () => {
              s.world.explored = 'f'.repeat(s.world.explored.length);
              note('Mapa revelado.');
            }),
            sbButton('Acender todos os totens', 'todos-totens', () => {
              s.world.totems = [...TOTEM_IDS];
              for (const t of this.totems.values()) t.setLit(true);
              note(`Todos os totens acesos: viaje pelo mapa (${this.keyText('mapa')}).`);
            }),
          ),
          sbRow(
            ...VILLAGE_IDS.map((v) =>
              sbButton(`Ir: ${VILLAGES[v].name}`, `ir-aldeia-${v}`, () => {
                this.debugTeleport(TOTEMS[v].x + 2, TOTEMS[v].z + 2);
                note(`Teleportado: ${VILLAGES[v].name}.`);
              }),
            ),
            sbButton('Ir ao quadro', 'ir-quadro', () => {
              this.debugTeleport(BOARD.x + 1.6, BOARD.z + 1.6);
              note('No quadro de avisos.');
            }),
          ),
        ],
      },
      {
        title: 'Sandbox',
        rows: [
          sbRow(
            sbButton('Recomeçar sandbox (novo monstro)', 'recomecar-sandbox', () => {
              deleteSave(this.store, 'sandbox');
              this.openMenu?.hide();
              this.openMenu = null;
              this.toTitle(false);
              this.startNewGame('sandbox');
            }),
          ),
        ],
      },
    ];
  }

  /** Jumps to the next evolution level, which starts the evolution on the next HUD tick. */
  private sandboxForceEvolution(): void {
    const m = this.monster;
    if (!m) return;
    if (m.merges >= MAX_MERGES) {
      this.sandboxPanel.note('Já fez as 4 mesclagens.');
      return;
    }
    const target = MERGE_LEVELS[m.merges];
    if (m.level < target) setLevel(m, target);
    this.closeMenu();
  }

  // ---------- Modes ----------

  private startPlaying(): void {
    this.mode = 'playing';
    this.input.setEnabled(true);
    this.hud.setVisible(true);
    this.questHud.setVisible(true);
    this.refreshTouchVisibility();
    if (!this.device.touch) this.input.keyboardMouse.requestLock();
    this.updateHint();
  }

  pauseGame(): void {
    if (this.mode !== 'playing') return;
    if (this.training?.active) {
      this.training.cancel();
      this.toast('Treino cancelado.', 'info');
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
  }

  /** Pause → a menu, without asking for the pointer lock in between (a late lock would eat the menu's clicks). */
  private openFromPause(screen: Screen): void {
    if (this.mode !== 'paused' || !this.session) return;
    this.pause.hide();
    this.mode = 'playing';
    this.openMenuScreen(screen);
  }

  private closeMenu(): void {
    if (this.mode !== 'menu') return;
    this.openMenu?.hide();
    this.openMenu = null;
    this.startPlaying();
  }

  toTitle(showTitle = true): void {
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

  private openSettings(from: 'title' | 'pause'): void {
    this.settingsReturn = from;
    (from === 'title' ? this.title : this.pause).hide();
    this.settingsPanel.show();
  }

  private closeSettings(): void {
    this.settingsPanel.hide();
    (this.settingsReturn === 'pause' ? this.pause : this.title).show();
  }

  /** Phase 20: every control on keyboard, pad and touch. */
  private openControls(from: 'title' | 'pause' | 'settings'): void {
    this.controlsReturn = from;
    (from === 'title' ? this.title : from === 'pause' ? this.pause : this.settingsPanel).hide();
    this.controlsScreen.show();
  }

  private closeControls(): void {
    this.controlsScreen.hide();
    if (this.controlsReturn === 'settings') this.settingsPanel.show();
    else (this.controlsReturn === 'pause' && this.mode === 'paused' ? this.pause : this.mode === 'title' ? this.title : this.pause).show();
  }

  /** Keyboard, pad or touch: prompts, the action bar and the tip follow the last one used. */
  private setInputDevice(d: InputDevice): void {
    if (d === this.inputDevice) return;
    this.inputDevice = d;
    document.documentElement.dataset.input = d;
    if (this.session) this.renderActionBar();
    if (this.tipBox.current) this.tipBox.render(d);
    if (this.controlsScreen?.visible) this.controlsScreen.render();
    this.updateHint();
  }

  private promptOf(a: ActionId): Prompt {
    return promptFor(this.inputDevice, this.settings.controls.bindings, a);
  }

  /** Replaces `{acao}` in a message with the cap of the device in use. */
  private withKeys(text: string): string {
    return text.replace(/\{(\w+)\}/g, (_, a: string) => this.keyText(a as ActionId));
  }

  private keyText(a: ActionId): string {
    return promptText(this.inputDevice, this.settings.controls.bindings, a);
  }

  applySettings(next: Settings): void {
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
    if (!next.graphics.autoQuality) this.autoQuality.reset();
    if (next.graphics.quality !== prevQuality) {
      this.gfx.applyQuality(preset);
      this.decor.setRadius(preset.decorRadiusCells);
      this.streamer.setLoadRadius(loadRadiusFor(preset.viewDistance));
    }
    if (!next.graphics.showFps) this.hud.setFps(null);
    this.refreshTouchVisibility();
    if (this.session) this.refreshSpells(this.p1, true);
  }

  private refreshTouchVisibility(): void {
    const touch = touchControlsVisible(this.settings, this.device);
    this.input.touch.setVisible(this.mode === 'playing' && touch);
    this.actionBar.setVisible(this.mode === 'playing' && !touch);
  }

  private onPointerLock(locked: boolean): void {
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

  private updateHint(): void {
    const padInUse = this.pads.size > 0;
    const needsClick = this.mode === 'playing' && !this.device.touch && !padInUse && !this.input.keyboardMouse.locked;
    this.hud.setHint(needsClick ? 'Clique na tela para controlar a câmera' : null);
  }

  /** Esc / back button: closes the top menu, or pauses / resumes. */
  private back(): void {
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

  private onGlobalKey(e: KeyboardEvent): void {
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
        (action === 'foto' && this.openMenu === this.photoMode);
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
  private pollPads(dt: number): { moveX: number; moveY: number; lookX: number; lookY: number; sprint: boolean; jump: boolean; fly: boolean } | null {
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
        if (live) for (const a of f.pressed) this.onGuestAction(guest, a);
        // Start pauses and resumes for everyone; menus stay with J1.
        else if (f.buttons.includes(9)) this.back();
        continue;
      }
      if (f.buttons.length || Math.hypot(f.moveX, f.moveY) > 0.4 || Math.abs(f.rightY) > 0.4) this.setInputDevice('controle');
      if (this.mode === 'playing') {
        for (const a of f.pressed) this.onAction(a);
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
  private onAction(action: string, h: Hero = this.p1): void {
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
        this.melee(h);
        break;
      case 'magia1':
      case 'magia2':
      case 'habilidade1':
      case 'habilidade2':
        this.cast(h, ['magia1', 'magia2', 'habilidade1', 'habilidade2'].indexOf(action));
        break;
      case 'esquivar':
        this.dodge(h);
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
          this.toast(action === 'comer' ? 'Nada para comer na bolsa.' : 'Nada para beber na bolsa.', 'warn');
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
   * `to`: a remote player gets it on their own screen (and not here); 'todos' shows it here and on
   * every remote screen. Without `to`, a toast raised while acting for a remote player goes to them.
   */
  private toast(text: string, kind: ToastKind = 'info', to: Hero | 'todos' | null = null): void {
    const target = to ?? this.toastFor;
    if (target instanceof Hero && target.remote) {
      this.remoteLinks.get(target)?.peer.send({ t: 'aviso', text, kind });
      return;
    }
    this.toasts.show(text, kind);
    if (target === 'todos') for (const l of this.remoteLinks.values()) l.peer.send({ t: 'aviso', text, kind });
  }

  /** Runs `fn` with the toasts going to `h` (see toast). */
  private asFor<T>(h: Hero, fn: () => T): T {
    const prev = this.toastFor;
    this.toastFor = h;
    try {
      return fn();
    } finally {
      this.toastFor = prev;
    }
  }

  // ---------- Interaction ----------

  private findInteractable(h: Hero): Interactable | null {
    const s = h.session;
    if (!s) return null;
    const p = h.body;
    let best: Interactable | null = null;
    let bestD = Infinity;
    for (const npc of Object.values(NPCS)) {
      const at = this.npcSpot.get(npc.id) ?? npc;
      const d = Math.hypot(at.x - p.x, at.z - p.z);
      if (d < NPC_REACH && d < bestD) {
        best = { kind: 'npc', id: npc.id };
        bestD = d;
      }
    }
    // Village boards compete with walking villagers: the closest one wins.
    for (const v of VILLAGE_IDS) {
      const d = Math.hypot(BOARD_SPOT[v].x - p.x, BOARD_SPOT[v].z - p.z);
      if (d < NPC_REACH && d < bestD) {
        best = { kind: 'vboard', id: BOARD_OF[v] };
        bestD = d;
      }
    }
    if (best) return best;
    if (Math.hypot(FORGE.x - p.x, FORGE.z - p.z) < NPC_REACH) return { kind: 'forge', id: 'forja' };
    if (Math.hypot(BOARD.x - p.x, BOARD.z - p.z) < NPC_REACH) return { kind: 'board', id: 'quadro' };
    for (const id of s.world.totems) if (Math.hypot(TOTEMS[id].x - p.x, TOTEMS[id].z - p.z) < TOTEM_REACH) return { kind: 'totem', id };
    if (!this.duel && this.players.length > 1 && inRing(p.x, p.z)) return { kind: 'duelo', id: 'ringue' };
    if (h === this.p1 && !this.rift && !this.fight && !this.sandbox && riftUnlocked(s) && Math.hypot(RIFT.x - p.x, RIFT.z - p.z) < RIFT.reach)
      return { kind: 'fenda', id: 'fenda' };
    if (!this.fight)
      for (const id of BOSS_IDS)
        if ((s.world.bossWins[id] ?? 0) > 0 && Math.hypot(BOSS_ARENAS[id].x - p.x, BOSS_ARENAS[id].z - p.z) < NPC_REACH + 1.5) return { kind: 'altar', id };
    const ground = this.training?.nearGround(p.x, p.z);
    if (ground) return { kind: 'ground', id: ground };
    for (const v of [...this.veins, ...this.streamer.veins()]) {
      const d = Math.hypot(v.x - p.x, v.z - p.z);
      if (d < VEIN_REACH && d < bestD && veinReady(s, v.id)) {
        best = { kind: 'vein', vein: v };
        bestD = d;
      }
    }
    if (best) return best;
    for (const b of [...this.bushes, ...this.streamer.bushes()]) {
      const d = Math.hypot(b.x - p.x, b.z - p.z);
      if (d < BUSH_REACH && d < bestD && bushReady(s, b.id)) {
        best = { kind: 'bush', bush: b };
        bestD = d;
      }
    }
    return best;
  }

  private interactLabel(t: Interactable): { desktop: string; touch: string } {
    if (t.kind === 'npc') return { desktop: `Falar com ${NPCS[t.id].name}`, touch: 'Falar' };
    if (t.kind === 'forge') return { desktop: `Usar a forja`, touch: 'Forja' };
    if (t.kind === 'board') return { desktop: `Quadro de avisos`, touch: 'Quadro' };
    if (t.kind === 'vboard') return { desktop: `Pedidos de ${VILLAGES[VILLAGE_OF_BOARD[t.id]].name}`, touch: 'Pedidos' };
    if (t.kind === 'totem') return { desktop: `Totem: viagem rápida`, touch: 'Viajar' };
    if (t.kind === 'altar') return { desktop: `Altar: ${BOSS_ARENAS[t.id].name}`, touch: 'Altar' };
    if (t.kind === 'duelo') return { desktop: `Começar duelo`, touch: 'Duelo' };
    if (t.kind === 'fenda') return { desktop: `Entrar na Fenda ${nextRiftTier(this.p1.requireSession())}`, touch: 'Fenda' };
    if (t.kind === 'vein') return { desktop: `Minerar`, touch: 'Minerar' };
    if (t.kind === 'ground') {
      const g = GROUNDS[t.id];
      return this.training?.active ? { desktop: `Parar o treino`, touch: 'Parar' } : { desktop: `Treino: ${g.name} (${g.trains})`, touch: 'Treinar' };
    }
    return { desktop: `Colher frutas`, touch: 'Colher' };
  }

  private interact(): void {
    const t = this.interactTarget;
    const s = this.session;
    if (!t || !s) return;
    if (t.kind === 'ground') {
      if (this.training?.active) {
        this.training.cancel();
        this.toast('Treino cancelado.', 'info');
        return;
      }
      const runs = runsToday(s.monster, t.id, s.clock);
      this.training?.start(t.id, runSeed(s.monster, t.id, runs + (s.monster.trainingLog.best[t.id] ?? 0) * 7));
      if (runs > 0) this.toast(`${runs + 1}ª vez hoje neste treino: rende menos. Amanhã volta ao normal.`, 'info');
      return;
    }
    if (t.kind === 'bush') {
      const got = harvestBush(s, t.bush.id);
      if (got > 0) {
        this.toast(`+${got} Fruta-doce`, 'good');
        this.overlay.float(`+${got} 🍑`, 'float-good', t.bush.x, t.bush.y + 1.4, t.bush.z);
        this.audio.click();
        this.setBushReady((id) => bushReady(s, id));
      } else {
        this.toast('A bolsa está cheia.', 'warn');
      }
      return;
    }
    if (t.kind === 'forge') {
      this.openMenuScreen(this.forgeScreen);
      return;
    }
    if (t.kind === 'board') {
      this.useBoard();
      return;
    }
    if (t.kind === 'vboard') {
      this.useBoard(t.id);
      return;
    }
    if (t.kind === 'altar') {
      this.useAltar(t.id);
      return;
    }
    if (t.kind === 'duelo') {
      this.tryStartDuel();
      return;
    }
    if (t.kind === 'fenda') {
      this.startRift();
      return;
    }
    if (t.kind === 'totem') {
      this.openMenuScreen(this.mapScreen);
      this.mapScreen.note(`Totem de ${TOTEMS[t.id].name}. Toque num totem aceso para viajar.`);
      return;
    }
    if (t.kind === 'vein') {
      const got = mineVein(s, t.vein);
      if (got.length) {
        this.questEvents({ type: 'mine' });
        this.overlay.float(got.map(([id, q]) => `+${q} ${ITEMS[id].icon}`).join(' '), 'float-good', t.vein.x, t.vein.y + 1.6, t.vein.z);
        this.toast(`Minerou ${got.map(([id, q]) => `${q}× ${ITEMS[id].name}`).join(' e ')}.`, 'good');
        this.audio.swing();
        this.p1.model.attack();
        this.setVeinReady((id) => veinReady(s, id));
      } else {
        this.toast('A bolsa está cheia.', 'warn');
      }
      return;
    }
    this.talkTo(t.id);
  }

  // ---------- Quests: talking, offers, turn-in ----------

  /** Every NPC conversation: counts for "talk" objectives, then hands in what is ready, then the NPC's own dialog. */
  private talkTo(npc: NpcId): void {
    const s = this.p1.requireSession();
    this.questEvents({ type: 'talk', npc });
    const ready = deliverableTo(s, npc);
    if (ready.length) {
      this.deliver(npc, ready[0]);
      return;
    }
    if (isVillager(npc)) this.talkToVillager(npc);
    else if (npc === 'guia') this.talkToGuide(0);
    else if (npc === 'ferreiro') this.talkToSmith();
    else if (npc === 'mercador') this.talkToMerchant();
    else this.talkToChief(npc);
  }

  private talkToChief(npc: NpcId): void {
    const s = this.p1.requireSession();
    const v = VILLAGE_IDS.find((id) => VILLAGES[id].chief === npc);
    const rep = v ? s.world.rep[v] : 0;
    const quests = this.questOption(npc);
    this.say(
      npc,
      `${CHIEF_GREETING[npc] ?? 'Olá.'}${v ? ` (${VILLAGES[v].name}: ${repRank(rep)}, ${rep}/${REP_MAX})` : ''}`,
      [...quests, { label: 'Tchau', action: 'sair', primary: !quests.length }],
      (a) => (a === 'missoes' ? this.offerQuests(npc) : this.closeMenu()),
    );
  }

  private useBoard(board: 'quadro' | VillageBoardId = 'quadro'): void {
    const s = this.p1.requireSession();
    const ready = deliverableTo(s, board);
    if (ready.length) this.deliver(board, ready[0]);
    else this.offerQuests(board);
  }

  /** Phase 22: a villager says what fits the hour, offers quests, and the miller hands out the barn's basket. */
  private talkToVillager(id: VillagerId): void {
    const s = this.p1.requireSession();
    const v = VILLAGER_HOME[id];
    const act = this.npcSpot.get(id)?.act ?? 'trabalho';
    if (!this.sandbox && addToSet(this.prof, 'vizinhos', id)) this.profileDirty = true;
    let text = VILLAGER_LINES[id][act];
    const day = dayOf(s.clock);
    if (id === 'moleiro' && (s.world.builds.vale ?? []).includes('celeiro') && s.world.gifts.vale !== day) {
      const got = addItem(s.inventory, 'frutaDoce', 3);
      if (got > 0) {
        s.world.gifts.vale = day;
        text = `Do celeiro novo, para você: ${got}× Fruta-doce. Volte amanhã que tem mais!`;
        this.toast(`+${got} Fruta-doce (cesta do celeiro)`, 'good');
      }
    }
    const built = (s.world.builds[v] ?? []).map((b) => BUILD_INFO[b]?.name).filter(Boolean);
    if (built.length && act === 'praca') text += ` Já temos: ${built.join(', ')}.`;
    const quests = this.questOption(id);
    this.say(id, text, [...quests, { label: 'Tchau', action: 'sair', primary: !quests.length }], (a) =>
      a === 'missoes' ? this.offerQuests(id) : this.closeMenu(),
    );
  }

  /** "Missões (n)" for a dialog, when the giver has something to offer now. */
  private questOption(giver: QuestGiver): DialogOption[] {
    const n = offersFrom(this.p1.requireSession(), giver).filter((o) => !o.block).length;
    return n ? [{ label: `Missões (${n})`, action: 'missoes', primary: true }] : [];
  }

  /** The giver's list; a single offer goes straight to its pitch. */
  private offerQuests(giver: QuestGiver): void {
    const s = this.p1.requireSession();
    const list = offersFrom(s, giver);
    const open = list.filter((o) => !o.block);
    const later = list.filter((o) => o.block);
    if (open.length === 1 && !later.length) {
      this.offerQuest(giver, open[0].def);
      return;
    }
    const wait = later.map((o) => `${o.def.title} (${o.block!.replace(/\.$/, '').toLowerCase()})`).join('; ');
    const text = open.length
      ? `O que há para fazer:${wait ? ` Depois: ${wait}.` : ''}`
      : giver === 'quadro' || isVillageBoard(giver)
        ? 'Nenhum pedido novo hoje. Volte amanhã: o quadro muda a cada dia.'
        : wait
          ? `Ainda não tenho nada para você. Depois: ${wait}.`
          : 'Por enquanto, nada. Obrigado por perguntar.';
    this.speak(
      giver,
      text,
      [
        ...open.slice(0, 4).map((o, i) => ({ label: o.def.title, action: `q:${o.def.id}`, primary: i === 0 })),
        { label: 'Voltar', action: 'sair', primary: !open.length },
      ],
      (a) => {
        const d = a.startsWith('q:') ? questDef(a.slice(2)) : null;
        if (d) this.offerQuest(giver, d);
        else this.closeMenu();
      },
    );
  }

  private offerQuest(giver: QuestGiver, d: QuestDef): void {
    const s = this.p1.requireSession();
    this.speak(
      giver,
      `${d.intro} — Objetivo: ${d.summary} Recompensa: ${this.rewardText(d)}.`,
      [
        { label: 'Aceitar', action: 'aceitar', primary: true },
        { label: 'Agora não', action: 'sair' },
      ],
      (a) => {
        this.closeMenu();
        if (a !== 'aceitar') return;
        const r = acceptQuest(s, d.id);
        this.toast(r.message, r.ok ? 'good' : 'warn');
        if (!r.ok) return;
        this.audio.jump();
        for (const done of questTick(s, this.p1.body.x, this.p1.body.z)) this.questReady(done);
        this.refreshQuestHud(this.p1);
        this.saveNow();
      },
    );
  }

  private rewardText(d: QuestDef): string {
    const r = d.rewards;
    const scale = d.kind === 'diaria' ? 1 + this.p1.requireSession().monster.level * 0.12 : 1;
    const parts = [`${Math.round(r.xp * scale)} XP`, `${Math.round(r.brilhos * scale)} ✦`];
    for (const [id, q] of r.items ?? []) parts.push(`${q}× ${ITEMS[id].name}`);
    if (r.skillPoints) parts.push(`${r.skillPoints} ponto${r.skillPoints > 1 ? 's' : ''} de habilidade`);
    if (r.recipe) parts.push(`molde: ${GEAR_BASES[r.recipe].name}`);
    for (const [v, n] of Object.entries(r.rep ?? {})) parts.push(`+${n} reputação (${VILLAGES[v as VillageId].name})`);
    return parts.join(', ');
  }

  /** Turns a quest in right away (rewards are never lost to a closed dialog), then thanks the player. */
  private deliver(giver: QuestGiver, d: QuestDef, pick?: number): void {
    const h = this.p1;
    const s = h.requireSession();
    const ch = d.choice;
    if (ch && pick === undefined) {
      // Phase 22: the conversation asks first; the answer picks the extra reward.
      this.speak(
        giver,
        ch.prompt,
        ch.options.map((o, i) => ({ label: o.label, action: `c:${i}`, primary: i === 0 })),
        (a) => this.deliver(giver, d, a.startsWith('c:') ? Number(a.slice(2)) : 0),
      );
      return;
    }
    const r = turnInQuest(s, d.id, giver, pick ?? 0);
    if (!r.ok) {
      this.toast(r.message, 'warn');
      return;
    }
    this.count('missoes');
    if (d.kind === 'diaria') this.count('diarias');
    if (d.id.startsWith('v:')) this.count('pedidos');
    if (ch) {
      this.count('escolhas');
      r.message = ch.options[Math.max(0, Math.min(ch.options.length - 1, pick ?? 0))].reply;
    }
    this.syncUpgrades(s);
    this.grantXp(h, r.xp ?? 0);
    if (d.objective.type === 'construir') this.audio.build();
    else this.audio.fanfare();
    this.refreshSpells(h, true);
    this.toast(`Missão entregue: ${d.title}. +${r.xp} XP, +${r.rewards?.brilhos ?? 0} ✦${r.notes?.length ? `, ${r.notes.join(', ')}` : ''}.`, 'good');
    this.saveNow();
    const more = deliverableTo(s, giver).length > 0;
    const offers = offersFrom(s, giver).some((o) => !o.block);
    this.speak(giver, r.message, [{ label: more ? 'Tenho mais uma' : offers ? 'Tem mais alguma coisa?' : 'De nada!', action: 'ok', primary: true }], () => {
      const next = deliverableTo(s, giver);
      if (next.length) this.deliver(giver, next[0]);
      else if (offers) this.offerQuests(giver);
      else this.closeMenu();
    });
  }

  /** Dialog for an NPC or the board. */
  private speak(giver: QuestGiver, text: string, options: DialogOption[], onPick: (action: string) => void): void {
    if (giver !== 'quadro' && !isVillageBoard(giver)) {
      this.say(giver, text, options, onPick);
      return;
    }
    const name = giver === 'quadro' ? BOARD_SPEAKER.name : `Quadro de ${VILLAGES[VILLAGE_OF_BOARD[giver]].name}`;
    const role = giver === 'quadro' ? BOARD_SPEAKER.role : 'pedidos da aldeia';
    this.openMenuScreen(this.dialog, () => this.dialog.open(name, role, text, options, onPick));
  }

  private questEvents(ev: QuestEvent, h: Hero = this.p1): void {
    const s = h.session;
    if (!s) return;
    for (const d of questEvent(s, ev)) this.questReady(d);
  }

  private questReady(d: QuestDef): void {
    this.toast(`✔ ${d.title}: pronto! Volte para ${giverName(turnInOf(d))}.`, 'good');
    this.audio.click();
    this.refreshQuestHud(this.p1);
  }

  private talkToSmith(text?: string): void {
    const s = this.p1.requireSession();
    const first = !s.flags.metSmith;
    s.flags.metSmith = true;
    this.say(
      'ferreiro',
      text ?? SMITH_GREETING[first ? 0 : 1],
      [
        { label: 'Usar a forja', action: 'forja', primary: true },
        ...this.questOption('ferreiro').map((o) => ({ ...o, primary: false })),
        { label: 'Alguma dica?', action: 'dica' },
        { label: 'Tchau', action: 'sair' },
      ],
      (a) => {
        if (a === 'forja') this.openMenuScreen(this.forgeScreen);
        else if (a === 'missoes') this.offerQuests('ferreiro');
        else if (a === 'dica') this.talkToSmith(SMITH_TIPS[s.flags.guideTip++ % SMITH_TIPS.length]);
        else this.closeMenu();
      },
    );
  }

  // ---------- Equipment (U) and forge ----------

  private equipFrom: 'pause' | 'play' = 'play';

  private openEquip(from: 'pause' | 'play'): void {
    if (!this.session) return;
    this.equipFrom = from;
    if (from === 'pause') {
      this.pause.hide();
      this.equipScreen.show();
    } else {
      this.openMenuScreen(this.equipScreen);
    }
  }

  private closeEquip(): void {
    if (this.equipFrom === 'pause' && this.mode === 'paused') {
      this.equipScreen.hide();
      this.pause.show();
    } else {
      this.closeMenu();
    }
  }

  private gearAction(r: { ok: boolean; message: string }): void {
    if (r.ok) this.audio.click();
    else this.audio.denied();
    this.refreshSpells(this.p1, true);
    this.equipScreen.render();
    this.equipScreen.note(r.message);
    if (r.ok) this.saveNow();
  }

  private forgeAction(r: { ok: boolean; message: string }): void {
    if (r.ok) this.audio.click();
    else this.audio.denied();
    this.forgeScreen.render();
    this.forgeScreen.note(r.message);
    if (r.ok) this.saveNow();
  }

  /** What the model wears. */
  private gearVisuals(h: Hero): GearVisual[] {
    const s = h.session;
    if (!s) return [];
    const out: GearVisual[] = [];
    for (const slot of GEAR_SLOTS) {
      const it = s.gear.equipped[slot];
      if (!it) continue;
      const b = GEAR_BASES[it.base];
      const rar = RARITY_IDS.indexOf(it.rarity);
      out.push({ slot, look: b.look, color: b.color, gem: rar >= 2 ? parseInt(RARITIES[it.rarity].color.slice(1), 16) : undefined });
    }
    return out;
  }

  private say(npc: NpcId, text: string, options: DialogOption[], onPick: (action: string) => void): void {
    const def = NPCS[npc];
    this.openMenuScreen(this.dialog, () => this.dialog.open(def.name, def.role, text, options, onPick));
  }

  private talkToGuide(step: number): void {
    const s = this.p1.requireSession();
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
        this.toast('O Velho Tomo tem uma missão para você: fale com ele de novo.', 'info');
        this.audio.jump();
      });
      return;
    }
    const tip = GUIDE_TIPS[s.flags.guideTip % GUIDE_TIPS.length];
    s.flags.guideTip++;
    const quests = this.questOption('guia');
    this.say('guia', tip, [...quests, { label: 'Mais uma dica', action: 'dica', primary: !quests.length }, { label: 'Tchau', action: 'sair' }], (a) =>
      a === 'missoes' ? this.offerQuests('guia') : a === 'dica' ? this.talkToGuide(0) : this.closeMenu(),
    );
  }

  private talkToMerchant(): void {
    const s = this.p1.requireSession();
    const text = MERCHANT_GREETING[s.flags.metMerchant ? 1 : 0];
    s.flags.metMerchant = true;
    this.say(
      'mercador',
      text,
      [
        { label: 'Ver mercadorias', action: 'loja', primary: true },
        ...this.questOption('mercador').map((o) => ({ ...o, primary: false })),
        { label: 'Tchau', action: 'sair' },
      ],
      (a) => {
        if (a === 'loja') this.openMenuScreen(this.shopScreen);
        else if (a === 'missoes') this.offerQuests('mercador');
        else this.closeMenu();
      },
    );
  }

  // ---------- Simulation ----------

  /** Survival, exploration XP and fainting for one step. `metres` is the distance walked in it. */
  private updateMonster(h: Hero, dt: number, metres: number): void {
    const s = h.session;
    if (!s) return;
    const m = s.monster;
    const p = h.body;
    s.clock += dt;
    for (const id of tickBuffs(s, dt)) this.toast(`${BUFF_LABEL[id]}: o efeito acabou.`, 'info');

    const wading = this.world.heightAt(p.x, p.z) < this.world.waterLevel;
    const env: Environment = {
      ambientC: this.airAt(s, p.x, p.z),
      inWater: p.inWater || wading,
      drinking: wading,
      exertion: p.speed / NOMINAL_WALK,
    };
    const frozenSurvival = this.sandbox && this.cheats.freezeSurvival ? { ...m.survival } : null;
    const hungerBefore = m.survival.fome;
    const thirstBefore = m.survival.sede;
    const tick = stepSurvival(m, env, dt, {
      affinity: effectiveAffinity(s),
      mods: toleranceMods(s),
      restRegen: h.resting ? REST.regen : 1,
      restDrain: h.resting ? REST.drain : 1,
    });
    if (this.settings.access.assist) {
      // Assist mode: hunger and thirst drop at half the speed.
      if (m.survival.fome < hungerBefore) m.survival.fome += (hungerBefore - m.survival.fome) / 2;
      if (m.survival.sede < thirstBefore) m.survival.sede += (thirstBefore - m.survival.sede) / 2;
    }
    // Rain refills thirst a little.
    const rain = WEATHER[this.weather].thirst;
    if (rain > 0) m.survival.sede = Math.min(100, m.survival.sede + rain * dt);
    // Phase 22: the Oásis cistern gives water slowly to anyone inside the village.
    if ((s.world.builds.oasis ?? []).includes('cisterna') && Math.hypot(VILLAGES.oasis.x - p.x, VILLAGES.oasis.z - p.z) < VILLAGES.oasis.radius)
      m.survival.sede = Math.min(100, m.survival.sede + 0.6 * dt);
    if (frozenSurvival) m.survival = frozenSurvival;
    const maxEnergy = maxEnergyFor(effectiveStats(s));
    const regen = Math.max(0.2, 1 + (h.mods?.energyRegen ?? 0));
    s.energy = Math.min(maxEnergy, s.energy + ENERGY_REGEN * regen * (h.resting ? REST.energy : 1) * dt);
    for (const k of Object.keys(s.cooldowns)) {
      s.cooldowns[k] -= dt;
      if (s.cooldowns[k] <= 0) delete s.cooldowns[k];
    }
    h.invuln = Math.max(0, h.invuln - dt);
    this.updateBuffs(h, dt);
    this.updateLock(h, dt);

    for (const c of tick.conditions) {
      if (h.conditions.includes(c)) continue;
      const msg = CONDITION_TOAST[c];
      if (msg) this.toast(this.withKeys(msg[0]), msg[1]);
      if (h === this.p1 && (c === 'hipotermia' || c === 'hipertermia')) this.count(c);
    }
    h.conditions = tick.conditions;

    if (tick.fainted && !(this.sandbox && this.cheats.god)) {
      this.knockOut(h);
      return;
    }
    if (tick.fainted) m.hp = Math.max(1, m.hp);

    const biome = this.world.biomeAt(p.x, p.z);
    const explore = trackExploration(m, biome, metres);
    if (explore.newBiome) this.toast(`Descobriu: ${BIOMES[explore.newBiome].name} (+${explore.xp} XP)`, 'good');
    this.grantXp(h, explore.xp);
  }

  private grantXp(h: Hero, xp: number): void {
    const m = h.monster;
    if (!m || xp <= 0) return;
    for (const up of addXp(m, xp)) {
      h.model.celebrate();
      this.levelFx(h);
      this.audio.levelUp();
      this.toast(`${m.name} chegou ao nível ${up.level}!`, 'good');
    }
  }

  /** Golden sparks around a monster that went up a level. */
  private levelFx(h: Hero): void {
    const p = h.body;
    this.combat.effects.particles.emit({
      x: p.x,
      y: p.y + 0.1,
      z: p.z,
      color: 0xffe27a,
      count: 40,
      speed: 2.2,
      shape: 'espiral',
      radius: 0.9,
      life: [0.9, 1.4],
      size: [0.14, 0.26],
    });
    this.combat.effects.ring(p.x, p.y, p.z, 2.4, 0xffe27a, 0.6);
  }

  /** The colour of a monster's element, for its effects. */
  private elementColor(h: Hero): number {
    const el = speciesOf(h.requireSession().monster).element;
    return new THREE.Color(ELEMENTS[el].color).getHex();
  }

  private faint(h: Hero): void {
    const s = h.session;
    if (!s) return;
    const m = s.monster;
    h.downState.down = 0;
    h.downState.revive = 0;
    // Someone still standing keeps the fight going: no reset of the wilds or the boss.
    const othersUp = this.players.some((o) => o !== h && this.standing(o));
    if (h === this.p1) {
      this.count('desmaios');
      this.cancelWave('Você desmaiou: a defesa da aldeia ficou para depois.');
    }
    reviveAfterFaint(m);
    const lost = Math.floor(s.wallet * 0.1);
    s.wallet -= lost;
    const f = this.fight;
    if (f) {
      // Checkpoint: wake at the arena edge (towards the clearing); the boss goes back to its phase start.
      const def = BOSSES[f.boss];
      const dx = SPAWN.x - f.cx;
      const dz = SPAWN.z - f.cz;
      const d = Math.hypot(dx, dz) || 1;
      const side = h.index * 1.6;
      h.body.placeAt(f.cx + (dx / d) * (def.arena + 5) + side, f.cz + (dz / d) * (def.arena + 5), this.world, Math.atan2(-dx, -dz));
    } else {
      h.body.placeAt(SPAWN.x + h.index * 1.6, SPAWN.z, this.world);
    }
    h.rig.snapBehind(h.body.facing);
    h.warp++;
    h.conditions = [];
    h.resting = false;
    h.lock = null;
    this.overlay.remove(`lock-on-${h.index}`);
    if (h === this.p1) this.training?.cancel();
    if (!othersUp) this.combat.calmAll();
    if (f) {
      const w = this.combat.find(f.wildId);
      if (w && !othersUp) {
        checkpoint(f, w);
        f.cd = 6;
      }
      this.asFor(h, () =>
        this.toast(
          `${this.who(h)}${m.name} desmaiou e acordou na beira da arena${lost ? ` (perdeu ${lost} Brilhos)` : ''}. ${BOSSES[f.boss].name} voltou ao início da fase ${f.phase + 1}.`,
          'bad',
        ),
      );
      return;
    }
    this.toast(`${this.who(h)}${m.name} desmaiou e acordou na clareira${lost ? ` (perdeu ${lost} Brilhos)` : ''}.`, 'bad', h);
  }

  /** Elite thorns: a share of a melee hit comes back. */
  private thorns(h: Hero, dealt: number): void {
    const m = h.monster;
    if (!m || dealt <= 0 || m.hp <= 0 || (this.sandbox && this.cheats.god)) return;
    const back = Math.max(1, Math.round(dealt * THORNS));
    m.hp = Math.max(0, m.hp - back);
    this.overlay.float(`-${back} espinhos`, 'float-bad', h.body.x, h.body.y + 2, h.body.z, 0.9);
    if (m.hp <= 0) this.knockOut(h);
  }

  // ---------- Combat ----------

  /** Spells known now; the action bar and touch icons follow P1's. */
  /** Action bar actives and skill mods. Cheap: rebuilt only when something that shapes them changed. */
  private refreshSpells(h: Hero, force = false): void {
    const s = h.session;
    if (!s) return;
    const m = s.monster;
    const aff = effectiveAffinity(s);
    const key = JSON.stringify([m.skills, m.parts, m.level, Object.values(aff).map((v) => Math.round(v)), s.gear.equipped]);
    if (!force && key === h.skillKey && this.actionBarReady) return;
    h.model.setGear(this.gearVisuals(h));
    h.skillKey = key;
    const before = h.spells
      .filter(Boolean)
      .map((x) => x!.id)
      .join();
    ensureEquipped(m, aff);
    const next = equippedActives(m, aff);
    h.mods = addMods(skillMods(m, aff), gearOf(s).mods);
    const after = next
      .filter(Boolean)
      .map((x) => x!.id)
      .join();
    if (before && after !== before) {
      const added = next.filter((x) => x && !before.split(',').includes(x.id)).map((x) => x!.name);
      if (added.length) this.toast(`Na barra agora: ${added.join(' e ')}.`, 'good');
    }
    h.spells = next;
    this.applyHpMod(h);
    if (h !== this.p1) return;
    this.actionBarReady = true;
    this.renderActionBar();
    const slotAction: ActionId[] = ['magia1', 'magia2', 'habilidade1', 'habilidade2'];
    next.forEach((sp, i) => {
      const btn = this.touchButtons.get(slotAction[i]);
      if (!btn) return;
      const icon = sp?.icon ?? '·';
      if (btn.textContent !== icon) btn.textContent = icon;
      btn.classList.toggle('empty', !sp);
    });
  }

  /** The desktop action bar, with the caps of the device in use. */
  private renderActionBar(): void {
    const k = (a: ActionId) => this.promptOf(a);
    const next = this.p1.spells;
    const slotAction: ActionId[] = ['magia1', 'magia2', 'habilidade1', 'habilidade2'];
    const slots: ActionSlot[] = [
      { action: 'atacar', key: k('atacar'), icon: INVESTIDA.icon, label: INVESTIDA.name },
      ...next.map((sp, i) =>
        sp
          ? { action: slotAction[i], key: k(slotAction[i]), icon: sp.icon, label: sp.name, cost: sp.cost }
          : { action: slotAction[i], key: k(slotAction[i]), icon: '·', label: 'Vazio' },
      ),
      { action: 'esquivar', key: k('esquivar'), icon: '💨', label: 'Esquivar' },
      { action: 'descansar', key: k('descansar'), icon: '💤', label: 'Descansar' },
      { action: 'comer', key: k('comer'), icon: '🍑', label: 'Comer' },
      { action: 'beber', key: k('beber'), icon: '💧', label: 'Beber' },
      { action: 'interagir', key: k('interagir'), icon: '💬', label: 'Interagir' },
    ];
    this.actionBar.setSlots(slots);
  }

  /** Max HP with passives and keystones (Vidro Arcano lowers it). */
  private applyHpMod(h: Hero): void {
    const m = h.monster;
    if (!m) return;
    const want = Math.max(1, Math.round(maxHpFor(m.stats, m.level) * (1 + (h.mods?.maxHp ?? 0))));
    if (want === m.maxHp) return;
    if (want > m.maxHp) m.hp += want - m.maxHp;
    m.maxHp = want;
    m.hp = Math.min(m.hp, m.maxHp);
  }

  private actionBarReady = false;

  private toggleRest(h: Hero): void {
    if (h.resting) {
      h.resting = false;
      this.toast('Parou de descansar.', 'info');
      return;
    }
    if (this.combat.threatNear(h.body.x, h.body.z, 18)) {
      this.toast('Não dá para descansar com um monstro por perto.', 'warn');
      this.audio.denied();
      return;
    }
    h.resting = true;
    if (h === this.p1) this.count('descansos');
    this.toast('Descansando: cura 3x mais rápido. Mexa-se para parar.', 'info');
  }

  private trainStat(h: Hero, stat: StatId, amount: number): void {
    const m = h.monster;
    if (!m) return;
    const ups = train(m, stat, amount);
    if (ups) this.toast(`Treino: ${STAT_LABEL[stat]} +${ups}`, 'good');
  }

  /** Turns the monster toward a point (attacks aim where they hit). */
  private faceTo(h: Hero, x: number, z: number): void {
    const p = h.body;
    p.facing = Math.atan2(x - p.x, z - p.z);
  }

  private melee(h: Hero): void {
    const s = h.session;
    if (!s || (s.cooldowns.investida ?? 0) > 0) return;
    h.resting = false;
    s.cooldowns.investida = INVESTIDA.cooldown;
    const p = h.body;
    // Auto-turn toward the nearest wild in reach, so it works without precise aiming.
    // Cauda bodies whip from further away.
    const range = INVESTIDA.range + baseMods(s.monster.base).reach;
    const near = this.lockTarget(h, range + 1) ?? this.combat.inCone(p.x, p.z, p.facing, range, Math.PI)[0];
    if (near) this.faceTo(h, near.x, near.z);
    h.model.attack();
    this.audio.swing();
    const stats = effectiveStats(s);
    const mods = h.mods;
    const targets = this.combat.inCone(p.x, p.z, p.facing, range, INVESTIDA.arc);
    for (const w of targets) {
      const hit = rollHit(meleePower(stats, s.monster.level) * (1 + (mods?.melee ?? 0)) * this.danoNoAr(h), w.defense, this.bossAdapt(w, 'investida'), critChance(stats) + (mods?.crit ?? 0), this.hitRng);
      this.combat.hit(w, hit, { fromX: p.x, fromZ: p.z, knock: 3 }, h.index);
      this.lifesteal(h, hit.amount);
      if (hasAffix(w, 'espinhoso')) this.thorns(h, hit.amount);
      this.trainStat(h, 'forca', TRAINING.meleeHit);
    }
    if (!targets.length) {
      const foe = this.duelFoe(h, range + 0.8);
      if (foe) {
        this.faceTo(h, foe.x, foe.z);
        const hit = rollHit(
          meleePower(stats, s.monster.level) * (1 + (mods?.melee ?? 0)),
          this.duelDefense(foe.index),
          1,
          critChance(stats) + (mods?.crit ?? 0),
          this.hitRng,
        );
        this.duelDamage(foe.index, hit.amount);
      }
    }
    this.training?.onAction(h, 'atacar');
  }

  /**
   * Damage of an active on a wild: Força or Mente by the skill, element chart, passives,
   * and elemental combos (read before the hit lands, so the hit itself can trigger one).
   */
  private spellHit(h: Hero, spell: SpellDef, w: WildState): ReturnType<typeof rollHit> {
    const s = h.requireSession();
    const stats = effectiveStats(s);
    const mods = h.mods;
    const level = s.monster.level;
    const physical = spell.uses === 'forca';
    const base = physical ? meleePower(stats, level) * (1 + (mods?.melee ?? 0)) * this.danoNoAr(h) : spellPower(stats, level) * (1 + (mods?.spell ?? 0));
    const elBonus = spell.element ? (mods?.element[spell.element] ?? 0) : 0;
    const sky = spell.element ? (WEATHER[this.weather].element[spell.element] ?? 0) : 0;
    let mult = elementMultiplier(spell.element, CREATURES[w.species].element) * (1 + elBonus) * (1 + sky);
    // Phase 32: the wild's numeric resistance to the element (species base; no affinity on wilds).
    if (spell.element) mult *= resistMult(wildResists(w.species)[spell.element]);
    mult *= this.bossAdapt(w, spell.id);
    const combo = elementCombo(w, spell.element);
    if (combo) {
      // Co-op: a status put on by a partner and finished by this player hits harder.
      const pair = pairComboMult(this.combat.statusOwner(w.id), h.index);
      mult *= combo.mult * pair;
      const y = this.world.heightAt(w.x, w.z) + 2.4 * CREATURES[w.species].size;
      this.overlay.float(pair > 1 ? `${combo.name} em dupla!` : `${combo.name}!`, 'float-combo', w.x, y, w.z, 1.1);
      if (combo.effect) applyEffect(w, combo.effect, base * spell.power);
      if (combo.spread) {
        for (const o of this.combat.inRadius(w.x, w.z, SPREAD_RADIUS))
          if (o !== w) applyEffect(o, combo.spread, base * spell.power * (1 + (mods?.statusPower ?? 0)));
      }
    }
    const hit = rollHit(base * spell.power, w.defense, mult, critChance(stats) + (mods?.crit ?? 0), this.hitRng);
    this.lifesteal(h, hit.amount);
    return hit;
  }

  /** Luta de chefe: o chefe aprende a habilidade repetida seguida (ADAPT). Devolve o fator de dano. */
  private bossAdapt(w: WildState, key: string): number {
    const f = this.fight;
    if (!f || f.wildId !== w.id) return 1;
    if (noteBossSkill(f, key)) this.toast(`${BOSSES[f.boss].name} se acostumou com o mesmo golpe: troque de habilidade!`, 'warn');
    return bossSkillMult(f, key);
  }

  private lifesteal(h: Hero, dealt: number): void {
    const ls = h.mods?.lifesteal ?? 0;
    if (ls > 0 && dealt > 0) this.heal(h, dealt * ls);
  }

  /** Effect power of a skill (status passives make burns and poisons hit harder). */
  private effectPower(h: Hero, spell: SpellDef): number {
    return spell.power * 20 * (1 + (h.mods?.statusPower ?? 0));
  }

  /**
   * A animação e os efeitos escutam os eventos de combate (fase 28). Quem decide dano é o fluxo de sempre;
   * aqui só se toca o clipe do ramo e se agenda o efeito de impacto para o quadro 'impacto' do clipe.
   */
  private ligarAnimacaoDeCombate(): void {
    ouvirCombate((e) => {
      if (e.tipo === 'golpeSofrido') {
        this.heroes.find((x) => x.index === e.alvo)?.model.hurt();
        return;
      }
      const h = this.heroes.find((x) => x.index === e.ator);
      if (!h) return;
      const clipe = visualDeHabilidade(e.habilidade).clipe;
      // Preparo e impacto saem dos quadros do clipe, não do momento do comando.
      h.model.onClipEvent = (nome, ev) => {
        if (nome !== clipe) return;
        const [x, y, z] = [h.body.x, h.body.y + 0.8, h.body.z];
        if (ev.nome === 'preparo') this.combat.skillPrep(e.habilidade, x, y, z);
        else if (ev.nome === 'impacto') this.combat.skillImpact(e.habilidade, x, y, z);
      };
      h.model.cast(e.habilidade);
    });
  }

  /** Uses the active in action slot `index` (0..3). */
  private cast(h: Hero, index: number): void {
    const s = h.session;
    const spell = h.spells[index];
    if (!s) return;
    if (!spell) {
      this.toast(`Slot vazio. Aprenda habilidades em ${this.keyText('habilidades')}.`, 'info');
      this.audio.denied();
      return;
    }
    const custo = this.custoNoAr(h, spell);
    const block = castBlock(s.energy, s.cooldowns[spell.id] ?? 0, spell, custo);
    if (block) {
      if (block === 'energia') this.toast(`Sem energia para ${spell.name}. Descanse (${this.keyText('descansar')}) ou espere.`, 'warn');
      this.audio.denied();
      return;
    }
    const p = h.body;
    const y = p.y + 0.8;
    const fx = { effect: spell.effect, power: this.effectPower(h, spell), fromX: p.x, fromZ: p.z, knock: spell.knock };
    const lock = this.lockTarget(h, (spell.range || spell.radius) + 2);
    switch (spell.kind) {
      case 'dreno': {
        const target = lock ?? this.combat.inCone(p.x, p.z, p.facing, spell.range, Math.PI)[0];
        if (!target) {
          this.toast('Nenhum alvo perto para morder.', 'info');
          this.audio.denied();
          return;
        }
        this.faceTo(h, target.x, target.z);
        const hit = this.spellHit(h, spell, target);
        this.combat.hit(target, hit, fx, h.index);
        this.combat.burst(spell, target.x, y, target.z);
        this.heal(h, hit.amount * (spell.heal ?? 0));
        break;
      }
      case 'projetil': {
        // Soft aim: the lock target, else the nearest wild within 35° of the camera (wider in assist mode), else straight ahead.
        const camYaw = h.rig.yaw + Math.PI;
        const target = lock ?? this.combat.inCone(p.x, p.z, camYaw, spell.range, this.settings.access.assist ? 1.1 : 0.6)[0] ?? this.duelFoe(h, spell.range);
        const yaw = target ? Math.atan2(target.x - p.x, target.z - p.z) : camYaw;
        p.facing = yaw;
        this.combat.launch(spell, p.x + Math.sin(yaw) * 0.8, y, p.z + Math.cos(yaw) * 0.8, yaw, h.index);
        this.training?.onSpell(h, spell, yaw);
        break;
      }
      case 'golpe': {
        const near = lock ?? this.combat.inCone(p.x, p.z, p.facing, spell.range + 1, Math.PI)[0];
        if (near) this.faceTo(h, near.x, near.z);
        const targets = this.combat.inCone(p.x, p.z, p.facing, spell.range + baseMods(s.monster.base).reach, spell.arc ?? 0.9);
        for (let i = 0; i < (spell.hits ?? 1); i++) {
          for (const w of targets) this.combat.hit(w, this.spellHit(h, spell, w), fx, h.index);
        }
        this.combat.burst(spell, p.x + Math.sin(p.facing) * 1.6, y, p.z + Math.cos(p.facing) * 1.6);
        break;
      }
      case 'investida': {
        const yaw = lock ? Math.atan2(lock.x - p.x, lock.z - p.z) : p.facing;
        p.facing = yaw;
        const time = 0.24;
        p.dash(Math.sin(yaw), Math.cos(yaw), spell.range / time, time);
        h.invuln = Math.max(h.invuln, time);
        // Hit along the path: everything in a long, narrow cone (or around the landing spot for Rasante).
        const hitArc = spell.arc ?? 0.8;
        const cx = spell.radius ? p.x + Math.sin(yaw) * spell.range : p.x;
        const cz = spell.radius ? p.z + Math.cos(yaw) * spell.range : p.z;
        const targets = spell.radius ? this.combat.inRadius(cx, cz, spell.radius) : this.combat.inCone(p.x, p.z, yaw, spell.range + 1.5, Math.min(hitArc, 0.6));
        for (const w of targets) this.combat.hit(w, this.spellHit(h, spell, w), { ...fx, fromX: p.x, fromZ: p.z }, h.index);
        if (spell.radius) this.combat.ring(spell, cx, p.y, cz, spell.radius);
        break;
      }
      case 'buff': {
        if (spell.buff === 'casco') h.casco = spell.buffTime ?? 5;
        if (spell.buff === 'aura') {
          h.aura = spell.buffTime ?? 6;
          h.auraPower = spell.power;
          h.auraRadius = spell.radius || 3;
          h.auraTick = 0;
        }
        this.combat.ring(spell, p.x, p.y, p.z, spell.radius || 2);
        this.toast(`${spell.name} por ${Math.round(spell.buffTime ?? 5)} s.`, 'good');
        break;
      }
      default: {
        // area / cura
        this.combat.ring(spell, p.x, p.y, p.z, spell.radius);
        for (const w of this.combat.inRadius(p.x, p.z, spell.radius)) this.combat.hit(w, this.spellHit(h, spell, w), fx, h.index);
        if (spell.kind === 'cura') this.heal(h, s.monster.maxHp * (spell.heal ?? 0));
      }
    }
    h.resting = false;
    s.energy -= custo;
    s.cooldowns[spell.id] = spell.cooldown;
    if (spell.element) growAffinity(s.monster, spell.element);
    this.trainStat(h, spell.uses === 'forca' ? 'forca' : 'mente', TRAINING.spellCast);
    h.model.attack();
    emitirCombate({ tipo: 'habilidade', ator: h.index, habilidade: spell });
    this.audio.skill(spell);
    this.training?.onAction(h, 'ativa');
    this.refreshSpells(h);
  }

  /** Dodge: a quick dash with a short invulnerability window. */
  private dodge(h: Hero): void {
    if (h.dodgeCd > 0 || h.body.dashing) return;
    const p = h.body;
    const inp = h === this.p1 ? this.input.read() : h.input;
    let dx: number;
    let dz: number;
    if (Math.hypot(inp.moveX, inp.moveY) > 0.2) {
      const sin = Math.sin(h.rig.yaw);
      const cos = Math.cos(h.rig.yaw);
      dx = -sin * inp.moveY + cos * inp.moveX;
      dz = -cos * inp.moveY - sin * inp.moveX;
    } else {
      // No direction held: hop backwards.
      dx = -Math.sin(p.facing);
      dz = -Math.cos(p.facing);
    }
    // A remote monster dashes on its own device (it sends where it ends up).
    if (!h.remote) p.dash(dx, dz, DODGE.distance / DODGE.time, DODGE.time);
    h.invuln = Math.max(h.invuln, DODGE.iframes);
    h.dodgeCd = DODGE.cooldown * (1 - (h.mods?.dodgeCd ?? 0));
    h.resting = false;
    if (h === this.p1) this.count('esquivas');
    h.model.attack();
    this.audio.jump();
    this.training?.onAction(h, 'esquivar');
  }

  /** The lock-on target if it is alive and within `range` (else null). */
  private lockTarget(h: Hero, range: number): WildState | null {
    const w = h.lock;
    if (!w || w.mode === 'morto') return null;
    return Math.hypot(w.x - h.body.x, w.z - h.body.z) <= range ? w : null;
  }

  /** Q / R3: lock the nearest wild in front of the camera, or let go. */
  private toggleLock(h: Hero): void {
    if (h.lock) {
      h.lock = null;
      this.overlay.remove(`lock-on-${h.index}`);
      return;
    }
    const p = h.body;
    const camYaw = h.rig.yaw + Math.PI;
    const w = this.combat.inCone(p.x, p.z, camYaw, LOCK_RANGE, 0.9)[0] ?? this.combat.inRadius(p.x, p.z, 12)[0];
    if (!w) {
      this.toast('Nenhum selvagem por perto para travar.', 'info');
      return;
    }
    h.lock = w;
    this.overlay.set(`lock-on-${h.index}`, el('div', { class: 'lock-mark', 'aria-hidden': 'true' }, '◎'), 40);
    this.audio.click();
  }

  /** Keeps the camera on the locked wild; lets go when it faints or runs too far. */
  private updateLock(h: Hero, dt: number): void {
    const w = h.lock;
    if (!w) return;
    const p = h.body;
    const d = Math.hypot(w.x - p.x, w.z - p.z);
    if (w.mode === 'morto' || d > LOCK_RANGE + 8) {
      h.lock = null;
      this.overlay.remove(`lock-on-${h.index}`);
      return;
    }
    const want = Math.atan2(-(w.x - p.x), -(w.z - p.z));
    h.rig.yaw += wrapAngle(want - h.rig.yaw) * Math.min(1, dt * 6);
    const y = this.world.heightAt(w.x, w.z) + 2.2 * CREATURES[w.species].size;
    this.overlay.move(`lock-on-${h.index}`, w.x, y, w.z);
  }

  /** Casco halves damage; Aura Ardente burns what is close every half second. */
  private updateBuffs(h: Hero, dt: number): void {
    h.dodgeCd = Math.max(0, h.dodgeCd - dt);
    h.casco = Math.max(0, h.casco - dt);
    if (h.aura <= 0) return;
    h.aura -= dt;
    h.auraTick -= dt;
    if (h.auraTick > 0) return;
    h.auraTick = 0.5;
    const s = h.session;
    if (!s) return;
    const p = h.body;
    const stats = effectiveStats(s);
    for (const w of this.combat.inRadius(p.x, p.z, h.auraRadius)) {
      const hit = rollHit(
        spellPower(stats, s.monster.level) * h.auraPower * (1 + (h.mods?.spell ?? 0)),
        w.defense,
        elementMultiplier('fogo', CREATURES[w.species].element),
        0,
        this.hitRng,
      );
      this.combat.hit(w, hit, { effect: 'queimar', power: hit.amount }, h.index);
    }
  }

  private heal(h: Hero, amount: number): void {
    const m = h.monster;
    if (!m || amount <= 0) return;
    const before = m.hp;
    m.hp = Math.min(m.maxHp, m.hp + amount);
    const got = Math.round(m.hp - before);
    if (got > 0) this.overlay.float(`+${got}`, 'float-heal', h.body.x, h.body.y + 1.8, h.body.z);
  }

  /** Damage multiplier the player takes: difficulty and assist mode. */
  private damageTakenMult(): number {
    return DIFFICULTY_MODS[this.settings.game.difficulty].damageTaken * (this.settings.access.assist ? 0.5 : 1);
  }

  private onBite(h: Hero, w: WildState, raw: number): void {
    const s = h.session;
    if (!s || this.mode !== 'playing' || isDown(h.downState)) return;
    if (h.invuln > 0) {
      this.overlay.float('Esquivou!', 'float-good', h.body.x, h.body.y + 1.8, h.body.z, 0.8);
      return;
    }
    // Voar não dá imunidade, mas quem voa alto demais fica fora do alcance de um selvagem de perto.
    if (!alcancaCorpoACorpo(h.body.flight.estado, h.body.altitude)) {
      this.overlay.float('Voou alto!', 'float-good', h.body.x, h.body.y + 1.8, h.body.z, 0.8);
      return;
    }
    const m = s.monster;
    const stats = effectiveStats(s);
    // Phase 32: the monster's numeric resistance (species base + affinity) to the wild's element.
    const wildEl = CREATURES[w.species].element;
    const mult = elementMultiplier(wildEl, speciesOf(m).element) * resistMult(monsterResists(m)[wildEl]) * this.damageTakenMult();
    // Lesma bodies are tougher (+defense from the base).
    const def = stats.defesa * (1 + baseMods(m.base).defense + (h.mods?.defense ?? 0));
    const hit = rollHit(raw * (h.casco > 0 ? 0.5 : 1), def, mult, 0.05, this.hitRng);
    h.resting = false;
    emitirCombate({ tipo: 'golpeSofrido', alvo: h.index });
    this.audio.hurt();
    h.shake = Math.min(1, h.shake + 0.45);
    if (this.sandbox && this.cheats.god) {
      this.overlay.float('0', 'float-bad', h.body.x, h.body.y + 1.8, h.body.z);
      return;
    }
    m.hp = Math.max(0, m.hp - hit.amount);
    this.overlay.float(`-${hit.amount}`, 'float-bad', h.body.x, h.body.y + 1.8, h.body.z);
    this.trainStat(h, 'defesa', hit.amount * TRAINING.hurtPerHp);
    if (m.hp <= 0) this.knockOut(h);
  }

  private onDefeated(h: Hero, w: WildState): void {
    const s = h.session;
    if (!s) return;
    if (w.boss) {
      this.onBossDefeated(h, w, w.boss);
      return;
    }
    const species = w.species;
    if (!isWildSpecies(species)) return;
    const def = CREATURES[species];
    const r = rollRewards(def, w.level, s.monster.level, this.hitRng);
    // Elites give three times the XP and Brilhos, and always something rare.
    const mult = w.elite ? ELITE_REWARD : 1;
    const xp = r.xp * mult;
    const brilhos = r.brilhos * mult;
    s.wallet += brilhos;
    s.kills[species] = (s.kills[species] ?? 0) + 1;
    const got: string[] = [`+${xp} XP`, `+${brilhos} ✦`];
    let full = false;
    for (const [id, qty] of r.items) {
      const n = addItem(s.inventory, id, qty);
      if (n > 0) got.push(`${n}× ${ITEMS[id].name}`);
      if (n < qty) full = true;
    }
    // Phase 10: forge patterns and finished pieces.
    if (this.hitRng() < PATTERN_DROP) {
      const pat = patternFor(s.gear, def.biome, this.hitRng);
      if (pat && learnRecipe(s.gear, pat)) got.push(`molde: ${GEAR_BASES[pat].name}`);
    }
    if (this.hitRng() < GEAR_DROP && s.gear.bag.length < GEAR_BAG) {
      const it = dropGear(s.gear, def.biome, w.level, this.hitRng);
      s.gear.bag.push(it);
      got.push(`${gearName(it)} (${RARITIES[it.rarity].name})`);
    }
    if (w.elite) got.push(...this.eliteLoot(s, species, w.level));
    if (!s.world.seen.includes(species)) s.world.seen.push(species);
    this.questEvents({ type: 'kill', species, level: w.level, biome: def.biome }, h);
    this.audio.defeat();
    // XP first: level-up toasts then sit above the loot line instead of pushing it out.
    this.grantXp(h, xp);
    this.toast(`${this.who(h)}${w.elite ? '★ ' : ''}${def.name} Nv ${w.level} derrotado: ${got.join(', ')}${full ? ' (bolsa cheia)' : ''}`, 'good');
    this.overlay.float(`+${xp} XP`, 'float-good', w.x, this.world.heightAt(w.x, w.z) + 1.6, w.z, 1.4);
  }

  /** An elite's guaranteed prize: a rare-or-better piece (or a tier 2 rune) and an essence of its element. */
  private eliteLoot(s: Session, species: WildSpeciesId, level: number): string[] {
    const def = CREATURES[species];
    const got: string[] = [];
    s.world.stats.elites++;
    if (this.hitRng() < 0.6 && s.gear.bag.length < GEAR_BAG) {
      const pool = GEAR_BASE_IDS.filter((id) => GEAR_BASES[id].biome === def.biome || GEAR_BASES[id].starter);
      const base = pool[Math.floor(this.hitRng() * pool.length)];
      const it = rollGear(base, level, this.hitRng() < 0.25 ? 'epico' : 'raro', s.gear.nextUid++, this.hitRng, def.element);
      s.gear.bag.push(it);
      got.push(`${gearName(it)} (${RARITIES[it.rarity].name})`);
    } else {
      const rune = runeId(RUNE_FAMILIES[Math.floor(this.hitRng() * RUNE_FAMILIES.length)], 2);
      if (addItem(s.inventory, rune, 1) > 0) got.push(`1× ${ITEMS[rune].name}`);
    }
    const m = s.monster;
    const have = m.essences[def.element] ?? 0;
    if (have < 9) {
      m.essences[def.element] = have + 1;
      got.push(`essência de ${ELEMENTS[def.element].name}`);
    }
    return got;
  }

  // ---------- Local co-op (phase 13) ----------

  /** Everyone in the world, J1 first. */
  private get players(): Hero[] {
    return this.heroes.filter((h) => !!h.session);
  }

  private get guests(): Hero[] {
    return this.heroes.slice(1).filter((h) => !!h.session);
  }

  /** Players on this screen (remote ones have their own). */
  private get screens(): Hero[] {
    return this.players.filter((h) => !h.remote);
  }

  private heroAt(i: number): Hero {
    const h = this.heroes[i];
    return h?.session ? h : this.p1;
  }

  private standing(h: Hero): boolean {
    return !!h.session && !isDown(h.downState) && h.session.monster.hp > 0;
  }

  /** Toast prefix for a guest ("J2: "); nothing for J1. */
  private who(h: Hero): string {
    return h.index === 0 ? '' : `${h.tag}: `;
  }

  private guestOnPad(pad: number): Hero | null {
    return this.heroes.find((h) => h.index > 0 && !!h.session && h.pad === pad) ?? null;
  }

  private coopView(): CoopView {
    const inGame = new Set(this.players.filter((h) => h.saves).map((h) => h.slot));
    const slots = this.sandbox
      ? []
      : listSlots(this.store)
          .filter((x) => x.slot !== 'sandbox' && !inGame.has(x.slot))
          .map((x) => ({
            slot: x.slot as 1 | 2 | 3,
            label: x.summary ? `${x.summary.name} · Nv ${x.summary.level}` : 'vazio (monstro novo)',
            free: !x.summary,
          }));
    return {
      touch: this.device.touch,
      sandbox: this.sandbox,
      players: this.players.map((h) => ({
        index: h.index,
        name: h.monster!.name,
        level: h.monster!.level,
        input: h.index === 0 ? 'teclado, mouse e controles livres' : h.remote ? 'rede local' : `controle ${(h.pad ?? 0) + 1}`,
        slot: h.remote ? 'save no aparelho dele' : h.saves ? `slot ${h.slot}` : 'teste, não salva',
      })),
      slots,
      pads: [...this.pads.keys()].filter((i) => !this.guestOnPad(i)).map((i) => ({ index: i, label: `Controle ${i + 1}` })),
      lan: !this.sandbox && this.players.length < MAX_PLAYERS && typeof RTCPeerConnection !== 'undefined',
    };
  }

  /** A guest joins with their own save (or a stand-in in the sandbox) on a gamepad. */
  private joinGuest(source: GuestSource, pad: number): string | null {
    const host = this.session;
    if (this.device.touch) return 'A tela dividida não existe no celular.';
    if (!host) return 'Comece uma partida antes.';
    if (this.players.length >= MAX_PLAYERS) return 'O jogo está cheio.';
    if (this.guestOnPad(pad)) return 'Esse controle já tem dono.';
    let session: Session;
    let slot: SlotId;
    let saves = true;
    const fresh = (seed: number, name: string): Session => {
      const m = hatch(CORE_IDS[seed % CORE_IDS.length], (Date.now() ^ (seed * 7919)) >>> 0);
      m.name = name;
      return createSession(m);
    };
    if (source === 'teste') {
      if (!this.sandbox) return 'Monstros de teste só no sandbox.';
      session = fresh(this.heroes.length, `Parceiro ${this.players.length + 1}`);
      slot = 'sandbox';
      saves = false;
    } else {
      if (this.sandbox) return 'No sandbox, só monstros de teste (o sandbox não mexe nos saves).';
      if (this.players.some((h) => h.saves && h.slot === source)) return 'Esse save já está no jogo.';
      session = readSave(this.store, source)?.session ?? fresh(source, `Parceiro ${source}`);
      slot = source;
    }
    const h = this.seat(session, slot, saves, pad);
    this.pads.get(pad)?.reset();
    this.saveNow();
    this.toast(`${h.tag} entrou: ${h.monster!.name} (Nv ${h.monster!.level}).`, 'good');
    this.count('coop');
    return null;
  }

  /** Puts a guest monster in the world next to J1 (local pad or LAN). */
  private seat(session: Session, slot: SlotId, saves: boolean, pad: number | null): Hero {
    // The world's time is J1's.
    session.clock = this.p1.requireSession().clock;
    let h = this.heroes.find((x) => x.index > 0 && !x.session);
    if (!h) {
      h = new Hero(this.heroes.length);
      this.heroes.push(h);
    }
    h.session = session;
    h.slot = slot;
    h.saves = saves;
    h.pad = pad;
    h.downState.down = 0;
    h.downState.revive = 0;
    h.invuln = 0;
    h.conditions = [];
    h.resting = false;
    h.lock = null;
    h.spells = [];
    h.skillKey = '';
    h.camera ??= this.gfx.makeCamera();
    const m = session.monster;
    h.model.setGenome(this.heroGenome(h, m));
    this.applyStageScale(h);
    h.body.applyBase(baseMods(m.base));
    const p = this.p1.body;
    const side = p.facing + Math.PI / 2;
    h.body.placeAt(p.x + Math.sin(side) * 2 * h.index, p.z + Math.cos(side) * 2 * h.index, this.world, p.facing);
    h.rig.pitch = 0.32;
    h.rig.distance = 7.5;
    h.rig.snapBehind(p.facing);
    h.model.root.visible = true;
    this.gfx.scene.add(h.model.root);
    this.overlay.set(`hero-${h.index}`, el('div', { class: `hero-tag hero-${h.index}` }, `${h.tag} · ${m.name}`), 60);
    this.refreshSpells(h, true);
    h.remote = false;
    h.warp++;
    return h;
  }

  /** A guest goes home: their save is written, their monster leaves the world. */
  private leaveGuest(index: number, quiet = false): void {
    const h = this.heroes[index];
    if (!h?.session || index === 0) return;
    if (h.saves) {
      const p = h.body;
      writeSave(this.store, makeSave(h.session, { x: p.x, z: p.z, facing: p.facing }, Date.now()), h.slot);
    }
    if (this.duel?.players.includes(index)) {
      duelForfeit(this.duel, index);
      this.endDuel();
    }
    h.session = null;
    h.pad = null;
    h.downState.down = 0;
    h.downState.revive = 0;
    h.lock = null;
    this.overlay.remove(`lock-on-${index}`);
    this.gfx.scene.remove(h.model.root);
    this.overlay.remove(`hero-${index}`);
    if (!quiet) this.toast(`${h.tag} saiu do jogo.`, 'info');
  }

  private onGuestAction(h: Hero, action: ActionId): void {
    if (this.mode !== 'playing' || isDown(h.downState)) return;
    if (h.remote) {
      if (GUEST_ACTIONS.has(action)) this.asFor(h, () => this.onAction(action, h));
      else if (action === 'interagir' && !this.duel && inRing(h.body.x, h.body.z)) this.tryStartDuel();
      return;
    }
    if (GUEST_ACTIONS.has(action)) this.onAction(action, h);
    else if (action === 'interagir') {
      if (!this.duel && inRing(h.body.x, h.body.z)) this.tryStartDuel();
    } else if (action === 'pausar') this.pauseGame();
    else if (MENU_ACTIONS.has(action)) this.toast(`${h.tag}: os menus ficam com o J1.`, 'info');
  }

  /** HP hit zero: in co-op the hero goes down and waits for a partner; alone (or all down) it faints. */
  private knockOut(h: Hero): void {
    const others = this.players.filter((o) => o !== h && this.standing(o)).length;
    if (goDown(h.downState, others)) {
      h.resting = false;
      h.lock = null;
      this.overlay.remove(`lock-on-${h.index}`);
      this.audio.hurt();
      this.toast(`${h.tag} ${h.monster!.name} caiu! Um parceiro perto por 3 s reergue.`, 'bad', 'todos');
      return;
    }
    // Nobody left standing: the whole team faints (the first faint resets the wilds and the boss).
    const downed = this.players.filter((o) => o !== h && isDown(o.downState));
    this.faint(h);
    for (const o of downed) this.faint(o);
  }

  private updateDowned(dt: number): void {
    const players = this.players;
    for (const h of players) {
      if (!isDown(h.downState)) continue;
      const others = players.filter((o) => o !== h && this.standing(o));
      const helpers = others.filter((o) => Math.hypot(o.body.x - h.body.x, o.body.z - h.body.z) <= REVIVE_RANGE).length;
      const r = stepDown(h.downState, helpers, others.length, dt);
      const m = h.monster!;
      if (r === 'reviveu') {
        m.hp = Math.max(1, Math.round(m.maxHp * REVIVE_HP));
        h.invuln = REVIVE_GRACE;
        h.model.celebrate();
        this.audio.jump();
        this.toast(`${h.tag} ${m.name} voltou à luta!`, 'good', 'todos');
      } else if (r === 'desmaiou') this.faint(h);
    }
  }

  /** Voo (fase 30): o corpo tem asas e o ramo "voo", e nenhum bloqueio de luta, Fenda, ringue, queda ou água está ativo. */
  private podeVoar(h: Hero, s: Session): boolean {
    if (!corpoPodeVoar(s.monster.base, s.monster.parts.costas.id, treeBranches(s.monster))) return false;
    const p = h.body;
    return bloqueioDoVoo({ luta: !!this.fight, fenda: !!this.rift, ringue: inRing(p.x, p.z), caido: isDown(h.downState), naAgua: p.inWater }) === null;
  }

  /** Voando, o golpe físico faz 0,75 do dano (fase 30). */
  private danoNoAr(h: Hero): number {
    return estaVoando(h.body.flight.estado) ? FLIGHT.danoCorpoArAr : 1;
  }

  /** Voando, magia e projétil custam 1,25 da energia (fase 30). Golpes físicos custam o normal. */
  private custoNoAr(h: Hero, spell: SpellDef): number {
    const magica = spell.uses !== 'forca';
    return spell.cost * (magica && estaVoando(h.body.flight.estado) ? FLIGHT.custoMagiaNoAr : 1);
  }

  /** Walking, running, jumping and swimming for one player. Returns the metres moved. */
  private moveHero(h: Hero, inp: { moveX: number; moveY: number; sprint: boolean; jump: boolean; fly?: boolean }, simDt: number): number {
    const s = h.requireSession();
    const p = h.body;
    const still = isDown(h.downState);
    const bm = baseMods(s.monster.base);
    p.applyBase(bm);
    p.walkSpeed = walkSpeedFor(effectiveStats(s)) * speedMultiplier(s.monster.survival) * bm.speed * Math.max(0.5, 1 + (h.mods?.speed ?? 0));
    p.flightAllowed = this.podeVoar(h, s);
    p.flightCapacity = capacidadeFolego(effectiveStats(s).velocidade);
    const x0 = p.x;
    const z0 = p.z;
    const move = still
      ? { x: 0, y: 0, sprint: false, jump: false, fly: false }
      : { x: inp.moveX, y: inp.moveY, sprint: inp.sprint, jump: inp.jump, fly: !!inp.fly };
    p.subidaVento = subidaEmPonto(this.world, this.world.config.seed, p.x, p.z, s.clock);
    p.update(simDt, move, h.rig.yaw, this.world, (x, z, r) => this.grid.resolve(x, z, r));
    const metres = Math.hypot(p.x - x0, p.z - z0);
    if (h.resting && (metres > 0.02 || move.jump)) {
      h.resting = false;
      this.toast(`${this.who(h)}Parou de descansar.`, 'info');
    }
    if (move.sprint && metres > 0) this.trainStat(h, 'velocidade', metres * TRAINING.sprintPerMetre);
    return metres;
  }

  private moveGuest(g: Hero, simDt: number): void {
    const s = g.requireSession();
    const invert = this.settings.controls.invertY ? -1 : 1;
    g.rig.rotate(g.input.lookX, g.input.lookY * invert);
    const metres = this.moveHero(g, g.input, simDt);
    if (!isDown(g.downState)) this.updateMonster(g, simDt, metres);
    // The world's time is J1's.
    s.clock = this.p1.requireSession().clock;
  }

  /** Camera, model pose and name tag of one player (downed players lie on their side). */
  private poseHero(h: Hero, animDt: number, dt: number): void {
    const p = h.body;
    h.rig.update(dt, p.x, p.y, p.z, (x, z) => this.world.heightAt(x, z), this.world.waterLevel);
    const cam = h === this.p1 ? this.gfx.camera : h.camera;
    if (cam) {
      cam.position.set(h.rig.position.x, h.rig.position.y, h.rig.position.z);
      cam.lookAt(h.rig.target.x, h.rig.target.y, h.rig.target.z);
      if (h.shake > 0) {
        h.shake = Math.max(0, h.shake - dt * 1.8);
        const a = this.settings.access;
        if (a.screenShake && !a.reduceMotion) {
          const k = h.shake * h.shake * 0.45;
          const t = this.time * 38;
          cam.position.x += Math.sin(t * 1.3) * k;
          cam.position.y += Math.sin(t * 1.7 + 1) * k;
          cam.position.z += Math.sin(t * 1.1 + 2) * k;
        }
      }
    }
    h.model.root.position.set(p.x, p.y, p.z);
    h.model.root.rotation.y = p.facing;
    h.model.root.rotation.z = 0;
    h.model.animate(animDt, {
      speedNorm: p.speed / p.walkSpeed,
      grounded: p.grounded,
      swimming: p.inWater,
      landed: p.landed,
      look: this.heroLook(h),
      mood: this.heroMood(h),
      fainted: isDown(h.downState),
    });
    if (h !== this.p1) this.overlay.move(`hero-${h.index}`, p.x, p.y + 2.2 * h.stageScale, p.z);
  }

  /** Emotes this profile can use (more unlock with achievements). */
  unlockedEmotes(): EmoteId[] {
    return ['acenar', 'dancar', 'pular', 'dormir', ...this.extraEmotes()];
  }

  /** Unlocked by achievements (phase 22). */
  private extraEmotes(): EmoteId[] {
    return earnedRewards(this.prof)
      .filter((r) => r.kind === 'emote')
      .map((r) => r.id as EmoteId);
  }

  playEmote(h: Hero, id: EmoteId): void {
    if (isDown(h.downState)) return;
    h.model.playEmote(id);
    if (h === this.p1) this.count('emotes');
  }

  // ---------- Achievement profile (phase 22) ----------

  private get prof(): Profile {
    return this.sandbox ? this.sandboxProfile : this.profile;
  }

  /** Unlocks what is due, with a toast per tier, and keeps the profile on disk. */
  private checkProfile(s: Session): void {
    const got = checkAchievements(s, this.prof);
    for (const a of got) {
      this.toast(`${a.icon} Conquista ${TIER_LABEL[a.tier]}: ${a.name}!${a.reward ? ' 🎁 Recompensa nova em Conquistas.' : ''}`, 'good');
      this.audio.achievement(a.tier);
    }
    if (got.length || this.profileDirty) this.storeProfile();
  }

  private storeProfile(): void {
    this.profileDirty = false;
    if (!this.sandbox) saveProfile(this.store, this.profile);
  }

  /** Title, frame or colours chosen in the achievements screen (only rewards already earned). */
  private chooseCosmetic(kind: ChoosableKind, id: string | null): void {
    const p = this.prof;
    if (id !== null && !hasReward(p, kind, id)) return;
    if (kind === 'titulo') p.title = id;
    else if (kind === 'moldura') p.frame = id;
    else {
      p.palette = id;
      const h = this.p1;
      if (h.session) h.model.setGenome(this.heroGenome(h, h.session.monster));
    }
    this.storeProfile();
    const s = this.p1.session;
    if (s) this.checkProfile(s);
  }

  /** The hero's body, with the chosen reward colours for the local player. */
  private heroGenome(h: Hero, m: MonsterState): ReturnType<typeof genomeOf> {
    const g = genomeOf(m);
    const id = h === this.p1 ? this.prof.palette : null;
    const pal = id ? COSMETIC_PALETTES[id]?.palette : undefined;
    return pal ? { ...g, palette: { ...pal }, glow: pal.core } : g;
  }

  /** Counts a profile event (never in the sandbox). */
  private count(key: string, n = 1): void {
    if (this.sandbox) return;
    bump(this.prof, key, n);
    this.profileDirty = true;
  }

  /** What the monster looks at: the locked wild, else the closest one that is close. */
  private heroLook(h: Hero): { x: number; y: number; z: number } | null {
    const p = h.body;
    const w = h.lock && h.lock.mode !== 'morto' ? h.lock : this.combat.inRadius(p.x, p.z, 9)[0];
    if (!w) return null;
    return { x: w.x, y: this.world.heightAt(w.x, w.z) + 0.8, z: w.z };
  }

  /** Face from the monster's state: hurt, hungry, fighting, sleepy at night. */
  /** Phase 20: one first-time tip at a time, when its moment comes. */
  private updateTips(dt: number): void {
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
  private updateCalm(dt: number): void {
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

  private heroMood(h: Hero): string {
    const m = h.session?.monster;
    if (!m) return 'neutro';
    if (m.hp < m.maxHp * 0.3) return 'dor';
    if (m.survival.fome < 20 || m.survival.sede < 20) return 'triste';
    const p = h.body;
    if (this.combat.inRadius(p.x, p.z, 12).some((w) => w.mode === 'perseguir' || w.mode === 'preparar')) return 'bravo';
    if (p.speed < 0.2 && isNight(h.session!.clock)) return 'sono';
    return 'neutro';
  }

  /** Wilds chase the nearest player they can (index-aligned with the heroes). */
  private coopTargets(): CoopTarget[] {
    const p1 = this.p1.body;
    const live = this.mode === 'playing';
    return this.heroes.map((h) => (h.session ? { x: h.body.x, z: h.body.z, targetable: live && this.standing(h) } : { x: p1.x, z: p1.z, targetable: false }));
  }

  /** Every player close to a defeat gets their own rewards (loot is per player). */
  private onWildDefeated(w: WildState, by: number): void {
    const share = lootShare(
      w.x,
      w.z,
      this.heroes.map((h) => ({ x: h.body.x, z: h.body.z, active: !!h.session })),
      by,
    );
    for (const i of share.length ? share : [0]) this.asFor(this.heroes[i], () => this.onDefeated(this.heroes[i], w));
  }

  /** One view, or a split screen with a camera per player. Returns the rectangles when split. */
  private renderViews(): ViewRect[] | null {
    const players = this.screens;
    const split = players.length > 1 && this.mode !== 'title' && this.mode !== 'creating';
    const W = window.innerWidth;
    const H = window.innerHeight;
    const layout = split ? splitLayout(players.length, W, H) : 'single';
    if (layout !== this.splitKey) {
      this.splitKey = layout;
      document.body.dataset.split = layout;
      if (layout === 'single') {
        this.gfx.resize();
        this.coopHud.clear();
      }
    }
    if (!split) {
      this.gfx.render();
      return null;
    }
    const rects = splitViewports(players.length, W, H);
    this.gfx.renderViews(players.map((h, k) => ({ camera: h === this.p1 || !h.camera ? this.gfx.camera : h.camera, rect: rects[k] })));
    return rects;
  }

  private updateCoopHud(): void {
    const screens = this.screens;
    // One view: only a downed banner (LAN partners, or a remote device).
    const players = screens.length < 2 ? screens.filter((h) => isDown(h.downState)) : screens;
    if (!players.length) {
      this.coopHud.clear();
      return;
    }
    const rects =
      screens.length < 2
        ? [{ x: 0, y: 0, w: window.innerWidth, h: window.innerHeight }]
        : splitViewports(players.length, window.innerWidth, window.innerHeight);
    const d = this.duel;
    const cards: CoopCardView[] = players.map((h, k) => {
      const s = h.requireSession();
      const m = s.monster;
      const di = d ? d.players.indexOf(h.index) : -1;
      return {
        index: h.index,
        name: m.name,
        level: m.level,
        hp: m.hp,
        maxHp: m.maxHp,
        energy: s.energy,
        maxEnergy: maxEnergyFor(effectiveStats(s)),
        down: h.downState.down,
        revive: h.downState.revive,
        duel: d && di >= 0 ? d.hp[di] / Math.max(1, d.max[di]) : null,
        rect: rects[k],
      };
    });
    this.coopHud.update(cards);
  }

  // ---------- LAN (phase 14): host side ----------

  /** Pause › Co-op local › Convidar pela rede: one invitation at a time. */
  private openLanHost(): void {
    if (this.sandbox) return;
    this.openMenuScreen(this.lanScreen, () =>
      this.lanScreen.openHost({
        invite: async () => {
          this.lanInvite?.close();
          const peer = new LanPeer();
          this.lanInvite = peer;
          this.adoptPeer(peer);
          const code = await peer.offer();
          return { code, link: joinLink(location.href, code) };
        },
        connect: async (answer) => {
          const peer = this.lanInvite;
          if (!peer) return 'Gere o convite primeiro.';
          if (this.players.length >= MAX_PLAYERS) return 'O jogo está cheio.';
          if (!unpackSignal(answer)) return 'Essa resposta não está completa. Copie de novo, inteira.';
          try {
            await peer.accept(answer);
          } catch (e) {
            return e instanceof Error ? e.message : 'Não deu para usar essa resposta.';
          }
          return null;
        },
        close: () => this.closeMenu(),
      }),
    );
  }

  private adoptPeer(peer: LanPeer): void {
    peer.onMessage = (raw) => this.onClientMessage(peer, raw);
    peer.onClose = () => this.dropRemote(peer);
    peer.onOpen = () => {
      // The other side has a few seconds to say which monster it brings.
      window.setTimeout(() => {
        if (peer.state === 'aberto' && ![...this.remoteLinks.values()].some((l) => l.peer === peer)) peer.close();
      }, 15000);
    };
  }

  private onClientMessage(peer: LanPeer, raw: string): void {
    const m = readClientMsg(raw);
    if (!m) return;
    const entry = [...this.remoteLinks].find(([, l]) => l.peer === peer);
    if (!entry) {
      if (m.t === 'ola' && peer === this.lanInvite) this.joinRemote(peer, m);
      return;
    }
    const [h, link] = entry;
    if (m.t === 'pos') this.remotePose(h, link, m);
    else if (m.t === 'acao') {
      if (takeToken(link.bucket, performance.now())) this.onGuestAction(h, m.a as ActionId);
    } else if (m.t === 'tchau') this.dropRemote(peer);
  }

  /** A remote monster arrives: its save is checked like an imported one and it joins next to J1. */
  private joinRemote(peer: LanPeer, m: Extract<ClientMsg, { t: 'ola' }>): void {
    const refuse = (motivo: string) => {
      peer.send({ t: 'fim', motivo });
      window.setTimeout(() => peer.close(), 300);
      if (this.lanScreen.visible) this.lanScreen.setStatus(motivo);
    };
    if (m.v !== NET_VERSION) return refuse('Versões diferentes do jogo: atualizem a página nos dois aparelhos.');
    if (!this.session || this.sandbox) return refuse('A sala fechou.');
    if (this.players.length >= MAX_PLAYERS) return refuse('A sala está cheia.');
    const data = parseSave(m.save);
    if (!data) return refuse('O save desse monstro não pôde ser lido.');
    this.lanInvite = null;
    const h = this.seat(data.session, 1, false, null);
    h.remote = true;
    const now = performance.now();
    this.remoteLinks.set(h, {
      peer,
      last: { x: h.body.x, z: h.body.z, at: now },
      metres: 0,
      bucket: { tokens: MAX_ACTIONS_PER_SECOND, at: now },
      mergeWarned: false,
      warp: h.warp,
    });
    peer.send({ t: 'bemvindo', i: h.index });
    this.lanRosterKey = '';
    this.lanSnapT = 0;
    this.sendYou(h);
    const msg = `${h.tag} ${h.monster!.name} (Nv ${h.monster!.level}) entrou pela rede.`;
    this.toast(msg, 'good', 'todos');
    if (this.lanScreen.visible) this.lanScreen.setStatus(`${msg} Pode fechar esta tela.`);
  }

  /** Where a remote monster says it is: believable moves are taken, the rest snaps it back. */
  private remotePose(h: Hero, link: RemoteLink, m: Extract<ClientMsg, { t: 'pos' }>): void {
    if (isDown(h.downState) || !h.session) return;
    // Sent before the host last moved this monster (respawn, snap, a refused jump): stale.
    if (m.k !== h.warp) return;
    const now = performance.now();
    const p = h.body;
    if (link.warp !== h.warp) {
      link.warp = h.warp;
      link.last = { x: p.x, z: p.z, at: now - 50 };
    }
    if (!plausibleMove(link.last, m, (now - link.last.at) / 1000)) {
      h.warp++;
      link.warp = h.warp;
      link.last = { x: p.x, z: p.z, at: now };
      return;
    }
    const x = this.world.clampToBounds(m.x);
    const z = this.world.clampToBounds(m.z);
    const ground = this.world.heightAt(x, z);
    link.metres += Math.hypot(x - p.x, z - p.z);
    p.x = x;
    p.z = z;
    p.y = Math.min(ground + 40, Math.max(Math.min(ground, this.world.waterLevel) - 3, m.y));
    p.facing = m.f;
    p.vx = Math.sin(m.f) * m.s;
    p.vz = Math.cos(m.f) * m.s;
    p.grounded = m.g;
    p.inWater = m.w;
    h.rig.yaw = m.cy;
    link.last = { x, z, at: now };
  }

  /** A remote monster's survival, buffs and training run here, on the host. */
  private moveRemote(g: Hero, simDt: number): void {
    const s = g.requireSession();
    const link = this.remoteLinks.get(g);
    const metres = link?.metres ?? 0;
    if (link) link.metres = 0;
    if (!isDown(g.downState)) this.asFor(g, () => this.updateMonster(g, simDt, metres));
    s.clock = this.p1.requireSession().clock;
  }

  /** Every frame as host: effects, snapshots, looks and each remote player's save. */
  private lanHostTick(dt: number): void {
    if (!this.remoteLinks.size) {
      this.lanFx.length = 0;
      return;
    }
    const now = performance.now();
    for (const [h, l] of this.remoteLinks) {
      if (l.warp !== h.warp) {
        l.warp = h.warp;
        l.last = { x: h.body.x, z: h.body.z, at: now };
      }
    }
    if (this.lanFx.length) {
      const msg = { t: 'fx', fx: this.lanFx.splice(0) };
      for (const l of this.remoteLinks.values()) l.peer.sendFast(msg);
    }
    this.lanSnapT -= dt;
    if (this.lanSnapT <= 0 && this.session) {
      this.lanSnapT = 1 / SNAPSHOT_HZ;
      const snap = this.snapshot();
      for (const l of this.remoteLinks.values()) l.peer.sendFast(snap);
    }
    const key = this.rosterKey();
    if (key !== this.lanRosterKey) {
      this.lanRosterKey = key;
      this.sendRoster();
    }
    this.lanSaveT -= dt;
    if (this.lanSaveT <= 0) {
      this.lanSaveT = 2;
      for (const h of this.remoteLinks.keys()) this.sendYou(h);
    }
  }

  private snapshot(): HostMsg {
    const r2 = (v: number) => Math.round(v * 100) / 100;
    const f = this.fight;
    const bw = f ? this.combat.find(f.wildId) : null;
    const d = this.duel;
    return {
      t: 'quadro',
      c: this.p1.requireSession().clock,
      p: this.mode !== 'playing',
      h: this.players.map((h) => {
        const p = h.body;
        const hs = h.requireSession();
        const m = hs.monster;
        return {
          i: h.index,
          x: r2(p.x),
          y: r2(p.y),
          z: r2(p.z),
          f: r2(p.facing),
          cy: r2(h.rig.yaw),
          s: r2(p.speed),
          g: p.grounded,
          w: p.inWater,
          dn: r2(h.downState.down),
          rv: r2(h.downState.revive),
          hp: Math.round(m.hp),
          mhp: m.maxHp,
          en: Math.round(hs.energy),
          men: maxEnergyFor(effectiveStats(hs)),
          warp: h.warp,
        };
      }),
      w: this.combat.wilds.map((w) => ({
        id: w.id,
        sp: w.species,
        lv: w.level,
        x: r2(w.x),
        z: r2(w.z),
        f: r2(w.facing),
        m: w.mode,
        hp: Math.round(w.hp),
        mhp: w.maxHp,
        el: w.elite,
        b: w.boss,
        dt: r2(w.deadT),
      })),
      b:
        f && bw
          ? {
              id: f.boss,
              level: bw.level,
              hp: Math.round(bw.hp),
              mhp: bw.maxHp,
              phase: f.phase,
              immune: bw.invulnT > 0,
              tel: f.telegraphs.map((t) => ({
                id: t.id,
                attack: t.attack,
                kind: t.kind,
                x: r2(t.x),
                z: r2(t.z),
                r: t.r,
                dx: r2(t.dx),
                dz: r2(t.dz),
                len: t.len,
                t: r2(t.t),
                total: t.total,
              })),
              haz: f.hazards.map((z) => ({ id: z.id, kind: z.kind, x: r2(z.x), z: r2(z.z), r: z.r, ttl: r2(z.ttl) })),
            }
          : null,
      d: d ? { players: [...d.players], hp: [...d.hp], max: [...d.max], countdown: d.countdown } : null,
    };
  }

  /** The remote player's save as the host keeps it; their device writes it to their slot. */
  private sendYou(h: Hero): void {
    const link = this.remoteLinks.get(h);
    const s = h.session;
    if (!link || !s) return;
    const p = h.body;
    link.peer.send({ t: 'voce', save: JSON.stringify(makeSave(s, { x: p.x, z: p.z, facing: p.facing }, Date.now())) });
  }

  private rosterKey(): string {
    return JSON.stringify(
      this.players.map((h) => {
        const m = h.monster!;
        return [h.index, m.name, m.level, m.merges, m.speciesId, m.base, m.palette, m.parts];
      }),
    );
  }

  /** What every player looks like: only the monster travels (wrapped in a fresh session), never a bag or a wallet. */
  private sendRoster(): void {
    const msg = { t: 'elenco', h: this.players.map((h) => ({ i: h.index, look: JSON.stringify(createSession(structuredClone(h.monster!))) })) };
    for (const l of this.remoteLinks.values()) l.peer.send(msg);
  }

  private dropRemote(peer: LanPeer): void {
    if (this.lanInvite === peer) this.lanInvite = null;
    const entry = [...this.remoteLinks].find(([, l]) => l.peer === peer);
    if (entry) this.remoteLinks.delete(entry[0]);
    peer.onClose = () => undefined;
    peer.close();
    if (!entry) return;
    const [h] = entry;
    this.leaveGuest(h.index, true);
    h.remote = false;
    this.lanRosterKey = '';
    this.toast(`${h.tag} saiu da sala.`, 'info', 'todos');
  }

  /** Host leaves: every remote player gets their save and a goodbye. */
  private closeRemotes(reason: string): void {
    for (const [h, l] of [...this.remoteLinks]) {
      this.sendYou(h);
      l.peer.send({ t: 'fim', motivo: reason });
      l.peer.onClose = () => undefined;
      const peer = l.peer;
      window.setTimeout(() => peer.close(), 400);
      this.remoteLinks.delete(h);
      this.leaveGuest(h.index, true);
      h.remote = false;
    }
    this.lanInvite?.close();
    this.lanInvite = null;
    this.lanRosterKey = '';
  }

  // ---------- LAN (phase 14): remote side ----------

  /** Title › Entrar numa sala (or a join link): a saved monster goes into someone's room. */
  openLanJoin(prefill = ''): void {
    if (this.mode !== 'title') return;
    this.title.hide();
    this.lanScreen.openJoin(
      {
        slots: () =>
          listSlots(this.store)
            .filter((x) => x.slot !== 'sandbox' && x.summary)
            .map((x) => ({ slot: x.slot as 1 | 2 | 3, label: `${x.summary!.name} · Nv ${x.summary!.level}` })),
        answer: async (slot, code) => {
          if (typeof RTCPeerConnection === 'undefined') return 'Este navegador não faz conexões diretas (WebRTC).';
          if (!unpackSignal(code)) return 'Esse código de sala não está completo. Copie de novo, inteiro.';
          this.leaveRoom(false);
          const peer = new LanPeer();
          const net: NetClient = {
            peer,
            slot,
            index: 0,
            joined: false,
            warp: -1,
            sendT: 0,
            paused: false,
            others: new Map(),
            looks: new Map(),
            boss: null,
            music: '',
            lookKey: '',
          };
          this.net = net;
          peer.onMessage = (raw) => this.onHostMessage(net, raw);
          peer.onOpen = () => {
            const text = this.store.get(slotKey(slot));
            if (text) peer.send({ t: 'ola', v: NET_VERSION, save: text });
            this.lanScreen.setStatus('Conectado! Entrando no mundo…');
          };
          peer.onClose = () => this.onHostGone(net, 'A conexão com a sala caiu.');
          try {
            return { code: await peer.answer(code) };
          } catch (e) {
            this.leaveRoom(false);
            return e instanceof Error ? e.message : 'Não deu para ler o convite.';
          }
        },
        cancel: () => {
          this.leaveRoom(false);
          this.lanScreen.hide();
          this.refreshTitle();
          this.title.show();
        },
      },
      prefill,
    );
  }

  private onHostMessage(net: NetClient, raw: string): void {
    if (this.net !== net) return;
    const m = readHostMsg(raw);
    if (!m) return;
    switch (m.t) {
      case 'bemvindo':
        if (!net.joined) this.enterRoom(net, m.i);
        break;
      case 'fim':
        this.onHostGone(net, m.motivo || 'A sala fechou.');
        break;
      case 'quadro':
        if (net.joined) this.applySnapshot(net, m);
        break;
      case 'elenco':
        net.looks.clear();
        for (const x of m.h) net.looks.set(x.i, x.look);
        if (net.joined) this.applyLooks(net);
        break;
      case 'voce':
        if (net.joined) this.applyMySave(net, m.save);
        break;
      case 'aviso':
        if (net.joined) this.toast(m.text, m.kind);
        break;
      case 'fx':
        if (net.joined) for (const f of m.fx) this.combat.applyFx(f);
        break;
    }
  }

  private lookKey(m: MonsterState): string {
    return JSON.stringify([m.speciesId, m.base, m.palette, m.parts, m.merges]);
  }

  private enterRoom(net: NetClient, index: number): void {
    const raw = this.store.get(slotKey(net.slot));
    const data = parseSave(raw);
    if (!raw || !data) {
      this.onHostGone(net, 'O save desse monstro sumiu.');
      return;
    }
    // A copy of the save as it was before the room, just in case.
    this.store.set(`${slotKey(net.slot)}.antes-da-sala`, raw);
    net.index = index;
    net.joined = true;
    this.count('rede');
    this.storeProfile();
    this.lanScreen.hide();
    this.audio.unlock();
    const h = this.p1;
    h.session = data.session;
    h.slot = net.slot;
    const m = data.session.monster;
    h.model.setGenome(this.heroGenome(h, m));
    net.lookKey = this.lookKey(m);
    h.model.root.visible = true;
    h.body.applyBase(baseMods(m.base));
    h.body.placeAt(SPAWN.x, SPAWN.z, this.world);
    this.enterWorld(m.seed);
    // The host's world: its wilds and its boss are drawn here, nothing spawns.
    this.combat.clear();
    this.pause.setRemote(true);
    this.toast(`Na sala como J${index + 1}. O mundo, as missões e a hora são de quem hospeda.`, 'good');
  }

  private applySnapshot(net: NetClient, m: Extract<HostMsg, { t: 'quadro' }>): void {
    const me = this.p1;
    const s = me.session;
    if (!s) return;
    s.clock = m.c;
    if (m.p !== net.paused) {
      net.paused = m.p;
      this.toast(m.p ? 'Quem hospeda pausou o jogo.' : 'O jogo voltou.', 'info');
    }
    const seen = new Set<number>();
    for (const hd of m.h) {
      if (hd.i === net.index) {
        s.monster.hp = Math.min(hd.hp, s.monster.maxHp);
        s.energy = hd.en;
        me.downState.down = hd.dn;
        me.downState.revive = hd.rv;
        if (hd.warp !== net.warp) {
          net.warp = hd.warp;
          me.body.placeAt(hd.x, hd.z, this.world, hd.f);
          me.rig.snapBehind(hd.f);
        }
        continue;
      }
      seen.add(hd.i);
      let o = net.others.get(hd.i);
      if (!o) {
        const hero = new Hero(hd.i);
        hero.body.placeAt(hd.x, hd.z, this.world, hd.f);
        this.gfx.scene.add(hero.model.root);
        o = { hero, to: hd, lookKey: '' };
        net.others.set(hd.i, o);
        this.applyLooks(net);
      }
      o.to = hd;
      o.hero.downState.down = hd.dn;
    }
    for (const [i, o] of net.others) {
      if (seen.has(i)) continue;
      this.gfx.scene.remove(o.hero.model.root);
      this.overlay.remove(`hero-${i}`);
      net.others.delete(i);
    }
    this.combat.netSync(m.w);
    net.boss = m.b;
  }

  /** Partners' monsters: each look is checked like a save before it shapes a model. */
  private applyLooks(net: NetClient): void {
    for (const [i, o] of net.others) {
      const look = net.looks.get(i);
      if (!look || look === o.lookKey) continue;
      let session: Session | null = null;
      try {
        session = sanitizeSession(JSON.parse(look));
      } catch {
        session = null;
      }
      if (!session) continue;
      o.lookKey = look;
      const m = session.monster;
      o.hero.model.setGenome(this.heroGenome(o.hero, m));
      o.hero.stageScale = STAGE_SCALE[bodyStage(m) - 1] ?? 1;
      o.hero.model.root.scale.setScalar(o.hero.stageScale);
      o.hero.model.root.visible = true;
      this.overlay.set(`hero-${i}`, el('div', { class: `hero-tag hero-${i}` }, `J${i + 1} · ${m.name}`), 60);
    }
  }

  /** Our save as the host keeps it: shown in the HUD and written to our slot. */
  private applyMySave(net: NetClient, text: string): void {
    const data = parseSave(text);
    const h = this.p1;
    if (!data || !h.session) return;
    data.session.clock = h.session.clock;
    h.session = data.session;
    const m = data.session.monster;
    const key = this.lookKey(m);
    if (key !== net.lookKey) {
      net.lookKey = key;
      h.model.setGenome(this.heroGenome(h, m));
      this.applyStageScale(h);
      h.body.applyBase(baseMods(m.base));
    }
    this.refreshSpells(h);
    const p = h.body;
    writeSave(this.store, makeSave(data.session, { x: p.x, z: p.z, facing: p.facing }, Date.now()), net.slot);
  }

  /** On a remote device the buttons go to the host (the dodge also moves us here, right away). */
  private netAction(action: string): void {
    const net = this.net!;
    const h = this.p1;
    if (GUEST_ACTIONS.has(action) || action === 'interagir') {
      if (isDown(h.downState)) return;
      if (action === 'esquivar') this.dodge(h);
      net.peer.send({ t: 'acao', a: action });
      return;
    }
    if (action === 'pausar') return;
    this.toast('Na sala de outra pessoa, os menus do monstro ficam para quando você jogar o seu save.', 'info');
  }

  /** Every frame on a remote device: send where we are, glide the others, follow the host's sky. */
  private netClientTick(dt: number): void {
    const net = this.net!;
    const h = this.p1;
    const p = h.body;
    net.sendT -= dt;
    if (net.sendT <= 0 && h.session) {
      net.sendT = 1 / INPUT_HZ;
      net.peer.sendFast({ t: 'pos', k: net.warp, x: p.x, y: p.y, z: p.z, f: p.facing, cy: h.rig.yaw, s: p.speed, g: p.grounded, w: p.inWater });
    }
    const k = Math.min(1, dt * 12);
    for (const o of net.others.values()) {
      const t = o.to;
      const b = o.hero.body;
      if (Math.hypot(t.x - b.x, t.z - b.z) > 15) b.placeAt(t.x, t.z, this.world, t.f);
      else {
        b.x += (t.x - b.x) * k;
        b.y += (t.y - b.y) * k;
        b.z += (t.z - b.z) * k;
        b.facing += wrapAngle(t.f - b.facing) * k;
      }
      b.vx = Math.sin(t.f) * t.s;
      b.vz = Math.cos(t.f) * t.s;
      b.grounded = t.g;
      b.inWater = t.w;
    }
    this.combat.netTick(dt);
    const s = h.session;
    if (s) {
      this.weather = this.weatherHere(p.x, p.z, s.clock);
      this.weatherFx.set(this.weather);
    }
  }

  /** The host's boss: its bar, its ground marks and its music. */
  private updateNetBoss(net: NetClient, dt: number): void {
    const b = net.boss;
    const fight = b ? ({ telegraphs: b.tel, hazards: b.haz } as unknown as BossFight) : null;
    this.bossFx.update(fight, (x, z) => this.world.heightAt(x, z), dt);
    const def = b ? BOSSES[b.id] : null;
    const music = b && def ? `${b.id}:${b.phase}` : '';
    if (music !== net.music) {
      net.music = music;
      this.audio.setBattle(b && def ? def.music : null, b?.phase ?? 0);
    }
    if (!b || !def || this.mode === 'title') {
      this.bossBar.show(null);
      return;
    }
    this.bossBar.show(
      {
        name: def.name,
        title: def.title,
        level: b.level,
        hp: b.hp,
        maxHp: b.mhp,
        marks: def.phases.slice(1).map((ph) => ph.at),
        phase: b.phase,
        phaseName: def.phases[b.phase]?.name ?? '',
        immune: b.immune,
      },
      dt,
    );
  }

  private leaveRoom(sendBye: boolean): void {
    const net = this.net;
    if (!net) return;
    this.net = null;
    if (sendBye) net.peer.send({ t: 'tchau' });
    net.peer.onClose = () => undefined;
    const peer = net.peer;
    if (sendBye) window.setTimeout(() => peer.close(), 300);
    else peer.close();
    for (const o of net.others.values()) {
      this.gfx.scene.remove(o.hero.model.root);
      this.overlay.remove(`hero-${o.hero.index}`);
    }
    net.others.clear();
    if (net.joined) {
      this.combat.clear();
      this.bossBar.show(null);
      this.bossFx.update(null, (x, z) => this.world.heightAt(x, z), 0);
      this.audio.setBattle(null);
      this.pause.setRemote(false);
    }
  }

  private onHostGone(net: NetClient, reason: string): void {
    if (this.net !== net) return;
    const joined = net.joined;
    this.leaveRoom(false);
    if (joined) {
      this.toTitle();
      this.toast(reason, 'warn');
    } else this.lanScreen.setStatus(reason);
  }

  // ---------- Duel ----------

  private tryStartDuel(): void {
    if (this.duel) return;
    const inside = this.players.filter((h) => this.standing(h) && inRing(h.body.x, h.body.z));
    if (inside.length < 2) {
      this.toast('Duelo: pelo menos dois jogadores dentro do ringue.', 'info');
      return;
    }
    this.duel = startDuel(
      inside.map((h) => h.index),
      inside.map((h) => h.monster!.maxHp),
    );
    this.audio.growl();
    this.toast(`Duelo: ${inside.map((h) => h.tag).join(' × ')}! Sair do ringue é desistir. Começa em 3…`, 'warn', 'todos');
  }

  private updateDuel(dt: number): void {
    const d = this.duel;
    this.combat.heroTargets = null;
    if (!d) return;
    if (d.countdown > 0) {
      const before = Math.ceil(d.countdown);
      d.countdown -= dt;
      const now = Math.ceil(Math.max(0, d.countdown));
      if (now !== before) this.toast(now > 0 ? `${now}…` : 'Lutem!', now > 0 ? 'info' : 'warn', 'todos');
    }
    d.players.forEach((i, k) => {
      const h = this.heroes[i];
      if (d.winner !== null || d.hp[k] <= 0) return;
      if (!h?.session || isDown(h.downState) || !inRing(h.body.x, h.body.z)) {
        if (h?.session) this.toast(`${h.tag} saiu do ringue e desistiu.`, 'info', 'todos');
        duelForfeit(d, i);
      }
    });
    if (d.winner !== null || d.hp.filter((v) => v > 0).length <= 1) {
      this.endDuel();
      return;
    }
    if (duelLive(d)) {
      this.combat.heroTargets = d.players
        .filter((_, k) => d.hp[k] > 0)
        .map((i) => {
          const b = this.heroes[i].body;
          return { index: i, x: b.x, y: b.y + 0.8, z: b.z };
        });
    }
  }

  private endDuel(): void {
    const d = this.duel;
    if (!d) return;
    this.duel = null;
    this.combat.heroTargets = null;
    const w = d.winner !== null ? this.heroes[d.winner] : null;
    if (w?.session) {
      w.model.celebrate();
      this.toast(`🏆 ${w.tag} ${w.monster!.name} venceu o duelo!`, 'good', 'todos');
      this.count('duelos');
    } else this.toast('Duelo sem vencedor.', 'info');
    this.audio.defeat();
  }

  /** The nearest opponent within reach in a live duel (for melee and aiming). */
  private duelFoe(h: Hero, range: number): { x: number; z: number; index: number } | null {
    const d = this.duel;
    if (!d || !duelLive(d) || !d.players.includes(h.index)) return null;
    let best: { x: number; z: number; index: number } | null = null;
    let bestD = range;
    d.players.forEach((i, k) => {
      if (i === h.index || d.hp[k] <= 0) return;
      const b = this.heroes[i].body;
      const dist = Math.hypot(b.x - h.body.x, b.z - h.body.z);
      if (dist <= bestD) {
        bestD = dist;
        best = { x: b.x, z: b.z, index: i };
      }
    });
    return best;
  }

  private duelDefense(i: number): number {
    const s = this.heroes[i].requireSession();
    return effectiveStats(s).defesa * (1 + baseMods(s.monster.base).defense);
  }

  /** Duel damage only touches the duel HP: losing costs nothing. A dodge still dodges. */
  private duelDamage(i: number, amount: number): void {
    const d = this.duel;
    const h = this.heroes[i];
    if (!d || !duelLive(d) || !h?.session) return;
    if (h.invuln > 0) {
      this.overlay.float('Esquivou!', 'float-good', h.body.x, h.body.y + 1.8, h.body.z, 0.8);
      return;
    }
    const k = d.players.indexOf(i);
    const before = d.hp[k];
    const ended = duelHit(d, i, amount);
    this.overlay.float(`-${before - d.hp[k]}`, 'float-hit', h.body.x, h.body.y + 1.8, h.body.z);
    h.model.hurt();
    this.audio.hit(false);
    if (ended) this.endDuel();
  }

  private duelSpell(owner: number, target: number, spell: SpellDef): void {
    const h = this.heroes[owner];
    if (!h?.session) return;
    const s = h.session;
    const stats = effectiveStats(s);
    const base = spell.uses === 'forca' ? meleePower(stats, s.monster.level) : spellPower(stats, s.monster.level);
    const hit = rollHit(base * spell.power, this.duelDefense(target), 1, critChance(stats), this.hitRng);
    this.duelDamage(target, hit.amount);
  }

  // ---------- Bosses (phase 12) ----------

  /** Why this boss will not wake up now, or null. */
  private bossBlock(s: Session, id: BossId): string | null {
    const def = BOSSES[id];
    if (this.sandbox) return null;
    if (s.monster.level < def.minLevel) return `${def.name} dorme aqui. Volte no nível ${def.minLevel}.`;
    if (id === 'vazio' && !s.world.bossWins.vazio && s.world.quests.c3_vazio?.state !== 'ativa')
      return 'A Fenda está selada. Siga a campanha da guia para abri-la.';
    return null;
  }

  /** Walking into an arena wakes its guardian (the first time; rematches start at the altar). */
  private updateBoss(h: Hero): void {
    const s = h.session;
    if (!s) return;
    const mo = this.mutationOffer;
    if (mo && this.mode === 'playing' && this.time >= mo.at) {
      this.mutationOffer = null;
      this.offerMutation(mo.id);
    }
    // A beaten guardian's altar glows: rematch and mutation live there.
    for (const [id, altar] of this.altars) altar.setAwake((s.world.bossWins[id] ?? 0) > 0);
    const p = h.body;
    const f = this.fight;
    if (f) {
      const def = BOSSES[f.boss];
      if (!this.combat.find(f.wildId)) {
        this.endFight(false);
        return;
      }
      if (this.players.every((o) => Math.hypot(o.body.x - f.cx, o.body.z - f.cz) > def.arena + ARENA_LEASH)) {
        this.endFight(false);
        this.toast(`Você saiu da arena. ${def.name} volta a dormir e se recupera.`, 'warn');
      }
      return;
    }
    if (this.mode !== 'playing') return;
    for (const id of BOSS_IDS) {
      const a = BOSS_ARENAS[id];
      const def = BOSSES[id];
      const d = Math.hypot(p.x - a.x, p.z - a.z);
      if (d > def.arena + 12) this.bossHinted.delete(id);
      if (d > def.arena * 0.7 || (s.world.bossWins[id] ?? 0) > 0) continue;
      const block = this.bossBlock(s, id);
      if (block) {
        if (!this.bossHinted.has(id)) {
          this.bossHinted.add(id);
          this.toast(block, 'info');
        }
        continue;
      }
      this.startBoss(h, id);
      return;
    }
  }

  private startBoss(h: Hero, id: BossId): void {
    const s = h.session;
    if (!s || this.fight) return;
    const def = BOSSES[id];
    const a = BOSS_ARENAS[id];
    const wins = s.world.bossWins[id] ?? 0;
    const level = bossLevel(id, wins);
    // The arena belongs to the boss: ordinary wilds there leave.
    for (const w of this.combat.wilds) if (!w.boss && Math.hypot(w.x - a.x, w.z - a.z) < def.arena + 6) this.combat.despawn(w.id);
    const players = this.players.length;
    const w = this.combat.spawnBoss(id, level, a.x, a.z - 6, rematchHp(wins) * coopBossMult(players), wins);
    this.fight = startFight(id, w.id, a.x, a.z, wins);
    // The guardian rises from its altar: the stones come back when the fight ends.
    const altar = this.altars.get(id);
    if (altar) altar.group.visible = false;
    this.audio.setBattle(def.music, 0);
    this.toast(`☠ ${def.intro}`, 'bad');
    if (wins) this.toast(`Revanche ${wins + 1}: ${def.name} no nível ${level}, mais forte e mais rápido.`, 'warn');
    if (players > 1) this.toast(`Co-op: ${def.name} tem +${Math.round((coopBossMult(players) - 1) * 100)}% de vida.`, 'info');
  }

  private endFight(won: boolean): void {
    const f = this.fight;
    if (!f) return;
    this.fight = null;
    if (!won) this.combat.despawn(f.wildId);
    const altar = this.altars.get(f.boss);
    if (altar) {
      altar.group.visible = true;
      altar.setAwake(won);
    }
    this.audio.setBattle(null);
    this.bossFx.update(null, (x, z) => this.world.heightAt(x, z), 0);
  }

  /** Runs inside the wild AI step of the boss: special attacks, hazards, phases, minions. */
  private bossStep(w: WildState, dt: number): boolean {
    const f = this.fight;
    if (!f || f.wildId !== w.id) return false;
    const def = BOSSES[f.boss];
    // It aims at the nearest player still standing; the marks catch anyone inside them.
    const players = this.players;
    const up = players.filter((o) => this.standing(o));
    const aim = up.sort((a, b) => Math.hypot(a.body.x - w.x, a.body.z - w.z) - Math.hypot(b.body.x - w.x, b.body.z - w.z))[0] ?? this.p1;
    const others = players.filter((o) => o !== aim);
    const live = this.mode === 'playing';
    const step = stepBoss(f, w, {
      px: aim.body.x,
      pz: aim.body.z,
      dt,
      rng: this.hitRng,
      targetable: live && this.standing(aim),
      others: others.map((o) => ({ x: o.body.x, z: o.body.z, targetable: live && this.standing(o) })),
    });
    for (const hit of step.hits) this.onBite(hit.who === 0 ? aim : others[hit.who - 1], w, hit.raw);
    if (step.started.length) this.audio.growl();
    if (step.landed.some((t) => t.attack !== 'invocar')) this.audio.land();
    if (step.summon > 0) this.summonMinions(f, w, step.summon);
    if (step.enraged) this.toast(`${def.name} enfurece! Os golpes especiais vêm mais rápidos.`, 'bad');
    if (step.phaseChanged !== null) {
      const ph = def.phases[step.phaseChanged];
      this.toast(`${def.name} — fase ${step.phaseChanged + 1}: ${ph.name}!`, 'warn');
      this.audio.setBattle(def.music, step.phaseChanged);
      this.overlay.float('RUGIDO!', 'float-crit', w.x, this.world.heightAt(w.x, w.z) + 4, w.z, 1.4);
    }
    return step.rooted;
  }

  private summonMinions(f: BossFight, boss: WildState, n: number): void {
    const def = BOSSES[f.boss];
    const near = this.combat.wilds.filter((x) => !x.boss && x.mode !== 'morto' && Math.hypot(x.x - f.cx, x.z - f.cz) < def.arena + 4).length;
    const count = Math.max(0, Math.min(n, 4 - near));
    for (let i = 0; i < count; i++) {
      const a = this.hitRng() * Math.PI * 2;
      const m = this.combat.spawn(def.minion, Math.max(1, boss.level - 4), boss.x + Math.cos(a) * 4, boss.z + Math.sin(a) * 4);
      m.mode = 'perseguir';
      m.angry = 30;
    }
    if (count) this.toast(`${def.name} chamou ajuda!`, 'warn');
  }

  private onBossDefeated(h: Hero, w: WildState, id: BossId): void {
    const s = h.requireSession();
    const def = BOSSES[id];
    const wins = s.world.bossWins[id] ?? 0;
    const r = bossReward(id, wins, this.hitRng);
    s.world.bossWins[id] = wins + 1;
    s.wallet += r.brilhos;
    const got = [`+${r.xp} XP`, `+${r.brilhos} ✦`];
    const m = s.monster;
    if (r.skillPoints) {
      m.skills.bonus += r.skillPoints;
      got.push(`+${r.skillPoints} pontos de habilidade`);
    }
    const have = m.essences[def.element] ?? 0;
    const ess = Math.min(9, have + r.essences) - have;
    if (ess > 0) {
      m.essences[def.element] = have + ess;
      got.push(`${ess} essência${ess > 1 ? 's' : ''} de ${ELEMENTS[def.element].name}`);
    }
    // The guardian's piece always comes, even past the bag limit (free some space after).
    const it = rollGear(def.reward.gear, w.level, r.gearRarity, s.gear.nextUid++, this.hitRng, def.element);
    s.gear.bag.push(it);
    got.push(`${gearName(it)} (${RARITIES[it.rarity].name})${s.gear.bag.length > GEAR_BAG ? ' — mochila acima do limite' : ''}`);
    if (r.mutation && !s.world.mutations.includes(id)) s.world.mutations.push(id);
    this.questEvents({ type: 'boss', boss: id }, h);
    this.endFight(true);
    this.audio.defeat();
    h.model.celebrate();
    this.grantXp(h, r.xp);
    this.toast(`${this.who(h)}☠ ${def.name} derrotado${wins ? ` (revanche ${wins + 1})` : ''}: ${got.join(', ')}`, 'good');
    this.overlay.float(`+${r.xp} XP`, 'float-good', w.x, this.world.heightAt(w.x, w.z) + 3, w.z, 1.6);
    this.saveNow();
    // Guests keep theirs at the altar (their save); only J1 gets the dialog now.
    if (r.mutation && h === this.p1) this.mutationOffer = { id, at: this.time + 1.5 };
  }

  /** After a first win: the guardian's exclusive part, now or later at the altar. */
  private offerMutation(id: BossId): void {
    const s = this.p1.session;
    if (!s || this.mode !== 'playing' || !s.world.mutations.includes(id)) return;
    const mu = BOSSES[id].reward.mutation;
    const cur = s.monster.parts[mu.slot];
    const text = `A essência de ${BOSSES[id].name} pulsa no altar. Trocar ${PARTS[cur.id].name} (${PART_SLOT_LABEL[mu.slot]}) por ${PARTS[mu.part].name}? ${PARTS[mu.part].description} Esta parte nunca aparece em fusões.`;
    this.openMenuScreen(this.dialog, () =>
      this.dialog.open(
        'Altar',
        BOSS_ARENAS[id].name,
        text,
        [
          { label: 'Aceitar a mutação', action: 'sim', primary: true },
          { label: 'Depois (fica no altar)', action: 'nao' },
        ],
        (a) => {
          this.closeMenu();
          if (a === 'sim') this.applyMutation(id);
          else this.toast('A mutação espera no altar da arena.', 'info');
        },
      ),
    );
  }

  private applyMutation(id: BossId): void {
    const h = this.p1;
    const s = h.requireSession();
    if (!s.world.mutations.includes(id)) return;
    const def = BOSSES[id];
    const mu = def.reward.mutation;
    const m = s.monster;
    m.parts[mu.slot] = { id: mu.part, tier: Math.max(m.parts[mu.slot].tier, 2), element: def.element };
    s.world.mutations = s.world.mutations.filter((b) => b !== id);
    const pruned = pruneSkills(m, effectiveAffinity(s));
    if (pruned.refund > 0) this.toast(`Ramo ${pruned.closed.join(', ')} fechou: ${pruned.refund} ponto(s) de volta.`, 'info');
    h.model.setGenome(this.heroGenome(h, m));
    this.applyStageScale(h);
    h.model.celebrate();
    this.audio.jump();
    this.refreshSpells(h, true);
    this.toast(`Mutação: ${PARTS[mu.part].name}!`, 'good');
    this.saveNow();
  }

  /** The altar of a beaten guardian: unclaimed mutation and rematch. */
  private useAltar(id: BossId): void {
    const s = this.p1.requireSession();
    const def = BOSSES[id];
    const wins = s.world.bossWins[id] ?? 0;
    const opts: DialogOption[] = [];
    if (s.world.mutations.includes(id)) opts.push({ label: `Mutação: ${PARTS[def.reward.mutation.part].name}`, action: 'mutacao', primary: true });
    opts.push({ label: `Revanche (Nv ${bossLevel(id, wins)})`, action: 'revanche', primary: !opts.length }, { label: 'Sair', action: 'sair' });
    const text = `${def.name}, ${def.title.toLowerCase()}. Vitórias: ${wins}. A revanche é no nível ${bossLevel(id, wins)}, com mais vida e ataques mais rápidos; paga menos, mas pode dar outra peça lendária.`;
    this.openMenuScreen(this.dialog, () =>
      this.dialog.open('Altar', BOSS_ARENAS[id].name, text, opts, (a) => {
        this.closeMenu();
        if (a === 'mutacao') this.applyMutation(id);
        else if (a === 'revanche') this.startBoss(this.p1, id);
      }),
    );
  }

  /** Top bar, ground marks, music and the altar crystals, every frame. */
  private updateBossView(dt: number): void {
    if (this.net?.joined) {
      this.updateNetBoss(this.net, dt);
      return;
    }
    const f = this.fight;
    const w = f ? this.combat.find(f.wildId) : null;
    this.bossFx.update(f, (x, z) => this.world.heightAt(x, z), dt);
    for (const a of this.altars.values()) a.update(this.time);
    if (!f || !w || this.mode === 'title' || this.mode === 'creating') {
      this.bossBar.show(null);
      return;
    }
    const def = BOSSES[f.boss];
    this.bossBar.show(
      {
        name: def.name,
        title: def.title,
        level: w.level,
        hp: w.hp,
        maxHp: w.maxHp,
        marks: def.phases.slice(1).map((ph) => ph.at),
        phase: f.phase,
        phaseName: def.phases[f.phase].name,
        immune: w.invulnT > 0,
      },
      dt,
    );
  }

  private updateActionStates(): void {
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

  // ---------- Village life (phase 22) ----------

  /** Walks a villager toward the routine stop of this hour (1.6 m/s), facing where it goes. */
  private walkVillager(id: VillagerId, s: Session, dt: number) {
    const spot = this.npcSpot.get(id)!;
    const goal = routineAt(id, hourOf(s.clock));
    spot.act = goal.act;
    const dx = goal.x - spot.x;
    const dz = goal.z - spot.z;
    const d = Math.hypot(dx, dz);
    if (d > 40) {
      // Far off (a save loaded, a jump in the clock): be there already.
      spot.x = goal.x;
      spot.z = goal.z;
      spot.walking = false;
    } else if (d > 0.15) {
      const step = Math.min(d, 1.6 * dt);
      spot.x += (dx / d) * step;
      spot.z += (dz / d) * step;
      spot.facing = Math.atan2(dx, dz);
      spot.walking = true;
    } else {
      spot.walking = false;
      const v = VILLAGES[VILLAGER_HOME[id]];
      const p = this.p1.body;
      const want = Math.hypot(p.x - spot.x, p.z - spot.z) < 6 ? Math.atan2(p.x - spot.x, p.z - spot.z) : Math.atan2(v.x - spot.x, v.z - spot.z);
      spot.facing += wrapAngle(want - spot.facing) * Math.min(1, dt * 4);
    }
    return spot;
  }

  /** "!" over whoever has a quest to give, "?" over whoever has one to receive. */
  private refreshMarks(s: Session): void {
    const markOf = (g: QuestGiver): string => (deliverableTo(s, g).length ? '❔' : offersFrom(s, g).some((o) => !o.block) ? '❗' : '');
    for (const [id, m] of this.npcMarks) {
      const t = markOf(id);
      if (m.textContent !== t) m.textContent = t;
    }
    for (const [v, m] of this.boardMarks) {
      const t = markOf(BOARD_OF[v]);
      if (m.textContent !== t) m.textContent = t;
    }
  }

  /** Shows the upgrades each village has built (and drops those it has not, after NG+). */
  private syncUpgrades(s: Session | null): void {
    const want = new Set<string>();
    if (s) for (const v of VILLAGE_IDS) for (const b of s.world.builds[v] ?? []) if (VILLAGE_BUILDS[v].includes(b)) want.add(`${v}:${b}`);
    for (const [key, u] of this.upgrades)
      if (!want.has(key)) {
        this.gfx.scene.remove(u.group);
        for (const c of this.upgradeColliders.get(key) ?? []) this.grid.remove(c);
        this.upgrades.delete(key);
        this.upgradeColliders.delete(key);
      }
    for (const key of want) {
      if (this.upgrades.has(key)) continue;
      const [v, b] = key.split(':') as [VillageId, string];
      const u = buildVillageUpgrade(b, VILLAGES[v], BUILD_SPOT[b] ?? { dx: 0, dz: 0 }, (x, z) => this.world.heightAt(x, z));
      this.upgrades.set(key, u);
      this.gfx.scene.add(u.group);
      const props = u.colliders.map((c): Prop => ({ kind: 'rocha', x: c.x, y: 0, z: c.z, scale: 1, rotation: 0, radius: c.r }));
      for (const c of props) this.grid.add(c);
      this.upgradeColliders.set(key, props);
    }
  }

  /** The active defense quest of the village the player stands in, if any. */
  private defenseHere(s: Session): { village: VillageId; quest: string; done: number; waves: number } | null {
    const p = this.p1.body;
    for (const [id, st] of Object.entries(s.world.quests)) {
      if (st.state !== 'ativa') continue;
      const d = questDef(id);
      const o = d?.objective;
      if (!d || o?.type !== 'defender') continue;
      const v = VILLAGES[o.village];
      if (Math.hypot(v.x - p.x, v.z - p.z) < v.radius) return { village: o.village, quest: id, done: st.progress, waves: o.waves };
    }
    return null;
  }

  private waveAlive(): number[] {
    if (!this.wave) return [];
    return this.wave.ids.filter((id) => {
      const w = this.combat.find(id);
      return !!w && w.mode !== 'morto';
    });
  }

  /** Village defense: waves of angry wilds from the edge; leaving or fainting calls it off. */
  private updateWave(s: Session, dt: number): void {
    if (!this.wave) {
      if (this.fight || this.rift || this.duel || this.net?.joined) return;
      const here = this.defenseHere(s);
      if (!here) return;
      this.wave = { village: here.village, quest: here.quest, n: here.done, ids: [], pause: 3 };
      this.toast(`⚔️ Selvagens à vista! Defenda ${VILLAGES[here.village].name}: ${here.waves} ondas.`, 'warn');
      this.audio.horn();
      return;
    }
    const wv = this.wave;
    const v = VILLAGES[wv.village];
    const p = this.p1.body;
    if (Math.hypot(v.x - p.x, v.z - p.z) > v.radius + 30) {
      this.cancelWave(`Você saiu de ${v.name}: a defesa ficou para depois. Volte para recomeçar a onda.`);
      return;
    }
    const st = s.world.quests[wv.quest];
    const d = questDef(wv.quest);
    const total = d?.objective.type === 'defender' ? d.objective.waves : 3;
    if (!st || st.state !== 'ativa') {
      this.cancelWave(null);
      return;
    }
    if (wv.pause > 0) {
      wv.pause -= dt;
      if (wv.pause <= 0) this.spawnWave(s, wv, total);
      return;
    }
    if (wv.ids.length && !this.waveAlive().length) {
      wv.n++;
      wv.ids = [];
      this.questEvents({ type: 'wave', village: wv.village });
      if (wv.n >= total) {
        this.toast(`🛡️ ${v.name} está a salvo! Fale com quem pediu ajuda.`, 'good');
        this.audio.fanfare();
        this.restoreZones();
        this.wave = null;
      } else {
        this.toast(`Onda ${wv.n} de ${total} vencida! Outra vem aí…`, 'good');
        this.audio.defeat();
        wv.pause = 5;
      }
    }
  }

  private spawnWave(s: Session, wv: { village: VillageId; n: number; ids: number[] }, total: number): void {
    const v = VILLAGES[wv.village];
    const species = WILD_IDS.find((id) => WILD_SPECIES[id].biome === v.biome) ?? 'rasteiro';
    const count = Math.min(6, 3 + wv.n);
    const level = Math.max(1, s.monster.level - 1 + wv.n);
    // The village zone keeps wilds out: lift it while the wave lasts.
    this.combat.zones = VILLAGE_IDS.filter((id) => id !== wv.village).map((id) => ({ x: VILLAGES[id].x, z: VILLAGES[id].z, r: VILLAGES[id].radius }));
    const start = Math.random() * Math.PI * 2;
    for (let i = 0; i < count; i++) {
      const a = start + (i / count) * Math.PI * 2;
      const x = v.x + Math.cos(a) * (v.radius + 6);
      const z = v.z + Math.sin(a) * (v.radius + 6);
      const w = this.combat.spawn(species, level, x, z, wv.n === total - 1 && i === 0);
      w.angry = 90;
      w.mode = 'perseguir';
      wv.ids.push(w.id);
    }
    this.toast(`Onda ${wv.n + 1} de ${total}: ${count} ${WILD_SPECIES[species].name}${count > 1 ? 's' : ''}!`, 'warn');
  }

  private cancelWave(msg: string | null): void {
    const wv = this.wave;
    if (!wv) return;
    for (const id of wv.ids) this.combat.despawn(id);
    this.wave = null;
    this.restoreZones();
    if (msg) this.toast(msg, 'warn');
  }

  private restoreZones(): void {
    this.combat.zones = VILLAGE_IDS.map((id) => ({ x: VILLAGES[id].x, z: VILLAGES[id].z, r: VILLAGES[id].radius }));
  }

  // ---------- Living world (phase 11) ----------

  /** Air temperature here and now: biome, campfire, night chill and weather. */
  private airAt(s: Session, x: number, z: number): number {
    return airTemperature(this.world.temperatureAt(x, z) + nightChill(s.clock) + WEATHER[this.weather].temp + this.villagePerkTemp(s, x, z), x, z);
  }

  /** Phase 22 perks: the oven warms Vila Geada, the awnings shade the Oásis. */
  private villagePerkTemp(s: Session, x: number, z: number): number {
    const inside = (v: VillageId) => Math.hypot(VILLAGES[v].x - x, VILLAGES[v].z - z) < VILLAGES[v].radius;
    if (inside('geada') && (s.world.builds.geada ?? []).includes('forno')) return 14;
    if (inside('oasis') && (s.world.builds.oasis ?? []).includes('toldos')) return -10;
    return 0;
  }

  /** Escort every frame; fog, discoveries, bestiary, quests, day, night and weather a few times a second. */
  private updateWorld(h: Hero, dt: number): void {
    const s = h.session;
    if (!s) return;
    const p = h.body;
    const w = s.world;
    const es = stepEscort(s, p.x, p.z, dt);
    if (es === 'espera' && !this.escortWarned) {
      this.escortWarned = true;
      this.toast('Pipo ficou para trás e espera. Volte até ele.', 'warn');
    } else if (es === 'segue') this.escortWarned = false;

    this.worldTimer -= dt;
    if (this.worldTimer > 0) return;
    this.worldTimer = 0.25;
    const cell = fogIndex(p.x, p.z);
    if (cell !== this.lastFog) {
      this.lastFog = cell;
      revealAround(w, p.x, p.z);
    }
    const found = discover(w, p.x, p.z);
    for (const t of found.totems) {
      this.totems.get(t)?.setLit(true);
      this.toast(`🔥 Totem aceso: ${TOTEMS[t].name}. Viagem rápida pelo mapa (${this.keyText('mapa')}).`, 'good');
      this.audio.jump();
      this.questEvents({ type: 'totem', totem: t }, h);
    }
    for (const v of found.villages) this.toast(`Descobriu: ${VILLAGES[v].name}.`, 'good');
    for (const wild of this.combat.wilds) {
      const sp = wild.species;
      if (!isWildSpecies(sp) || w.seen.includes(sp) || Math.hypot(wild.x - p.x, wild.z - p.z) > 20) continue;
      w.seen.push(sp);
      this.toast(`Bestiário: ${CREATURES[wild.species].name} registrado (${this.keyText('diario')}).`, 'info');
    }
    for (const d of questTick(s, p.x, p.z)) this.questReady(d);
    this.updateBoss(h);

    const day = dayOf(s.clock);
    if (day !== this.lastDay) {
      this.lastDay = day;
      expireDailies(s);
      this.toast('Novo dia: o quadro de avisos da clareira tem pedidos novos.', 'info');
    }
    const night = isNight(s.clock);
    this.combat.aggroMult = night ? 1.3 : 1;
    if (this.nightShown !== null && night !== this.nightShown)
      this.toast(night ? '🌙 Anoiteceu: os selvagens ficam mais atentos e faz mais frio.' : '🌅 Amanheceu.', 'info');
    this.nightShown = night;
    this.weather = this.weatherOverride ?? this.weatherHere(p.x, p.z, s.clock);
    if (this.weatherShown !== null && this.weather !== this.weatherShown) {
      const wd = WEATHER[this.weather];
      this.toast(`${wd.icon} ${wd.name}${this.weather === 'chuva' ? ': mata a sede, fortalece Água e enfraquece Fogo' : ''}.`, 'info');
    }
    this.weatherShown = this.weather;
    this.weatherFx.set(this.weather);
    this.checkProfile(s);
  }

  /** Pipo follows the escort; the escort tag floats over him. */
  private updateEscortModel(s: Session | null, px: number, pz: number): void {
    const e = s?.world.escort ?? null;
    this.pipo.visible = !!e && this.mode !== 'title' && this.mode !== 'creating';
    if (!e || !this.pipo.visible) {
      if (this.overlay.has('pipo')) this.overlay.remove('pipo');
      return;
    }
    const y = Math.max(this.world.heightAt(e.x, e.z), this.world.waterLevel - 0.3);
    const step = this.pipoLast ? Math.hypot(e.x - this.pipoLast.x, e.z - this.pipoLast.z) : 0;
    this.pipoLast = { x: e.x, z: e.z };
    this.pipo.position.set(e.x, y, e.z);
    this.pipo.rotation.y = Math.atan2(px - e.x, pz - e.z);
    this.pipoModel.animate(1 / 60, {
      speedNorm: Math.min(2, (step * 60) / 3),
      grounded: true,
      swimming: false,
      landed: false,
      look: { x: px, y: y + 0.9, z: pz },
      mood: 'neutro',
    });
    if (!this.overlay.has('pipo')) this.overlay.set('pipo', el('div', { class: 'place-tag escort-tag' }, '🎒 Pipo'), 40);
    this.overlay.move('pipo', e.x, y + 1.6, e.z);
  }

  /** Compass every frame; tracker and clock on the HUD tick. */
  private refreshQuestHud(h: Hero, compassOnly = false): void {
    const s = h.session;
    if (!s) return;
    const p = h.body;
    const w = s.world;
    const target = w.tracked ? questTarget(s, w.tracked) : null;
    const markers: CompassMarker[] = [];
    if (target) markers.push({ x: target.x, z: target.z, icon: '◆', label: target.label, main: true });
    for (const id of w.totems) markers.push({ x: TOTEMS[id].x, z: TOTEMS[id].z, icon: '🔥', label: TOTEMS[id].name });
    for (const id of w.villages) markers.push({ x: VILLAGES[id].x, z: VILLAGES[id].z, icon: '🏘️', label: VILLAGES[id].name });
    if (w.escort) markers.push({ x: w.escort.x, z: w.escort.z, icon: '🎒', label: 'Pipo' });
    this.questHud.updateCompass(h.rig.yaw, p.x, p.z, markers);
    if (compassOnly) return;
    const d = w.tracked ? questDef(w.tracked) : null;
    this.questHud.setTracker(
      d && w.quests[d.id] ? { title: d.title, line: progressText(s, d), distance: target ? Math.hypot(target.x - p.x, target.z - p.z) : null } : null,
    );
    const wd = WEATHER[this.weather];
    this.questHud.setClock(`${isNight(s.clock) ? '🌙' : wd.icon} ${clockText(s.clock)} · Dia ${dayOf(s.clock) + 1}`);
  }

  /** Paints biomes, height and water into the map canvas (2 m per pixel block). */
  private paintMap(ctx: CanvasRenderingContext2D, size: number): void {
    const img = ctx.createImageData(size, size);
    const hex = (c: string) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
    const colors = Object.fromEntries(Object.entries(BIOMES).map(([id, b]) => [id, hex(b.uiColor)])) as Record<string, number[]>;
    const step = 2;
    const half = this.world.half;
    for (let py = 0; py < size; py += step) {
      for (let px = 0; px < size; px += step) {
        const x = (px / size) * half * 2 - half;
        const z = (py / size) * half * 2 - half;
        const hgt = this.world.heightAt(x, z);
        let rgb: number[];
        if (Math.abs(x) > this.world.limit || Math.abs(z) > this.world.limit) rgb = [40, 44, 52];
        else if (hgt < this.world.waterLevel) rgb = [70, 130, 190];
        else {
          const base = colors[this.world.biomeAt(x, z)];
          const shade = 0.55 + Math.max(0, Math.min(0.6, (hgt - this.world.waterLevel) / 30));
          rgb = base.map((c) => Math.min(255, c * shade));
        }
        for (let dy = 0; dy < step; dy++) {
          for (let dx = 0; dx < step; dx++) {
            const i = ((py + dy) * size + px + dx) * 4;
            img.data[i] = rgb[0];
            img.data[i + 1] = rgb[1];
            img.data[i + 2] = rgb[2];
            img.data[i + 3] = 255;
          }
        }
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  /** Map → lit totem. Not with a hostile wild near, nor while escorting Pipo. */
  private fastTravel(id: TotemId): void {
    const h = this.p1;
    const s = h.requireSession();
    const p = h.body;
    if (!s.world.totems.includes(id)) return;
    if (s.world.escort) {
      this.audio.denied();
      this.mapScreen.note('O Pipo tem medo dos totens. Leve-o a pé.');
      return;
    }
    if (this.combat.threatNear(p.x, p.z, TRAVEL_SAFE)) {
      this.audio.denied();
      this.mapScreen.note('Há um selvagem bravo por perto: não dá para viajar agora.');
      return;
    }
    const t = TOTEMS[id];
    this.closeMenu();
    const facing = Math.atan2(SPAWN.x - t.x, SPAWN.z - t.z);
    p.placeAt(t.x + Math.sin(facing) * 2.4, t.z + Math.cos(facing) * 2.4, this.world, facing);
    h.rig.snapBehind(facing);
    this.lastFog = -1;
    this.worldTimer = 0;
    this.audio.jump();
    this.toast(`Viajou para ${t.name}.`, 'good');
    this.saveNow();
  }

  // ---------- Frame ----------

  private frame(dt: number, rawDt: number): void {
    this.fps.tick(rawDt);
    this.time += dt;
    const h = this.p1;
    const p = h.body;
    const s = h.session;
    const pad = this.pollPads(dt);
    // Sandbox time scale speeds up or slows down the simulation (not the camera).
    const simDt = this.sandbox && this.mode === 'playing' ? dt * this.cheats.timeScale : dt;

    if (this.mode === 'playing' && s) {
      const inp = this.input.read();
      if (pad) {
        inp.moveX = inp.moveX || pad.moveX;
        inp.moveY = inp.moveY || pad.moveY;
        inp.lookX += pad.lookX;
        inp.lookY += pad.lookY;
        inp.sprint ||= pad.sprint;
        inp.jump ||= pad.jump;
        inp.fly ||= pad.fly;
      }
      const invert = this.settings.controls.invertY ? -1 : 1;
      h.rig.rotate(inp.lookX, inp.lookY * invert);
      h.rig.zoom(inp.zoom);
      const metres = this.moveHero(h, inp, simDt);
      if (this.net?.joined) {
        // In someone else's room: we only move; the host runs the rest.
        h.dodgeCd = Math.max(0, h.dodgeCd - simDt);
      } else {
        if (!isDown(h.downState)) this.updateMonster(h, simDt, metres);
        else s.clock += simDt;
        this.updateWorld(h, simDt);
        for (const g of this.guests) {
          if (g.remote) this.moveRemote(g, simDt);
          else this.moveGuest(g, simDt);
        }
        this.updateDowned(simDt);
        this.updateDuel(simDt);
      }
      this.playMovementSounds(h, simDt);

      this.interactTarget = this.net?.joined
        ? inRing(h.body.x, h.body.z) && this.net.others.size
          ? { kind: 'duelo', id: 'ringue' }
          : null
        : this.findInteractable(h);
      const label = this.interactTarget ? this.interactLabel(this.interactTarget) : null;
      this.hud.setPrompt(this.promptOf('interagir'), label && this.inputDevice !== 'toque' ? label.desktop : null);
      this.input.touch.setInteract(label ? label.touch : null);

      this.saveTimer += dt;
      if (this.saveTimer >= AUTOSAVE_EVERY) this.saveNow();

      this.bushTimer -= dt;
      if (this.bushTimer <= 0) {
        this.bushTimer = 1;
        this.setBushReady((id) => bushReady(s, id));
        this.setVeinReady((id) => veinReady(s, id));
        this.refreshMarks(s);
        if (this.profileDirty) this.storeProfile();
      }
      if (this.mode === 'playing') this.updateWave(s, dt);
    } else if (this.mode === 'title' || this.mode === 'creating') {
      if (!this.settings.access.reduceMotion || this.mode === 'creating') h.rig.rotate(dt * (this.mode === 'title' ? 0.12 : 0.25), 0);
    }
    if (this.evo) this.updateEvolution(dt);

    const frozen = (this.mode === 'paused' || this.mode === 'menu') && !this.evo;
    if (this.net?.joined) this.netClientTick(dt);
    else this.lanHostTick(dt);
    const netOthers = this.net ? [...this.net.others.values()].map((o) => o.hero) : [];
    for (const hero of [h, ...this.guests, ...netOthers]) this.poseHero(hero, frozen && !this.net ? 0 : simDt, dt);

    for (const npc of Object.values(NPCS)) {
      const g = this.npcModels.get(npc.id);
      if (!g) continue;
      const spot = isVillager(npc.id) && s && !frozen ? this.walkVillager(npc.id, s, dt) : this.npcSpot.get(npc.id);
      const nx = spot?.x ?? npc.x;
      const nz = spot?.z ?? npc.z;
      const d = Math.hypot(p.x - nx, p.z - nz);
      const near = d < 10 && !!s;
      // Phase 21 (phones): villagers out of sight are neither drawn nor animated.
      g.visible = d < 140;
      if (!g.visible) continue;
      if (spot && isVillager(npc.id)) {
        g.position.set(nx, this.world.heightAt(nx, nz), nz);
        g.rotation.y = spot.facing;
        this.overlay.move(`npc-${npc.id}`, nx, g.position.y + 2.5, nz);
      }
      const asleep = spot?.act === 'casa' && !near;
      this.npcCreatures.get(npc.id)?.animate(frozen ? 0 : dt, {
        speedNorm: spot?.walking ? 0.38 : 0,
        grounded: true,
        swimming: false,
        landed: false,
        far: d > 45,
        look: near && !spot?.walking ? { x: p.x, y: p.y + 0.9, z: p.z } : null,
        mood: asleep ? 'sono' : d < 4 && s ? 'feliz' : 'neutro',
      });
    }
    if (s) for (const u of this.upgrades.values()) u.animate?.(this.time);
    this.campfire.animate(this.time);
    for (const t of this.totems.values()) t.animate(this.time);
    this.updateEscortModel(s, p.x, p.z);
    if (s && this.mode === 'playing') this.refreshQuestHud(h, true);
    this.combat.update(simDt, this.coopTargets(), this.mode !== 'playing');
    this.updateMusic(dt);
    this.updateHolds(dt);
    this.emoteBar.update(dt);
    this.tipBox.update(dt);
    this.updateTips(dt);
    this.updateCalm(dt);
    this.updateAutoQuality(dt);
    this.updateBossView(dt);
    this.updateRift(dt);
    if (this.training && s) {
      if (this.mode === 'playing') this.training.update(simDt, h);
      this.training.updateLabels(p.x, p.z);
    }

    const ground = Math.max(this.world.heightAt(p.x, p.z), this.world.waterLevel);
    this.blobShadow.visible = !this.gfx.shadowsEnabled && h.model.root.visible;
    this.blobShadow.position.set(p.x, ground + 0.06, p.z);
    const lift = Math.min(1, Math.max(0, p.y - ground) / 4);
    this.blobShadow.scale.setScalar((1 - lift * 0.5) * h.stageScale);

    this.decor.update(p.x, p.z);
    this.propField.update(p.x, p.z);
    this.streamer.update(p.x, p.z);
    const inWorld = !!s && this.mode !== 'title' && this.mode !== 'creating';
    this.gfx.setSky(skyLook(inWorld ? s.clock : TITLE_CLOCK, inWorld ? this.weather : 'limpo'), damp(1.5, dt));
    this.gfx.setAtmosphere(this.world.biomeWeightsAt(p.x, p.z), damp(2, dt));
    this.weatherFx.update(
      inWorld ? dt : 0,
      this.gfx.camera.position.x,
      this.gfx.camera.position.y,
      this.gfx.camera.position.z,
      this.settings.access.reduceMotion,
    );
    this.gfx.followFocus(p.x, p.y, p.z);

    this.hudTimer -= dt;
    if (this.hudTimer <= 0 && s && this.mode !== 'title' && this.mode !== 'creating') {
      this.hudTimer = 0.1;
      const biome = BIOMES[this.world.biomeAt(p.x, p.z)];
      this.hud.setLocation(biome.name, biome.uiColor, this.airAt(s, p.x, p.z));
      this.hud.setMonster(
        s.monster,
        h.conditions,
        s.buffs.map((b) => ({ label: BUFF_LABEL[b.id], seconds: b.remaining })),
      );
      this.hud.setWallet(s.wallet);
      if (!this.net?.joined) {
        // Novo Jogo+: a stronger world each cycle.
        this.combat.levelBonus = ngLevelBonus(s.world.ng);
        this.combat.wildHpMult = DIFFICULTY_MODS[this.settings.game.difficulty].wildHp * ngHpMult(s.world.ng);
      }
      this.pause.setNgPlus(!this.net && !this.sandbox && canStartNgPlus(s));
      this.hud.setEnergy(s.energy, maxEnergyFor(effectiveStats(s)));
      this.hud.setFolego(h.body.flightAllowed || estaVoando(h.body.flight.estado), h.body.flight.folego, h.body.flightCapacity);
      this.refreshSpells(h);
      this.updateActionStates();
      this.hud.setFps(this.settings.graphics.showFps ? this.fps.value : null);
      this.refreshQuestHud(h);
      for (const g of this.guests) this.refreshSpells(g);
      this.updateCoopHud();
      if (this.mode === 'playing' && !this.evo && !this.net) {
        // Guests merge too: J1's screen hosts the choice, the guest's view turns around their monster.
        for (const pl of this.players) {
          if (pl.remote) {
            // LAN: the merge waits for the player's own game (their screen holds the choice).
            const link = this.remoteLinks.get(pl);
            if (link && !link.mergeWarned && mergePlan(pl.requireSession().monster)) {
              link.mergeWarned = true;
              this.toast('Mesclagem pronta! Ela acontece quando você jogar o seu save fora da sala.', 'good', pl);
            }
            continue;
          }
          const plan = isDown(pl.downState) ? null : mergePlan(pl.requireSession().monster);
          if (plan) {
            this.startEvolution(pl, plan);
            break;
          }
        }
      }
    }

    const views = this.renderViews();
    const panelOpen = this.mode === 'paused' || (this.mode === 'menu' && this.openMenu !== this.dialog && this.openMenu !== this.evolutionScreen);
    this.overlay.root.classList.toggle('hidden', this.mode === 'title' || this.mode === 'creating' || panelOpen);
    this.overlay.update(this.gfx.camera, dt, views ? views[0] : undefined);
  }

  /** Music follows the game (phase 15): biome and night pick the chords, hunting wilds bring the combat layer. */
  private updateMusic(dt: number): void {
    const h = this.p1;
    const s = h.session;
    if (!s || this.mode === 'title' || this.mode === 'creating') {
      this.audio.setCombat(false);
      return;
    }
    const amb = ambienceFor(this.world.biomeAt(h.body.x, h.body.z), isNight(s.clock));
    if (amb.key !== this.audio.ambienceKey) this.audio.setAmbience(amb);
    const boss = this.net?.joined ? !!this.net.boss : !!this.fight;
    const players = this.screens.map((x) => ({ x: x.body.x, z: x.body.z }));
    const mood = this.moodTracker.update(dt, { boss, threats: threatCount(this.combat.wilds, players) });
    this.audio.setCombat(mood === 'combate');
  }

  /** Accessibility (phase 15): hold-to-lock releases with the key; holding an attack repeats it. */
  private updateHolds(dt: number): void {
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

  /** The current view as a plain 2D canvas (read right after drawing, in the same task). */
  private grabView(): HTMLCanvasElement {
    this.gfx.render();
    const src = this.gfx.renderer.domElement;
    const c = document.createElement('canvas');
    c.width = src.width;
    c.height = src.height;
    c.getContext('2d')!.drawImage(src, 0, 0);
    return c;
  }

  private savePhoto(filter: string): void {
    const shot = this.grabView();
    const css = PHOTO_FILTERS[filter]?.css ?? 'none';
    const out = document.createElement('canvas');
    out.width = shot.width;
    out.height = shot.height;
    const g = out.getContext('2d')!;
    if (css !== 'none') g.filter = css;
    g.drawImage(shot, 0, 0);
    g.filter = 'none';
    const frame = this.prof.frame ? FRAMES[this.prof.frame] : undefined;
    if (frame) drawFrame(g, out.width, out.height, frame);
    this.count('fotos');
    this.offerPicture(out, 'foto');
  }

  private saveCard(filter: string): void {
    const s = this.p1.session;
    if (!s) return;
    const shot = this.grabView();
    // The middle of the view: the monster is there in third person.
    const side = Math.round(Math.min(shot.width, shot.height) * 0.8);
    const portrait = document.createElement('canvas');
    portrait.width = Math.round(side * 1.3);
    portrait.height = side;
    portrait.getContext('2d')!.drawImage(shot, (shot.width - portrait.width) / 2, (shot.height - side) / 2, portrait.width, side, 0, 0, portrait.width, side);
    const frame = this.prof.frame ? (FRAMES[this.prof.frame] ?? null) : null;
    const honor = this.prof.title ? (TITLES[this.prof.title] ?? '') : '';
    const card = drawCard(cardInfo(s, { ...this.cardExtra(s), honor }), portrait, PHOTO_FILTERS[filter]?.css ?? 'none', frame);
    this.count('cartoes');
    this.offerPicture(card, 'cartao');
  }

  /** NG+ cycle and best Fenda for the card (phase 15.3 fills them in). */
  private cardExtra(s: Session): { cycle?: number; rift?: number } {
    return { cycle: s.world.ng, rift: s.world.rift.best };
  }

  private offerPicture(canvas: HTMLCanvasElement, kind: 'foto' | 'cartao'): void {
    const name = pictureName(kind, this.p1.requireSession().monster.name, new Date());
    this.lastPicture = { kind, width: canvas.width, height: canvas.height, name };
    this.photoMode.showPreview(canvas.toDataURL('image/png'), name);
    this.audio.click();
  }

  /** Novo Jogo+: asked in the game's own box, from the pause menu. */
  private askNgPlus(): void {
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

  private beginNgPlus(): void {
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

  /** Fenda: waves of wilds around the portal against the clock; win to climb a tier. */
  private startRift(): void {
    const h = this.p1;
    const s = h.session;
    if (!s || this.rift || this.fight || this.net?.joined || !riftUnlocked(s)) return;
    const plan = riftPlan(nextRiftTier(s), s.monster.level, s.world.ng, riftModifierOf(dayOf(s.clock)));
    this.debugClearWilds();
    this.combat.spawnPaused = true;
    this.rift = { plan, wave: -1, ids: [], left: plan.seconds };
    this.nextRiftWave();
    const rule = plan.modifier ? ` Regra do dia: ${plan.modifier.name}, ${plan.modifier.text}` : '';
    this.toast(`Fenda ${plan.tier}: ${RIFT_WAVES} ondas em ${plan.seconds} s. Não se afaste do portal.${rule}`, 'warn', 'todos');
  }

  private nextRiftWave(): void {
    const r = this.rift;
    if (!r) return;
    r.wave++;
    const foes = r.plan.waves[r.wave];
    const y = this.world.heightAt(RIFT.x, RIFT.z);
    r.ids = riftSpawnPoints(foes.length, r.wave).map((pt, i) => {
      const w = this.combat.spawn(foes[i].species, foes[i].level, pt.x, pt.z, foes[i].elite);
      w.angry = 120;
      this.combat.effects.burst(pt.x, this.world.heightAt(pt.x, pt.z) + 1, pt.z, RIFT_COLOR, 1.2);
      return w.id;
    });
    this.combat.effects.ring(RIFT.x, y, RIFT.z, 9, RIFT_COLOR, 0.8);
    if (r.wave > 0) this.toast(`Onda ${r.wave + 1} de ${RIFT_WAVES}!`, 'warn', 'todos');
  }

  private updateRift(dt: number): void {
    const s = this.p1.session;
    const unlocked = !!s && riftUnlocked(s) && !this.sandbox && this.mode !== 'title' && this.mode !== 'creating';
    this.riftModel.visible = unlocked;
    if (unlocked) {
      this.riftModel.rotation.y += dt * 0.6;
      (this.riftModel.children[1] as THREE.Mesh).rotation.z -= dt * 1.4;
      this.riftPuff -= dt;
      const p = this.p1.body;
      if (this.riftPuff <= 0 && Math.hypot(p.x - RIFT.x, p.z - RIFT.z) < 70) {
        this.riftPuff = this.rift ? 0.08 : 0.25;
        const y = this.world.heightAt(RIFT.x, RIFT.z);
        this.combat.effects.particles.emit({
          x: RIFT.x,
          y,
          z: RIFT.z,
          color: RIFT_COLOR,
          count: 3,
          speed: 1.6,
          shape: 'espiral',
          radius: 1.4,
          life: [1.2, 1.8],
          size: [0.12, 0.24],
        });
      }
    }
    const r = this.rift;
    if (!r) return;
    const h = this.p1;
    if (!s || this.mode === 'title' || this.mode === 'creating') {
      this.endRift(false, null);
      return;
    }
    if (this.mode === 'playing') r.left -= dt;
    const alive = r.ids.filter((id) => {
      const w = this.combat.find(id);
      return w && w.mode !== 'morto';
    }).length;
    this.bossBar.show({
      name: `Fenda ${r.plan.tier}`,
      title: `Onda ${r.wave + 1} de ${RIFT_WAVES} · ${alive} restante(s) · ${Math.ceil(Math.max(0, r.left))} s`,
      level: r.plan.waves[r.wave][0].level,
      hp: Math.max(0, r.left),
      maxHp: r.plan.seconds,
      marks: [],
      phase: 0,
      phaseName: '',
      immune: false,
    });
    const away = Math.hypot(h.body.x - RIFT.x, h.body.z - RIFT.z) > RIFT.r;
    if (r.left <= 0) this.endRift(false, 'O tempo acabou e a Fenda se fechou.');
    else if (away) this.endRift(false, 'Você se afastou e a Fenda se fechou.');
    else if (isDown(h.downState)) this.endRift(false, 'Você caiu e a Fenda se fechou.');
    else if (alive === 0) {
      if (r.wave + 1 >= RIFT_WAVES) this.endRift(true, null);
      else this.nextRiftWave();
    }
  }

  private endRift(won: boolean, why: string | null): void {
    const r = this.rift;
    if (!r) return;
    this.rift = null;
    this.combat.spawnPaused = false;
    this.debugClearWilds();
    this.bossBar.show(null);
    const h = this.p1;
    const s = h.session;
    if (!s) return;
    recordRift(s, r.plan.tier, won);
    if (won) {
      s.wallet += r.plan.reward.brilhos;
      this.grantXp(h, r.plan.reward.xp);
      const p = h.body;
      this.combat.effects.ring(p.x, p.y, p.z, 5, RIFT_COLOR, 0.8);
      this.combat.effects.particles.emit({
        x: p.x,
        y: p.y + 1,
        z: p.z,
        color: RIFT_COLOR,
        count: 60,
        speed: 6,
        gravity: 3,
        drag: 1.2,
        life: [0.8, 1.3],
        size: [0.16, 0.3],
      });
      this.audio.defeat();
      this.toast(`Fenda ${r.plan.tier} vencida! +${r.plan.reward.xp} XP, +${r.plan.reward.brilhos} ✦. Próxima: Fenda ${r.plan.tier + 1}.`, 'good', 'todos');
    } else if (why) {
      this.toast(why, 'bad', 'todos');
    }
    this.saveNow();
  }

  /** Steps the quality down when the game keeps running slow (if the player allowed it). */
  private updateAutoQuality(dt: number): void {
    if (!this.settings.graphics.autoQuality || this.mode !== 'playing') return;
    const lower = this.autoQuality.update(dt, this.fps.value, this.settings.graphics.quality);
    if (!lower) return;
    this.applySettings({ ...this.settings, graphics: { ...this.settings.graphics, quality: lower } });
    this.toast(`O jogo estava lento: qualidade ajustada para ${QUALITY_LABEL[lower]}.`, 'info');
  }

  private playMovementSounds(h: Hero, dt: number): void {
    const p = h.body;
    // Monstro com asas nas costas bate as asas ao pular, em vez do pulo simples.
    const back = h.monster?.parts.costas.id;
    if (p.jumped) {
      if (back === 'asas' || back === 'asasVazio') this.audio.flap();
      else this.audio.jump();
    }
    if (p.landed) this.audio.land();
    if (p.inWater && !h.wasInWater) this.audio.splash();
    h.wasInWater = p.inWater;
    if (p.grounded && !p.inWater && p.speed > 0.5) {
      h.stepDistance += p.speed * dt;
      if (h.stepDistance >= STEP_DISTANCE) {
        h.stepDistance = 0;
        this.audio.step();
      }
    }
  }
}

/** Same as the care score, but over any amount of history (the sandbox slider shows it). */
function careRatio(m: MonsterState): number {
  const c = m.care.seconds;
  const bad = c.faminto + c.sedento + c.frio + c.calor;
  const total = c.bemCuidado + bad;
  return total > 0 ? c.bemCuidado / total : 1;
}

const RIFT_COLOR = 0xb36bff;

/** The Fenda: a standing ring of light with a turning core (the glow crosses the bloom threshold). */
function buildRiftModel(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'fenda';
  const bright = new THREE.Color(RIFT_COLOR).multiplyScalar(2.2);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.14, 8, 40), new THREE.MeshBasicMaterial({ color: bright }));
  ring.position.y = 2;
  const core = new THREE.Mesh(
    new THREE.CircleGeometry(1.45, 6),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0x2a0f45), transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
  );
  core.position.y = 2;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.2, 0.3, 8), new THREE.MeshLambertMaterial({ color: 0x4a4057 }));
  base.position.y = 0.1;
  g.add(ring, core, base);
  g.visible = false;
  return g;
}
