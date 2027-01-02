import * as THREE from 'three';
import { AudioEngine } from './audio/audioEngine';
import { FpsMeter, MAX_DT, startLoop } from './core/loop';
import { damp } from './core/math';
import { QUALITY_PRESETS } from './core/quality';
import { MoodTracker } from './systems/music';
import { canStartNgPlus, ngHpMult, ngLevelBonus, type RiftPlan } from './systems/endgame';
import { ConfirmBox } from './ui/confirmBox';
import { PhotoMode } from './ui/photoMode';
import { EmoteBar } from './ui/emoteBar';
import { DIFFICULTY_MODS, type DeviceInfo, type Settings } from './core/settings';
import type { KeyValueStore } from './core/storage';
import { BUFF_LABEL } from './data/items';
import { NPCS, isVillager, type NpcId } from './data/npcs';
import { InputManager } from './input/input';
import { GamepadSource } from './input/gamepad';
import { GameRenderer } from './render/gameRenderer';
import { DecorField, PropField } from './render/scenery';
import { ChunkStreamer } from './render/chunkStreamer';
import { buildForge, BushField, Campfire, VeinField } from './render/villageModels';
import { SculptCreature } from './render/sculpt/sculptCreature';
import { type MonsterState } from './systems/monster';
import { bushReady, effectiveStats, type Session, veinReady } from './systems/session';
import { CoreSelectScreen } from './ui/coreSelect';
import { DialogBox } from './ui/dialogBox';
import { type Screen } from './ui/dom';
import { HatchScreen } from './ui/hatchScreen';
import { Hud } from './ui/hud';
import { InventoryScreen } from './ui/inventoryScreen';
import { PauseMenu } from './ui/pauseMenu';
import { SettingsPanel } from './ui/settingsPanel';
import { ShopScreen } from './ui/shopScreen';
import { TitleScreen } from './ui/titleScreen';
import { Toasts } from './ui/toast';
import { WorldOverlay } from './ui/worldOverlay';
import { CombatScene } from './combatScene';
import { mulberry32, type Rng } from './core/rng';
import { type BossId } from './data/bosses';
import { type BossFight } from './systems/boss';
import { BossFx, buildAltar, buildDuelRing } from './render/bossFx';
import { DUEL_RING, inRing, isDown, type Duel } from './systems/coop';
import { CoopScreen } from './ui/coopScreen';
import { LanScreen } from './ui/lanScreen';
import { LanPeer } from './net/peer';
import { type NetFx } from './net/protocol';
import { CoopHud } from './ui/coopHud';
import { BossBar } from './ui/bossBar';
import { maxEnergyFor } from './systems/combat';
import { estaVoando } from './systems/flight';
import { ActionBar } from './ui/actionBar';
import { TrainingField } from './trainingField';
import { SkillScreen } from './ui/skillScreen';
import { EquipScreen } from './ui/equipScreen';
import { ForgeScreen } from './ui/forgeScreen';
import { type Vein } from './world/veins';
import { type InputDevice } from './input/prompts';
import { ControlsScreen } from './ui/controlsScreen';
import { TipBox } from './ui/tipBox';
import { PadNavigator } from './ui/padNav';
import { parseSeen, TIPS_KEY } from './systems/tips';
import { mergePlan, type MergeOffer, type MergePlan } from './systems/merge';
import { type PartSlot } from './data/body';
import { migrateLegacy, type SlotId } from './systems/save';
import { defaultCheats, type Cheats } from './systems/sandbox';
import { EvolutionScreen } from './ui/evolutionScreen';
import { TreeScreen } from './ui/treeScreen';
import { SlotScreen } from './ui/slotScreen';
import { SandboxPanel } from './ui/sandboxPanel';
import { type Bush } from './world/bushes';
import { PropGrid, type Prop } from './world/props';
import { DEFAULT_WORLD, WorldField } from './world/worldField';
import { Hero } from './hero';
import { VILLAGE_IDS, VILLAGES, type TotemId, type VillageId } from './data/places';
import { emptyProfile, loadProfile, type Profile } from './systems/profile';
import { type RoutineAct } from './data/villageLife';
import { AchievementsScreen } from './ui/achievementsScreen';
import { type VillageUpgrade } from './render/worldModels';
import { skyLook, type WeatherId } from './systems/worldtime';
import { buildBoard, buildVillage as buildVillageModel, Totem, WeatherFx } from './render/worldModels';
import { QuestHud } from './ui/questHud';
import { JournalScreen } from './ui/journalScreen';
import { MapScreen } from './ui/mapScreen';
import { AUTOSAVE_EVERY, TITLE_CLOCK, buildRiftModel, type GameMode, type RemoteLink, type NetClient, type Interactable } from './jogo/comum';
import { MontagemPart } from './jogo/montagem';
import { FluxoPart } from './jogo/fluxo';
import { EvolucaoPart } from './jogo/evolucao';
import { SandboxPart } from './jogo/sandbox';
import { MenusPart } from './jogo/menus';
import { EntradaPart } from './jogo/entrada';
import { AldeiasPart } from './jogo/aldeias';
import { MissoesPart } from './jogo/missoes';
import { MundoPart } from './jogo/mundo';
import { CombatePart } from './jogo/combate';
import { HeroiPart } from './jogo/heroi';
import { CoopPart } from './jogo/coop';
import { RedePart } from './jogo/rede';
import { ChefesPart } from './jogo/chefes';
import { PerfilPart } from './jogo/perfil';
import { Combate2Part, novoEstadoC2 } from './jogo/combate2';
import { Mapa31Part, type EstadoMapa31 } from './jogo/mapa31';
import { ConteudoPart, type EstadoConteudo } from './jogo/conteudo';
import { instalarPartes } from './jogo/partes';
import { ListaDeSistemas } from './jogo/sistema';
import { criarSistemas } from './jogo/sistemas';

