/**
 * Ligação do som ao jogo (integração da fase 29): as regras puras que o sistema de áudio
 * (`src/jogo/sistemas/audio.ts`) usa a cada quadro. Sem Web Audio e sem Three.js, para o teste
 * rodar no Node. O sistema lê o estado do jogo, passa por estas funções e chama o motor.
 */
import type { ElementId } from '../data/elements';
import type { PlaceKind } from '../data/soundscapes';
import { REACOES } from '../data/reacoes';
import type { EventoCombate2, Ref } from '../systems/eventosCombate';
import type { StingerKind } from './composer';
import type { CreatureCall } from './creatureVoice';
import type { Combate2Som } from './soundProfiles';

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/**
 * Pan estéreo de um som em (dx, dz) em relação ao jogador, visto pela câmera.
 * A câmera (cameraRig) fica em +sin/cos(yaw) do alvo e olha para o lado oposto; a direita dela é (cos yaw, -sin yaw).
 */
export function panDe(yaw: number, dx: number, dz: number): number {
  const d = Math.hypot(dx, dz);
  if (d < 0.5) return 0;
  const p = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / d;
  // Nunca 100% num lado só: fica natural nos fones.
  return Math.max(-0.85, Math.min(0.85, p));
}

// ---------- Vozes de criatura pelos estados dos selvagens ----------

/** O que o sistema guarda de cada selvagem entre um quadro e outro. */
export interface SelvagemVisto {
  mode: string;
  hp: number;
  /** Relógio do último chamado de dor (para não repetir a cada tique de veneno). */
  dorEm: number;
}

/** O mínimo de um selvagem para o som (o `WildState` serve). */
export interface SelvagemSom {
  id: number;
  species: string;
  boss: string | null;
  mode: string;
  hp: number;
  x: number;
  z: number;
}

export interface Chamado {
  id: number;
  voz: string;
  call: CreatureCall;
  x: number;
  z: number;
}

/** Intervalo mínimo entre dois gemidos de dor do mesmo selvagem (s). */
export const DOR_INTERVALO = 0.45;
/** Selvagens além desta distância do jogador não chamam (m). */
export const CHAMADO_ALCANCE = 40;
/** No máximo tantos chamados novos por quadro (um bando inteiro avisando ao mesmo tempo vira ruído). */
export const CHAMADOS_POR_QUADRO = 3;

/**
 * Compara os selvagens com o quadro anterior e devolve os chamados novos: alerta (começou a caçar),
 * ataque (preparando a mordida), dor (perdeu vida) e desmaio (caiu). Atualiza `vistos` no lugar.
 * Selvagem que aparece agora só entra na memória (nascer não faz barulho).
 */
export function chamadosDosSelvagens(
  vistos: Map<number, SelvagemVisto>,
  selvagens: readonly SelvagemSom[],
  agora: number,
  ouvinte: { x: number; z: number },
): Chamado[] {
  const out: Chamado[] = [];
  const vivos = new Set<number>();
  for (const w of selvagens) {
    vivos.add(w.id);
    const antes = vistos.get(w.id);
    if (!antes) {
      vistos.set(w.id, { mode: w.mode, hp: w.hp, dorEm: -Infinity });
      continue;
    }
    let call: CreatureCall | null = null;
    if (w.mode === 'morto' && antes.mode !== 'morto') call = 'desmaio';
    else if (w.mode !== 'morto') {
      if (w.mode === 'preparar' && antes.mode !== 'preparar') call = 'ataque';
      else if (w.hp < antes.hp - 1e-6 && agora - antes.dorEm >= DOR_INTERVALO) {
        call = 'dor';
        antes.dorEm = agora;
      } else if (w.mode === 'perseguir' && (antes.mode === 'vagar' || antes.mode === 'voltar')) call = 'alerta';
    }
    antes.mode = w.mode;
    antes.hp = w.hp;
    if (!call) continue;
    if (Math.hypot(w.x - ouvinte.x, w.z - ouvinte.z) > CHAMADO_ALCANCE) continue;
    out.push({ id: w.id, voz: w.boss ?? w.species, call, x: w.x, z: w.z });
  }
  for (const id of [...vistos.keys()]) if (!vivos.has(id)) vistos.delete(id);
  // Desmaio e ataque valem mais que dor e alerta quando há muitos de uma vez.
  const peso: Record<CreatureCall, number> = { desmaio: 0, ataque: 1, dor: 2, alerta: 3, ocioso: 4, feliz: 5 };
  out.sort((a, b) => peso[a.call] - peso[b.call]);
  return out.slice(0, CHAMADOS_POR_QUADRO);
}

// ---------- Eventos do Combate 2.0 ----------

/** O que um evento do Combate 2.0 pede ao som. */
export interface RespostaSonora {
  som?: Combate2Som;
  /** Timbres de elemento que tocam logo depois (as duas metades de uma reação). */
  elementos?: ElementId[];
  /** Chamado da criatura envolvida (o sistema acha a espécie e a posição pelo id). */
  chamado?: { ref: Ref; call: CreatureCall };
  marcador?: StingerKind;
  /** Segundos em que a música abaixa (câmera lenta, fúria do chefe). */
  abaixar?: number;
}

const AVISO: Record<'aparavel' | 'esquivavel' | 'area', Combate2Som> = {
  aparavel: 'avisoAparavel',
  esquivavel: 'avisoEsquivavel',
  area: 'avisoArea',
};

