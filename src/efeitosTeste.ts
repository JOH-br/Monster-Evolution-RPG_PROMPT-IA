/**
 * Página de teste dos efeitos (fase 28): dispara cada efeito numa cena com o monstro do jogador e 8 selvagens
 * em volta (a cena de medida do docs/QA.md), no GameRenderer de verdade (bloom e ondas de calor iguais ao jogo).
 * Serve ao smoke headless (`window.__efeitos`) e à conferência a olho (abrir `efeitos.html`).
 * Parâmetros: `?q=baixa|media|alta`, `?fundo=clareira|pantano|masmorra`, `?bloom=0|1`, `?reduzir=1`.
 */
import * as THREE from 'three';
import { QUALITY_PRESETS } from './core/quality';
import type { Quality } from './core/settings';
import { CREATURES, type CreatureId } from './data/bosses';
import { CHEFE_IDS, CHEFES, CRIATURAS_CHEFES, type ChefeId } from './data/chefes';
import { ELEMENT_IDS, type ElementId } from './data/elements';
import { REACAO_IDS, REACOES, type ReacaoId } from './data/reacoes';
import type { SpellDef, SpellKind } from './data/spells';
import { EFEITO_RAMO, visualDeHabilidade, type CategoriaHabilidade } from './data/vfx';
import type { AcaoChefeFx } from './data/vfxCombate';
import { glow, Effects } from './render/effects';
import type { LocalizadorFx, PontoFx } from './render/fx/motor';
import { GameRenderer } from './render/gameRenderer';
import { SculptCreature } from './render/sculpt/sculptCreature';
import { designGenome } from './systems/body';
import { emitirCombate2, heroi, selvagem, type EventoCombate2, type Ref } from './systems/eventosCombate';
import { genomeOf, hatch } from './systems/monster';

const params = new URLSearchParams(location.search);
const quality = (params.get('q') as Quality) || 'media';
const preset = QUALITY_PRESETS[quality] ?? QUALITY_PRESETS.media;
const fundo = params.get('fundo') ?? 'clareira';
const bloom = params.has('bloom') ? params.get('bloom') === '1' : quality !== 'baixa';
const reduzir = params.get('reduzir') === '1';

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const painel = document.querySelector<HTMLElement>('#painel')!;
const medidasEl = document.querySelector<HTMLElement>('#medidas')!;
const rotulo = document.querySelector<HTMLElement>('#rotulo')!;

const gfx = new GameRenderer(canvas, preset);
gfx.setBloom(bloom);
glow.boost = bloom ? 2.4 : 1;
const scene = gfx.scene;

// ---------- Cenário ----------

const FUNDOS: Record<string, { chao: number; top: number; horizonte: number; nevoa: number; luz: number; sol: number }> = {
  clareira: { chao: 0x6f9a4a, top: 0x3f86d6, horizonte: 0xbfe3f2, nevoa: 1, luz: 1.6, sol: 2.4 },
  pantano: { chao: 0x4a5a3a, top: 0x6a7a6a, horizonte: 0xa8b8a0, nevoa: 0.45, luz: 1.2, sol: 1.2 },
  masmorra: { chao: 0x3a3632, top: 0x141218, horizonte: 0x1c1a20, nevoa: 0.35, luz: 0.5, sol: 0.5 },
};
const F = FUNDOS[fundo] ?? FUNDOS.clareira;
gfx.setSky({ sunDir: [0.5, 0.8, 0.3], sunIntensity: F.sol, sunColor: 0xfff0d8, hemiIntensity: F.luz, tint: [1, 1, 1], fog: F.nevoa });
const chaoMat = new THREE.MeshStandardMaterial({ color: F.chao, roughness: 0.95 });
const chao = new THREE.Mesh(new THREE.CircleGeometry(120, 48).rotateX(-Math.PI / 2), chaoMat);
chao.receiveShadow = true;
scene.add(chao);
// Algumas pedras e troncos para o fundo não ficar liso (a leitura do efeito precisa de um fundo com ruído).
const pedraMat = new THREE.MeshStandardMaterial({ color: fundo === 'masmorra' ? 0x55504a : 0x8a8478, roughness: 0.9, flatShading: true });
const troncoMat = new THREE.MeshStandardMaterial({ color: fundo === 'pantano' ? 0x3a3a2a : 0x2f6a34, roughness: 0.9, flatShading: true });
for (let i = 0; i < 40; i++) {
  const a = i * 2.39996;
  const d = 12 + (i % 7) * 4;
  const m =
    i % 3 === 0
      ? new THREE.Mesh(new THREE.ConeGeometry(1.4, 4 + (i % 4), 6), troncoMat)
      : new THREE.Mesh(new THREE.DodecahedronGeometry(0.6 + (i % 3) * 0.4), pedraMat);
  m.position.set(Math.cos(a) * d, i % 3 === 0 ? 2 : 0.3, Math.sin(a) * d);
  m.castShadow = true;
  scene.add(m);
}