import { t as tr } from './i18n';
export interface Game
  extends
    MontagemPart,
    FluxoPart,
    EvolucaoPart,
    SandboxPart,
    MenusPart,
    EntradaPart,
    AldeiasPart,
    MissoesPart,
    MundoPart,
    CombatePart,
    HeroiPart,
    CoopPart,
    RedePart,
    ChefesPart,
    PerfilPart,
    Combate2Part,
    Mapa31Part,
    ConteudoPart {}

/** Wires world, heroes, camera, rendering, input, audio and menus together. */
export class Game {
  mode: GameMode = 'title';
  settings: Settings;
  readonly world = new WorldField(DEFAULT_WORLD);
  /** Phase 11: the three villages (huts are colliders), totems, the board, weather and the escort. */
  readonly villageBuilds = VILLAGE_IDS.map((id) => buildVillageModel(VILLAGES[id], (x, z) => this.world.heightAt(x, z)));
  readonly totems = new Map<TotemId, Totem>();
  readonly boardModel = buildBoard();
  readonly pipo = new THREE.Group();
  readonly pipoModel = new SculptCreature(undefined, { role: 'wild' });
  pipoLast: { x: number; z: number } | null = null;
  readonly npcCreatures = new Map<NpcId, SculptCreature>();
  readonly weatherFx = new WeatherFx();
  /** Phase 12: the boss fight in progress, its ground marks, the top bar and the arena altars. */
  fight: BossFight | null = null;
  readonly bossFx = new BossFx();
  readonly bossBar = new BossBar();
  readonly altars = new Map<BossId, ReturnType<typeof buildAltar>>();
  readonly bossHinted = new Set<BossId>();
  /** A won mutation to offer as soon as the player is back in play (after level-up screens). */
  mutationOffer: { id: BossId; at: number } | null = null;
  /** Phase 13: local co-op screen, guest cards, the duel and its ring. */
  coopScreen!: CoopScreen;
  readonly coopHud = new CoopHud();
  duel: Duel | null = null;
  readonly duelRing = buildDuelRing(DUEL_RING.r);
  splitKey = 'single';
  padKey = '';
  /** Phase 20: the device last used drives every key prompt. */
  inputDevice: InputDevice = 'teclado';
  readonly tipBox = new TipBox((a) => this.promptOf(a));
  tipsSeen = new Set<string>();
  tipCheck = 2;
  playSeconds = 0;
  /** Seconds of quiet (no fight, full bars, no input): the minimal HUD fades. */
  calmFor = 0;
  readonly padNav = new PadNavigator(() => this.back());
  controlsScreen!: ControlsScreen;
  controlsReturn: 'title' | 'pause' | 'settings' = 'pause';
  /** Phase 14, LAN: as host, the open invitation and the remote players; as remote, the link to the host. */
  readonly lanScreen = new LanScreen();
  readonly photoMode: PhotoMode;
  readonly emoteBar = new EmoteBar((id) => this.playEmote(this.p1, id));
  /** Last picture saved (for tests): kind, size and file name. */
  lastPicture: { kind: string; width: number; height: number; name: string } | null = null;
  repeatT = 0;
  /** Phase 15: the Fenda portal and the run in progress. */
  readonly riftModel = buildRiftModel();
  rift: { plan: RiftPlan; wave: number; ids: number[]; left: number } | null = null;
  /** Fases 36 a 38: telas, cenas, modos de fim de jogo e placar (src/jogo/conteudo.ts). Criado no init do sistema "conteudo". */
  conteudo!: EstadoConteudo;
  riftPuff = 0;
  /**
   * Fase 30 (voo): motivos extras que proíbem voar agora, além da luta de chefe clássica (`fight`),
   * da Fenda, do ringue, da queda e da água. A luta de chefe novo (RPG) faz `bloqueiosDeVoo.add('chefe')`
   * ao começar e `bloqueiosDeVoo.delete('chefe')` ao terminar; `lutaDeChefeAtiva()` junta os dois.
   */
  readonly bloqueiosDeVoo = new Set<string>();
  readonly confirmBox = new ConfirmBox(() => this.closeMenu());
  lanInvite: LanPeer | null = null;
  readonly remoteLinks = new Map<Hero, RemoteLink>();
  lanSnapT = 0;
  lanSaveT = 0;
  lanRosterKey = '';
  readonly lanFx: NetFx[] = [];
  net: NetClient | null = null;
  /** Toasts raised while acting for a remote player go to that player's screen. */
  toastFor: Hero | null = null;
  weather: WeatherId = 'limpo';
  /**
   * Fase 31 (MAPA): o espaço interno em que o P1 está (masmorra, casa ou Toca); null no mundo aberto.
   * Quem liga a entrada e a saída dos espaços preenche; o sistema de áudio lê (ambiente de caverna ou de casa,
   * passos em pedra ou madeira, marcador de descoberta).
   */
  espacoAtual: { tipo: 'masmorra' | 'casa' | 'toca'; id: string } | null = null;
  weatherOverride: WeatherId | null = null;
  worldTimer = 0;
  lastFog = -1;
  lastDay = -1;
  nightShown: boolean | null = null;
  weatherShown: WeatherId | null = null;
  escortWarned = false;
  grid!: PropGrid;
  /** Player 1 is heroes[0]; co-op adds more. */
  readonly heroes: Hero[] = [new Hero(0)];
  readonly gfx: GameRenderer;
  /** The map in blocks of 64 m (fase 31): terrain, props, bushes and veins around the player. */
  streamer!: ChunkStreamer;
  decor!: DecorField;
  blobShadow!: THREE.Mesh;
  bushes!: Bush[];
  bushField!: BushField;
  veins!: Vein[];
  veinField!: VeinField;
  readonly forgeModel = buildForge();
  readonly campfire = new Campfire();
  readonly npcModels = new Map<NpcId, THREE.Group>();
  /** Phase 22: where each NPC stands now (villagers walk their routine). */
  readonly npcSpot = new Map<NpcId, { x: number; z: number; facing: number; act: RoutineAct | null; walking: boolean }>();
  readonly npcMarks = new Map<NpcId, HTMLElement>();
  readonly villageBoards = new Map<VillageId, THREE.Group>();
  readonly boardMarks = new Map<VillageId, HTMLElement>();
  /** Village upgrades on screen, keyed "village:build". */
  readonly upgrades = new Map<string, VillageUpgrade>();
  readonly upgradeColliders = new Map<string, Prop[]>();
  /** The achievement profile (phase 22): kept across every save of this device. */
  profile: Profile;
  /** The sandbox counts in a throwaway profile. */
  readonly sandboxProfile = emptyProfile();
  achievementsScreen!: AchievementsScreen;
  /** A village defense in progress. */
  wave: { village: VillageId; quest: string; n: number; ids: number[]; pause: number } | null = null;
  profileDirty = false;
  input!: InputManager;
  readonly pads = new Map<number, GamepadSource>();
  readonly audio = new AudioEngine();
  title!: TitleScreen;
  slotScreen!: SlotScreen;
  coreSelect!: CoreSelectScreen;
  hatchScreen!: HatchScreen;
  pause!: PauseMenu;
  settingsPanel!: SettingsPanel;
  inventoryScreen!: InventoryScreen;
  shopScreen!: ShopScreen;
  readonly dialog = new DialogBox();
  evolutionScreen!: EvolutionScreen;
  treeScreen!: TreeScreen;
  skillScreen!: SkillScreen;
  equipScreen!: EquipScreen;
  forgeScreen!: ForgeScreen;
  questHud!: QuestHud;
  journal!: JournalScreen;
  mapScreen!: MapScreen;
  training: TrainingField | null = null;
  sandboxPanel!: SandboxPanel;
  treeFrom: 'pause' | 'play' = 'play';
  /**
   * Merge in progress. revealed: the cutscene ended and the offers are up; done: a mutation was picked.
   * The offers come from a probe copy that already has the new archetype: the real monster changes only on the pick.
   */
  evo: {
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
  saveTimer = 0;
  hud!: Hud;
  readonly overlay = new WorldOverlay();
  readonly toasts = new Toasts();
  combat!: CombatScene;
  readonly actionBar = new ActionBar((a) => this.onAction(a));
  readonly touchButtons = new Map<string, HTMLButtonElement>();
  hitRng: Rng = mulberry32(7);
  readonly fps = new FpsMeter();
  /** Phase 15: props with level of detail, music mood, automatic quality. */
  propField!: PropField;
  readonly moodTracker = new MoodTracker();
  /** Fase 32: o Combate 2.0 (lutadores, marcas, bandos, chefe novo). Veja src/jogo/combate2.ts. */
  readonly c2 = novoEstadoC2();

  /** Fase 31: espaços internos, eventos e portas (criado pelo sistema mundo31). */
  mapa31: EstadoMapa31 | null = null;
  /** Fase 35: os sistemas ligados ao jogo (src/jogo/sistemas). */
  readonly sistemas = new ListaDeSistemas<Game>(criarSistemas());
  openMenu: Screen | null = null;
  interactTarget: Interactable | null = null;
  newGameSeed = 0;
  /** Slot the next new game is created in. */
  pendingSlot: SlotId = 1;
  settingsReturn: 'title' | 'pause' | 'slots' = 'title';
  hudTimer = 0;
  bushTimer = 0;
  time = 0;
  everLocked = false;
  pausedAt = 0;
  cheats: Cheats = defaultCheats();

  skillsFrom: 'pause' | 'play' = 'play';
  equipFrom: 'pause' | 'play' = 'play';
  actionBarReady = false;

  constructor(
    canvas: HTMLCanvasElement,
    uiRoot: HTMLElement,
    readonly store: KeyValueStore,
    readonly device: DeviceInfo,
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
    this.montarMundo(preset);
    this.montarCombate();
    this.montarEntrada(canvas);
    this.montarTelas(uiRoot);
    this.ligarEventos(uiRoot);

    this.sistemas.emitir('init', this);
    this.applySettings(initialSettings);
    this.showTitleScene();
    this.title.show();
    // Build de teste sem GPU: o teste pode subir o teto do passo para o jogo seguir o relógio (veja tests/browser/mer_comum.py).
    const tetoDeTeste = import.meta.env.MODE === 'teste' ? Number(this.store.get('mer.teste.dtMax')) : 0;
    startLoop((dt, rawDt) => this.frame(dt, rawDt), tetoDeTeste > 0 && tetoDeTeste <= 0.5 ? tetoDeTeste : MAX_DT);
  }

  get p1(): Hero {
    return this.heroes[0];
  }

  get session(): Session | null {
    return this.p1.session;
  }

  get monster(): MonsterState | null {
    return this.p1.monster;
  }

  get sandbox(): boolean {
    return this.p1.slot === 'sandbox';
  }

  // ---------- Local co-op (phase 13) ----------

  /** Everyone in the world, J1 first. */
  get players(): Hero[] {
    return this.heroes.filter((h) => !!h.session);
  }

  get guests(): Hero[] {
    return this.heroes.slice(1).filter((h) => !!h.session);
  }

  /** Players on this screen (remote ones have their own). */
  get screens(): Hero[] {
    return this.players.filter((h) => !h.remote);
  }

  // ---------- Achievement profile (phase 22) ----------

  get prof(): Profile {
    return this.sandbox ? this.sandboxProfile : this.profile;
  }

  // ---------- Frame ----------

  /** Desmonta os sistemas ligados (ordem inversa). O jogo em si vive enquanto a página viver. */
  dispose(): void {
    this.sistemas.emitir('dispose', this);
  }

  frame(dt: number, rawDt: number): void {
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
    // Fase 32: hitstop e câmera lenta desaceleram só o mundo (selvagens, chefes, projéteis); o herói segue no tempo real.
    this.combat.update(simDt * (this.mode === 'playing' ? this.escalaDoMundoC2() : 1), this.coopTargets(), this.mode !== 'playing');
    this.updateMusic(dt);
    this.updateHolds(dt);
    this.emoteBar.update(dt);
    this.tipBox.update(dt);
    this.updateTips(dt);
    this.updateCalm(dt);
    this.sistemas.update(this, dt, { simDt, jogando: this.mode === 'playing' && !!s, congelado: frozen });
    this.updateBossView(dt);
    this.updateRift(dt);
    if (this.training && s) {
      if (this.mode === 'playing') this.training.update(simDt, h);
      this.training.updateLabels(p.x, p.z);
    }

    const chao = this.chaoDoHeroi(h);
    const ground = Math.max(chao.heightAt(p.x, p.z), chao.waterLevel);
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
      // Fase 31: o bioma de verdade (pântano, planalto) ou o espaço em que o jogador está.
      const lugar = this.lugarDoHud(p.x, p.z);
      this.hud.setLocation(lugar.name, lugar.uiColor, this.airAt(s, p.x, p.z));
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
      this.hud.setFolego(h.body.flightAllowed || estaVoando(h.body.flight.estado), h.body.flight.folego, h.body.flightCapacity, !!h.body.flight.naCorrente);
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
              this.toast(tr('jogo.game.frame.mesclagem_pronta_ela_acontece'), 'good', pl);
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
    this.overlay.root.classList.toggle('hidden', this.mode === 'title' || this.mode === 'creating' || panelOpen || this.dentroDeEspaco());
    this.overlay.update(this.gfx.camera, dt, views ? views[0] : undefined);
  }
}

instalarPartes(Game, [
  MontagemPart,
  FluxoPart,
  EvolucaoPart,
  SandboxPart,
  MenusPart,
  EntradaPart,
  AldeiasPart,
  MissoesPart,
  MundoPart,
  CombatePart,
  HeroiPart,
  CoopPart,
  RedePart,
  ChefesPart,
  PerfilPart,
  Combate2Part,
  Mapa31Part,
  ConteudoPart,
]);
