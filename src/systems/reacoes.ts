/**
 * Reações entre elementos (fase 32, §14). A marca fica num registro à parte (por id do alvo), sem mudar o
 * WildState: um golpe com elemento marca o alvo; outro elemento na marca dispara a reação do par
 * (data/reacoes). Pure: sem three, testável no Node.
 */
import type { ElementId } from '../data/elements';
import { CAMPOS, MARCA_MS, REACOES, reacaoDoPar, type CampoId, type ReacaoDef, type ReacaoId } from '../data/reacoes';
import { applyEffect, type WildState } from './wild';
import { elementCombo, type Combo } from './status';
import type { EventoCombate2, Ref } from './eventosCombate';

export interface Marca {
  elemento: ElementId;
  ate: number;
}

/** Marcas vivas por id do alvo. */
export type RegistroMarcas = Map<number, Marca>;
export const novoRegistro = (): RegistroMarcas => new Map();

/** A marca do alvo agora (null se não tem ou se venceu). */
export function marcaDe(reg: RegistroMarcas, id: number, agora: number): Marca | null {
  const m = reg.get(id);
  if (!m) return null;
  if (agora >= m.ate) {
    reg.delete(id);
    return null;
  }
  return m;
}

/** Marca o alvo (ou renova a marca do mesmo elemento). Um chefe pode ter marca que não vence: `ms = Infinity`. */
export function marcar(reg: RegistroMarcas, id: number, elemento: ElementId, agora: number, ms = MARCA_MS): void {
  reg.set(id, { elemento, ate: agora + ms });
}

/**
 * Um golpe de `elemento` chega no alvo `id`. Sem marca ou com marca do mesmo elemento: marca (ou renova) e não
 * há reação. Com marca de outro elemento: a marca é consumida e devolve a reação do par.
 */
export function reagir(reg: RegistroMarcas, alvo: Ref, elemento: ElementId | null, agora: number): { reacao: ReacaoDef | null; eventos: EventoCombate2[] } {
  const out: EventoCombate2[] = [];
  if (!elemento) return { reacao: null, eventos: out };
  const m = marcaDe(reg, alvo.id, agora);
  if (!m || m.elemento === elemento) {
    marcar(reg, alvo.id, elemento, agora);
    out.push({ tipo: 'marcaElemental', alvo, elemento });
    return { reacao: null, eventos: out };
  }
  reg.delete(alvo.id);
  return { reacao: reacaoDoPar(m.elemento, elemento), eventos: out };
}

export interface CampoAtivo {
  id: CampoId;
  x: number;
  z: number;
  raio: number;
  ate: number;
  /** Próximo tique. */
  tique: number;
  /** Poder do estado (como o `power` de applyEffect). */
  poder: number;
}

export interface ResultadoReacao {
  reacao: ReacaoDef;
  /** Multiplicador do dano do golpe que disparou. */
  mult: number;
  /** Vizinhos que levam parte do dano (fração em `area.fracao`). */
  atingidos: WildState[];
  /** Cura de quem disparou, em fração do dano. */
  curaAtacante: number;
  postura: number;
  /** Toda reação quebra escudo elemental de chefe. */
  quebraEscudo: true;
  dissipa: boolean;
  campo: CampoAtivo | null;
  eventos: EventoCombate2[];
}

const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

/**
 * Aplica o que a reação faz no alvo e nos vizinhos (estados, puxão, empurrão, marcas apagadas) e devolve o
 * resto para a cena (multiplicador do dano, área, cura, postura, campo). `vizinhos` pode incluir o alvo.
 */
