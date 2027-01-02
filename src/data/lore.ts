import type { BossId } from './bosses';
import type { VillageId, TotemId } from './places';
import type { ReceitaId } from './receitas';
import type { WildSpeciesId } from './wild';

import { L, ativarTextos } from '../i18n';
/**
 * Diário de lore (fase 37): páginas que se abrem no bestiário, nas ruínas, nas masmorras, nas aldeias e na
 * campanha. Texto original. As masmorras são do agente MAPA: ele chama desbloquearLore com o id da página.
 */
export type CapituloLore = 'criaturas' | 'guardioes' | 'ruinas' | 'masmorras' | 'aldeias' | 'circulo';
export const CAPITULOS: Record<CapituloLore, string> = {
  criaturas: L('lore.lore.capitulos.criaturas'),
  guardioes: L('lore.lore.capitulos.guardioes'),
  ruinas: L('lore.lore.capitulos.ruinas'),
  masmorras: L('lore.lore.capitulos.masmorras'),
  aldeias: L('lore.lore.capitulos.aldeias'),
  circulo: L('lore.lore.capitulos.circulo'),
};

export type FonteLore =
  | { tipo: 'criatura'; especie: WildSpeciesId; derrotados: number }
  | { tipo: 'chefe'; boss: BossId }
  | { tipo: 'totem'; totem: TotemId }
  | { tipo: 'aldeia'; village: VillageId }
  | { tipo: 'missao'; quest: string }
  /** Aberta pelo jogo (masmorras): desbloquearLore(s, id). */
  | { tipo: 'evento' };

export interface LoreDef {
  id: string;
  capitulo: CapituloLore;
  titulo: string;
  texto: string;
  /** Onde achar, mostrado enquanto a página está fechada. */
  pista: string;
  fonte: FonteLore;
  /** Uma receita aprendida ao ler. */
  receita?: ReceitaId;
}

const p = (d: LoreDef): LoreDef => d;