// ---------- Monstros: o do jogador e 8 selvagens em volta ----------

interface Bicho {
  model: SculptCreature;
  x: number;
  z: number;
  y: number;
  yaw: number;
  altura: number;
}
const heroGenome = genomeOf(hatch('rubro', 7));
const hero: Bicho = { model: new SculptCreature(heroGenome, { role: 'player', outline: true }), x: 0, z: 0, y: 0, yaw: 0, altura: 1.5 };
scene.add(hero.model.root);

const ESPECIES: CreatureId[] = ['rasteiro', 'geadinho', 'escaldante', 'rasteiro', 'geadinho', 'escaldante', 'rasteiro', 'geadinho'];
const selvagens: Bicho[] = ESPECIES.map((id, i) => {
  const def = CREATURES[id];
  const g = designGenome(def.look, def.body.base, def.body.stage, def.body.parts, i % 4 === 3 ? 1 : 0);
  const model = new SculptCreature(g, { role: 'wild' });
  // O primeiro fica bem na frente (alvo das reações); os outros fecham o círculo.
  const a = i === 0 ? 0 : (i / 8) * Math.PI * 2;
  const d = i === 0 ? 4.5 : 5.5 + (i % 2) * 1.2;
  const b: Bicho = { model, x: Math.sin(a) * d, z: Math.cos(a) * d, y: 0, yaw: 0, altura: 1.3 };
  b.yaw = Math.atan2(-b.x, -b.z);
  scene.add(model.root);
  return b;
});

let chefe: { id: ChefeId; b: Bicho; voo: number } | null = null;
function montarChefe(id: ChefeId): void {
  if (chefe?.id === id) return;
  if (chefe) {
    scene.remove(chefe.b.model.root);
    chefe.b.model.dispose();
  }
  const def = CRIATURAS_CHEFES[id];
  const g = designGenome(def.look, def.body.base, def.body.stage, def.body.parts, 0);
  const model = new SculptCreature(g, { role: 'boss', aura: 0xb48cff });
  model.root.scale.setScalar(1.8);
  const b: Bicho = { model, x: 0, z: 7.5, y: 0, yaw: Math.PI, altura: 2.8 };
  scene.add(model.root);
  chefe = { id, b, voo: 0 };
  // Os selvagens da frente saem do caminho do chefe.
  selvagens[0].model.root.visible = false;
}

// ---------- Efeitos ----------

const effects = new Effects();
scene.add(effects.group);
effects.particles.setCapacity(preset.particles);
effects.particles.setBoost(glow.boost);
effects.particles.density = reduzir ? 0.5 : 1;
effects.motor.setQualidade(quality);
effects.motor.setReduzirMovimento(reduzir);