export function aplicarReacao(
  reg: RegistroMarcas,
  d: ReacaoDef,
  alvo: WildState,
  vizinhos: readonly WildState[],
  poder: number,
  agora: number,
): ResultadoReacao {
  const outros = vizinhos.filter((w) => w !== alvo && w.mode !== 'morto');
  for (const e of d.estados) {
    const quem = e.raio > 0 ? [alvo, ...outros.filter((w) => dist(w, alvo) <= e.raio)] : [alvo];
    for (const w of quem) for (let i = 0; i < e.pilhas; i++) applyEffect(w, e.efeito, poder);
  }
  if (d.puxa) {
    for (const w of outros) {
      const dd = dist(w, alvo);
      if (dd > d.puxa || dd < 1e-6) continue;
      // Para a 1,2 m do alvo, na mesma direção de onde veio.
      const k = Math.min(1, 1.2 / dd);
      w.x = alvo.x + (w.x - alvo.x) * k;
      w.z = alvo.z + (w.z - alvo.z) * k;
    }
  }
  if (d.empurra) {
    for (const w of outros) {
      const dd = dist(w, alvo) || 1;
      if (dd > d.empurra) continue;
      w.knockX = ((w.x - alvo.x) / dd) * 9;
      w.knockZ = ((w.z - alvo.z) / dd) * 9;
    }
  }
  if (d.limpaMarcas) for (const w of [alvo, ...outros]) if (dist(w, alvo) <= d.limpaMarcas) reg.delete(w.id);
  const atingidos = d.area ? outros.filter((w) => dist(w, alvo) <= d.area!.raio) : [];
  const campo: CampoAtivo | null = d.campo ? { id: d.campo.id, x: alvo.x, z: alvo.z, raio: d.campo.raio, ate: agora + d.campo.ms, tique: agora, poder } : null;
  const raio = Math.max(d.area?.raio ?? 0, d.campo?.raio ?? 0, d.puxa ?? 0, d.empurra ?? 0, ...d.estados.map((e) => e.raio), 1);
  return {
    reacao: d,
    mult: d.mult,
    atingidos,
    curaAtacante: d.curaAtacante ?? 0,
    postura: d.postura ?? 0,
    quebraEscudo: true,
    dissipa: !!d.dissipa,
    campo,
    eventos: [{ tipo: 'reacao', reacao: d.id, alvo: { lado: 'selvagem', id: alvo.id }, x: alvo.x, z: alvo.z, raio }],
  };
}

/** Os campos no chão: põem o estado em quem está dentro a cada tique e somem no fim. */
export function passoCampos(campos: CampoAtivo[], alvos: readonly WildState[], agora: number): void {
  for (let i = campos.length - 1; i >= 0; i--) {
    const c = campos[i];
    if (agora >= c.ate) {
      campos.splice(i, 1);
      continue;
    }
    const def = CAMPOS[c.id];
    while (c.tique <= agora) {
      for (const w of alvos) if (w.mode !== 'morto' && dist(w, c) <= c.raio) applyEffect(w, def.efeito, c.poder);
      c.tique += def.tick;
    }
  }
}

/**
 * A regra única para a cena: primeiro a reação por marca; se não houve reação, vale a combinação antiga por
 * estado (elementCombo: Vapor de estado, Estilhaçar...). Assim um golpe nunca ganha os dois bônus.
 */
export function reacaoOuCombo(
  reg: RegistroMarcas,
  alvo: WildState,
  elemento: ElementId | null,
  agora: number,
): { reacao: ReacaoDef | null; combo: Combo | null; eventos: EventoCombate2[] } {
  const r = reagir(reg, { lado: 'selvagem', id: alvo.id }, elemento, agora);
  if (r.reacao) return { reacao: r.reacao, combo: null, eventos: r.eventos };
  return { reacao: null, combo: elementCombo(alvo, elemento), eventos: r.eventos };
}

export const nomeDaReacao = (id: ReacaoId): string => REACOES[id].nome;

/** Anota a reação no diário do mundo. Devolve true na primeira vez (a cena mostra "Reação descoberta!"). */
export function registrarReacao(w: { reacoes: ReacaoId[] }, id: ReacaoId): boolean {
  if (w.reacoes.includes(id)) return false;
  w.reacoes.push(id);
  return true;
}
