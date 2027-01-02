import type { Game } from '../../game';
import type { SistemaDoJogo } from '../sistema';
import type { Hero } from '../../hero';
import { perigoDe } from '../../audio/musicDirector';
import { perfilDeSaidaPadrao } from '../../audio/mixer';
import {
  aguaSonora,
  chamadosDosSelvagens,
  chuvaSonora,
  fogoSonoro,
  lugarDoEspaco,
  panDe,
  progressoSonoro,
  respostaAoCombate2,
  ventoDoClima,
  ventoSonoro,
  type SelvagemVisto,
} from '../../audio/ligacaoJogo';
import { superficieDe, type Surface } from '../../data/footsteps';
import type { PlaceKind } from '../../data/soundscapes';
import { SPECIES } from '../../data/species';
import { VILLAGES, VILLAGE_IDS } from '../../data/places';
import { CAMPFIRE, FORGE } from '../../data/npcs';
import { ouvirCombate2, type EventoCombate2, type Ref } from '../../systems/eventosCombate';
import { threatCount, THREAT_RADIUS } from '../../systems/music';
import { hourOf } from '../../systems/worldtime';
import { atmosferaEm } from '../../world/atmosfera';

/**
 * Sistema de áudio (integração da fase 29). Lê o estado do jogo a cada quadro e alimenta o mundo
 * sonoro: bioma, hora, lugar (aberto, aldeia, masmorra, interior), perigo, chefe, água, fogo, chuva e
 * vento. Também toca as vozes das criaturas pelos estados dos selvagens (alerta, ataque, dor,
 * desmaio), ouve o Combate 2.0 (`ouvirCombate2`) e dispara os marcadores de vitória, descoberta e
 * fase do chefe pelo progresso salvo. O perfil de saída (PC ou celular) vem das Configurações.
 *
 * Nada aqui espalha chamada pelo jogo: as partes continuam chamando o motor só para os sons de
 * ação imediata (pulo, clique, golpe). Os passos por superfície saem de `superficieDoPasso`.
 */

/** A cada quanto tempo as amostras caras (água em volta, vento da região) são refeitas (s). */
const AMOSTRA_LENTA = 0.25;
/** Raios da roda de amostras de água em volta do jogador (m). */
const RODA_AGUA = [5, 11] as const;
const PONTOS_RODA = 8;
/** Alcance do som da fogueira e da forja (m). */
const FOGO_RAIO = { fogueira: 14, forja: 8 } as const;
/** Folga em volta do raio da aldeia para o som de aldeia (m). */
const ALDEIA_FOLGA = 6;
/** Perigo mínimo enquanto o humor ainda é de combate (a tensão não some no mesmo quadro). */
const PERIGO_RESIDUAL = 0.35;

/** O espaço interno em que o P1 está. O MAPA preenche `jogo.espacoAtual` ao entrar e sair. */
function espacoDo(jogo: Game): { tipo: 'masmorra' | 'casa' | 'toca'; id: string } | null {
  return jogo.espacoAtual ?? null;
}

/** Superfície sob os pés de um herói (grama, neve, areia, pedra, madeira, água rasa, lama). */
export function superficieDoPasso(jogo: Game, h: Hero): Surface | null {
  const p = h.body;
  const esp = espacoDo(jogo);
  if (esp) return superficieDe({ bioma: 'caverna', piso: esp.tipo === 'masmorra' ? 'pedra' : 'madeira', subterraneo: esp.tipo === 'masmorra' });
  const chao = jogo.world.heightAt(p.x, p.z);
  const prof = jogo.world.waterLevel - chao;
  return superficieDe({ bioma: jogo.world.biomaAt(p.x, p.z), profundidadeAgua: prof > 0 ? prof : 0, altura: chao });
}

/** Peso do passo pelo estágio do monstro (filhote leve, forma final pesada). */
export function pesoDoPasso(h: Hero): number {
  const sp = h.session ? SPECIES[h.session.monster.speciesId] : null;
  return sp ? (sp.stage - 1) / 2 : 0.3;
}

export interface EstadoDoSistemaDeAudio {
  lugar: PlaceKind;
  perigo: number;
  agua: number;
  fogo: number;
  chuva: number;
  vento: number;
  eventos: number;
  chamados: number;
  marcadores: string[];
}

/** O sistema de cada jogo, para a depuração (`__mer.som()`). */
const sistemas = new WeakMap<Game, { estado(): EstadoDoSistemaDeAudio }>();

/** Estado do sistema de áudio deste jogo (null antes do init). */
export function estadoDoAudio(jogo: Game): EstadoDoSistemaDeAudio | null {
  return sistemas.get(jogo)?.estado() ?? null;
}