const refBicho = (r: Ref): Bicho | null => {
  if (r.lado === 'heroi') return hero;
  if (r.id === 100) return chefe?.b ?? null;
  return selvagens[r.id - 1] ?? null;
};
const loc: LocalizadorFx = {
  posicao(r, out) {
    const b = refBicho(r);
    if (!b || !b.model.root.visible) return false;
    out.x = b.x;
    out.y = b.y;
    out.z = b.z;
    out.altura = b.altura;
    return true;
  },
  chefe: () => (chefe ? selvagem(100) : null),
  modelo: (r) => refBicho(r)?.model.root ?? null,
  yaw: (r) => refBicho(r)?.yaw ?? 0,
  alvoDoAviso: () => heroi(0),
  chao: () => 0,
};
effects.motor.ligarCombate2(loc);

const emitir = (...evs: EventoCombate2[]) => emitirCombate2(evs);
const ALVO = selvagem(1);
const alvo = () => selvagens[0];

// ---------- Tempo do mundo (câmera lenta e hitstop da página) ----------

let lentaAte = 0;
let lentaFator = 1;
let pausaAte = 0;
const agendados: Array<{ em: number; f: () => void }> = [];
let agora = 0;
const depois = (ms: number, f: () => void) => agendados.push({ em: agora + ms / 1000, f });

// ---------- Catálogo de efeitos ----------

const KIND: Record<CategoriaHabilidade, SpellKind> = { golpe: 'golpe', investida: 'investida', area: 'area', projetil: 'projetil', buff: 'buff' };
let dash: { de: number; ate: number; t: number; dur: number } | null = null;

/** Habilidade: o clipe do ramo toca no monstro e os quadros 'preparo' e 'impacto' disparam os efeitos. */
function magia(el: ElementId | null, cat: CategoriaHabilidade): number {
  const spell = { id: `teste-${el}-${cat}`, kind: KIND[cat], element: el, speed: 16, range: 12, radius: 0.6 } as unknown as SpellDef;
  const v = visualDeHabilidade(spell);
  const frente = cat === 'golpe' || cat === 'investida' ? 1.4 : cat === 'projetil' ? 0.8 : 0;
  hero.model.onClipEvent = (nome, ev) => {
    if (nome !== v.clipe) return;
    const x = hero.x + Math.sin(hero.yaw) * frente;
    const z = hero.z + Math.cos(hero.yaw) * frente;
    const anc = (out: PontoFx) => {
      out.x = hero.x;
      out.y = hero.y;
      out.z = hero.z;
      out.altura = hero.altura;
      return true;
    };
    if (ev.nome === 'preparo') effects.preparo(v, x, hero.y + 0.8, z, hero.yaw, anc);
    else if (ev.nome === 'impacto') {
      effects.impacto(v, x, hero.y + 0.8, z, hero.yaw, anc);
      if (cat === 'investida') dash = { de: hero.z, ate: hero.z + 2.4, t: 0, dur: 0.22 };
      if (cat === 'projetil') {
        const id = effects.motor.projetil(v.cor, v.brilha, v.trilha);
        let p = 0;
        const voar = () => {
          p += 1 / 60;
          const zz = z + p * 14;
          effects.motor.moverProjetil(id, x, hero.y + 1.1, zz);
          if (zz < alvo().z - 0.4) depois(16, voar);
          else {
            effects.motor.soltarProjetil(id);
            effects.burst(x, hero.y + 1.1, zz, v.cor, 0.8);
            effects.motor.habilidade({ ...v, categoria: 'golpe', formaImpacto: 'arco' }, 'impacto', x, 1.1, zz, { yaw: hero.yaw, chao: 0 });
          }
        };
        voar();
      }
    }
  };
  hero.model.cast(spell);
  const t = v.tempos.impacto * 1000;
  return cat === 'projetil' ? t + 350 : cat === 'area' ? t + 120 : t + 60;
}

function reacao(id: ReacaoId): number {
  const a = alvo();
  const el = REACOES[id].par[0];
  emitir({ tipo: 'marcaElemental', alvo: ALVO, elemento: el });
  depois(350, () => emitir({ tipo: 'reacao', reacao: id, alvo: ALVO, x: a.x, z: a.z, raio: REACOES[id].area?.raio ?? REACOES[id].campo?.raio ?? 2.5 }));
  return 350 + (id === 'eclipse' ? 520 : id === 'cristal' ? 260 : id === 'vapor' || id === 'tempestadeDeAreia' ? 420 : 160);
}

