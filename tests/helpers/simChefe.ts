/**
 * Simulação das lutas contra os chefes novos (fase 32). Usa as regras puras de verdade: o combate2 do jogador
 * (aparar, esquiva perfeita, combos, contra-golpe), as reações por marca, a luta do chefe (systems/chefes) e o
 * dano de sempre (rollHit, elemento, resistência). O jogador é um perfil: quantas vezes tenta se defender e com
 * que precisão de tempo (média e desvio de quando aperta, em ms antes do impacto). As janelas reais decidem se
 * a defesa deu certo: por isso a janela maior do assistido ajuda de verdade.
 */
import { mulberry32, type Rng } from '../../src/core/rng';
import { passoDe } from '../../src/data/combate2';
import { CHEFES, type ChefeId } from '../../src/data/chefes';
import { SPELLS } from '../../src/data/spells';
import { critChance, elementMultiplier, ENERGY_REGEN, maxEnergyFor, meleePower, rollHit, spellPower, topElements } from '../../src/systems/combat';
import { comandar, gastarContra, novoLutador, passo, resolverImpacto, type Comando } from '../../src/systems/combate2';
import { heroi } from '../../src/systems/eventosCombate';
import { alvejavel, golpeNoChefe, iniciarLuta, passoChefe, responderImpacto } from '../../src/systems/chefes';
import { hatch, speciesOf } from '../../src/systems/monster';
import { addXp, xpToNext } from '../../src/systems/progression';
import { marcaDe, novoRegistro } from '../../src/systems/reacoes';
import { monsterResists, resistMult, resistsOf, wildBaseResists } from '../../src/systems/resistance';
import { emptyAffinity } from '../../src/data/elements';

export interface Perfil {
  nome: string;
  /** Chance de tentar se defender de cada acerto avisado. */
  tenta: number;
  /** Quando aperta: ms antes do impacto (média e desvio, normal). */
  media: number;
  desvio: number;
  /** Diante de golpe aparável: chance de aparar (o resto esquiva). */
  apara: number;
  /** A corrente que repete. */
  combo: string;
  magia: boolean;
  assistido: boolean;
}

export const PERFIS: Record<'atento' | 'casual' | 'casualSemAjuda' | 'parado', Perfil> = {
  /** Jogador atento: tenta quase sempre, aperta perto da hora. */
  atento: { nome: 'atento', tenta: 0.9, media: 90, desvio: 70, apara: 1, combo: 'LLP', magia: true, assistido: false },
  /** Quem só quer explorar, no modo assistido: tenta menos, aperta cedo e com pouca precisão, só golpe leve. */
  casual: { nome: 'casual', tenta: 0.7, media: 170, desvio: 130, apara: 0.5, combo: 'L', magia: true, assistido: true },
  /** O mesmo jogador casual, sem o modo assistido: mostra quanto o assistido ajuda. */
  casualSemAjuda: { nome: 'casual sem ajuda', tenta: 0.7, media: 170, desvio: 130, apara: 0.5, combo: 'L', magia: true, assistido: false },
  /** Joga como antes do Combate 2.0: nunca se defende e só usa o golpe leve (e as magias). Os chefes exigem as mecânicas novas. */
  parado: { nome: 'parado', tenta: 0, media: 0, desvio: 0, apara: 0, combo: 'L', magia: true, assistido: false },
};

const DT = 50;
const LIMITE_MS = 300_000;
/** Recarga da esquiva do game.ts (DODGE.cooldown). */
const RECARGA_ESQUIVA = 1100;