/** Tradução de cada evento do Combate 2.0 em som. Eventos sem som (o quadro ativo, o hitstop) dão `null`. */
export function respostaAoCombate2(e: EventoCombate2): RespostaSonora | null {
  switch (e.tipo) {
    case 'golpe':
      return { som: e.pesado ? 'golpePesado' : 'golpeLeve' };
    case 'aparoPerfeito':
      return { som: 'aparoPerfeito', ...(e.atacante && e.atacante.lado === 'selvagem' ? { chamado: { ref: e.atacante, call: 'dor' as const } } : {}) };
    case 'guarda':
      return { som: 'guarda' };
    case 'aparoNoVazio':
      return { som: 'aparoNoVazio' };
    case 'esquivaPerfeita':
      return { som: 'esquivaPerfeita' };
    case 'cameraLenta':
      return { abaixar: Math.max(0.2, e.ms / 1000 + 0.3) };
    case 'contraGolpe':
      return { som: 'contraGolpe' };
    case 'posturaQuebrada':
      return { som: 'posturaQuebrada', ...(e.alvo.lado === 'selvagem' ? { chamado: { ref: e.alvo, call: 'dor' as const } } : {}) };
    case 'reacao':
      return { som: 'reacao', elementos: [...REACOES[e.reacao].par] };
    case 'aviso':
      return { som: AVISO[e.defesa], ...(e.origem.lado === 'selvagem' ? { chamado: { ref: e.origem, call: 'ataque' as const } } : {}) };
    case 'papel':
      if (e.acao === 'ordem') return { chamado: { ref: e.ator, call: 'alerta' } };
      if (e.acao === 'moralQuebrada' || e.acao === 'fuga') return { chamado: { ref: e.ator, call: 'dor' } };
      return null;
    case 'chefe':
      switch (e.acao) {
        case 'fase':
          return { marcador: 'faseChefe' };
        case 'furia':
          return { abaixar: 1.2 };
        case 'escudoQuebrado':
        case 'espelhoQuebrado':
        case 'guardaQuebrada':
          return { som: 'posturaQuebrada' };
        case 'exposto':
          return { som: 'contraGolpe' };
        default:
          return null;
      }
    case 'golpeAtivo':
    case 'hitstop':
    case 'marcaElemental':
      return null;
  }
}

// ---------- Marcadores de vitória e descoberta pelo progresso salvo ----------

/** O pedaço do save que conta vitórias e descobertas. */
export interface ProgressoLido {
  world: {
    bossWins: Partial<Record<string, number>>;
    chefes?: Partial<Record<string, number>>;
    defended: readonly string[];
    rift: { best: number };
    totems: readonly string[];
    villages: readonly string[];
    reacoes?: readonly string[];
  };
  mundo?: { masmorras: Partial<Record<string, { feita: boolean }>> };
  monster: { explored?: readonly string[] };
}

const soma = (r: Partial<Record<string, number>> | undefined): number => Object.values(r ?? {}).reduce<number>((a, n) => a + (n ?? 0), 0);

/**
 * Dois contadores que só sobem: vitórias (chefes, aldeias defendidas, Fendas, masmorras concluídas)
 * e descobertas (totens, aldeias, biomas, reações novas). Quando sobem, toca o marcador.
 */
export function progressoSonoro(s: ProgressoLido): { vitorias: number; descobertas: number } {
  const w = s.world;
  const masmorras = Object.values(s.mundo?.masmorras ?? {}).filter((m) => m?.feita).length;
  return {
    vitorias: soma(w.bossWins) + soma(w.chefes) + w.defended.length + w.rift.best + masmorras,
    descobertas: w.totems.length + w.villages.length + (w.reacoes?.length ?? 0) + (s.monster.explored?.length ?? 0),
  };
}

// ---------- Camadas do ambiente ----------

/** Força do vento (m/s, `atmosferaEm`) e altura de voo (m) para a camada de vento, 0 a 1. */
export function ventoSonoro(forca: number, altitude = 0): number {
  return clamp01((forca - 2) / 10 + Math.max(0, altitude - 4) / 40);
}

/** Fogo perto: 1 encostado, some em `raio` metros (fogueira ~14 m, forja ~8 m). */
export function fogoSonoro(distancia: number, raio: number): number {
  if (!(raio > 0)) return 0;
  const t = clamp01(1 - distancia / raio);
  return t * t;
}

/** Chuva do clima atual para a camada de chuva (neve e areia não pingam; a areia venta). */
export function chuvaSonora(clima: string): number {
  return clima === 'chuva' ? 1 : 0;
}

/** Vento extra do clima (tempestade de areia e nevasca). */
export function ventoDoClima(clima: string): number {
  return clima === 'areia' ? 0.6 : clima === 'neve' ? 0.25 : 0;
}

/** Fração de pontos de água numa roda em volta do jogador (as amostras vêm do sistema). */
export function aguaSonora(amostrasNaAgua: number, total: number, dentroDaAgua: boolean): number {
  if (dentroDaAgua) return 1;
  return total > 0 ? clamp01((amostrasNaAgua / total) * 1.4) : 0;
}

/** O espaço em que o jogador está (MAPA) vira o lugar do som. */
export function lugarDoEspaco(espaco: { tipo: 'masmorra' | 'casa' | 'toca' } | null, naAldeia: boolean): PlaceKind {
  if (espaco?.tipo === 'masmorra') return 'masmorra';
  if (espaco) return 'interior';
  return naAldeia ? 'aldeia' : 'aberto';
}