function combate(nome: string): number {
  switch (nome) {
    case 'aparoPerfeito':
    case 'guarda':
      emitir({ tipo: 'aviso', origem: ALVO, golpe: 'mordida', ms: 450, defesa: 'aparavel' });
      depois(450, () => {
        emitir({ tipo: nome, defensor: heroi(0), atacante: ALVO }, { tipo: 'hitstop', ms: 110 });
        pausaAte = agora + 0.11;
      });
      return 480;
    case 'esquivaPerfeita':
      dash = { de: hero.x, ate: hero.x + 2.6, t: 0, dur: 0.3 };
      emitir({ tipo: 'esquivaPerfeita', defensor: heroi(0), atacante: ALVO });
      if (!reduzir) {
        emitir({ tipo: 'cameraLenta', fator: 0.35, ms: 450 });
        lentaAte = agora + 0.45;
        lentaFator = 0.35;
      }
      return 180;
    case 'contraGolpe':
      emitir({ tipo: 'contraGolpe', ator: heroi(0), mult: 1.5, ms: 1200 });
      return 500;
    case 'posturaQuebrada':
      emitir({ tipo: 'posturaQuebrada', alvo: ALVO, ms: 2200 });
      return 260;
    case 'marcaElemental':
      ELEMENT_IDS.forEach((el, i) => emitir({ tipo: 'marcaElemental', alvo: selvagem(i + 2), elemento: el }));
      return 500;
    case 'combo': {
      const passos: Array<[string, boolean, boolean]> = [
        ['L', false, false],
        ['LL', false, false],
        ['LLL', false, true],
      ];
      passos.forEach(([c, pesado, fim], k) =>
        depois(k * 330, () => {
          hero.model.attack();
          emitir({ tipo: 'golpe', ator: heroi(0), corrente: c, nome: c, pesado, fim });
          depois(110, () => emitir({ tipo: 'golpeAtivo', ator: heroi(0), corrente: c }));
        }),
      );
      return 330 * 2 + 160;
    }
  }
  return 300;
}

function aviso(defesa: 'aparavel' | 'esquivavel' | 'area', golpe: string): number {
  montarChefe('grilhao');
  emitir({ tipo: 'aviso', origem: selvagem(100), golpe, ms: 1400, defesa });
  return 900;
}

function acaoChefe(id: ChefeId, acao: AcaoChefeFx): number {
  montarChefe(id);
  if (acao === 'voou' && chefe) chefe.voo = 1;
  if ((acao === 'pousou' || acao === 'cravou') && chefe) chefe.voo = 0;
  emitir({ tipo: 'chefe', chefe: id, acao });
  return acao === 'escudo' || acao === 'espelhos' || acao === 'escondeu' || acao === 'voou' ? 900 : 220;
}

interface ItemDeTeste {
  grupo: string;
  rotulo: string;
  camera: 'geral' | 'perto' | 'chefe' | 'alto';
  rodar: () => number;
}
const CATALOGO: Record<string, ItemDeTeste> = {};
const NOME_EL: Record<ElementId, string> = { fogo: 'Fogo', agua: 'Água', vento: 'Vento', terra: 'Terra', luz: 'Luz', sombra: 'Sombra' };
const NOME_CAT: Record<CategoriaHabilidade, string> = { golpe: 'Golpe', investida: 'Investida', area: 'Área', projetil: 'Projétil', buff: 'Buff' };
for (const el of ELEMENT_IDS)
  for (const cat of Object.keys(EFEITO_RAMO) as CategoriaHabilidade[])
    CATALOGO[`magia:${el}:${cat}`] = {
      grupo: `Magia · ${NOME_EL[el]}`,
      rotulo: NOME_CAT[cat],
      camera: cat === 'projetil' ? 'geral' : 'perto',
      rodar: () => magia(el, cat),
    };
