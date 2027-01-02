/**
 * The sculpted monster used in the game (phases 17-18). Same public API as the
 * v2 CreatureModel (root, anchors, setGenome, animate, attack, hurt, celebrate,
 * setGear, gearCount, currentGenome, dispose), plus a face rig, emotes and a
 * layered procedural animator:
 *  - locomotion blend (idle / walk / run / swim / air) with two-bone foot IK,
 *  - look-at for head and eyes (target or idle glances), blinks and saccades,
 *  - springs on tail, ears and wings; lean into turns; squash and stretch,
 *  - attacks in three beats, hit flinch, faint and get-up, celebrate,
 *  - facial expressions (lids, brows, mouth, tongue, teeth) driven by mood.
 *  - clip layer (phase 27-28): idle, walk, run, swim, air, fall, get up, attack, hurt, celebrate, the
 *    five skill clips, the Combat 2.0 clips (combo steps, parry, dodge, stun, pack roles) and the 6 emotes,
 *    with crossfade; its arms replace the procedural ones and its body adds to them. Each base has its own
 *    version of every clip (`clipesDaBase`). GLB meshes play through THREE.AnimationMixer, sculpted ones through
 *    the pure Crossfader (same pose). Order in a frame: procedural → clip → foot IK → springs.
 *  - natural motion (phase 27): breath that speeds up after effort, head that steadies the gaze, a blink when
 *    the gaze jumps far, weight on each step (squash on 'passo'), follow-through of ears and tail on impacts,
 *    and feet that stay planted (stride sized from the real root speed).
 */
import * as THREE from 'three';
import type { Clip, ClipEvent } from '../../core/clips';
import { pePlano } from '../../core/ik';
import type { Genome } from '../../data/body';
import type { SpellDef } from '../../data/spells';
import { clipeDeLocomocao } from '../../data/clipes';
import { clipesDaBase } from '../../data/clipesBase';
import { ATORDOADO_S, clipeDoCombo } from '../../data/clipesCombate';
import { clipeDoEmote } from '../../data/clipesEmotes';
import type { BaseId } from '../../data/body';
import { visualDeHabilidade } from '../../data/vfx';
import { gearPieces, gemMat, glowGeo, type AnchorId, type CreaturePose, type GearVisual } from '../creatureModel';
import { type V3 } from './field';
import { recipe, type BoneSpec, type SculptSpec } from './recipes';
import { outlineMaterial, sculptRamp, skinMaterial } from './sculptModel';
import { acquireNow, acquireSpecNow, detailFor, isCached, prepare, release, type SculptDetail } from './sculptService';
import { villagerLook, type VillagerId } from './npcRecipes';
import { patternTexture } from './textures';
import { FACES, FaceRig, type Expression, type Face } from './faceRig';
import { frontSkin } from './recipes';
import { faceGenomeOf, faceSignature } from './faceGenome';
import { ClipRig } from './clipRig';
import type { DetalhesVisuais } from '../../systems/aparencia';
import { padraoParaPele, pecaDoAcessorio, posicaoDoEncaixe } from './acessorios';

import { L, ativarTextos } from '../../i18n';
export { EXPRESSIONS, type Expression } from './faceRig';

export type EmoteId = 'acenar' | 'dancar' | 'pular' | 'dormir' | 'rugir' | 'girar';
export const EMOTES: Record<EmoteId, { name: string; icon: string; secs: number; face: Expression }> = {
  acenar: { name: L('sistemas.sculptCreature.emotes.acenar.name'), icon: '👋', secs: 2.2, face: 'feliz' },
  dancar: { name: L('sistemas.sculptCreature.emotes.dancar.name'), icon: '💃', secs: 3.2, face: 'feliz' },
  pular: { name: L('sistemas.sculptCreature.emotes.pular.name'), icon: '🎉', secs: 1.8, face: 'surpreso' },
  dormir: { name: L('sistemas.sculptCreature.emotes.dormir.name'), icon: '💤', secs: 5, face: 'sono' },
  rugir: { name: L('sistemas.sculptCreature.emotes.rugir.name'), icon: '🦁', secs: 1.6, face: 'bravo' },
  girar: { name: L('sistemas.sculptCreature.emotes.girar.name'), icon: '🌀', secs: 1.2, face: 'feliz' },
};

const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

interface LegRig {
  u: THREE.Bone;
  l: THREE.Bone;
  f: THREE.Bone;
  side: number;
  off: number;
  a: number;
  b: number;
  restU: number;
  restL: number;
  sign: number;
  ankle: THREE.Vector3;
  len: number;
}
interface ArmRig {
  u: THREE.Bone;
  l: THREE.Bone | null;
  h: THREE.Bone | null;
  side: number;
}
interface Spring {
  bone: THREE.Bone;
  axis: 'x' | 'y' | 'z';
  a: number;
  v: number;
  k: number;
  c: number;
  gain: number;
  side: number;
  chain: number;
}
const OUTLINE_GEAR = new THREE.MeshBasicMaterial({ color: 0x14111c, side: THREE.BackSide });

