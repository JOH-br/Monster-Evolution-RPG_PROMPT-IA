import { ELEMENT_IDS, ELEMENTS, STAT_IDS, STAT_LABEL } from '../data/elements';
import { isItemId, ITEM_IDS, ITEMS } from '../data/items';
import { FORGE } from '../data/npcs';
import { addItem } from '../systems/inventory';
import { effectiveStats } from '../systems/session';
import { WILD_SPECIES, WILD_IDS, type WildSpeciesId } from '../data/wild';
import { BOSS_IDS, BOSSES, isBossId, type BossId } from '../data/bosses';
import { maxEnergyFor } from '../systems/combat';
import { GEAR_BASE_IDS, GEAR_BASES, RARITIES, RARITY_IDS, isGearBaseId, type Rarity } from '../data/gear';
import { gearName, learnRecipe, rollGear } from '../systems/gear';
import { MAX_MERGES, MERGE_LEVELS } from '../systems/merge';
import { deleteSave } from '../systems/save';
import { setAffinity, setCare, setLevel, setStat } from '../systems/sandbox';
import { sbButton, sbNumber, sbPicker, sbRange, sbRow, sbToggle, type SandboxSection } from '../ui/sandboxPanel';
import { MAX_LEVEL } from '../systems/progression';
import { BOARD, BOSS_ARENAS, REP_MAX, repRank, TOTEM_IDS, TOTEMS, VILLAGE_IDS, VILLAGES } from '../data/places';
import { activeQuests, addRep, goalOf } from '../systems/quests';
import { hourOf, WEATHER, type WeatherId } from '../systems/worldtime';
import { SANDBOX_POINTS, clockAtHour, careRatio } from './comum';
import type { Game } from '../game';

import { t as tr } from '../i18n';
/** Caixa de areia: painel de trapaças e atalhos (teleporte, selvagens, chefes). Parte da classe Game: os métodos rodam com `this` = o jogo (veja docs/planos/fase-35.md). */
export class SandboxPart {
  debugTeleport(this: Game, x: number, z: number): void {
    const p = this.p1.body;
    p.placeAt(this.world.clampToBounds(x), this.world.clampToBounds(z), this.world, p.facing);
    this.p1.rig.snapBehind(p.facing);
  }

  /** Puts a wild monster `dist` metres in front of the player. */
  debugSpawnWild(this: Game, species: string, level: number, dist = 4, elite = false): number | null {
    if (!WILD_IDS.includes(species as WildSpeciesId)) return null;
    const p = this.p1.body;
    const x = p.x + Math.sin(p.facing) * dist;
    const z = p.z + Math.cos(p.facing) * dist;
    return this.combat.spawn(species as WildSpeciesId, level, x, z, elite).id;
  }

  /** Phase 12: go to a boss arena and start its fight (wins sets the rematch count); null ends the fight. */
  debugBoss(this: Game, id: string | null, wins?: number): boolean {
    const s = this.session;
    if (!s) return false;
    this.endFight(false);
    if (id === null) return true;
    if (!isBossId(id)) return false;
    if (wins !== undefined) {
      if (wins > 0) s.world.bossWins[id] = Math.floor(wins);
      else delete s.world.bossWins[id];
    }
    this.goToArena(id);
    this.startBoss(this.p1, id);
    return !!this.fight;
  }

  /** Stands at the arena edge facing the altar. */
  goToArena(this: Game, id: BossId, gap = 12): void {
    const a = BOSS_ARENAS[id];
    const h = this.p1;
    h.body.placeAt(a.x, a.z + gap, this.world, Math.PI);
    h.rig.snapBehind(Math.PI);
    this.worldTimer = 0;
  }

  debugClearWilds(this: Game): void {
    const enabled = this.combat.enabled;
    this.combat.clear();
    this.combat.enabled = enabled;
  }

  openSandboxPanel(this: Game): void {
    if (!this.sandbox || !this.session) return;
    this.openMenuScreen(this.sandboxPanel);
  }