for (const cat of Object.keys(EFEITO_RAMO) as CategoriaHabilidade[])
  CATALOGO[`corpo:${cat}`] = { grupo: 'Ramo de corpo (sem elemento)', rotulo: NOME_CAT[cat], camera: 'perto', rodar: () => magia(null, cat) };
for (const id of REACAO_IDS) CATALOGO[`reacao:${id}`] = { grupo: 'Reações', rotulo: REACOES[id].nome, camera: 'geral', rodar: () => reacao(id) };
for (const [k, r] of Object.entries({
  aparoPerfeito: 'Aparar perfeito',
  guarda: 'Guarda',
  esquivaPerfeita: 'Esquiva perfeita',
  contraGolpe: 'Contra-golpe',
  posturaQuebrada: 'Postura quebrada',
  marcaElemental: 'Marcas',
  combo: 'Combo L-L-L',
}))
  CATALOGO[`combate:${k}`] = {
    grupo: 'Combate 2.0',
    rotulo: r,
    camera: k === 'esquivaPerfeita' || k === 'contraGolpe' || k === 'combo' ? 'perto' : 'geral',
    rodar: () => combate(k),
  };
CATALOGO['aviso:aparavel'] = { grupo: 'Aviso do chefe', rotulo: 'Aparável', camera: 'chefe', rodar: () => aviso('aparavel', 'corrente') };
CATALOGO['aviso:esquivavel'] = { grupo: 'Aviso do chefe', rotulo: 'Esquivável (linha)', camera: 'chefe', rodar: () => aviso('esquivavel', 'lingua') };
CATALOGO['aviso:esquivavelAlvo'] = { grupo: 'Aviso do chefe', rotulo: 'Esquivável (no alvo)', camera: 'chefe', rodar: () => aviso('esquivavel', 'bote') };
CATALOGO['aviso:area'] = { grupo: 'Aviso do chefe', rotulo: 'Área', camera: 'chefe', rodar: () => aviso('area', 'onda') };
const ACOES: Record<ChefeId, AcaoChefeFx[]> = {
  brumagoa: ['escondeu', 'revelou', 'fase'],
  altaneiro: ['voou', 'pousou', 'cravou'],
  grilhao: ['guardaQuebrada', 'exposto', 'furia'],
  lumiara: ['escudo', 'escudoQuebrado', 'espelhos', 'espelhoQuebrado', 'marca'],
};
for (const id of CHEFE_IDS)
  for (const a of ACOES[id]) CATALOGO[`chefe:${id}:${a}`] = { grupo: `Chefe · ${CHEFES[id].nome}`, rotulo: a, camera: 'chefe', rodar: () => acaoChefe(id, a) };

// ---------- Câmera ----------

const CAMERAS: Record<ItemDeTeste['camera'], { pos: [number, number, number]; alvo: [number, number, number] }> = {
  geral: { pos: [-4.5, 4.2, -6.5], alvo: [0.5, 0.8, 3] },
  perto: { pos: [-4.2, 2.6, -3.2], alvo: [0.3, 1, 1.6] },
  chefe: { pos: [-5.5, 5.2, -6], alvo: [0, 1, 5] },
  alto: { pos: [0, 14, -8], alvo: [0, 0, 3] },
};
const camAlvo = new THREE.Vector3();
function camera(nome: ItemDeTeste['camera']): void {
  const c = CAMERAS[nome];
  gfx.camera.position.set(...c.pos);
  camAlvo.set(...c.alvo);
  gfx.camera.lookAt(camAlvo);
}
camera('geral');

// ---------- Painel ----------