export class SculptCreature {
  readonly root = new THREE.Group();
  /** Animated inside the root, which the game positions, turns and scales. */
  private readonly body = new THREE.Group();
  readonly anchors: Record<AnchorId, THREE.Group>;
  private readonly outline: boolean;
  private readonly role: 'player' | 'wild' | 'boss';
  private readonly forced: SculptDetail | null;
  /** Elites and bosses glow at the edges in their own colour. */
  private readonly aura: number | null;
  private readonly rimBase: number;
  private genome: Genome | null = null;
  private key = '';
  private spec: SculptSpec | null = null;
  /** Fase 36: padrão e acessórios escolhidos no editor de aparência (só o monstro do jogador). */
  private aparencia: DetalhesVisuais | null = null;
  private aparenciaKey = '';
  private acessorios: THREE.Object3D[] = [];
  /** Fase 37: abertura da boca pela fala (0 a 1), somada à expressão. Quem fala atualiza a cada sílaba. */
  fala = 0;
  /** A abertura de boca do último quadro (com a fala), para a depuração. */
  private ultimaAbertura = 0;
  private detail: SculptDetail = 'alto';
  private shownDetail: SculptDetail = 'alto';
  private geo: THREE.BufferGeometry | null = null;
  private tris = 0;
  private mesh: THREE.SkinnedMesh | null = null;
  private outlineMesh: THREE.SkinnedMesh | null = null;
  private skin: THREE.MeshToonMaterial | null = null;
  private outlineMat: THREE.MeshBasicMaterial | null = null;
  private faceRig: FaceRig | null = null;
  /** Fase 32: rosto próprio (chefes novos), refeito a cada reconstrução no lugar do rosto genérico. */
  private rostoProprio: ((r: number) => THREE.Object3D) | null = null;
  private rostoObj: THREE.Object3D | null = null;
  private bones: THREE.Bone[] = [];
  private byRole = new Map<string, THREE.Bone[]>();
  private legs: LegRig[] = [];
  private arms: ArmRig[] = [];
  private springs: Spring[] = [];
  private restPos = new Map<THREE.Bone, THREE.Vector3>();
  private gearSpec: GearVisual[] = [];
  private gearKey = '';
  private gearMeshes: THREE.Object3D[] = [];
  private gearMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: sculptRamp() });
  // Animation state.
  private time = Math.random() * 20;
  private phase = 0;
  private walkW = 0;
  private runW = 0;
  private airW = 0;
  private swimW = 0;
  private squash = 0;
  private atkT = 9;
  private hitT = 9;
  private pulse = 0;
  private fall = 0;
  private fallV = 0;
  private yawPrev: number | null = null;
  private turnRate = 0;
  private yPrev: number | null = null;
  private vy = 0;
  private lookYaw = 0;
  private lookPitch = 0;
  private glanceYaw = 0;
  private glancePitch = 0;
  private glanceT = 0;
  private saccX = 0;
  private saccY = 0;
  private saccT = 0;
  private blinkT = 2;
  private blink = 0;
  private faceState: Face = { ...FACES.neutro };
  private mood: Expression = 'neutro';
  private emoteId: EmoteId | null = null;
  private emoteT = 0;
  private readonly tmpV = new THREE.Vector3();
  private readonly tmpV2 = new THREE.Vector3();
  private readonly tmpQ = new THREE.Quaternion();
  private readonly clips = new ClipRig();
  private wasFainted = false;
  private base: BaseId = 'bipede';
  /** Até quando (this.time) o monstro está atordoado (postura quebrada). */
  private atordoadoAte = -1;
  /** Fôlego gasto (0 a 1): sobe correndo e lutando, e a respiração acelera; volta devagar. */
  private folego = 0;
  private respT = 0;
  /** Velocidade para a frente da raiz (unidades da malha por segundo), medida pelo movimento real. */
  private velFrente = 0;
  private posPrev: THREE.Vector3 | null = null;
  /** Maior passada que as pernas alcançam sem esticar demais (unidades da malha). */
  private maxCurso = 1;
  private cadencia = 0;
  /** Velocidade pedida, suavizada: parar de repente não dá tranco na inclinação, na passada nem nos braços. */
  private moveS = 0;
  /** Clipe preso pela galeria (nome e tempo), para quadros parados. */
  private fixo: { nome: string; t: number } | null = null;
  private readonly ouvintes = new Set<(clipe: string, e: ClipEvent) => void>();
  /** Quadro de um clipe (ex.: 'impacto' de uma habilidade). Quem usa decide o efeito; o tempo vem do clipe. */
  onClipEvent: ((clipe: string, e: ClipEvent) => void) | null = null;

  /** Só a malha esculpida, mesmo com os modelos GLB ligados (a galeria compara os dois lado a lado). */
  private readonly plain: boolean;
  constructor(
    genome?: Genome,
    opts: { outline?: boolean; role?: 'player' | 'wild' | 'boss'; detail?: SculptDetail; aura?: number; malha?: 'auto' | 'esculpido' } = {},
  ) {
    this.plain = opts.malha === 'esculpido';
    this.aura = opts.aura ?? null;
    this.rimBase = opts.aura ? 0.75 : this.roleRim(opts.role ?? 'player');
    this.forced = opts.detail ?? null;
    this.outline = !!opts.outline;
    this.role = opts.role ?? 'player';
    this.root.add(this.body);
    this.anchors = {
      cabeca: new THREE.Group(),
      maoD: new THREE.Group(),
      maoE: new THREE.Group(),
      tronco: new THREE.Group(),
      pernas: new THREE.Group(),
      pes: new THREE.Group(),
    };
    if (genome) this.setGenome(genome);
  }

  private roleRim(role: 'player' | 'wild' | 'boss'): number {
    return role === 'player' ? 0.3 : 0.2;
  }

  get currentGenome(): Genome | null {
    return this.genome;
  }

  get gearCount(): number {
    return this.gearMeshes.length;
  }

  get expression(): Expression {
    return this.mood;
  }

  get emote(): EmoteId | null {
    return this.emoteId;
  }

  /** Centro do rosto no mundo (para a câmera de close da galeria). Devolve o raio da cabeça (em escala do mundo). */
  faceFocus(out: THREE.Vector3): number {
    const spec = this.spec;
    if (!spec) return 0.3;
    const head = this.bones[spec.face.head];
    head.updateWorldMatrix(true, false);
    out.set(0, 0, spec.face.r * 0.5).applyMatrix4(head.matrixWorld);
    return spec.face.r * this.root.scale.y;
  }

  /** For the debug state and the smokes. */
  debugInfo(): {
    detail: SculptDetail;
    shown: SculptDetail;
    tris: number;
    bones: number;
    expression: Expression;
    emote: EmoteId | null;
    lid: number;
    open: number;
    fall: number;
    look: number;
    eyes: number;
    face: string;
    /** De onde veio a malha: 'glb' (modelo do Blender, fase 26) ou 'esculpido' (campo de distância). */
    source: 'glb' | 'esculpido';
    /** Clipe tocando e o motor (mixer no GLB, puro no esculpido). */
    clipe: string | null;
    motor: 'puro' | 'mixer';
    base: BaseId;
  } {
    return {
      detail: this.detail,
      shown: this.shownDetail,
      tris: this.tris,
      bones: this.bones.length,
      expression: this.mood,
      emote: this.emoteId,
      lid: Math.max(this.faceState.lid, this.blink),
      open: this.ultimaAbertura,
      fall: this.fall,
      look: this.lookYaw,
      eyes: this.faceRig?.eyeCount ?? 0,
      face: this.faceRig ? faceSignature(this.faceRig.gene) : '',
      source: this.source,
      clipe: this.clips.atual,
      motor: this.clips.tipoMotor,
      base: this.base,
    };
  }

  /** 'glb' quando a malha veio do modelo do Blender (fase 26), senão 'esculpido'. */
  get source(): 'glb' | 'esculpido' {
    return this.geo?.userData.glb ? 'glb' : 'esculpido';
  }

  setGenome(g: Genome): void {
    const key = JSON.stringify(g);
    if (key === this.key) return;
    this.key = key;
    this.genome = g;
    this.build(g);
    this.buildGear();
  }

  /** Picks the mesh detail again (after the graphics preset changed). */
  refreshDetail(): void {
    if (!this.genome) return;
    const want = this.forced ?? detailFor(this.role);
    if (want === this.detail) return;
    this.detail = want;
    this.loadDetail(this.genome);
  }

  attack(): void {
    this.atkT = 0;
    this.emoteId = null;
    this.clips.tocar('ataque', true);
  }

  hurt(): void {
    this.hitT = 0;
    this.emoteId = null;
    this.clips.tocar('tranco', true);
  }

  celebrate(): void {
    this.pulse = 1;
    this.clips.tocar('comemorar', true);
  }

  /** Habilidade usada: toca o clipe do ramo dela (golpe, investida, área, projétil ou buff). */
  cast(spell: SpellDef): void {
    this.emoteId = null;
    this.clips.tocar(visualDeHabilidade(spell).clipe, true);
  }

  /** Plays an emote (as a clip); any movement cancels it. */
  playEmote(id: EmoteId): void {
    this.emoteId = id;
    this.emoteT = 0;
    this.clips.tocar(clipeDoEmote(id), true);
  }

  // ---------- Combate 2.0 (fase 32) e papéis do bando ----------

  /**
   * Passo de uma corrente de golpes ('L', 'LL', 'LLL', 'P', 'LP', 'LLP', 'PP'). O evento 'impacto' do clipe cai no
   * mesmo instante do 'golpeAtivo' da regra (os tempos vêm de COMBOS).
   */
  golpeCombo(corrente: string): boolean {
    return this.tocarClipe(clipeDoCombo(corrente));
  }

  /** Apertou aparar: a guarda sobe e fica durante a janela. */
  aparar(): boolean {
    return this.tocarClipe('aparar');
  }

  /** Aparo perfeito: desvia o golpe abrindo os braços (faísca no evento 'aparo'). */
  aparoPerfeito(): boolean {
    return this.tocarClipe('aparoPerfeito');
  }

  /** O golpe bateu na guarda (aparo cedo): segura e é empurrado. */
  bloquear(): boolean {
    return this.tocarClipe('guarda');
  }

  /** Esquiva (salto de lado) ou esquiva perfeita (abaixa e gira meia volta). */
  esquivar(perfeita = false): boolean {
    return this.tocarClipe(perfeita ? 'esquivaPerfeita' : 'esquiva');
  }

  /** Postura quebrada: atordoado por `ms` (a cabeça roda e os olhos giram), depois volta sozinho. */
  atordoar(ms = ATORDOADO_S * 1000): void {
    this.emoteId = null;
    this.atordoadoAte = this.time + ms / 1000;
    this.clips.tocar('atordoado');
  }

  get atordoado(): boolean {
    return this.time < this.atordoadoAte;
  }

  /** Ação de papel do bando (evento 'papel' do Combate 2.0). */
  acaoDePapel(acao: 'disparo' | 'cura' | 'curaInterrompida' | 'proteger' | 'ordem' | 'fuga' | 'moralQuebrada'): boolean {
    if (acao === 'curaInterrompida') {
      this.hurt();
      return true;
    }
    return this.tocarClipe(acao === 'fuga' || acao === 'moralQuebrada' ? 'susto' : acao);
  }

  /** Toca um clipe da biblioteca pelo nome (cancela o emote). Devolve false se o nome não existe. */
  tocarClipe(nome: string, reiniciar = true): boolean {
    if (!this.clips.biblioteca[nome]) return false;
    this.emoteId = null;
    return this.clips.tocar(nome, reiniciar);
  }

  /** Nome do clipe que está tocando. */
  get clipeAtual(): string | null {
    return this.clips.atual;
  }

  /** A biblioteca de clipes desta criatura (a da sua base). */
  get clipes(): Readonly<Record<string, Clip>> {
    return this.clips.biblioteca;
  }

  /**
   * Passa a receber os eventos dos clipes (passo, preparo, impacto, aparo, esquiva, disparo, cura, ordem...), no
   * quadro em que acontecem. Vários ouvintes podem escutar (som e efeitos). Devolve a função que cancela.
   */
  ouvirClipes(fn: (clipe: string, e: ClipEvent) => void): () => void {
    this.ouvintes.add(fn);
    return () => {
      this.ouvintes.delete(fn);
    };
  }

  /** Galeria: prende um clipe num tempo (quadro parado, t ≥ 0) ou em repetição (t < 0); null solta. */
  fixarClipe(nome: string | null, t = -1): void {
    const antes = this.fixo;
    this.fixo = nome && this.clips.biblioteca[nome] ? { nome, t } : null;
    if (!this.fixo && antes) this.clips.tocar('parado', true);
  }

  set wireframe(on: boolean) {
    if (this.skin) this.skin.wireframe = on;
  }

  dispose(): void {
    this.clear();
    this.limparEquipamento();
    this.limparAcessorios();
    this.gearMat.dispose();
    this.clips.dispose();
  }

  // ---------- build ----------

  private clear(): void {
    if (this.geo) release(this.geo);
    this.geo = null;
    this.skin?.dispose();
    this.outlineMat?.dispose();
    this.faceRig?.dispose();
    this.faceRig = null;
    this.soltarRostoProprio();
    // A textura dos ossos (criada pelo renderer para o esqueleto) só sai da placa com o dispose do esqueleto.
    this.mesh?.skeleton?.dispose();
    if (this.mesh) this.body.remove(this.mesh);
    if (this.outlineMesh) this.body.remove(this.outlineMesh);
    this.mesh = null;
    this.outlineMesh = null;
    for (const a of Object.values(this.anchors)) a.removeFromParent();
    this.bones = [];
    this.byRole.clear();
    this.legs = [];
    this.arms = [];
    this.springs = [];
    this.restPos.clear();
    this.clips.ligar({});
  }

  /** A villager (guide, merchant, smith, chiefs, Pipo) instead of a monster. */
  setVillager(id: VillagerId): void {
    const key = `npc:${id}`;
    if (key === this.key) return;
    this.key = key;
    this.genome = null;
    const look = villagerLook(id);
    this.buildFrom(look.spec, look.palette, 3, null, key);
  }

  private build(g: Genome): void {
    this.buildFrom(recipe(g), g.palette, g.stage, g, this.key);
  }

  private buildFrom(spec: SculptSpec, pal: Genome['palette'], stage: number, g: Genome | null, key: string): void {
    this.clear();
    this.spec = spec;
    this.base = g?.base ?? 'bipede';
    this.detail = this.forced ?? detailFor(this.role);
    // Skin material (pattern tint leans to the accent, rim and glow from the core).
    const body = new THREE.Color(pal.body);
    const accent = new THREE.Color(pal.accent);
    const ratio = (a: number, b: number) => clamp(a / Math.max(0.05, b), 0.3, 1.2);
    const tint = new THREE.Color(ratio(accent.r, body.r), ratio(accent.g, body.g), ratio(accent.b, body.b))
      .lerp(new THREE.Color(1, 1, 1), 0.35)
      .multiplyScalar(0.8);
    // Padrão do editor de aparência: troca a textura e pinta as marcas com a cor escolhida, na intensidade escolhida.
    const ap = g ? this.aparencia?.padrao : null;
    const pele = ap ? padraoParaPele(ap.id) : null;
    const patId = pele ? pele.pattern : spec.pattern;
    let patTint = spec.pattern === 'nenhum' ? new THREE.Color(0.94, 0.94, 0.99) : tint;
    if (ap) {
      const pc = new THREE.Color(ap.cor);
      const k = ap.id === 'degrade' ? ap.intensidade * 0.5 : ap.intensidade;
      patTint = new THREE.Color(ratio(pc.r, body.r), ratio(pc.g, body.g), ratio(pc.b, body.b)).lerp(new THREE.Color(1, 1, 1), 1 - k);
    }
    this.skin = skinMaterial({
      pattern: patternTexture(patId),
      patternScale: pele ? pele.scale : spec.pattern === 'escamas' ? 1.0 : spec.pattern === 'pintas' ? 1.1 : 1.3,
      patternTint: patTint,
      // As escamas levam o relevo pintado na textura (canal B); o relevo pela normal serrilhava no sombreado.
      bump: 0,
      mode: pele ? pele.mode : spec.pattern === 'listras' ? 1 : 0,
      rim: this.aura !== null ? new THREE.Color(this.aura) : new THREE.Color(pal.core).lerp(new THREE.Color(0xffffff), 0.55),
      rimStrength: this.rimBase,
      glow: new THREE.Color(pal.core),
    });
    // Skeleton (bind pose has no rotations: local offsets are position deltas).
    this.bones = spec.bones.map(() => new THREE.Bone());
    spec.bones.forEach((b, i) => {
      const parent = b.parent >= 0 ? spec.bones[b.parent].pos : ([0, 0, 0] as V3);
      const bone = this.bones[i];
      bone.position.set(b.pos[0] - parent[0], b.pos[1] - parent[1], b.pos[2] - parent[2]);
      this.restPos.set(bone, bone.position.clone());
      if (b.parent >= 0) this.bones[b.parent].add(bone);
      const list = this.byRole.get(b.role) ?? [];
      list.push(bone);
      this.byRole.set(b.role, list);
    });
    // Geometry: cached detail now; otherwise a light one now and the real one when ready.
    const ready = !g || isCached(g, this.detail, this.plain) || this.detail === 'longe';
    const first = ready ? this.detail : 'longe';
    const got = g ? acquireNow(g, first, this.plain) : acquireSpecNow(key, spec, first);
    this.geo = got.geo;
    this.tris = got.tris;
    this.shownDetail = first;
    this.mesh = new THREE.SkinnedMesh(this.geo, this.skin);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.add(this.bones[0]);
    this.body.add(this.mesh);
    this.mesh.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(this.bones));
    if (this.outline) {
      this.outlineMat = outlineMaterial(0.013);
      this.outlineMesh = new THREE.SkinnedMesh(this.geo, this.outlineMat);
      this.outlineMesh.frustumCulled = false;
      this.outlineMesh.bind(this.mesh.skeleton, this.mesh.bindMatrix);
      this.body.add(this.outlineMesh);
    }
    if (!ready && g) this.loadDetail(g);
    if (this.rostoProprio) this.montarRostoProprio(spec);
    else this.buildFace(pal, stage, spec, g);
    this.buildRigs(spec);
    this.placeAnchors(spec);
    this.buildAcessorios();
  }

  /** Fase 36: padrão e acessórios do editor de aparência (null = os de nascença). Refaz a pele só se o padrão mudou. */
  setAparencia(det: DetalhesVisuais | null): void {
    const vazio = !det || (!det.padrao && !det.acessorios.length);
    const key = vazio ? '' : JSON.stringify({ p: det!.padrao, a: det!.acessorios });
    if (key === this.aparenciaKey) return;
    const padraoMudou = JSON.stringify(this.aparencia?.padrao ?? null) !== JSON.stringify(det?.padrao ?? null);
    this.aparenciaKey = key;
    this.aparencia = vazio ? null : det;
    if (padraoMudou && this.genome) {
      this.build(this.genome);
      this.buildGear();
    } else this.buildAcessorios();
  }

  /** Acessórios montados agora (para testes e depuração). */
  get acessoriosMontados(): string[] {
    return this.acessorios.map((o) => o.name);
  }

  /** Tira os acessórios e devolve as geometrias (cada peça cria as suas; os materiais são compartilhados). */
  private limparAcessorios(): void {
    for (const o of this.acessorios) {
      o.removeFromParent();
      o.traverse((c) => (c as THREE.Mesh).isMesh && (c as THREE.Mesh).geometry.dispose());
    }
    this.acessorios = [];
  }

  private buildAcessorios(): void {
    this.limparAcessorios();
    const spec = this.spec;
    if (!spec || !this.genome || !this.aparencia) return;
    const head = this.bones[spec.face.head];
    const chest = this.boneOf('chest') ?? this.boneOf('hips') ?? this.bones[0];
    const tails = this.byRole.get('tail') ?? [];
    const tail = tails[tails.length - 1] ?? this.boneOf('hips') ?? this.bones[0];
    const headR = spec.face.r;
    const torsoR = spec.dims.torsoR;
    for (const a of this.aparencia.acessorios) {
      const naCabeca = a.encaixe === 'cabeca' || a.encaixe === 'rosto';
      const peca = pecaDoAcessorio(a.id, a.cor, naCabeca ? headR : a.encaixe === 'cauda' ? torsoR * 0.6 : torsoR);
      peca.position.set(...posicaoDoEncaixe(a.encaixe, headR, torsoR));
      (naCabeca ? head : a.encaixe === 'cauda' ? tail : chest)?.add(peca);
      this.acessorios.push(peca);
    }
  }

  private loadDetail(g: Genome): void {
    const want = this.detail;
    const key = this.key;
    prepare(
      g,
      want,
      () => {
        if (this.key !== key || this.detail !== want || !this.mesh) return;
        const got = acquireNow(g, want, this.plain);
        const eraGlb = !!this.geo?.userData.glb;
        if (this.geo) release(this.geo);
        this.geo = got.geo;
        this.tris = got.tris;
        this.shownDetail = want;
        this.mesh.geometry = got.geo;
        this.mesh.updateMorphTargets();
        this.escolherMotor();
        if (this.outlineMesh) this.outlineMesh.geometry = got.geo;
        // O rosto do GLB encaixa os olhos na pele lisa e o do esculpido na órbita: trocou a fonte, refaz o rosto.
        if (eraGlb !== !!got.geo.userData.glb && this.spec) {
          this.faceRig?.dispose();
          this.faceRig = null;
          this.buildFace(g.palette, g.stage, this.spec, g);
        }
      },
      this.plain,
    );
  }

  private boneOf(role: string, side = 0): THREE.Bone | undefined {
    const spec = this.spec!;
    const i = spec.bones.findIndex((b) => b.role === role && (side === 0 || b.side === side));
    return i >= 0 ? this.bones[i] : undefined;
  }

  private posOf(bone: THREE.Bone): V3 {
    return this.spec!.bones[this.bones.indexOf(bone)].pos;
  }

  private buildRigs(spec: SculptSpec): void {
    // Legs, in recipe order; gait offsets: bipeds alternate, quadrupeds trot (diagonals together).
    const legBones = spec.bones.map((b, i) => [b, i] as [BoneSpec, number]).filter(([b]) => b.role === 'legU');
    const quad = legBones.length === 4;
    legBones.forEach(([b, i], n) => {
      const u = this.bones[i];
      const l = u.children.find((c) => (c as THREE.Bone).isBone) as THREE.Bone;
      const f = l.children.find((c) => (c as THREE.Bone).isBone) as THREE.Bone;
      const lp = l.position;
      const fp = f.position;
      const restU = Math.atan2(lp.y, lp.z);
      const restL = Math.atan2(fp.y, fp.z);
      const toAnkle = Math.atan2(lp.y + fp.y, lp.z + fp.z);
      const off = quad ? [0, Math.PI, Math.PI, 0][n] : b.side > 0 ? 0 : Math.PI;
      const ap = this.posOf(f);
      this.legs.push({
        u,
        l,
        f,
        side: b.side,
        off,
        a: Math.hypot(lp.y, lp.z),
        b: Math.hypot(fp.y, fp.z),
        restU,
        restL,
        sign: Math.sign(wrap(restU - toAnkle)) || 1,
        ankle: new THREE.Vector3(ap[0], ap[1], ap[2]),
        len: Math.hypot(lp.y, lp.z) + Math.hypot(fp.y, fp.z),
      });
    });
    for (const u of this.byRole.get('armU') ?? []) {
      const side = spec.bones[this.bones.indexOf(u)].side;
      const l = (u.children.find((c) => (c as THREE.Bone).isBone) as THREE.Bone | undefined) ?? null;
      const h = (l?.children.find((c) => (c as THREE.Bone).isBone) as THREE.Bone | undefined) ?? null;
      this.arms.push({ u, l, h, side });
    }
    // Clip joints: the left arm is side > 0 (E), the right arm side < 0 (D), as in the procedural arms.
    const bracoE = this.arms.find((a) => a.side > 0);
    const bracoD = this.arms.find((a) => a.side < 0);
    const cauda = spec.bones
      .map((b, i) => [b, this.bones[i]] as const)
      .filter(([b]) => b.role === 'tail')
      .sort((a, b) => (a[0].chain ?? 1) - (b[0].chain ?? 1))
      .map(([, o]) => o);
    const head = this.bones[spec.face.head];
    this.clips.ligar({
      raiz: this.mesh,
      quadrilPos: this.byRole.get('hips')?.[0],
      giro: this.body,
      quadril: this.byRole.get('hips')?.[0],
      peito: this.byRole.get('chest')?.[0],
      pescoco: this.byRole.get('neck')?.[0],
      cabeca: head,
      mandibula: this.byRole.get('jaw')?.[0],
      bracoE: bracoE?.u,
      cotoveloE: bracoE?.l,
      maoE: bracoE?.h,
      bracoD: bracoD?.u,
      cotoveloD: bracoD?.l,
      maoD: bracoD?.h,
      cauda,
    });
    // Os canais de posição foram escritos para um monstro de ~1,1 m até o alto da cabeça.
    this.clips.escalaPos = clamp((spec.bones[spec.face.head].pos[1] + spec.dims.headR) / 1.1, 0.45, 1.8);
    this.maxCurso = this.legs.length ? Math.min(...this.legs.map((l) => l.len)) * 0.9 : 1;
    this.escolherMotor();
    // Springs: tail chain sways and lags, ears and wings bounce.
    spec.bones.forEach((b, i) => {
      const bone = this.bones[i];
      if (b.role === 'tail') {
        this.springs.push({ bone, axis: 'y', a: 0, v: 0, k: 70, c: 9, gain: 1, side: 0, chain: b.chain ?? 1 });
        this.springs.push({ bone, axis: 'x', a: 0, v: 0, k: 60, c: 8, gain: 1, side: 0, chain: b.chain ?? 1 });
      }
      if (b.role === 'ear') this.springs.push({ bone, axis: 'z', a: 0, v: 0, k: 110, c: 7, gain: 1, side: b.side, chain: 1 });
      if (b.role === 'wing') this.springs.push({ bone, axis: 'z', a: 0, v: 0, k: 50, c: 6, gain: 1, side: b.side, chain: 1 });
    });
  }

  /** Biblioteca da base e motor da malha (mixer no GLB, puro no esculpido). */
  private escolherMotor(): void {
    this.clips.usar(clipesDaBase(this.base), this.geo?.userData.glb ? 'mixer' : 'puro');
  }

  private placeAnchors(spec: SculptSpec): void {
    const head = this.bones[spec.face.head];
    head.add(this.anchors.cabeca);
    this.anchors.cabeca.position.set(0, spec.dims.headR * 0.95, 0);
    // Hands: real hands, else arm nubs, else the front feet (quadrupeds).
    const handFor = (side: number) => this.boneOf('hand', side) ?? this.boneOf('armU', side) ?? this.legs.find((l) => l.side === side)?.f ?? this.bones[0];
    handFor(1).add(this.anchors.maoD);
    handFor(-1).add(this.anchors.maoE);
    this.anchors.maoD.position.set(0, -spec.dims.armR * 1.2, spec.dims.armR * 0.6);
    this.anchors.maoE.position.copy(this.anchors.maoD.position);
    const hips = this.boneOf('hips') ?? this.bones[0];
    const chest = this.boneOf('chest') ?? hips;
    const hp = this.posOf(hips);
    const cp = this.posOf(chest);
    chest.add(this.anchors.tronco);
    const cx = (hp[0] + cp[0]) / 2 - cp[0];
    const cy = (hp[1] + cp[1]) / 2 - cp[1] + (spec.dims.upright ? spec.dims.torsoR * 0.35 : spec.dims.torsoR * 0.3);
    const cz = (hp[2] + cp[2]) / 2 - cp[2] + (spec.dims.upright ? spec.dims.torsoR * 0.9 : 0);
    this.anchors.tronco.position.set(cx, cy, cz);
    hips.add(this.anchors.pernas);
    this.anchors.pernas.position.set(0, 0, 0);
    this.bones[0].add(this.anchors.pes);
    this.anchors.pes.position.set(0, 0.04, 0);
  }

  // ---------- face ----------

  private buildFace(pal: Genome['palette'], stage: number, spec: SculptSpec, g: Genome | null): void {
    const f = spec.face;
    const gene = f.gene ?? (g ? faceGenomeOf(g) : null);
    if (!gene) return;
    const c = f.c;
    // Sonda da pele: só as primitivas perto da cabeça entram na busca (o resto não muda a frente do rosto).
    const near = spec.prims.filter((p) => {
      const b = p.b ?? p.a;
      const d = Math.hypot((p.a[0] + b[0]) / 2 - c[0], (p.a[1] + b[1]) / 2 - c[1], (p.a[2] + b[2]) / 2 - c[2]);
      return d < f.r * 2.6 + Math.max(p.r, p.r2 ?? 0) * (p.scale ? Math.max(...p.scale) : 1);
    });
    // Malha do GLB: não tem órbita escavada, então o olho sai até a pele lisa (fica encaixado, não afundado).
    const glb = !!this.geo?.userData.glb;
    const solid = glb ? near.filter((p) => !p.carve) : near;
    const eyes = glb
      ? spec.eyes.map((e) => {
          const skin = c[2] + frontSkin(solid, e.pos[0], e.pos[1], c[2], f.r);
          const z = Math.max(e.pos[2], skin - e.r * 0.42);
          return { ...e, pos: [e.pos[0], e.pos[1], z] as V3 };
        })
      : spec.eyes;
    this.faceRig = new FaceRig({
      head: this.bones[f.head],
      center: c,
      r: f.r,
      eyes,
      gene,
      anchors: f.anchors ?? { mouthY: f.mouthY, noseTip: [0, f.mouthY + 0.3], muzzle: [0.3, f.mouthY + 0.12] },
      palette: pal,
      stage,
      mouthY: f.mouthY,
      mouthZ: f.mouthZ,
      beak: f.beak,
      probe: (x, y) => frontSkin(solid, c[0] + x, c[1] + y, c[2], f.r),
      lowDetail: this.detail === 'baixo' || this.detail === 'longe',
    });
  }

  /** O rosto montado (testes e galeria). */
  get face(): FaceRig | null {
    return this.faceRig;
  }

  /**
   * Fase 32: troca o rosto genérico por um rosto próprio (`criar` recebe o raio da cabeça e devolve o grupo no
   * espaço da cabeça, frente em +z). Vale também depois de trocar o detalhe ou o genoma.
   */
  usarRostoProprio(criar: ((r: number) => THREE.Object3D) | null): void {
    this.rostoProprio = criar;
    if (this.spec && this.bones.length) {
      this.faceRig?.dispose();
      this.faceRig = null;
      this.montarRostoProprio(this.spec);
    }
  }

  /** O rosto próprio montado agora (testes e depuração). */
  get rostoMontado(): THREE.Object3D | null {
    return this.rostoObj;
  }

  private montarRostoProprio(spec: SculptSpec): void {
    this.soltarRostoProprio();
    if (!this.rostoProprio) return;
    this.rostoObj = this.rostoProprio(spec.face.r);
    this.bones[spec.face.head].add(this.rostoObj);
  }

  private soltarRostoProprio(): void {
    const o = this.rostoObj;
    if (!o) return;
    o.removeFromParent();
    o.traverse((x) => {
      const m = x as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry.dispose();
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) mat.dispose();
    });
    this.rostoObj = null;
  }

  // ---------- equipment ----------

  setGear(list: GearVisual[]): void {
    const key = JSON.stringify(list);
    if (key === this.gearKey) return;
    this.gearKey = key;
    this.gearSpec = list;
    this.buildGear();
  }

  /** Tira as peças do equipamento e devolve as geometrias (os materiais são do modelo ou compartilhados). */
  private limparEquipamento(): void {
    for (const m of this.gearMeshes) {
      m.removeFromParent();
      m.traverse((c) => {
        const mm = c as THREE.Mesh;
        if (mm.isMesh && mm.material !== OUTLINE_GEAR) mm.geometry.dispose();
      });
    }
    this.gearMeshes = [];
  }

  private buildGear(): void {
    this.limparEquipamento();
    const spec = this.spec;
    if (!spec) return;
    const legs = this.legs.map((l) => ({ knee: l.l as THREE.Object3D, foot: l.f as THREE.Object3D, lower: l.b }));
    for (const v of this.gearSpec) {
      for (const [parent, geo, gemAt] of gearPieces(v, { dims: spec.dims, anchors: this.anchors, legs })) {
        const m = new THREE.Mesh(geo, this.gearMat);
        m.castShadow = true;
        parent.add(m);
        if (this.outline) {
          const o = new THREE.Mesh(geo, OUTLINE_GEAR);
          o.scale.setScalar(1.045);
          m.add(o);
        }
        this.gearMeshes.push(m);
        if (v.gem !== undefined && gemAt) {
          const gem = new THREE.Mesh(glowGeo(new THREE.OctahedronGeometry(Math.max(0.025, spec.dims.torsoR * 0.09))), gemMat(v.gem));
          gem.position.set(gemAt[0], gemAt[1], gemAt[2]);
          parent.add(gem);
          this.gearMeshes.push(gem);
        }
      }
    }
  }

  // ---------- animation ----------

  animate(dt: number, pose: CreaturePose): void {
    const spec = this.spec;
    if (!spec || !this.mesh) return;
    dt = Math.min(dt, 0.1);
    this.time += dt;
    const t = this.time;
    const pedido = clamp(pose.speedNorm, 0, 2.4);
    this.moveS += (pedido - this.moveS) * damp(9, dt);
    const move = this.moveS;
    const grounded = pose.grounded || pose.swimming;
    if (pedido > 0.25 && this.emoteId && this.emoteId !== 'girar') this.emoteId = null;

    // Root motion bookkeeping: turn rate, vertical speed and forward speed (for lean, springs and planted feet).
    this.root.updateWorldMatrix(true, false);
    const e = this.root.matrixWorld.elements;
    const yaw = Math.atan2(e[8], e[10]);
    const wy = e[13];
    if (this.yawPrev !== null && dt > 0) this.turnRate += (clamp(wrap(yaw - this.yawPrev) / dt, -8, 8) - this.turnRate) * damp(10, dt);
    if (this.yPrev !== null && dt > 0) this.vy += (clamp((wy - this.yPrev) / dt, -20, 20) - this.vy) * damp(12, dt);
    this.yawPrev = yaw;
    this.yPrev = wy;
    if (dt > 0) {
      // Escala do mundo (a raiz pode estar escalada): o pé anda em unidades da malha.
      const sc = Math.hypot(e[8], e[9], e[10]) || 1;
      if (this.posPrev) {
        const vf = ((e[12] - this.posPrev.x) * e[8] + (e[14] - this.posPrev.z) * e[10]) / (sc * sc) / dt;
        this.velFrente += (clamp(vf, -30, 30) - this.velFrente) * damp(14, dt);
      }
      (this.posPrev ??= new THREE.Vector3()).set(e[12], e[13], e[14]);
    }

    // Locomotion weights (blended, never popping).
    const walking = pedido > 0.08 && grounded;
    this.walkW += ((walking ? 1 : 0) - this.walkW) * damp(8, dt);
    this.runW += ((walking ? clamp(pedido - 1, 0, 1) : 0) - this.runW) * damp(6, dt);
    this.airW += ((!grounded ? 1 : 0) - this.airW) * damp(10, dt);
    this.swimW += ((pose.swimming ? 1 : 0) - this.swimW) * damp(6, dt);
    // Cadência: a de sempre, ou mais rápida se a passada mais longa não alcança a velocidade real (pé sem deslizar).
    this.cadencia = walking ? Math.max(5.5 + move * 4.2, (Math.abs(this.velFrente) * Math.PI) / Math.max(0.05, this.maxCurso)) : 0;
    this.phase += dt * this.cadencia;
    if (pose.landed) this.squash = 1;
    this.squash += (0 - this.squash) * damp(9, dt);
    this.pulse = Math.max(0, this.pulse - dt * 0.8);
    this.atkT += dt;
    this.hitT += dt;
    if (this.emoteId) {
      this.emoteT += dt;
      if (this.emoteT > EMOTES[this.emoteId].secs) this.emoteId = null;
    }
    // Faint: fall over, then get up with a little bounce.
    const fallTarget = pose.fainted ? 1 : 0;
    this.fallV += ((fallTarget - this.fall) * 40 - this.fallV * (pose.fainted ? 9 : 7)) * dt;
    this.fall = clamp(this.fall + this.fallV * dt, -0.15, 1.05);

    // Attack beats: anticipation (0-.14), strike (.14-.24), recovery (.24-.5).
    const at = this.atkT;
    const wind = at < 0.5 ? smooth(0, 0.14, at) * (1 - smooth(0.14, 0.2, at)) : 0;
    const strike = at < 0.5 ? smooth(0.12, 0.2, at) * (1 - smooth(0.24, 0.5, at)) : 0;
    const flinch = this.hitT < 0.6 ? Math.exp(-this.hitT * 7) * Math.sin(Math.min(Math.PI, this.hitT * 14) + 0.3) : 0;
    const windup = pose.windup ? 1 : 0;

    // Fôlego: correr e lutar cansam; a respiração acelera e a boca abre um pouco (ofegar).
    const lutando = this.clips.emUso && !(this.clips.atual ?? '').startsWith('emote.');
    const esforco = Math.max(this.runW * 0.85, lutando ? 0.6 : 0);
    this.folego = clamp(esforco > this.folego ? this.folego + (esforco - this.folego) * damp(0.9, dt) : this.folego - dt / 8, 0, 1);

    // Expression from the moment, then from mood.
    let want: Expression = (pose.mood as Expression | undefined) ?? 'neutro';
    if (!FACES[want]) want = 'neutro';
    if (this.emoteId) want = EMOTES[this.emoteId].face;
    if (this.pulse > 0.2) want = 'feliz';
    const rostoDoClipe = this.clips.clipe?.rosto as Expression | undefined;
    if (rostoDoClipe && FACES[rostoDoClipe] && (this.clips.emUso || this.atordoado)) want = rostoDoClipe;
    if (strike > 0.1 || windup) want = 'bravo';
    if (this.hitT < 0.6) want = 'dor';
    if (this.fall > 0.4) want = 'desmaio';
    this.mood = want;

    const far = !!pose.far;
    const emote = this.emoteId;
    const hips = this.byRole.get('hips')?.[0];
    const chest = this.byRole.get('chest')?.[0];
    const neck = this.byRole.get('neck')?.[0];
    const head = this.byRole.get('head')?.[0];
    const jaw = this.byRole.get('jaw')?.[0];

    // Body: bob, sway, lean (speed and turns), breathing.
    const bob =
      this.walkW * (this.legs.length === 2 ? -Math.abs(Math.cos(this.phase)) : -Math.abs(Math.sin(this.phase * 2)) * 0.6) * 0.04 * Math.min(1.2, move) +
      Math.sin(t * 1.7) * 0.006 -
      this.swimW * 0.1 +
      (spec.hover ? Math.sin(t * 1.4) * 0.05 : 0);
    const jump = Math.abs(Math.sin(this.pulse * Math.PI * 3)) * 0.22 * this.pulse;
    const lean = this.walkW * move * 0.07 + this.runW * 0.08 - wind * 0.25 + strike * 0.3 - windup * 0.35 - flinch * 0.3;
    const bank = clamp(-this.turnRate * move * 0.05, -0.28, 0.28);
    if (hips) {
      const rp = this.restPos.get(hips)!;
      hips.position.set(rp.x, rp.y + bob, rp.z);
      hips.rotation.set(
        lean * 0.5,
        this.legs.length === 2 ? Math.sin(this.phase) * 0.08 * this.walkW : 0,
        bank + (this.legs.length === 2 ? Math.cos(this.phase) * 0.05 * this.walkW : 0),
      );
    }
    const ritmo = emote === 'dormir' ? 1.1 : 1.8 + this.folego * 2.6;
    this.respT += dt * ritmo;
    const ar = Math.sin(this.respT);
    if (chest) {
      const breathe = ar * (emote === 'dormir' ? 0.05 : 0.025 + this.folego * 0.035);
      chest.rotation.set(lean * 0.6 + breathe, hips ? -hips.rotation.y * 0.6 : 0, -bank * 0.4);
    }
    this.body.position.y = jump;
    const sx = 1 + this.squash * 0.13 - this.airW * 0.03;
    const sy = 1 - this.squash * 0.16 + this.airW * 0.06;
    this.body.scale.set(sx, sy, sx);
    this.body.rotation.set(0, 0, this.fall * 1.35);
    if (this.fall > 0.01) this.body.position.y += Math.sin(clamp(this.fall, 0, 1) * Math.PI) * 0.15 - this.fall * spec.dims.torsoR * 0.3;
    this.mesh.position.set(0, 0, strike * 0.22 - flinch * 0.12);

    // Head and eyes: look at the target, or glance around now and then. The eyes lead, the head follows.
    let ty = this.glanceYaw;
    let tp = this.glancePitch;
    this.glanceT -= dt;
    if (this.glanceT <= 0) {
      this.glanceT = 1.8 + Math.random() * 3.2;
      const busy = this.walkW > 0.5;
      this.glanceYaw = busy ? (Math.random() - 0.5) * 0.3 : (Math.random() - 0.5) * 1.2;
      this.glancePitch = (Math.random() - 0.35) * 0.35;
    }
    if (pose.look && head) {
      head.getWorldPosition(this.tmpV);
      this.tmpV2.set(pose.look.x, pose.look.y, pose.look.z).sub(this.tmpV);
      this.root.getWorldQuaternion(this.tmpQ);
      this.tmpV2.applyQuaternion(this.tmpQ.invert());
      const ly = Math.atan2(this.tmpV2.x, this.tmpV2.z);
      if (Math.abs(ly) < 1.9) {
        ty = clamp(ly, -1.05, 1.05);
        tp = clamp(Math.atan2(this.tmpV2.y, Math.hypot(this.tmpV2.x, this.tmpV2.z)), -0.5, 0.5);
      }
    }
    if (emote === 'dormir') {
      ty = 0;
      tp = -0.45;
    }
    // Quando o olhar salta para longe, pisca no caminho (como gente e bicho fazem).
    if (Math.abs(ty - this.lookYaw) > 0.6 && this.blinkT > 0.4 && this.blink === 0) this.blinkT = 0.14;
    this.lookYaw += (ty - this.lookYaw) * damp(far ? 4 : 7, dt);
    this.lookPitch += (tp - this.lookPitch) * damp(far ? 4 : 7, dt);
    if (neck) neck.rotation.set(-this.lookPitch * 0.3 + strike * 0.2 - wind * 0.15, this.lookYaw * 0.4, 0);
    if (head)
      head.rotation.set(
        // A cabeça desfaz parte da inclinação do corpo (o olhar fica nivelado) e balança de leve com a respiração.
        -this.lookPitch * 0.5 - lean * 0.4 + flinch * -0.35 + (this.legs.length === 4 ? strike * 0.35 : 0) + Math.sin(t * 1.3) * 0.02 - ar * 0.012,
        this.lookYaw * 0.6,
        Math.sin(t * 0.8) * 0.03,
      );

    // Face.
    const target = FACES[want];
    const k = damp(12, dt);
    for (const key of Object.keys(target) as Array<keyof Face>) this.faceState[key] += (target[key] - this.faceState[key]) * k;
    this.blinkT -= dt;
    if (this.blinkT <= 0) this.blinkT = 2 + Math.random() * 3.5;
    this.blink = this.blinkT < 0.14 ? Math.sin((this.blinkT / 0.14) * Math.PI) : 0;
    this.saccT -= dt;
    if (this.saccT <= 0) {
      this.saccT = 0.4 + Math.random() * 1.6;
      this.saccX = (Math.random() - 0.5) * 0.12;
      this.saccY = (Math.random() - 0.5) * 0.08;
    }
    // Fala (fase 37): a sílaba abre a boca só neste quadro, sem mexer na expressão que continua por baixo.
    // A abertura vale até o rosto ser posado (depois dos clipes) e volta ao valor da expressão logo em seguida.
    const abertoBase = this.faceState.open;
    if (this.fala > 0) this.faceState.open = Math.max(abertoBase, clamp(this.fala, 0, 1));
    this.ultimaAbertura = this.faceState.open;
    if (jaw) jaw.rotation.set(this.faceState.open * (spec.face.beak ? 0.45 : 0.15) + this.folego * 0.1 * Math.max(0, ar), 0, 0);

    // Glow pulses when celebrating; red flash on hits.
    const u = this.skin?.userData.uniforms as { uFlash: { value: number }; uRimStrength: { value: number } } | undefined;
    if (u) {
      u.uFlash.value = this.hitT < 0.3 ? 1 - this.hitT / 0.3 : 0;
      u.uRimStrength.value = this.rimBase * (this.aura !== null ? 0.8 + Math.sin(this.time * 3) * 0.2 : 1) + this.pulse * 0.6;
    }

    // Clips: pick the state clip. One-shot clips (attack, hurt, cheer, skills, combat, emotes) run to the end first.
    const lib = this.clips.biblioteca;
    const locomocao = clipeDeLocomocao({ nadando: pose.swimming, noAr: !grounded, andando: walking, correndo: this.runW > 0.5, voo: pose.voo });
    // Os ciclos de passada entram na fase em que as pernas já estão (o 'passo' cai com o pé no chão).
    const faseDe = (nome: string) => (nome === 'andar' || nome === 'correr' ? (((this.phase / (Math.PI * 2)) % 1) + 1) % 1 : 0) * lib[nome].duracao;
    if (this.fixo && this.fixo.t >= 0) this.clips.tocar(this.fixo.nome, true, this.fixo.t, 0);
    else if (this.fixo) {
      // Repetição: recomeça quando acaba (clipe de uma vez) ou quando outro entrou.
      if (this.clips.atual !== this.fixo.nome || (!this.clips.emUso && !this.clips.clipe?.loop)) this.clips.tocar(this.fixo.nome, true);
    } else if (pose.fainted) this.clips.tocar('cair');
    else if (this.wasFainted) this.clips.tocar('levantar', true);
    else if (!emote && (this.clips.atual ?? '').startsWith('emote.')) this.clips.tocar(locomocao, true, faseDe(locomocao));
    else if (!this.clips.emUso) {
      if (this.atordoado) this.clips.tocar('atordoado');
      else this.clips.tocar(locomocao, false, faseDe(locomocao));
    }
    this.wasFainted = !!pose.fainted;
    // Walk and run cycles follow the leg phase, so arms and feet stay in step.
    const cyclic = this.clips.atual === 'andar' || this.clips.atual === 'correr';
    const escala = this.fixo && this.fixo.t >= 0 ? 0 : cyclic && !this.fixo ? this.cadencia / (Math.PI * 2) : 1;
    for (const ev of this.clips.avancar(dt, escala, 1)) this.reagirAoEvento(this.clips.atual ?? '', ev);

    // Arms: swing against the legs and the three-beat attack (the clip replaces them where it has a pose).
    const atkSide = 1;
    for (const arm of this.arms) {
      const s = Math.sin(this.phase + (arm.side > 0 ? Math.PI : 0)) * (0.45 + this.runW * 0.35) * this.walkW * Math.min(1, move);
      let x = -s;
      // Os braços ficam um pouco para trás nas curvas (inércia).
      let z = -arm.side * 0.08 + arm.side * this.airW * 0.5 + clamp(this.turnRate * 0.04, -0.15, 0.15);
      let elbow = -0.2 - Math.max(0, s) * 0.35 - this.runW * 0.7;
      if (arm.side === atkSide) {
        x += wind * 0.9 - strike * 1.7;
        elbow += -wind * 0.6 + strike * 0.15;
      } else x -= strike * 0.4;
      x -= windup * 0.7;
      z += arm.side * this.pulse * 2.2;
      if (this.swimW > 0.5) x = Math.sin(t * 3 + (arm.side > 0 ? 0 : Math.PI)) * 0.9 - 0.6;
      if (this.fall > 0.3) z = arm.side * 1.1 * this.fall;
      arm.u.rotation.set(x, 0, z);
      if (arm.l) arm.l.rotation.set(elbow, 0, 0);
      if (arm.h) arm.h.rotation.set(strike && arm.side === atkSide ? -0.3 : 0, 0, 0);
    }

    // As molas partem do repouso a cada quadro: o clipe soma a intenção e a mola soma por cima.
    for (const sp of this.springs) sp.bone.rotation.set(0, 0, 0);
    // Clip pose over the procedural arms and body.
    this.clips.aplicar();
    if (!far) {
      const ol = this.clips.valor('olhos');
      this.poseFace(dt, ty - this.lookYaw + ol[0], tp - this.lookPitch + ol[1]);
    }
    this.faceState.open = abertoBase;

    // Legs: foot IK on the ground plane (cheap swing when far). Runs after the clip, so the feet stay put.
    this.poseLegs(dt, move, far);

    // Springs (tail, ears, wings) driven by turning, vertical speed and walking, added after the clip.
    if (!far) {
      for (const sp of this.springs) {
        let target = 0;
        const role = spec.bones[this.bones.indexOf(sp.bone)].role;
        if (role === 'tail') {
          const serpent = this.genome?.base === 'cauda';
          if (sp.axis === 'y')
            target =
              -this.turnRate * 0.06 * sp.chain +
              Math.sin(t * 2.2 + this.phase * 0.6 - sp.chain * 0.8) * (serpent ? 0.1 + 0.2 * this.walkW : 0.12 + move * 0.06);
          else target = clamp(this.vy * 0.03, -0.3, 0.3) + (serpent ? 0 : -this.walkW * 0.05);
        } else if (role === 'ear') {
          target =
            sp.side * (clamp(-this.vy * 0.04, -0.35, 0.35) + Math.sin(t * 0.6 + sp.side) * 0.04 - this.faceState.brow * 0.1 + (want === 'triste' ? 0.35 : 0));
        } else if (role === 'wing') {
          // Voo (fase 30): batendo forte subindo; planando, abertas com um tremor leve do vento.
          const asa =
            pose.voo === 'planar'
              ? -0.2 + Math.sin(t * 9 + sp.side) * 0.04
              : pose.voo === 'bater'
                ? Math.sin(t * 16) * 0.95
                : this.airW * Math.sin(t * 14) * 0.7;
          target = sp.side * (asa + (1 - this.airW) * Math.sin(t * 2.2) * 0.12 + this.pulse * 0.6);
        }
        sp.v += ((target - sp.a) * sp.k - sp.v * sp.c) * dt;
        sp.a = clamp(sp.a + sp.v * dt, -1.2, 1.2);
        sp.bone.rotation[sp.axis] += sp.a;
      }
    }
  }

  /**
   * Um evento de clipe neste quadro: dá peso ao passo (achata um pouco o corpo), chicoteia as molas no impacto
   * (continuação das orelhas e da cauda) e no preparo (recuo), e avisa quem escuta (som e efeitos).
   */
  private reagirAoEvento(clipe: string, e: ClipEvent): void {
    const n = e.nome;
    if (n === 'passo') this.squash = Math.max(this.squash, 0.1 + this.runW * 0.08);
    else if (n === 'impacto' || n === 'aparo' || n === 'disparo' || n === 'ordem' || n === 'rugido') this.chutarMolas(2.4);
    else if (n === 'preparo' || n === 'esquiva') this.chutarMolas(-1.3);
    this.onClipEvent?.(clipe, e);
    for (const fn of this.ouvintes) fn(clipe, e);
  }

  private chutarMolas(forca: number): void {
    for (const sp of this.springs) sp.v += forca * (sp.side || 1) * (sp.axis === 'y' ? 0.4 : 1);
  }

  private poseFace(_dt: number, gazeYaw: number, gazePitch: number): void {
    this.faceRig?.pose(this.faceState, this.blink, gazeYaw, gazePitch, this.saccX, this.saccY);
    // Malha do GLB: as shape keys da pele acompanham a expressão (boca, bochechas, testa).
    const inf = this.mesh?.morphTargetInfluences;
    const dict = this.mesh?.morphTargetDictionary;
    if (inf && dict && this.geo?.userData.glb) {
      const f = this.faceState;
      const set = (k: string, v: number) => dict[k] !== undefined && (inf[dict[k]] = clamp(v, 0, 1));
      set('boca', f.open);
      set('sorriso', Math.max(0, f.curve - 0.5) * 1.6 + Math.max(0, f.lower - 0.1) * 0.6);
      set('bravo', Math.max(0, f.brow) * 1.8);
      set('surpresa', Math.max(0, f.browY) * 9 + Math.max(0, -f.brow) * 0.6);
    }
  }

  private poseLegs(dt: number, move: number, far: boolean): void {
    if (!this.legs.length) return;
    this.mesh!.updateMatrixWorld(true);
    const stride = Math.min(1.3, move);
    // Passada (m, na malha) que deixa o pé de apoio parado no mundo: a raiz anda `velFrente` enquanto o pé está no
    // chão (meia volta da fase, π / cadência). Sem movimento real da raiz (galeria, esteira), vale a passada de sempre.
    const real = Math.abs(this.velFrente) > 0.05 && this.cadencia > 0;
    for (const leg of this.legs) {
      const tt = this.phase + leg.off;
      const swing = this.walkW;
      const S = real
        ? Math.min(leg.len * 0.9, (Math.abs(this.velFrente) * Math.PI) / this.cadencia) * Math.sign(this.velFrente) * swing
        : leg.len * 0.42 * stride * swing;
      const H = leg.len * 0.2 * swing * (1 - 0.7 * clamp(this.swimW, 0, 1));
      // Perna solta (nadando, caída, ou longe da câmera): balanço simples. Entre os dois, mistura (sem tranco).
      const solta = far ? 1 : clamp(Math.max((this.swimW - 0.3) / 0.4, (this.fall - 0.1) / 0.2), 0, 1);
      const a = Math.sin(tt) * 0.5 * swing + Math.sin(this.time * 3 + leg.off) * 0.5 * clamp(this.swimW, 0, 1);
      const su = -a;
      const sz = this.fall * -leg.side * 0.3;
      const sl = Math.max(0, a) * 0.6;
      if (solta >= 1) {
        leg.u.rotation.set(su, 0, sz);
        leg.l.rotation.set(sl, 0, 0);
        leg.f.rotation.set(0, 0, 0);
        continue;
      }
      // Target ankle in model space, then in the leg parent's space.
      // Pé de passo (core/ik): no ar sobe e vai para a frente; no chão volta em velocidade constante.
      const pe = pePlano(tt, S, H);
      const lift = pe.y + this.airW * leg.len * 0.28;
      this.tmpV.set(leg.ankle.x, leg.ankle.y + lift, leg.ankle.z + pe.z + this.airW * 0.04);
      this.mesh!.localToWorld(this.tmpV);
      (leg.u.parent as THREE.Object3D).worldToLocal(this.tmpV);
      const hy = leg.u.position.y;
      const hz = leg.u.position.z;
      const dy = this.tmpV.y - hy;
      const dz = this.tmpV.z - hz;
      const d = clamp(Math.hypot(dy, dz), Math.abs(leg.a - leg.b) + 1e-3, leg.a + leg.b - 1e-3);
      const ang = Math.atan2(dy, dz);
      const A = Math.acos(clamp((leg.a * leg.a + d * d - leg.b * leg.b) / (2 * leg.a * d), -1, 1));
      const thigh = ang + leg.sign * A;
      const ky = hy + leg.a * Math.sin(thigh);
      const kz = hz + leg.a * Math.cos(thigh);
      const shin = Math.atan2(hy + d * Math.sin(ang) - ky, hz + d * Math.cos(ang) - kz);
      const du = wrap(thigh - leg.restU);
      const dl = wrap(shin - leg.restL);
      const pu = -du;
      const pl = -(dl - du);
      const pf = -(pu + pl) - (pe.y > 0 ? Math.sin(tt) : 0) * 0.35 * swing;
      leg.u.rotation.set(pu + (su - pu) * solta, 0, sz * solta);
      leg.l.rotation.set(pl + (sl - pl) * solta, 0, 0);
      // Foot stays level; toes push off as it lifts.
      leg.f.rotation.set(pf * (1 - solta), 0, 0);
    }
    void dt;
  }
}

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(EMOTES, OUTLINE_GEAR);