export const LORE: readonly LoreDef[] = [
  // ---------- Criaturas ----------
  p({
    id: 'criatura:rasteiro',
    capitulo: 'criaturas',
    titulo: L('lore.lore.0.titulo'),
    texto: L('lore.lore.0.texto'),
    pista: L('lore.lore.0.pista'),
    fonte: { tipo: 'criatura', especie: 'rasteiro', derrotados: 5 },
    receita: 'pocaoCoruja',
  }),
  p({
    id: 'criatura:geadinho',
    capitulo: 'criaturas',
    titulo: L('lore.lore.1.titulo'),
    texto: L('lore.lore.1.texto'),
    pista: L('lore.lore.1.pista'),
    fonte: { tipo: 'criatura', especie: 'geadinho', derrotados: 5 },
    receita: 'pocaoFolego',
  }),
  p({
    id: 'criatura:escaldante',
    capitulo: 'criaturas',
    titulo: L('lore.lore.2.titulo'),
    texto: L('lore.lore.2.texto'),
    pista: L('lore.lore.2.pista'),
    fonte: { tipo: 'criatura', especie: 'escaldante', derrotados: 5 },
  }),
  // ---------- Guardiões ----------
  p({
    id: 'chefe:guardiaoVale',
    capitulo: 'guardioes',
    titulo: L('lore.lore.3.titulo'),
    texto: L('lore.lore.3.texto'),
    pista: L('lore.lore.3.pista'),
    fonte: { tipo: 'chefe', boss: 'guardiaoVale' },
  }),
  p({
    id: 'chefe:guardiaoGelo',
    capitulo: 'guardioes',
    titulo: L('lore.lore.4.titulo'),
    texto: L('lore.lore.4.texto'),
    pista: L('lore.lore.4.pista'),
    fonte: { tipo: 'chefe', boss: 'guardiaoGelo' },
  }),
  p({
    id: 'chefe:guardiaoBrasa',
    capitulo: 'guardioes',
    titulo: L('lore.lore.5.titulo'),
    texto: L('lore.lore.5.texto'),
    pista: L('lore.lore.5.pista'),
    fonte: { tipo: 'chefe', boss: 'guardiaoBrasa' },
  }),
  p({
    id: 'chefe:vazio',
    capitulo: 'guardioes',
    titulo: L('lore.lore.6.titulo'),
    texto: L('lore.lore.6.texto'),
    pista: L('lore.lore.6.pista'),
    fonte: { tipo: 'chefe', boss: 'vazio' },
  }),
  // ---------- Ruínas ----------
  p({
    id: 'ruina:ruinaNorte',
    capitulo: 'ruinas',
    titulo: L('lore.lore.7.titulo'),
    texto: L('lore.lore.7.texto'),
    pista: L('lore.lore.7.pista'),
    fonte: { tipo: 'totem', totem: 'ruinaNorte' },
  }),
  p({
    id: 'ruina:ruinaOeste',
    capitulo: 'ruinas',
    titulo: L('lore.lore.8.titulo'),
    texto: L('lore.lore.8.texto'),
    pista: L('lore.lore.8.pista'),
    fonte: { tipo: 'totem', totem: 'ruinaOeste' },
  }),
  p({
    id: 'ruina:ruinaSul',
    capitulo: 'ruinas',
    titulo: L('lore.lore.9.titulo'),
    texto: L('lore.lore.9.texto'),
    pista: L('lore.lore.9.pista'),
    fonte: { tipo: 'totem', totem: 'ruinaSul' },
  }),
  p({
    id: 'ruina:cumeNorte',
    capitulo: 'ruinas',
    titulo: L('lore.lore.10.titulo'),
    texto: L('lore.lore.10.texto'),
    pista: L('lore.lore.10.pista'),
    fonte: { tipo: 'totem', totem: 'cumeNorte' },
  }),
  p({
    id: 'ruina:dunasLeste',
    capitulo: 'ruinas',
    titulo: L('lore.lore.11.titulo'),
    texto: L('lore.lore.11.texto'),
    pista: L('lore.lore.11.pista'),
    fonte: { tipo: 'totem', totem: 'dunasLeste' },
  }),
  p({
    id: 'ruina:margemOeste',
    capitulo: 'ruinas',
    titulo: L('lore.lore.12.titulo'),
    texto: L('lore.lore.12.texto'),
    pista: L('lore.lore.12.pista'),
    fonte: { tipo: 'totem', totem: 'margemOeste' },
  }),
  // ---------- Aldeias ----------
  p({
    id: 'aldeia:vale',
    capitulo: 'aldeias',
    titulo: L('lore.lore.13.titulo'),
    texto: L('lore.lore.13.texto'),
    pista: L('lore.lore.13.pista'),
    fonte: { tipo: 'aldeia', village: 'vale' },
  }),
  p({
    id: 'aldeia:geada',
    capitulo: 'aldeias',
    titulo: L('lore.lore.14.titulo'),
    texto: L('lore.lore.14.texto'),
    pista: L('lore.lore.14.pista'),
    fonte: { tipo: 'aldeia', village: 'geada' },
  }),
  p({
    id: 'aldeia:oasis',
    capitulo: 'aldeias',
    titulo: L('lore.lore.15.titulo'),
    texto: L('lore.lore.15.texto'),
    pista: L('lore.lore.15.pista'),
    fonte: { tipo: 'aldeia', village: 'oasis' },
  }),
  // ---------- Masmorras (o agente MAPA abre) ----------
  p({
    id: 'masmorra:porta',
    capitulo: 'masmorras',
    titulo: L('lore.lore.16.titulo'),
    texto: L('lore.lore.16.texto'),
    pista: L('lore.lore.16.pista'),
    fonte: { tipo: 'evento' },
  }),
  p({
    id: 'masmorra:eco',
    capitulo: 'masmorras',
    titulo: L('lore.lore.17.titulo'),
    texto: L('lore.lore.17.texto'),
    pista: L('lore.lore.17.pista'),
    fonte: { tipo: 'evento' },
  }),
  p({
    id: 'masmorra:raiz',
    capitulo: 'masmorras',
    titulo: L('lore.lore.18.titulo'),
    texto: L('lore.lore.18.texto'),
    pista: L('lore.lore.18.pista'),
    fonte: { tipo: 'evento' },
  }),
  p({
    id: 'masmorra:cristal',
    capitulo: 'masmorras',
    titulo: L('lore.lore.19.titulo'),
    texto: L('lore.lore.19.texto'),
    pista: L('lore.lore.19.pista'),
    fonte: { tipo: 'evento' },
  }),
  // ---------- O Círculo (campanha dos atos 4 e 5) ----------
  p({
    id: 'circulo:eco',
    capitulo: 'circulo',
    titulo: L('lore.lore.20.titulo'),
    texto: L('lore.lore.20.texto'),
    pista: L('lore.lore.20.pista'),
    fonte: { tipo: 'missao', quest: 'c4_silencio' },
  }),
  p({
    id: 'circulo:anel',
    capitulo: 'circulo',
    titulo: L('lore.lore.21.titulo'),
    texto: L('lore.lore.21.texto'),
    pista: L('lore.lore.21.pista'),
    fonte: { tipo: 'missao', quest: 'c4_circulo' },
  }),
  p({
    id: 'circulo:fome',
    capitulo: 'circulo',
    titulo: L('lore.lore.22.titulo'),
    texto: L('lore.lore.22.texto'),
    pista: L('lore.lore.22.pista'),
    fonte: { tipo: 'missao', quest: 'c4_eco' },
  }),
  p({
    id: 'circulo:coracao',
    capitulo: 'circulo',
    titulo: L('lore.lore.23.titulo'),
    texto: L('lore.lore.23.texto'),
    pista: L('lore.lore.23.pista'),
    fonte: { tipo: 'missao', quest: 'c5_chamado' },
  }),
  p({
    id: 'circulo:escolha',
    capitulo: 'circulo',
    titulo: L('lore.lore.24.titulo'),
    texto: L('lore.lore.24.texto'),
    pista: L('lore.lore.24.pista'),
    fonte: { tipo: 'missao', quest: 'c5_coracao' },
  }),
];

export const LORE_MAP = new Map(LORE.map((d) => [d.id, d]));
export const isLoreId = (v: unknown): v is string => typeof v === 'string' && LORE_MAP.has(v);

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(CAPITULOS, LORE, LORE_MAP);