const grupos = new Map<string, HTMLElement>();
for (const [nome, it] of Object.entries(CATALOGO)) {
  let g = grupos.get(it.grupo);
  if (!g) {
    const h = document.createElement('h2');
    h.textContent = it.grupo;
    g = document.createElement('div');
    g.className = 'btns';
    painel.append(h, g);
    grupos.set(it.grupo, g);
  }
  const b = document.createElement('button');
  b.textContent = it.rotulo;
  b.onclick = () => disparar(nome);
  g.append(b);
}
{
  const h = document.createElement('h2');
  h.textContent = 'Carga';
  const g = document.createElement('div');
  g.className = 'btns';
  const b = document.createElement('button');
  b.textContent = 'Tempestade de efeitos';
  b.onclick = () => {
    tempestadeOn = !tempestadeOn;
    b.classList.toggle('on', tempestadeOn);
  };
  g.append(b);
  painel.append(h, g);
}

function disparar(nome: string, mudarCamera = true): number {
  const it = CATALOGO[nome];
  if (!it) throw new Error(`efeito desconhecido: ${nome}`);
  if (mudarCamera) camera(it.camera);
  rotulo.textContent = `${it.grupo} — ${it.rotulo}`;
  return it.rodar();
}

// ---------- Tempestade (carga para medir) ----------

let tempestadeOn = false;
let proxTempestade = 0;
const NOMES = Object.keys(CATALOGO).filter((n) => !n.startsWith('chefe:') && !n.startsWith('aviso:') && n !== 'combate:esquivaPerfeita');
let kTempestade = 0;
function passoTempestade(): void {
  if (!tempestadeOn || agora < proxTempestade) return;
  proxTempestade = agora + 0.22;
  // Um efeito por vez, girando pela lista; e uma reação num selvagem qualquer a cada dois.
  const nome = NOMES[kTempestade++ % NOMES.length];
  CATALOGO[nome].rodar();
  if (kTempestade % 2 === 0) {
    const s = selvagens[1 + (kTempestade % 7)];
    const id = REACAO_IDS[kTempestade % REACAO_IDS.length];
    emitir({ tipo: 'reacao', reacao: id, alvo: selvagem(2 + (kTempestade % 7)), x: s.x, z: s.z, raio: 2.5 });
  }
}

// ---------- Medidas ----------

const quadros: number[] = [];
let picoChamadas = 0;
let picoTriangulos = 0;
let picoVivos = 0;
function zerar(): void {
  quadros.length = 0;
  picoChamadas = 0;
  picoTriangulos = 0;
  picoVivos = 0;
}
function gpu(): string {
  const gl = gfx.renderer.getContext();
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
}
function medidas() {
  const ms = quadros.slice().sort((a, b) => a - b);
  const med = ms.length ? ms[Math.floor(ms.length / 2)] : 0;
  // FPS mínimo: o pior segundo (média de cada janela de 1 s).
  let pior = Infinity;
  let soma = 0;
  let n = 0;
  for (const q of quadros) {
    soma += q;
    n++;
    if (soma >= 1000) {
      pior = Math.min(pior, (n * 1000) / soma);
      soma = 0;
      n = 0;
    }
  }
  const info = gfx.renderer.info;
  return {
    pronto: true,
    qualidade: quality,
    bloom,
    gpu: gpu(),
    quadros: quadros.length,
    fpsMediana: med ? 1000 / med : 0,
    fpsMinimo: pior === Infinity ? 0 : pior,
    piorQuadro: ms.length ? ms[ms.length - 1] : 0,
    chamadas: gfx.stats.calls,
    triangulos: gfx.stats.triangles,
    picoChamadas,
    picoTriangulos,
    picoVivos,
    programas: info.programs?.length ?? 0,
    geometrias: info.memory.geometries,
    texturas: info.memory.textures,
    materiaisMotor: effects.motor.materiais,
    vivos: effects.motor.vivos,
    passes: gfx.passes,
    tela: effects.motor.tela.estado,
  };
}

// ---------- Laço ----------

