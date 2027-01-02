import { ACESSORIOS, PADROES } from '../data/aparencia';
import { isWildSpecies } from '../data/bosses';
import { CENAS } from '../data/historia';
import { ESTACOES, isReceitaId, type EstacaoId } from '../data/receitas';
import { WILD_IDS, type WildSpeciesId } from '../data/wild';
import { itemParaNecessidade, necessidadeDe } from '../systems/companheiro';
import { aprenderReceita } from '../systems/extrasState';
import { topo } from '../systems/placar';
import { dayOf } from '../systems/training';
import type { TelaConteudo } from './conteudo';
import type { Game } from '../game';

/**
 * Ganchos de depuração das fases 36 a 38 (`__mer.conteudo`), só no build de teste (veja installDebugApi).
 * Servem aos smokes: olhar o estado, ir até uma estação, achar um selvagem que precisa de ajuda, tocar uma cena.
 */
export function depuracaoConteudo(g: Game) {
  return {
    estado: () => {
      const s = g.session;
      const c = g.conteudo;
      const comp = s?.extras.companheiro ?? null;
      const modeloComp = g.gfx.scene.getObjectByName(comp ? `companheiro-${comp.uid}` : '__nenhum__');
      return {
        tela: (Object.entries(c.telas).find(([, t]) => t.visible)?.[0] as TelaConteudo | 'cena' | undefined) ?? null,
        aparencia: s?.extras.aparencia ?? null,
        acessorios: g.p1.model.acessoriosMontados,
        buffs: s ? s.buffs.map((b) => ({ id: b.id, t: Math.round(b.remaining) })) : [],
        receitas: s ? [...s.extras.receitas] : [],
        cozinhados: s?.extras.cozinhados ?? 0,
        estacao: g.estacaoAqui(),
        companheiro: comp
          ? {
              uid: comp.uid,
              nome: comp.nome,
              especie: comp.especie,
              nivel: comp.nivel,
              hp: Math.round(comp.hp),
              maxHp: comp.maxHp,
              estado: comp.estado,
              x: +comp.x.toFixed(2),
              z: +comp.z.toFixed(2),
              semente: comp.semente,
              modelo: !!modeloComp,
              vitorias: comp.vitorias,
            }
          : null,
        ajudados: s ? s.extras.ajudados.length : 0,
        afinidade: s ? Object.fromEntries(Object.entries(s.extras.afinidade).map(([id, a]) => [id, a?.pontos ?? 0])) : {},
        lore: s ? s.extras.lore.length : 0,
        historia: s ? { ...s.extras.historia } : null,
        cena: c.cena ? { id: c.cena.run.cena.id, t: +c.cena.run.t.toFixed(2) } : null,
        fala: c.fala?.npc ?? null,
        falaAbertura: c.fala ? (g.npcCreatures.get(c.fala.npc)?.fala ?? 0) : 0,
        modoFenda: c.modoFenda ? { tipo: c.modoFenda.tipo, regra: c.modoFenda.regra?.id ?? null, vale: c.modoFenda.vale, andar: c.modoFenda.andar } : null,
        rift: g.rift ? { wave: g.rift.wave, waves: g.rift.plan.waves.length, left: Math.round(g.rift.left), ids: [...g.rift.ids] } : null,
        corrida: c.corrida ? { indice: c.corrida.c.indice, lutando: c.corrida.lutando, t: Math.round(c.corrida.t) } : null,
        ultimo: c.ultimo,
        placar: Object.fromEntries(Object.keys(c.placar.modos).map((m) => [m, topo(c.placar, m).map((r) => ({ nome: r.nome, pontos: r.pontos }))])),
        tentativas: s ? { ...s.extras.fim.tentativas } : {},
      };
    },
    abrir: (t: TelaConteudo) => g.abrirTelaConteudo(t),
    /** Vai até uma estação (o jogador fica ao lado, de frente). */
    irEstacao: (estacao: EstacaoId) => {
      const e = ESTACOES.find((x) => x.estacao === estacao && !x.obra);
      if (!e) return false;
      g.p1.body.placeAt(e.x, e.z + 1.6, g.world, Math.PI);
      g.p1.rig.snapBehind(Math.PI);
      return true;
    },
    aprender: (id: string) => {
      const s = g.session;
      return !!s && isReceitaId(id) && aprenderReceita(s.extras, id);
    },
    /** Libera no perfil as conquistas que dão os padrões e acessórios (o editor só mostra o que foi ganho). */
    liberarAparencia: () => {
      const s = g.session;
      const fontes = new Set([...Object.values(ACESSORIOS).map((a) => a.fonte), ...Object.values(PADROES).flatMap((p) => (p.fonte ? [p.fonte] : []))]);
      for (const f of fontes) g.prof.unlocked[f] ??= { at: Date.now(), monster: s?.monster.name ?? '' };
      return fontes.size;
    },
    /** Põe um selvagem que precisa de ajuda hoje na frente do jogador. Devolve o id, a necessidade e o item pedido. */
    necessitado: (species = 'rasteiro') => {
      const s = g.session;
      if (!s || !WILD_IDS.includes(species as WildSpeciesId)) return null;
      const dia = dayOf(s.clock);
      for (let i = 0; i < 400; i++) {
        const id = g.debugSpawnWild(species, Math.max(1, s.monster.level - 1), 2.2);
        const w = id === null ? null : g.combat.find(id);
        if (!w) return null;
        const n = necessidadeDe(w.id, dia);
        if (n && isWildSpecies(w.species)) return { id: w.id, necessidade: n, item: itemParaNecessidade(w.species, n) };
        g.combat.despawn(w.id);
      }
      return null;
    },
    cena: (id: string) => (id in CENAS ? g.tocarCena(id) : false),
    pularCena: () => g.pularCenaAtual(),
  };
}
