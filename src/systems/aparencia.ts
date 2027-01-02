import { ACESSORIOS, ENCAIXES, PADROES, type AcessorioId, type EncaixeId, type PadraoId, type ZonaCor } from '../data/aparencia';
import type { Genome, PartSlot } from '../data/body';
import { PART_SLOTS } from '../data/body';
import type { Profile } from './profile';
import { sanitizeAparencia, type Aparencia } from './extrasState';

import { t } from '../i18n';
/**
 * Regras do editor de aparência (fase 36). A aparência troca só as cores, o padrão e os acessórios: a forma,
 * as partes e o rosto continuam vindo do genoma. Acessórios e alguns padrões saem de conquistas do perfil.
 */

export const aparenciaPadrao = (): Aparencia => ({ cores: {}, padrao: 'liso', corPadrao: 0x3b3f4a, intensidade: 0.6, acessorios: {} });

export const acessorioLiberado = (p: Profile, id: AcessorioId): boolean => !!p.unlocked[ACESSORIOS[id].fonte];
export const padraoLiberado = (p: Profile, id: PadraoId): boolean => !PADROES[id].fonte || !!p.unlocked[PADROES[id].fonte!];

/** O que a aparência precisa além da paleta: tinta por parte, padrão e acessórios (para o modelo 3D). */
export interface DetalhesVisuais {
  partes: Partial<Record<PartSlot, number>>;
  padrao: { id: PadraoId; cor: number; intensidade: number } | null;
  acessorios: Array<{ encaixe: EncaixeId; id: AcessorioId; cor: number }>;
}

/** Troca a paleta do genoma pelas cores escolhidas. Sem aparência (null), o genoma volta como veio. */
export function aplicarAparencia(g: Genome, ap: Aparencia | null): Genome {
  if (!ap) return g;
  const c = ap.cores;
  const palette = {
    body: c.corpo ?? g.palette.body,
    belly: c.barriga ?? g.palette.belly,
    accent: c.detalhe ?? g.palette.accent,
    core: c.nucleo ?? g.palette.core,
  };
  const tint: Partial<Record<PartSlot, number>> = {};
  for (const slot of PART_SLOTS) if (c[slot] !== undefined) tint[slot] = c[slot];
  return { ...g, palette, glow: c.nucleo ?? g.glow, ...(Object.keys(tint).length ? { tint } : {}) };
}

export function detalhesVisuais(ap: Aparencia | null): DetalhesVisuais {
  if (!ap) return { partes: {}, padrao: null, acessorios: [] };
  const partes: DetalhesVisuais['partes'] = {};
  for (const slot of PART_SLOTS) if (ap.cores[slot] !== undefined) partes[slot] = ap.cores[slot];
  return {
    partes,
    padrao: ap.padrao === 'liso' ? null : { id: ap.padrao, cor: ap.corPadrao, intensidade: ap.intensidade },
    acessorios: ENCAIXES.filter((e) => ap.acessorios[e]).map((e) => ({ encaixe: e, id: ap.acessorios[e]!, cor: ACESSORIOS[ap.acessorios[e]!].cor })),
  };
}

/** Pinta uma zona (null = volta à cor do genoma). */
export function pintar(ap: Aparencia, zona: ZonaCor, cor: number | null): Aparencia {
  const cores = { ...ap.cores };
  if (cor === null) delete cores[zona];
  else cores[zona] = cor;
  return sanitizeAparencia({ ...ap, cores })!;
}

/** Escolhe um padrão; recusa o que ainda está preso a uma conquista. */
export function escolherPadrao(ap: Aparencia, p: Profile, id: PadraoId): { ok: boolean; ap: Aparencia; motivo?: string } {
  if (!padraoLiberado(p, id)) return { ok: false, ap, motivo: t('sistemas.aparencia.escolherPadrao.padrao_ainda_nao_liberado') };
  return { ok: true, ap: { ...ap, padrao: id } };
}

/** Veste ou tira um acessório no encaixe dele; recusa o que não foi ganho. */
export function vestir(ap: Aparencia, p: Profile, id: AcessorioId | null, encaixe?: EncaixeId): { ok: boolean; ap: Aparencia; motivo?: string } {
  const acessorios = { ...ap.acessorios };
  if (id === null) {
    if (encaixe) delete acessorios[encaixe];
    return { ok: true, ap: { ...ap, acessorios } };
  }
  if (!acessorioLiberado(p, id)) return { ok: false, ap, motivo: t('sistemas.aparencia.vestir.ganhe_conquista_usar') };
  const slot = ACESSORIOS[id].encaixe;
  if (acessorios[slot] === id) delete acessorios[slot];
  else acessorios[slot] = id;
  return { ok: true, ap: { ...ap, acessorios } };
}

/** Tira o que o perfil não libera mais (outro aparelho, perfil apagado). */
export function limparPresos(ap: Aparencia, p: Profile): Aparencia {
  const acessorios: Aparencia['acessorios'] = {};
  for (const e of ENCAIXES) {
    const id = ap.acessorios[e];
    if (id && acessorioLiberado(p, id)) acessorios[e] = id;
  }
  return { ...ap, acessorios, padrao: padraoLiberado(p, ap.padrao) ? ap.padrao : 'liso' };
}

export const aparenciaIgual = (a: Aparencia | null, b: Aparencia | null): boolean => JSON.stringify(a) === JSON.stringify(b);