let ultimo = performance.now();
function quadro(): void {
  const t = performance.now();
  const dtReal = Math.min(0.1, (t - ultimo) / 1000);
  quadros.push(t - ultimo);
  if (quadros.length > 6000) quadros.shift();
  ultimo = t;
  agora += dtReal;
  let dt = dtReal;
  if (agora < lentaAte) dt *= lentaFator;
  if (agora < pausaAte) dt = 0;
  for (let k = agendados.length - 1; k >= 0; k--)
    if (agendados[k].em <= agora) {
      const f = agendados[k].f;
      agendados.splice(k, 1);
      f();
    }
  passoTempestade();
  if (dash) {
    dash.t += dt;
    const k = Math.min(1, dash.t / dash.dur);
    const e = 1 - (1 - k) * (1 - k);
    const d = dash.de + (dash.ate - dash.de) * e;
    if (Math.abs(dash.ate - dash.de) > 0 && dash.ate > dash.de + 2.5) hero.x = d;
    else hero.z = d;
    if (k >= 1) {
      // Volta devagar para o lugar, para a próxima foto.
      const vai = dash;
      dash = null;
      depois(700, () => {
        if (vai.ate > vai.de + 2.5) hero.x = 0;
        else hero.z = 0;
      });
    }
  }
  const pose = { speedNorm: 0, grounded: true, swimming: false, landed: false, look: { x: alvo().x, y: 1, z: alvo().z } };
  hero.model.root.position.set(hero.x, hero.y, hero.z);
  hero.model.root.rotation.y = hero.yaw;
  hero.model.animate(dt, pose);
  const lookHero = { x: hero.x, y: 1, z: hero.z };
  for (const s of selvagens) {
    s.model.root.position.set(s.x, s.y, s.z);
    s.model.root.rotation.y = s.yaw;
    s.model.animate(dt, { speedNorm: 0, grounded: true, swimming: false, landed: false, look: lookHero, mood: 'bravo' });
  }
  if (chefe) {
    const b = chefe.b;
    const alvoY = chefe.voo ? 4 : 0;
    b.y += (alvoY - b.y) * Math.min(1, dt * 3);
    if (chefe.voo) b.x = Math.sin(agora * 0.8) * 2.5;
    else b.x += (0 - b.x) * Math.min(1, dt * 3);
    b.model.root.position.set(b.x, b.y, b.z);
    b.model.root.rotation.y = b.yaw;
    b.model.animate(dt, { speedNorm: 0, grounded: !chefe.voo, swimming: false, landed: false, look: lookHero, mood: 'bravo' });
  }
  effects.update(dt, dtReal);
  gfx.setCalor(effects.motor.calor, agora);
  gfx.followFocus(0, 0, 2);
  gfx.render();
  picoChamadas = Math.max(picoChamadas, gfx.stats.calls);
  picoTriangulos = Math.max(picoTriangulos, gfx.stats.triangles);
  const v = effects.motor.vivos;
  picoVivos = Math.max(picoVivos, v.formas + v.particulas + v.fumaca);
  if (quadros.length % 20 === 0) {
    const m = medidas();
    medidasEl.textContent = `${quality} · bloom ${bloom ? 'sim' : 'não'}\nFPS ${m.fpsMediana.toFixed(0)} (pior ${m.fpsMinimo.toFixed(0)})\nchamadas ${m.chamadas}\ntriângulos ${(m.triangulos / 1000).toFixed(0)} mil\nformas ${v.formas} · partículas ${v.particulas + v.fumaca}\nfitas ${v.fitas} · fantasmas ${v.fantasmas}`;
  }
  requestAnimationFrame(quadro);
}
window.addEventListener('resize', () => gfx.resize());
gfx.resize();
requestAnimationFrame(quadro);

(window as unknown as { __efeitos: unknown }).__efeitos = {
  lista: () => Object.keys(CATALOGO),
  disparar,
  camera,
  tempestade: (on: boolean) => {
    tempestadeOn = on;
  },
  limpar: () => effects.motor.limpar(),
  zerar,
  medidas,
  foto: (on: boolean) => document.body.classList.toggle('foto', on),
  motor: effects.motor,
  pronto: true,
};
