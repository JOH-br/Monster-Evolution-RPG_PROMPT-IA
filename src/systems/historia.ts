import { clamp } from '../core/math';
import {
  CENAS,
  EPILOGO_ALDEIA,
  EPILOGO_ECO,
  FINAIS,
  QUEST_FINAL,
  QUESTS_ECO,
  QUESTS_FRAGMENTO,
  type CenaDef,
  type EfeitoCena,
  type Falante,
  type FinalId,
} from '../data/historia';
import { VILLAGE_IDS, type VillageId } from '../data/places';
import type { QuestChoiceOption, QuestDef } from '../data/quests';
import type { Session } from './session';

import { t as tr, L, ativarTextos } from '../i18n';
/**
 * Regras da campanha dos atos 4 e 5 (fase 37): as duas contagens que decidem o final, as condições das
 * opções de escolha, o registro do final (que fica no save) e o diretor de cenas de câmera (puro).
 */

// ---------- Variáveis do final ----------

/** Quantos chefes entregaram o fragmento ao Círculo (0 a 3). */
export const fragmentos = (s: Session): number => VILLAGE_IDS.filter((v) => s.world.choices[QUESTS_FRAGMENTO[v]] === 1).length;
/** Quantas vezes o Eco foi poupado (0 a 2). */
export const misericordia = (s: Session): number => QUESTS_ECO.filter((id) => s.world.choices[id] === 0).length;
/** Quantas vezes o Eco foi dissipado (0 a 2). */
export const dissipado = (s: Session): number => QUESTS_ECO.filter((id) => s.world.choices[id] === 1).length;

/** As condições que as opções de escolha podem pedir (QuestChoiceOption.cond). */
export const CONDICOES: Record<string, { texto: string; ok: (s: Session) => boolean }> = {
  fragmentosMuitos: { texto: L('sistemas.historia.condicoes.fragmentosMuitos.texto'), ok: (s) => fragmentos(s) >= 2 },
  fragmentosPoucos: { texto: L('sistemas.historia.condicoes.fragmentosPoucos.texto'), ok: (s) => fragmentos(s) <= 1 },
  ecoPoupadoSempre: { texto: L('sistemas.historia.condicoes.ecoPoupadoSempre.texto'), ok: (s) => misericordia(s) === 2 },
};

export const condicaoOk = (s: Session, cond: string | undefined): boolean => !cond || (CONDICOES[cond]?.ok(s) ?? false);

/** As opções de uma escolha, com a marca de aberta ou fechada (para a tela desenhar as fechadas apagadas). */
export function opcoesDisponiveis(s: Session, d: QuestDef): Array<{ option: QuestChoiceOption; index: number; aberta: boolean; motivo: string | null }> {
  return (d.choice?.options ?? []).map((option, index) => {
    const aberta = condicaoOk(s, option.cond);
    return { option, index, aberta, motivo: aberta ? null : (CONDICOES[option.cond!]?.texto ?? tr('sistemas.historia.opcoesDisponiveis.fechada')) };
  });
}

// ---------- O final ----------

/** Registra o final escolhido nesta volta (chamado pela entrega da missão final). */
export function registrarFinal(s: Session, final: FinalId): void {
  const h = s.extras.historia;
  h.final = final;
  h.ciclo = s.world.ng;
  if (!h.vistos.includes(final)) h.vistos.push(final);
}

/** O final desta volta do NG+ (o de uma volta anterior não conta). */
export const finalAtual = (s: Session): FinalId | null => (s.extras.historia.final && s.extras.historia.ciclo === s.world.ng ? s.extras.historia.final : null);

export const campanhaTerminada = (s: Session): boolean => s.world.quests[QUEST_FINAL]?.state === 'entregue' && finalAtual(s) !== null;

export function cenaDoFinal(s: Session): CenaDef | null {
  const f = finalAtual(s);
  return f ? CENAS[FINAIS[f].cena] : null;
}

/** O epílogo: o resumo do final, uma linha por aldeia (o fragmento ficou ou foi) e uma do Eco. */
export function epilogo(s: Session): string[] {
  const f = finalAtual(s);
  if (!f) return [];
  const linhas = [FINAIS[f].resumo];
  for (const v of VILLAGE_IDS as readonly VillageId[])
    linhas.push(s.world.choices[QUESTS_FRAGMENTO[v]] === 1 ? EPILOGO_ALDEIA[v].foi : EPILOGO_ALDEIA[v].ficou);
  const m = misericordia(s);
  const d = dissipado(s);
  linhas.push(m === 2 ? EPILOGO_ECO.poupado : d === 2 ? EPILOGO_ECO.dissipado : EPILOGO_ECO.misto);
  return linhas;
}

// ---------- Diretor de cenas ----------

export interface PoseCena {
  cam: [number, number, number];
  alvo: [number, number, number];
  fala: { quem: Falante; texto: string } | null;
  efeito: EfeitoCena | null;
  /** 0 a 1 dentro da tomada (para o efeito). */
  fase: number;
  tomada: number;
  fim: boolean;
}

export interface CenaEmCurso {
  cena: CenaDef;
  t: number;
  /** De onde a câmera partiu (a câmera do jogo no começo). */
  de: { cam: [number, number, number]; alvo: [number, number, number] };
}

export function iniciarCena(cena: CenaDef, camAtual: [number, number, number], alvoAtual: [number, number, number]): CenaEmCurso {
  return { cena, t: 0, de: { cam: [...camAtual], alvo: [...alvoAtual] } };
}

export const duracaoCena = (c: CenaDef): number => c.tomadas.reduce((n, t) => n + t.dur, 0);

/** Suaviza o começo e o fim de cada movimento. */
const suave = (x: number): number => x * x * (3 - 2 * x);
const mix = (a: [number, number, number], b: [number, number, number], k: number): [number, number, number] =>
  k >= 1 ? [b[0], b[1], b[2]] : [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

/** A pose num instante: a câmera vai da tomada anterior até a atual na primeira metade da tomada e segura. */
export function poseEm(c: CenaEmCurso, t: number): PoseCena {
  const total = duracaoCena(c.cena);
  const tt = clamp(t, 0, total);
  let inicio = 0;
  let prev = c.de;
  for (let i = 0; i < c.cena.tomadas.length; i++) {
    const tom = c.cena.tomadas[i];
    const ultimo = i === c.cena.tomadas.length - 1;
    if (tt < inicio + tom.dur || ultimo) {
      const fase = tom.dur > 0 ? clamp((tt - inicio) / tom.dur, 0, 1) : 1;
      const k = suave(clamp(fase * 2, 0, 1));
      return {
        cam: mix(prev.cam, tom.cam, k),
        alvo: mix(prev.alvo, tom.alvo, k),
        fala: tom.fala ?? null,
        efeito: tom.efeito ?? null,
        fase,
        tomada: i,
        fim: t >= total,
      };
    }
    inicio += tom.dur;
    prev = { cam: tom.cam, alvo: tom.alvo };
  }
  return { cam: [...c.de.cam], alvo: [...c.de.alvo], fala: null, efeito: null, fase: 1, tomada: 0, fim: true };
}

/** Avança a cena. Devolve a pose nova; `fim` avisa que acabou. */
export function passoCena(c: CenaEmCurso, dt: number): PoseCena {
  c.t += Math.max(0, dt);
  return poseEm(c, c.t);
}

/** Pular: vai direto para o fim. */
export function pularCena(c: CenaEmCurso): PoseCena {
  c.t = duracaoCena(c.cena);
  return poseEm(c, c.t);
}

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(CONDICOES);