  /** Every control of the sandbox panel. Later phases add their own sections here. */
  sandboxSections(this: Game): SandboxSection[] {
    const h = this.p1;
    const s = h.requireSession();
    const m = s.monster;
    const note = (t: string) => {
      this.sandboxPanel.note(t);
      this.saveNow();
    };
    const redraw = (t: string) => {
      note(t);
      this.applyStageScale(h);
      this.refreshSpells(h);
      this.sandboxPanel.render();
    };
    return [
      {
        title: tr('jogo.sandbox.sandboxSections.monstro'),
        rows: [
          sbNumber(tr('jogo.sandbox.sandboxSections.nivel'), 'nivel', m.level, 1, MAX_LEVEL, (v) => {
            setLevel(m, v);
            redraw(tr('jogo.sandbox.sandboxSections.nivel_aplicado_stats_recalculados', { level: m.level }));
          }),
          ...STAT_IDS.map((st) =>
            sbNumber(STAT_LABEL[st], `stat-${st}`, m.stats[st], 1, 999, (v) => {
              setStat(m, st, v);
              redraw(`${STAT_LABEL[st]} = ${m.stats[st]}.`);
            }),
          ),
          sbRow(
            sbButton(tr('jogo.sandbox.sandboxSections.curar_tudo'), 'curar', () => {
              m.hp = m.maxHp;
              m.survival = { fome: 100, sede: 100, temperatura: 37 };
              s.energy = maxEnergyFor(effectiveStats(s));
              note(tr('jogo.sandbox.sandboxSections.vida_energia_fome_sede'));
            }),
            sbButton(tr('jogo.sandbox.sandboxSections.forcar_evolucao_agora'), 'forcar-evolucao', () => this.sandboxForceEvolution(), true),
          ),
        ],
      },
      {
        title: tr('jogo.sandbox.sandboxSections.afinidade_elemental'),
        rows: ELEMENT_IDS.map((e) =>
          sbRange(
            ELEMENTS[e].name,
            `afin-${e}`,
            Math.round(m.affinity[e]),
            0,
            100,
            1,
            (v) => String(v),
            (v) => {
              setAffinity(m, e, v);
              this.refreshSpells(h);
            },
          ),
        ),
      },
      {
        title: tr('jogo.sandbox.sandboxSections.essencias_proxima_mesclagem'),
        rows: ELEMENT_IDS.map((e) =>
          sbNumber(ELEMENTS[e].name, `essencia-${e}`, m.essences[e] ?? 0, 0, 9, (v) => {
            const n = Math.round(v);
            if (n > 0) m.essences[e] = n;
            else delete m.essences[e];
            note(tr('jogo.sandbox.sandboxSections.essencia', { nome: ELEMENTS[e].name, n }));
          }),
        ),
      },
      {
        title: tr('jogo.sandbox.sandboxSections.cuidado_desmaios'),
        rows: [
          sbRange(
            tr('jogo.sandbox.sandboxSections.cuidado'),
            'cuidado',
            Math.round(careRatio(m) * 100),
            0,
            100,
            1,
            (v) => `${v}%`,
            (v) => setCare(m, v / 100),
          ),
          sbNumber(tr('jogo.sandbox.sandboxSections.desmaios'), 'desmaios', m.care.desmaios, 0, 99, (v) => {
            m.care.desmaios = Math.round(v);
            note(tr('jogo.sandbox.sandboxSections.desmaios2', { desmaios: m.care.desmaios }));
          }),
        ],
      },
      {
        title: tr('jogo.sandbox.sandboxSections.itens_brilhos'),
        rows: [
          sbNumber(tr('jogo.sandbox.sandboxSections.brilhos'), 'brilhos', s.wallet, 0, 9_999_999, (v) => {
            s.wallet = Math.round(v);
            note(tr('jogo.sandbox.sandboxSections.brilhos2', { wallet: s.wallet }));
          }),
          sbPicker(
            'dar-item',
            ITEM_IDS.map((id) => ({ value: id, label: `${ITEMS[id].icon} ${ITEMS[id].name}` })),
            tr('jogo.sandbox.sandboxSections.qtd'),
            5,
            99,
            tr('jogo.sandbox.sandboxSections.dar'),
            (id, qty) => {
              const got = isItemId(id) ? addItem(s.inventory, id, qty) : 0;
              note(got ? `+${got}× ${ITEMS[id as keyof typeof ITEMS].name}.` : tr('jogo.sandbox.sandboxSections.bolsa_esta_cheia'));
            },
          ),
        ],
      },
      {
        title: tr('jogo.sandbox.sandboxSections.equipamento_forja'),
        rows: [
          sbPicker(
            'dar-peca',
            GEAR_BASE_IDS.flatMap((id) =>
              RARITY_IDS.map((r) => ({ value: `${id}:${r}`, label: `${GEAR_BASES[id].icon} ${GEAR_BASES[id].name} · ${RARITIES[r].name}` })),
            ),
            tr('jogo.sandbox.sandboxSections.nivel'),
            Math.max(1, m.level),
            30,
            tr('jogo.sandbox.sandboxSections.dar_peca'),
            (v, level) => {
              const [id, r] = v.split(':');
              if (!isGearBaseId(id) || !RARITY_IDS.includes(r as Rarity)) return;
              if (s.gear.bag.length >= 30) return note(tr('jogo.sandbox.sandboxSections.mochila_equipamentos_esta_cheia'));
              const it = rollGear(id, level, r as Rarity, s.gear.nextUid++, this.hitRng);
              s.gear.bag.push(it);
              note(tr('jogo.sandbox.sandboxSections.encaixe_s', { gearName: gearName(it), nome: RARITIES[it.rarity].name, n: it.sockets.length }));
            },
          ),
          sbRow(
            sbButton(tr('jogo.sandbox.sandboxSections.aprender_todos_moldes'), 'todos-moldes', () => {
              let n = 0;
              for (const id of GEAR_BASE_IDS) if (learnRecipe(s.gear, id)) n++;
              note(n ? tr('jogo.sandbox.sandboxSections.molde_s_aprendido_s', { n }) : tr('jogo.sandbox.sandboxSections.ja_conhece_todos'));
            }),
            sbButton(tr('jogo.sandbox.sandboxSections.materiais_forja_10_cada'), 'materiais', () => {
              for (const id of ['fibra', 'couro', 'pedraFerro', 'cristalGelo', 'escama', 'areiaVitrea', 'ambar'] as const) addItem(s.inventory, id, 10);
              note(tr('jogo.sandbox.sandboxSections.10_cada_material'));
            }),
            sbButton(tr('jogo.sandbox.sandboxSections.ir_forja'), 'ir-forja', () => {
              this.debugTeleport(FORGE.x + 1.5, FORGE.z + 1.5);
              note(tr('jogo.sandbox.sandboxSections.bancada_malho'));
            }),
          ),
        ],
      },
      {
        title: tr('jogo.sandbox.sandboxSections.monstros_selvagens'),
        rows: [
          sbPicker(
            'criar-selvagem',
            WILD_IDS.map((id) => ({ value: id, label: WILD_SPECIES[id].name })),
            tr('jogo.sandbox.sandboxSections.nivel'),
            Math.max(1, m.level),
            30,
            tr('jogo.sandbox.sandboxSections.criar_frente'),
            (id, level) => {
              this.debugSpawnWild(id, level, 6);
              note(tr('jogo.sandbox.sandboxSections.nivel_criado', { nome: WILD_SPECIES[id as WildSpeciesId].name, level }));
            },
          ),
          sbRow(
            sbButton(tr('jogo.sandbox.sandboxSections.remover_todos'), 'limpar-selvagens', () => {
              this.debugClearWilds();
              note(tr('jogo.sandbox.sandboxSections.selvagens_removidos'));
            }),
          ),
        ],
      },
      {
        title: tr('jogo.sandbox.sandboxSections.elites_chefes'),
        rows: [
          sbPicker(
            'criar-elite',
            WILD_IDS.map((id) => ({ value: id, label: WILD_SPECIES[id].name })),
            tr('jogo.sandbox.sandboxSections.nivel'),
            Math.max(3, m.level),
            30,
            tr('jogo.sandbox.sandboxSections.criar_elite'),
            (id, level) => {
              const wid = this.debugSpawnWild(id, level, 7, true);
              const w = wid === null ? null : this.combat.find(wid);
              note(
                w?.elite
                  ? tr('jogo.sandbox.sandboxSections.elite', { nome: WILD_SPECIES[id as WildSpeciesId].name, lista: w.elite.join(', ') })
                  : tr('jogo.sandbox.sandboxSections.nao_deu_criar'),
              );
            },
          ),
          sbRow(
            ...BOSS_IDS.map((id) =>
              sbButton(`☠ ${BOSSES[id].name}`, `chefe-${id}`, () => {
                this.closeMenu();
                this.debugBoss(id);
              }),
            ),
          ),
          sbRow(
            ...BOSS_IDS.map((id) =>
              sbButton(tr('jogo.sandbox.sandboxSections.ir', { nome: BOSS_ARENAS[id].name }), `arena-${id}`, () => {
                this.endFight(false);
                this.goToArena(id, BOSSES[id].arena + 6);
                note(tr('jogo.sandbox.sandboxSections.beira', { nome: BOSS_ARENAS[id].name }));
              }),
            ),
          ),
          sbRow(
            sbButton(tr('jogo.sandbox.sandboxSections.encerrar_luta'), 'chefe-fim', () => {
              this.endFight(false);
              note(tr('jogo.sandbox.sandboxSections.luta_encerrada'));
            }),
            sbButton(tr('jogo.sandbox.sandboxSections.zerar_vitorias'), 'chefe-zerar', () => {
              this.endFight(false);
              s.world.bossWins = {};
              s.world.mutations = [];
              note(tr('jogo.sandbox.sandboxSections.vitorias_mutacoes_pendentes_zeradas'));
            }),
          ),
        ],
      },
      {
        title: tr('jogo.sandbox.sandboxSections.mundo_trapacas'),
        rows: [
          sbRow(
            ...SANDBOX_POINTS.map((pt) =>
              sbButton(pt.label, `ir-${pt.id}`, () => {
                this.debugTeleport(pt.x, pt.z);
                note(tr('jogo.sandbox.sandboxSections.teleportado', { ptLabel: pt.label }));
              }),
            ),
          ),
          sbToggle(tr('jogo.sandbox.sandboxSections.modo_deus_nao_toma'), 'deus', this.cheats.god, (v) => (this.cheats.god = v)),
          sbToggle(
            tr('jogo.sandbox.sandboxSections.congelar_fome_sede_temperatura'),
            'congelar',
            this.cheats.freezeSurvival,
            (v) => (this.cheats.freezeSurvival = v),
          ),
          sbToggle(tr('jogo.sandbox.sandboxSections.mostrar_area_acerto_selvagens'), 'hitbox', this.cheats.hitboxes, (v) => {
            this.cheats.hitboxes = v;
            this.combat.setHitboxes(v);
          }),
          sbToggle(tr('jogo.sandbox.sandboxSections.mostrar_fps'), 'fps', this.settings.graphics.showFps, (v) =>
            this.applySettings({ ...this.settings, graphics: { ...this.settings.graphics, showFps: v } }),
          ),
          sbRange(
            tr('jogo.sandbox.sandboxSections.velocidade_tempo'),
            'tempo',
            this.cheats.timeScale,
            0.25,
            4,
            0.25,
            (v) => `${v}×`,
            (v) => (this.cheats.timeScale = v),
          ),
        ],
      },
      {
        title: tr('jogo.sandbox.sandboxSections.mundo_vivo_missoes_tempo'),
        rows: [
          sbRange(
            tr('jogo.sandbox.sandboxSections.hora_dia'),
            'hora',
            Math.floor(hourOf(s.clock) * 2) / 2,
            0,
            23.5,
            0.5,
            (v) => `${Math.floor(v)}:${v % 1 ? '30' : '00'}`,
            (v) => {
              s.clock = clockAtHour(s.clock, v);
              this.worldTimer = 0;
            },
          ),
          sbRow(
            sbButton(tr('jogo.sandbox.sandboxSections.clima_automatico'), 'clima-auto', () => {
              this.weatherOverride = null;
              this.worldTimer = 0;
              note(tr('jogo.sandbox.sandboxSections.clima_automatico_muda_cada'));
            }),
            ...(Object.keys(WEATHER) as WeatherId[]).map((id) =>
              sbButton(`${WEATHER[id].icon} ${WEATHER[id].name}`, `clima-${id}`, () => {
                this.weatherOverride = id;
                this.worldTimer = 0;
                note(tr('jogo.sandbox.sandboxSections.clima', { nome: WEATHER[id].name }));
              }),
            ),
          ),
          ...VILLAGE_IDS.map((v) =>
            sbNumber(tr('jogo.sandbox.sandboxSections.reputacao', { nome: VILLAGES[v].name }), `rep-${v}`, s.world.rep[v], 0, REP_MAX, (n) => {
              const notes = addRep(s, v, Math.round(n) - s.world.rep[v]);
              this.refreshSpells(h, true);
              note([`${VILLAGES[v].name}: ${s.world.rep[v]} (${repRank(s.world.rep[v])}).`, ...notes].join(' '));
            }),
          ),
          sbRow(
            sbButton(tr('jogo.sandbox.sandboxSections.completar_missoes_ativas'), 'completar-missoes', () => {
              let n = 0;
              for (const { def, st } of activeQuests(s)) {
                if (st.state !== 'ativa') continue;
                const o = def.objective;
                if (o.type === 'entregar' || o.type === 'coletar') addItem(s.inventory, o.item, o.count);
                st.state = 'concluida';
                st.progress = goalOf(o);
                if (s.world.escort?.quest === def.id) s.world.escort = null;
                n++;
              }
              this.refreshQuestHud(h);
              note(n ? tr('jogo.sandbox.sandboxSections.missao_oes_pronta_s', { n }) : tr('jogo.sandbox.sandboxSections.nenhuma_missao_ativa'));
            }),
            sbButton(tr('jogo.sandbox.sandboxSections.revelar_mapa'), 'revelar-mapa', () => {
              s.world.explored = 'f'.repeat(s.world.explored.length);
              note(tr('jogo.sandbox.sandboxSections.mapa_revelado'));
            }),
            sbButton(tr('jogo.sandbox.sandboxSections.acender_todos_totens'), 'todos-totens', () => {
              s.world.totems = [...TOTEM_IDS];
              for (const t of this.totems.values()) t.setLit(true);
              note(tr('jogo.sandbox.sandboxSections.todos_totens_acesos_viaje', { keyText: this.keyText('mapa') }));
            }),
          ),
          sbRow(
            ...VILLAGE_IDS.map((v) =>
              sbButton(tr('jogo.sandbox.sandboxSections.ir', { nome: VILLAGES[v].name }), `ir-aldeia-${v}`, () => {
                this.debugTeleport(TOTEMS[v].x + 2, TOTEMS[v].z + 2);
                note(tr('jogo.sandbox.sandboxSections.teleportado2', { nome: VILLAGES[v].name }));
              }),
            ),
            sbButton(tr('jogo.sandbox.sandboxSections.ir_ao_quadro'), 'ir-quadro', () => {
              this.debugTeleport(BOARD.x + 1.6, BOARD.z + 1.6);
              note(tr('jogo.sandbox.sandboxSections.quadro_avisos'));
            }),
          ),
        ],
      },
      {
        title: tr('jogo.sandbox.sandboxSections.sandbox'),
        rows: [
          sbRow(
            sbButton(tr('jogo.sandbox.sandboxSections.recomecar_sandbox_novo_monstro'), 'recomecar-sandbox', () => {
              deleteSave(this.store, 'sandbox');
              this.openMenu?.hide();
              this.openMenu = null;
              this.toTitle(false);
              this.startNewGame('sandbox');
            }),
          ),
        ],
      },
    ];
  }

  /** Jumps to the next evolution level, which starts the evolution on the next HUD tick. */
  sandboxForceEvolution(this: Game): void {
    const m = this.monster;
    if (!m) return;
    if (m.merges >= MAX_MERGES) {
      this.sandboxPanel.note(tr('jogo.sandbox.sandboxForceEvolution.ja_fez_4_mesclagens'));
      return;
    }
    const target = MERGE_LEVELS[m.merges];
    if (m.level < target) setLevel(m, target);
    this.closeMenu();
  }
}