export function sistemaDeAudio(): SistemaDoJogo<Game> & { estado(): EstadoDoSistemaDeAudio } {
  let cancelar: (() => void) | null = null;
  const vistos = new Map<number, SelvagemVisto>();
  let relogio = 0;
  let lento = AMOSTRA_LENTA;
  let agua = 0;
  let vento = 0;
  let ultimoBioma = 'verdejante';
  let progresso: { vitorias: number; descobertas: number } | null = null;
  let faseChefe: number | null = null;
  let espacoAntes: string | null = null;
  let hpHeroi: number | null = null;
  let especieHeroi: string | null = null;
  let eventos = 0;
  let chamados = 0;
  const marcadores: string[] = [];
  let ultimo: Omit<EstadoDoSistemaDeAudio, 'eventos' | 'chamados' | 'marcadores'> = {
    lugar: 'aberto',
    perigo: 0,
    agua: 0,
    fogo: 0,
    chuva: 0,
    vento: 0,
  };

  const marcar = (jogo: Game, k: 'vitoria' | 'descoberta' | 'faseChefe'): void => {
    jogo.audio.marcador(k);
    marcadores.push(k);
    if (marcadores.length > 12) marcadores.shift();
  };

  /** Chamado de uma criatura, com pan e distância a partir do P1. */
  const chamar = (jogo: Game, voz: string, call: Parameters<Game['audio']['criatura']>[1], x: number, z: number, volume = 1): void => {
    const h = jogo.p1;
    const dx = x - h.body.x;
    const dz = z - h.body.z;
    if (jogo.audio.criatura(voz, call, { pan: panDe(h.rig.yaw, dx, dz), distancia: Math.hypot(dx, dz), volume, x, z })) chamados++;
  };

  const porRef = (jogo: Game, ref: Ref): { voz: string; x: number; z: number } | null => {
    if (ref.lado === 'selvagem') {
      const w = jogo.combat.wilds.find((x) => x.id === ref.id);
      return w ? { voz: w.boss ?? w.species, x: w.x, z: w.z } : null;
    }
    const h = jogo.heroes[ref.id];
    const s = h?.session;
    return h && s ? { voz: s.monster.speciesId, x: h.body.x, z: h.body.z } : null;
  };

  const aoEvento = (jogo: Game, e: EventoCombate2): void => {
    const r = respostaAoCombate2(e);
    if (!r) return;
    eventos++;
    if (r.som) jogo.audio.combate2(r.som);
    if (r.elementos) {
      const [a, b] = r.elementos;
      jogo.audio.elemento(a);
      if (b) window.setTimeout(() => jogo.audio.elemento(b), 70);
    }
    if (r.chamado) {
      const quem = porRef(jogo, r.chamado.ref);
      if (quem) chamar(jogo, quem.voz, r.chamado.call, quem.x, quem.z);
    }
    if (r.marcador === 'faseChefe') marcar(jogo, 'faseChefe');
    if (r.abaixar) jogo.audio.abaixarMusica(r.abaixar);
  };

  /** Amostras lentas: água numa roda em volta e o vento da região. */
  const amostrar = (jogo: Game, h: Hero, fora: boolean): void => {
    const p = h.body;
    const s = h.session!;
    if (!fora) {
      agua = 0;
      vento = 0;
      return;
    }
    const w = jogo.world;
    let n = 0;
    let molhado = 0;
    for (const r of RODA_AGUA) {
      for (let i = 0; i < PONTOS_RODA; i++) {
        const a = (i / PONTOS_RODA) * Math.PI * 2;
        n++;
        if (w.heightAt(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r) < w.waterLevel) molhado++;
      }
    }
    agua = aguaSonora(molhado, n, p.inWater);
    const atm = atmosferaEm(w, p.x, p.z, s.clock);
    vento = Math.min(1, ventoSonoro(atm.vento, p.altitude) + ventoDoClima(jogo.weather));
  };

  const sistema: SistemaDoJogo<Game> & { estado(): EstadoDoSistemaDeAudio } = {
    id: 'audio',

    init(jogo) {
      sistemas.set(jogo, sistema);
      cancelar = ouvirCombate2((e) => aoEvento(jogo, e));
    },

    aoMudarConfiguracoes(jogo) {
      const saida = jogo.settings.audio.saida;
      const auto = perfilDeSaidaPadrao({
        coarsePointer: typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches,
        width: window.innerWidth,
        userAgent: navigator.userAgent,
      });
      jogo.audio.setPerfilDeSaida(saida === 'auto' ? auto : saida);
    },

    aoEntrarNoMundo() {
      vistos.clear();
      progresso = null;
      faseChefe = null;
      espacoAntes = null;
      hpHeroi = null;
      especieHeroi = null;
      lento = AMOSTRA_LENTA;
    },

    aoSairDoMundo(jogo) {
      vistos.clear();
      jogo.audio.mundo.atualizar({ perigo: 0, lugar: 'aberto', agua: 0, fogo: 0, chuva: 0, vento: 0 });
    },

    update(jogo, dt) {
      relogio += dt;
      const h = jogo.p1;
      const s = h.session;
      if (!s || jogo.mode === 'title' || jogo.mode === 'creating') {
        // Título e criação: a música do lugar inicial, calma.
        jogo.audio.mundo.atualizar({ perigo: 0, lugar: 'aberto', agua: 0, fogo: 0, chuva: 0, vento: 0 });
        return;
      }
      const p = h.body;
      const esp = espacoDo(jogo);
      const fora = !esp;

      // Bioma: dentro de um espaço as coordenadas são locais; fica o bioma de onde o jogador entrou.
      if (fora) ultimoBioma = jogo.world.biomaAt(p.x, p.z);
      const naAldeia = fora && VILLAGE_IDS.some((id) => Math.hypot(p.x - VILLAGES[id].x, p.z - VILLAGES[id].z) <= VILLAGES[id].radius + ALDEIA_FOLGA);
      const lugar = lugarDoEspaco(esp, naAldeia);

      lento += dt;
      if (lento >= AMOSTRA_LENTA) {
        lento = 0;
        amostrar(jogo, h, fora);
      }

      // Perigo: selvagens caçando perto, o mais perto, a vida do monstro e o chefe.
      const players = jogo.screens.map((x) => ({ x: x.body.x, z: x.body.z }));
      const ameacas = threatCount(jogo.combat.wilds, players);
      let maisPerto = Infinity;
      for (const w of jogo.combat.wilds) {
        if (w.mode !== 'perseguir' && w.mode !== 'preparar') continue;
        const d = Math.hypot(w.x - p.x, w.z - p.z);
        if (d <= THREAT_RADIUS && d < maisPerto) maisPerto = d;
      }
      const m = s.monster;
      const chefe = jogo.net?.joined ? !!jogo.net.boss : !!jogo.fight;
      let perigo = perigoDe({ ameacas, distanciaMaisPerto: maisPerto, vidaFracao: m.maxHp > 0 ? m.hp / m.maxHp : 1, chefe });
      if (jogo.rift) perigo = Math.max(perigo, 0.8);
      if (jogo.wave || jogo.duel) perigo = Math.max(perigo, 0.7);
      if (ameacas === 0 && jogo.moodTracker.mood === 'combate') perigo = Math.max(perigo, PERIGO_RESIDUAL);

      const fogo = fora
        ? Math.max(
            fogoSonoro(Math.hypot(p.x - CAMPFIRE.x, p.z - CAMPFIRE.z), FOGO_RAIO.fogueira),
            fogoSonoro(Math.hypot(p.x - FORGE.x, p.z - FORGE.z), FOGO_RAIO.forja) * 0.7,
          )
        : 0;
      const chuva = fora ? chuvaSonora(jogo.weather) : 0;

      // Voo (fase 30): o vento do voo rápido (`Hero.ventoDoVoo`, do sistema de voo) vale a cada quadro;
      // o da região e da altura vem das amostras lentas. Fica o maior dos dois.
      const ventoAgora = fora ? Math.min(1, Math.max(vento, h.ventoDoVoo)) : vento;
      jogo.audio.mundo.atualizar({ bioma: ultimoBioma, hora: hourOf(s.clock), lugar, perigo, agua, fogo, chuva, vento: ventoAgora });
      ultimo = { lugar, perigo, agua, fogo, chuva, vento: ventoAgora };

      // Fase do chefe (local e em rede): a fase que o motor recebeu mudou.
      const chefeSom = jogo.audio.mundo.estado.chefe;
      if (chefeSom && faseChefe !== null && chefeSom.fase > faseChefe) marcar(jogo, 'faseChefe');
      faseChefe = chefeSom ? chefeSom.fase : null;

      // Vitória e descoberta: os contadores do save subiram.
      const agora = progressoSonoro(s);
      if (progresso) {
        if (agora.vitorias > progresso.vitorias) marcar(jogo, 'vitoria');
        else if (agora.descobertas > progresso.descobertas) marcar(jogo, 'descoberta');
      }
      progresso = agora;
      // Entrar numa masmorra pela primeira vez nesta visita também é uma descoberta.
      const chaveEspaco = esp ? `${esp.tipo}:${esp.id}` : null;
      if (chaveEspaco !== espacoAntes && esp?.tipo === 'masmorra') marcar(jogo, 'descoberta');
      espacoAntes = chaveEspaco;

      // Vozes dos selvagens.
      for (const c of chamadosDosSelvagens(vistos, jogo.combat.wilds, relogio, p)) chamar(jogo, c.voz, c.call, c.x, c.z);

      // A voz do próprio monstro: dor quando apanha, alegria quando evolui.
      if (hpHeroi !== null && m.hp < hpHeroi - 0.5) chamar(jogo, m.speciesId, m.hp <= 0 ? 'desmaio' : 'dor', p.x, p.z, 0.7);
      if (especieHeroi !== null && m.speciesId !== especieHeroi) chamar(jogo, m.speciesId, 'feliz', p.x, p.z, 0.8);
      hpHeroi = m.hp;
      especieHeroi = m.speciesId;
    },

    dispose() {
      cancelar?.();
      cancelar = null;
    },

    estado() {
      return { ...ultimo, eventos, chamados, marcadores: [...marcadores] };
    },
  };
  return sistema;
}
