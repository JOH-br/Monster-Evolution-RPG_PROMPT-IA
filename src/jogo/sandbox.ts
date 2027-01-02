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
        title: 'Monstro',
        rows: [
          sbNumber('Nível', 'nivel', m.level, 1, MAX_LEVEL, (v) => {
            setLevel(m, v);
            redraw(`Nível ${m.level} aplicado (stats recalculados).`);
          }),
          ...STAT_IDS.map((st) =>
            sbNumber(STAT_LABEL[st], `stat-${st}`, m.stats[st], 1, 999, (v) => {
              setStat(m, st, v);
              redraw(`${STAT_LABEL[st]} = ${m.stats[st]}.`);
            }),
          ),
          sbRow(
            sbButton('Curar tudo', 'curar', () => {
              m.hp = m.maxHp;
              m.survival = { fome: 100, sede: 100, temperatura: 37 };
              s.energy = maxEnergyFor(effectiveStats(s));
              note('Vida, energia, fome, sede e temperatura cheias.');
            }),
            sbButton('Forçar evolução agora', 'forcar-evolucao', () => this.sandboxForceEvolution(), true),
          ),
        ],
      },
      {
        title: 'Afinidade elemental',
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
        title: 'Essências (para a próxima mesclagem)',
        rows: ELEMENT_IDS.map((e) =>
          sbNumber(ELEMENTS[e].name, `essencia-${e}`, m.essences[e] ?? 0, 0, 9, (v) => {
            const n = Math.round(v);
            if (n > 0) m.essences[e] = n;
            else delete m.essences[e];
            note(`Essência de ${ELEMENTS[e].name} = ${n}.`);
          }),
        ),
      },
      {
        title: 'Cuidado e desmaios',
        rows: [
          sbRange(
            'Cuidado',
            'cuidado',
            Math.round(careRatio(m) * 100),
            0,
            100,
            1,
            (v) => `${v}%`,
            (v) => setCare(m, v / 100),
          ),
          sbNumber('Desmaios', 'desmaios', m.care.desmaios, 0, 99, (v) => {
            m.care.desmaios = Math.round(v);
            note(`Desmaios = ${m.care.desmaios}.`);
          }),
        ],
      },
      {
        title: 'Itens e Brilhos',
        rows: [
          sbNumber('Brilhos', 'brilhos', s.wallet, 0, 9_999_999, (v) => {
            s.wallet = Math.round(v);
            note(`Brilhos = ${s.wallet}.`);
          }),
          sbPicker(
            'dar-item',
            ITEM_IDS.map((id) => ({ value: id, label: `${ITEMS[id].icon} ${ITEMS[id].name}` })),
            'Qtd.',
            5,
            99,
            'Dar',
            (id, qty) => {
              const got = isItemId(id) ? addItem(s.inventory, id, qty) : 0;
              note(got ? `+${got}× ${ITEMS[id as keyof typeof ITEMS].name}.` : 'A bolsa está cheia.');
            },
          ),
        ],
      },
      {
        title: 'Equipamento e forja',
        rows: [
          sbPicker(
            'dar-peca',
            GEAR_BASE_IDS.flatMap((id) =>
              RARITY_IDS.map((r) => ({ value: `${id}:${r}`, label: `${GEAR_BASES[id].icon} ${GEAR_BASES[id].name} · ${RARITIES[r].name}` })),
            ),
            'Nível',
            Math.max(1, m.level),
            30,
            'Dar peça',
            (v, level) => {
              const [id, r] = v.split(':');
              if (!isGearBaseId(id) || !RARITY_IDS.includes(r as Rarity)) return;
              if (s.gear.bag.length >= 30) return note('A mochila de equipamentos está cheia.');
              const it = rollGear(id, level, r as Rarity, s.gear.nextUid++, this.hitRng);
              s.gear.bag.push(it);
              note(`+ ${gearName(it)} (${RARITIES[it.rarity].name}, ${it.sockets.length} encaixe(s)).`);
            },
          ),
          sbRow(
            sbButton('Aprender todos os moldes', 'todos-moldes', () => {
              let n = 0;
              for (const id of GEAR_BASE_IDS) if (learnRecipe(s.gear, id)) n++;
              note(n ? `${n} molde(s) aprendido(s).` : 'Já conhece todos.');
            }),
            sbButton('Materiais da forja (10 de cada)', 'materiais', () => {
              for (const id of ['fibra', 'couro', 'pedraFerro', 'cristalGelo', 'escama', 'areiaVitrea', 'ambar'] as const) addItem(s.inventory, id, 10);
              note('+10 de cada material.');
            }),
            sbButton('Ir à forja', 'ir-forja', () => {
              this.debugTeleport(FORGE.x + 1.5, FORGE.z + 1.5);
              note('Na bancada do Malho.');
            }),
          ),
        ],
      },
      {
        title: 'Monstros selvagens',
        rows: [
          sbPicker(
            'criar-selvagem',
            WILD_IDS.map((id) => ({ value: id, label: WILD_SPECIES[id].name })),
            'Nível',
            Math.max(1, m.level),
            30,
            'Criar na frente',
            (id, level) => {
              this.debugSpawnWild(id, level, 6);
              note(`${WILD_SPECIES[id as WildSpeciesId].name} nível ${level} criado.`);
            },
          ),
          sbRow(
            sbButton('Remover todos', 'limpar-selvagens', () => {
              this.debugClearWilds();
              note('Selvagens removidos.');
            }),
          ),
        ],
      },
      {
        title: 'Elites e chefes',
        rows: [
          sbPicker(
            'criar-elite',
            WILD_IDS.map((id) => ({ value: id, label: WILD_SPECIES[id].name })),
            'Nível',
            Math.max(3, m.level),
            30,
            'Criar elite',
            (id, level) => {
              const wid = this.debugSpawnWild(id, level, 7, true);
              const w = wid === null ? null : this.combat.find(wid);
              note(w?.elite ? `Elite: ${WILD_SPECIES[id as WildSpeciesId].name} (${w.elite.join(', ')}).` : 'Não deu para criar.');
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
              sbButton(`Ir: ${BOSS_ARENAS[id].name}`, `arena-${id}`, () => {
                this.endFight(false);
                this.goToArena(id, BOSSES[id].arena + 6);
                note(`Na beira de ${BOSS_ARENAS[id].name}.`);
              }),
            ),
          ),
          sbRow(
            sbButton('Encerrar luta', 'chefe-fim', () => {
              this.endFight(false);
              note('Luta encerrada.');
            }),
            sbButton('Zerar vitórias', 'chefe-zerar', () => {
              this.endFight(false);
              s.world.bossWins = {};
              s.world.mutations = [];
              note('Vitórias e mutações pendentes zeradas.');
            }),
          ),
        ],
      },
      {
        title: 'Mundo e trapaças',
        rows: [
          sbRow(
            ...SANDBOX_POINTS.map((pt) =>
              sbButton(pt.label, `ir-${pt.id}`, () => {
                this.debugTeleport(pt.x, pt.z);
                note(`Teleportado: ${pt.label}.`);
              }),
            ),
          ),
          sbToggle('Modo deus (não toma dano)', 'deus', this.cheats.god, (v) => (this.cheats.god = v)),
          sbToggle('Congelar fome, sede e temperatura', 'congelar', this.cheats.freezeSurvival, (v) => (this.cheats.freezeSurvival = v)),
          sbToggle('Mostrar área de acerto dos selvagens', 'hitbox', this.cheats.hitboxes, (v) => {
            this.cheats.hitboxes = v;
            this.combat.setHitboxes(v);
          }),
          sbToggle('Mostrar FPS', 'fps', this.settings.graphics.showFps, (v) =>
            this.applySettings({ ...this.settings, graphics: { ...this.settings.graphics, showFps: v } }),
          ),
          sbRange(
            'Velocidade do tempo',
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
        title: 'Mundo vivo (missões, tempo, aldeias)',
        rows: [
          sbRange(
            'Hora do dia',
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
            sbButton('Clima automático', 'clima-auto', () => {
              this.weatherOverride = null;
              this.worldTimer = 0;
              note('Clima automático (muda a cada 4 minutos por bioma).');
            }),
            ...(Object.keys(WEATHER) as WeatherId[]).map((id) =>
              sbButton(`${WEATHER[id].icon} ${WEATHER[id].name}`, `clima-${id}`, () => {
                this.weatherOverride = id;
                this.worldTimer = 0;
                note(`Clima: ${WEATHER[id].name}.`);
              }),
            ),
          ),
          ...VILLAGE_IDS.map((v) =>
            sbNumber(`Reputação: ${VILLAGES[v].name}`, `rep-${v}`, s.world.rep[v], 0, REP_MAX, (n) => {
              const notes = addRep(s, v, Math.round(n) - s.world.rep[v]);
              this.refreshSpells(h, true);
              note([`${VILLAGES[v].name}: ${s.world.rep[v]} (${repRank(s.world.rep[v])}).`, ...notes].join(' '));
            }),
          ),
          sbRow(
            sbButton('Completar missões ativas', 'completar-missoes', () => {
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
              note(n ? `${n} missão(ões) pronta(s): entregue para quem pediu.` : 'Nenhuma missão ativa.');
            }),
            sbButton('Revelar o mapa', 'revelar-mapa', () => {
              s.world.explored = 'f'.repeat(s.world.explored.length);
              note('Mapa revelado.');
            }),
            sbButton('Acender todos os totens', 'todos-totens', () => {
              s.world.totems = [...TOTEM_IDS];
              for (const t of this.totems.values()) t.setLit(true);
              note(`Todos os totens acesos: viaje pelo mapa (${this.keyText('mapa')}).`);
            }),
          ),
          sbRow(
            ...VILLAGE_IDS.map((v) =>
              sbButton(`Ir: ${VILLAGES[v].name}`, `ir-aldeia-${v}`, () => {
                this.debugTeleport(TOTEMS[v].x + 2, TOTEMS[v].z + 2);
                note(`Teleportado: ${VILLAGES[v].name}.`);
              }),
            ),
            sbButton('Ir ao quadro', 'ir-quadro', () => {
              this.debugTeleport(BOARD.x + 1.6, BOARD.z + 1.6);
              note('No quadro de avisos.');
            }),
          ),
        ],
      },
      {
        title: 'Sandbox',
        rows: [
          sbRow(
            sbButton('Recomeçar sandbox (novo monstro)', 'recomecar-sandbox', () => {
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
      this.sandboxPanel.note('Já fez as 4 mesclagens.');
      return;
    }
    const target = MERGE_LEVELS[m.merges];
    if (m.level < target) setLevel(m, target);
    this.closeMenu();
  }
}
