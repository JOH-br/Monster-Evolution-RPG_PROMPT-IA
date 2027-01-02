import type { Game } from '../../game';
import type { LocalizadorFx, PontoFx } from '../../render/fx/motor';
import type { Ref } from '../../systems/eventosCombate';
import type { SistemaDoJogo } from '../sistema';

/**
 * Efeitos da fase 28 ligados ao jogo (docs/planos/fase-28.md §6).
 *
 * - Eventos do Combate 2.0 (`emitirCombate2`): aparar, guarda, esquiva perfeita, câmera lenta, contragolpe,
 *   postura, marcas, reações, avisos de chefe, ações dos chefes novos, golpes e papéis viram efeito, pelo
 *   localizador abaixo (heróis pelo corpo, selvagens e chefes pela cena de combate).
 * - Qualidade e "Reduzir movimento" vão direto ao motor (orçamento do preset; vinheta, clarão e fantasmas).
 * - Relógio: a cena de combate anda o motor com o tempo de jogo (o mesmo da simulação, já com a câmera lenta);
 *   a vinheta e os fantasmas usam o tempo real, passado aqui.
 * - Ondas de calor (só na Alta): as fontes vivas do motor vão para o pós-processamento a cada quadro.
 *
 * Preparo e impacto das habilidades saem dos quadros do clipe em `ligarAnimacaoDeCombate` (src/jogo/combate.ts).
 */
export function efeitos(): SistemaDoJogo<Game> {
  let desligar: (() => void) | null = null;

  /** Altura de um herói (o monstro cresce com o estágio). */
  const alturaDoHeroi = (escala: number): number => 1.4 * escala;

  function localizador(jogo: Game): LocalizadorFx {
    const heroi = (id: number) => jogo.heroes.find((h) => h.index === id) ?? null;
    return {
      posicao(ref: Ref, out: PontoFx): boolean {
        if (ref.lado === 'heroi') {
          const h = heroi(ref.id);
          if (!h || !h.model.root.visible) return false;
          out.x = h.body.x;
          out.y = h.body.y;
          out.z = h.body.z;
          out.altura = alturaDoHeroi(h.stageScale);
          return true;
        }
        const w = jogo.combat.efeitoDoSelvagem(ref.id);
        if (!w) return false;
        out.x = w.x;
        out.y = w.y;
        out.z = w.z;
        out.altura = w.altura;
        return true;
      },
      chefe(id) {
        // Fase 32 (RPG): o chefe novo vivo vem da luta (o selvagem dele não tem `boss`, que é dos guardiões antigos).
        const n = jogo.c2.chefe;
        if (n && n.luta.id === id) return { lado: 'selvagem', id: n.wildId };
        const w = jogo.combat.wilds.find((s) => (s.boss as string | null) === id && s.mode !== 'morto');
        return w ? { lado: 'selvagem', id: w.id } : null;
      },
      modelo(ref) {
        if (ref.lado === 'heroi') return heroi(ref.id)?.model.root ?? null;
        return jogo.combat.efeitoDoSelvagem(ref.id)?.modelo ?? null;
      },
      yaw(ref) {
        if (ref.lado === 'heroi') return heroi(ref.id)?.body.facing ?? 0;
        return jogo.combat.efeitoDoSelvagem(ref.id)?.yaw ?? 0;
      },
      alvoDoAviso(origem) {
        // O golpe avisado vai no herói mais perto de quem golpeia.
        const o = jogo.combat.efeitoDoSelvagem(origem.lado === 'selvagem' ? origem.id : -1);
        let melhor = 0;
        let d = Infinity;
        for (const h of jogo.heroes) {
          const dd = o ? Math.hypot(h.body.x - o.x, h.body.z - o.z) : h.index;
          if (dd < d) {
            d = dd;
            melhor = h.index;
          }
        }
        return { lado: 'heroi', id: melhor };
      },
      // Fase 32 (RPG): o chão de agora (o do espaço, dentro de uma masmorra).
      chao: (x, z) => jogo.combat.alturaDoChao(x, z),
      // Fase 32 (RPG): os espelhos vivos da Lumiara, onde estão de verdade.
      reflexos: (id) => jogo.reflexosDoChefeC2(id),
    };
  }

  function configurar(jogo: Game): void {
    const m = jogo.combat.effects.motor;
    m.setQualidade(jogo.settings.graphics.quality);
    m.setReduzirMovimento(jogo.settings.access.reduceMotion);
  }

  return {
    id: 'efeitos',
    init(jogo) {
      const fx = jogo.combat.effects;
      fx.controleExterno = true;
      configurar(jogo);
      desligar = fx.motor.ligarCombate2(localizador(jogo));
    },
    update(jogo, dt) {
      const fx = jogo.combat.effects;
      fx.dtReal = dt;
      jogo.gfx.setCalor(fx.motor.calor, jogo.time);
    },
    aoMudarConfiguracoes(jogo) {
      configurar(jogo);
    },
    aoSairDoMundo(jogo) {
      // Nada de efeito sustentado (névoa, escudo, marcas) atravessa a volta ao título.
      jogo.combat.effects.motor.limpar();
    },
    dispose(jogo) {
      desligar?.();
      desligar = null;
      jogo.combat.effects.controleExterno = false;
    },
  };
}