/** Normal (Box-Muller) com a semente da luta. */
function normal(rng: Rng, media: number, desvio: number): number {
  const u = Math.max(1e-9, rng());
  const v = rng();
  return media + desvio * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export interface ResultadoLuta {
  venceu: boolean;
  ms: number;
  aparos: number;
  esquivasPerfeitas: number;
  reacoes: number;
}

/** Uma luta do começo ao fim, uma vida só. */
export function lutaChefe(id: ChefeId, perfil: Perfil, seed: number, nivel = CHEFES[id].nivel): ResultadoLuta {
  const rng = mulberry32(seed);
  const def = CHEFES[id];
  const m = hatch('rubro', seed, 'bipede');
  while (m.level < nivel) addXp(m, xpToNext(m.level));
  const stats = m.stats;
  const meuEl = speciesOf(m).element;
  const minhaRes = resistMult(monsterResists(m)[def.elemento]);
  const resChefe = resistsOf(wildBaseResists(def.elemento), emptyAffinity());
  const magias = topElements(m.affinity, 2).map((e) => SPELLS[e]);
  const l = iniciarLuta(id, { assistido: perfil.assistido, ref: { lado: 'selvagem', id: 1 } });
  const reg = novoRegistro();
  const eu = novoLutador(heroi(0), { assistido: perfil.assistido });
  let vida = m.maxHp;
  let energia = maxEnergyFor(stats);
  const recarga: Record<string, number> = {};
  let proxBotao = 0;
  let esquivaLivre = 0;
  /** Apertos planejados (relógio da luta) e o golpe de área já resolvido por uma esquiva. */
  const apertos: Array<{ em: number; cmd: Comando }> = [];
  const areaLivre = new Set<string>();
  const out: ResultadoLuta = { venceu: false, ms: 0, aparos: 0, esquivasPerfeitas: 0, reacoes: 0 };

  const apertar = (cmd: Comando) => {
    if (cmd === 'esquivar') {
      if (eu.agora < esquivaLivre) return;
      esquivaLivre = eu.agora + RECARGA_ESQUIVA;
    }
    comandar(eu, cmd);
  };

  const meuGolpe = (dano: number, elemento: (typeof magias)[number]['element'] | null, postura: number, quebraGuarda = false) => {
    const r = golpeNoChefe(l, reg, { dano, elemento, postura, quebraGuarda }, rng);
    if (r.reacao) out.reacoes++;
  };

  for (let agora = 0; agora < LIMITE_MS; agora += DT) {
    // 1. Apertos que caem dentro deste passo, no ms exato.
    apertos.sort((a, b) => a.em - b.em);
    while (apertos.length && apertos[0].em <= agora + DT) {
      const a = apertos.shift()!;
      if (a.em > eu.agora) aplicarGolpes(passo(eu, a.em - eu.agora));
      apertar(a.cmd);
    }
    aplicarGolpes(passo(eu, agora + DT - eu.agora));

    // 2. O chefe anda: avisos viram apertos planejados; impactos passam pela defesa.
    const st = passoChefe(l, DT, rng, reg);
    for (const e of st.eventos) {
      if (e.tipo !== 'aviso' || !l.golpe) continue;
      const g = l.def.golpes[l.golpe.id]!;
      const inicio = l.tempo;
      for (let k = 0; k < g.acertos; k++) {
        if (g.defesa === 'area' && k > 0) break; // sair da área livra de todos os acertos
        if (rng() >= perfil.tenta) continue;
        const impacto = inicio + Math.ceil((e.ms + k * g.intervalo) / DT) * DT;
        const antes = Math.max(-40, normal(rng, perfil.media, perfil.desvio));
        const cmd: Comando = g.defesa === 'aparavel' && rng() < perfil.apara ? 'aparar' : 'esquivar';
        apertos.push({ em: Math.max(eu.agora, impacto - antes), cmd });
      }
    }
    const chaveArea = (n: number) => `${l.ordem}:${n}`;
    for (const imp of st.impactos) {
      const chave = chaveArea(l.ordem);
      if (imp.golpe.defesa === 'area' && imp.acerto > 0 && areaLivre.has(chave)) continue;
      const r = resolverImpacto(eu, { defesa: imp.golpe.defesa, acertaria: true });
      if (imp.golpe.defesa === 'area' && r.danoMult === 0) areaLivre.add(chave);
      if (r.resultado === 'aparado') out.aparos++;
      if (r.resultado === 'esquivaPerfeita') out.esquivasPerfeitas++;
      responderImpacto(l, imp, r.resultado);
      if (r.danoMult > 0) {
        const mult = elementMultiplier(def.elemento, meuEl) * minhaRes * (perfil.assistido ? 0.5 : 1);
        vida -= rollHit(imp.dano, stats.defesa, mult, 0.05, rng).amount * r.danoMult;
      }
      if (vida <= 0) {
        out.ms = agora;
        return out;
      }
    }
    if (l.vencido) {
      out.venceu = true;
      out.ms = agora;
      return out;
    }

    // 3. O jogador ataca quando não tem defesa planejada logo à frente.
    energia = Math.min(maxEnergyFor(stats), energia + (ENERGY_REGEN * DT) / 1000);
    for (const k of Object.keys(recarga)) recarga[k] = Math.max(0, recarga[k] - DT);
    const livre = !apertos.some((a) => a.em - eu.agora < 520) && !eu.acao && alvejavel(l);
    if (!livre) continue;
    const marca = marcaDe(reg, 1, l.tempo)?.elemento;
    const prontas = perfil.magia ? magias.filter((s) => (recarga[s.id] ?? 0) <= 0 && energia >= s.cost) : [];
    // Prefere a magia que reage com a marca que está no chefe.
    const magia = prontas.find((s) => marca && s.element !== marca) ?? (prontas.length && l.escudo.ativo ? null : prontas[0]);
    if (magia) {
      energia -= magia.cost;
      recarga[magia.id] = magia.cooldown * 1000;
      const mult = elementMultiplier(magia.element, def.elemento) * resistMult(resChefe[magia.element!]);
      const hit = rollHit(spellPower(stats, m.level) * magia.power, l.defesa, mult, critChance(stats), rng);
      meuGolpe(hit.amount, magia.element, 0);
      continue;
    }
    const botao = perfil.combo[proxBotao % perfil.combo.length] as 'L' | 'P';
    proxBotao++;
    comandar(eu, botao);
  }
  return out;

  function aplicarGolpes(evs: ReturnType<typeof passo>): void {
    for (const e of evs) {
      if (e.tipo !== 'golpeAtivo') continue;
      const p = passoDe(e.corrente)!;
      const hit = rollHit(meleePower(stats, m.level) * p.dano * gastarContra(eu), l.defesa, 1, critChance(stats), rng);
      meuGolpe(hit.amount, null, p.postura, !!p.quebraGuarda);
    }
  }
}

export function taxaChefe(
  id: ChefeId,
  perfil: Perfil,
  lutas = 1000,
  semente = 20320101,
  nivel?: number,
): { taxa: number; ms: number; aparos: number; perfeitas: number; reacoes: number } {
  let v = 0;
  let ms = 0;
  let aparos = 0;
  let perfeitas = 0;
  let reacoes = 0;
  for (let i = 0; i < lutas; i++) {
    const r = lutaChefe(id, perfil, semente + i * 7919, nivel);
    if (r.venceu) v++;
    ms += r.ms;
    aparos += r.aparos;
    perfeitas += r.esquivasPerfeitas;
    reacoes += r.reacoes;
  }
  return { taxa: v / lutas, ms: ms / lutas, aparos: aparos / lutas, perfeitas: perfeitas / lutas, reacoes: reacoes / lutas };
}
