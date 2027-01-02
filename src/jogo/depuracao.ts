import { depuracaoConteudo } from './depuracaoConteudo';
import { glow } from '../render/effects';
import { canStartNgPlus, riftUnlocked } from '../systems/endgame';
import type { EmoteId } from '../render/sculpt/sculptCreature';
import { isItemId } from '../data/items';
import { type ActionId } from '../input/bindings';
import { addItem } from '../systems/inventory';
import { type MonsterState } from '../systems/monster';
import { BOSS_IDS } from '../data/bosses';
import { CHEFES, isChefeId } from '../data/chefes';
import { ELEMENTS, type ElementId } from '../data/elements';
import { alvejavel, golpeDe } from '../systems/chefes';
import { marcar } from '../systems/reacoes';
import { assinaturaDoRosto } from '../render/chefesNovos';
import { type GuestSource } from '../ui/coopScreen';
import { dayOf } from '../systems/training';
import { serviceStats } from '../render/sculpt/sculptService';
import { exportSave, readSave, type SlotId } from '../systems/save';
import { VILLAGE_IDS, type VillageId } from '../data/places';
import { abandonQuest, exploredShare, goalOf, questDef, type QuestEvent } from '../systems/quests';
import { VILLAGE_BUILDS } from '../data/villageLife';
import { hourOf, isNight, type WeatherId } from '../systems/worldtime';
import { clockAtHour } from './comum';
import type { Game } from '../game';
import { instalarPartes } from './partes';
import { BASE_IDS, PARTS, type BaseId, type PartId } from '../data/body';
import { FLIGHT } from '../systems/flight';
import { estadoDoAudio } from './sistemas/audio';
import { emitirCombate2, ouvirCombate2, type EventoCombate2 } from '../systems/eventosCombate';
import { idiomaAtual, isIdioma, t as traduzir } from '../i18n';
import { MODOS_DALTONISMO, type ModoDaltonismo } from '../core/daltonismo';
import { emitirSom, type SomTocado } from '../audio/barramento';
import { estadoPwa } from '../platform/pwa';
import { estadoDasLegendas } from './sistemas/legendas';
import { vibracoesDe } from './sistemas/vibracao';
import { trocasDeIdiomaDe } from './sistemas/acessibilidade';

/** O jogo com os ganchos de depuração instalados. */
export type G = Game & DepuracaoPart;

/** Ganchos de depuração (testes automáticos). Só entram no build de teste: veja installDebugApi. */
export class DepuracaoPart {
  debugState(this: G): Record<string, unknown> {
    const h = this.p1;
    const p = h.body;
    const s = h.session;
    return {
      mode: this.mode,
      slot: h.slot,
      model: { ...h.model.debugInfo(), emoteBar: this.emoteBar.open, gear: h.model.gearCount, service: serviceStats() },
      ui: {
        input: this.inputDevice,
        hud: this.settings.ui.hud,
        calm: document.documentElement.dataset.calm ?? null,
        tip: this.tipBox.current?.id ?? null,
        tipsSeen: [...this.tipsSeen],
      },
      villagers: [...this.npcCreatures.entries()].map(([id, c]) => ({ id, tris: c.debugInfo().tris, bones: c.debugInfo().bones })),
      pipoModel: { tris: this.pipoModel.debugInfo().tris, bones: this.pipoModel.debugInfo().bones },
      npcSpots: Object.fromEntries(
        [...this.npcSpot.entries()].map(([id, n]) => [id, { x: +n.x.toFixed(2), z: +n.z.toFixed(2), act: n.act, walking: n.walking }]),
      ),
      profile: {
        unlocked: Object.keys(this.prof.unlocked).length,
        counters: { ...this.prof.counters },
        sets: { ...this.prof.sets },
        title: this.prof.title,
        frame: this.prof.frame,
        palette: this.prof.palette,
        emotes: this.unlockedEmotes(),
      },
      village: s
        ? {
            builds: JSON.parse(JSON.stringify(s.world.builds)),
            defended: [...s.world.defended],
            choices: { ...s.world.choices },
            upgrades: [...this.upgrades.keys()],
            wave: this.wave ? { village: this.wave.village, n: this.wave.n, alive: this.waveAlive().length, pause: this.wave.pause } : null,
            marks: Object.fromEntries([...this.npcMarks.entries()].filter(([, m]) => m.textContent).map(([id, m]) => [id, m.textContent])),
            boardMarks: Object.fromEntries([...this.boardMarks.entries()].map(([id, m]) => [id, m.textContent])),
          }
        : null,
      sandbox: this.sandbox,
      cheats: { ...this.cheats },
      perf: {
        quality: this.settings.graphics.quality,
        bloom: this.gfx.bloom,
        glow: glow.boost,
        particles: this.combat.effects.particles.count,
        props: { ...this.propField.counts },
        fps: this.fps.value,
        ...this.gfx.stats,
      },
      music: { mood: this.moodTracker.mood, ambience: this.audio.ambienceKey, combat: this.audio.combatOn },
      shake: this.p1.shake,
      photo: { open: this.openMenu === this.photoMode, filter: this.photoMode.filter, last: this.lastPicture },
      endgame: s
        ? {
            ng: s.world.ng,
            rift: { ...s.world.rift },
            unlocked: riftUnlocked(s),
            canNg: canStartNgPlus(s),
            portal: this.riftModel.visible,
            levelBonus: this.combat.levelBonus,
            run: this.rift ? { tier: this.rift.plan.tier, wave: this.rift.wave, left: this.rift.left, ids: [...this.rift.ids] } : null,
          }
        : null,
      player: { x: p.x, y: p.y, z: p.z, inWater: p.inWater, grounded: p.grounded, walkSpeed: p.walkSpeed },
      camera: { yaw: h.rig.yaw, pitch: h.rig.pitch, distance: h.rig.distance },
      biome: this.world.biomeAt(p.x, p.z),
      temperature: this.world.temperatureAt(p.x, p.z),
      monster: s ? structuredClone(s.monster) : null,
      body: {
        base: this.p1.model.currentGenome?.base ?? null,
        waterWalk: this.p1.body.waterWalk,
        maxSlope: this.p1.body.maxSlope,
        sprint: this.p1.body.sprintMultiplier,
      },
      session: s ? structuredClone({ ...s, monster: undefined }) : null,
      wilds: this.combat.wilds.map((w) => ({
        id: w.id,
        species: w.species,
        level: w.level,
        x: w.x,
        z: w.z,
        hp: w.hp,
        maxHp: w.maxHp,
        mode: w.mode,
        elite: w.elite ? [...w.elite] : null,
        boss: w.boss,
        attack: w.attack,
        defense: w.defense,
      })),
      boss: this.fight
        ? {
            id: this.fight.boss,
            wildId: this.fight.wildId,
            phase: this.fight.phase,
            wins: this.fight.wins,
            telegraphs: this.fight.telegraphs.map((t) => ({ attack: t.attack, kind: t.kind, x: t.x, z: t.z, r: t.r, t: t.t })),
            hazards: this.fight.hazards.map((z) => ({ kind: z.kind, x: z.x, z: z.z, r: z.r })),
            fx: this.bossFx.count,
            bar: !this.bossBar.root.classList.contains('hidden'),
            music: this.audio.inBattle,
          }
        : null,
      spells: h.spells.filter((sp) => sp).map((sp) => sp!.element),
      actives: h.spells.map((sp) => sp?.id ?? null),
      combat: { dodgeCd: h.dodgeCd, invuln: h.invuln, lock: h.lock?.id ?? null, casco: h.casco, aura: h.aura, dashing: h.body.dashing },
      training: this.training?.debug() ?? null,
      gear: s
        ? {
            equipped: Object.fromEntries(
              Object.entries(s.gear.equipped).map(([k, v]) => [k, v ? { uid: v.uid, base: v.base, rarity: v.rarity, sockets: v.sockets } : null]),
            ),
            bag: s.gear.bag.map((v) => ({ uid: v.uid, base: v.base, rarity: v.rarity, sockets: v.sockets })),
            recipes: [...s.gear.recipes],
            meshes: h.model.gearCount,
            mods: { crit: h.mods?.crit ?? 0, defense: h.mods?.defense ?? 0, lifesteal: h.mods?.lifesteal ?? 0 },
          }
        : null,
      world: s
        ? {
            quests: structuredClone(s.world.quests),
            tracked: s.world.tracked,
            rep: { ...s.world.rep },
            totems: [...s.world.totems],
            villages: [...s.world.villages],
            achievements: [...s.world.achievements],
            seen: [...s.world.seen],
            explored: exploredShare(s.world),
            escort: s.world.escort ? { ...s.world.escort } : null,
            hour: hourOf(s.clock),
            day: dayOf(s.clock),
            weather: this.weather,
            night: isNight(s.clock),
            aggroMult: this.combat.aggroMult,
            markers: this.questHud.markerCount(),
            pipoVisible: this.pipo.visible,
            weatherFx: this.weatherFx.points.visible,
            litTotems: [...this.totems.values()].filter((t) => t.isLit).length,
            bossWins: { ...s.world.bossWins },
            mutations: [...s.world.mutations],
            elites: s.world.stats.elites,
            bosses: [...s.world.stats.bosses],
          }
        : null,
      coop: {
        players: this.players.map((x) => ({
          index: x.index,
          name: x.monster!.name,
          level: x.monster!.level,
          x: x.body.x,
          z: x.body.z,
          hp: x.monster!.hp,
          maxHp: x.monster!.maxHp,
          down: x.downState.down,
          revive: x.downState.revive,
          pad: x.pad,
          saves: x.saves,
          slot: x.slot,
          spells: x.spells.filter(Boolean).length,
          wallet: x.session!.wallet,
          kills: Object.values(x.session!.kills).reduce((a, n) => a + (n ?? 0), 0),
          bossWins: { ...x.session!.world.bossWins },
          clock: x.session!.clock,
          invuln: x.invuln,
        })),
        split: this.splitKey,
        duel: this.duel
          ? { players: [...this.duel.players], hp: [...this.duel.hp], max: [...this.duel.max], countdown: this.duel.countdown, winner: this.duel.winner }
          : null,
        heroTargets: this.combat.heroTargets?.length ?? 0,
      },
      net: this.net
        ? {
            role: 'remoto',
            joined: this.net.joined,
            index: this.net.index,
            others: [...this.net.others.keys()],
            boss: this.net.boss?.id ?? null,
            paused: this.net.paused,
          }
        : { role: this.remoteLinks.size ? 'anfitriao' : null, remotes: [...this.remoteLinks.keys()].map((h) => h.index), inviting: !!this.lanInvite },
      resting: h.resting,
      interact: this.interactTarget
        ? this.interactTarget.kind === 'bush'
          ? this.interactTarget.bush.id
          : this.interactTarget.kind === 'vein'
            ? this.interactTarget.vein.id
            : this.interactTarget.kind === 'mapa31'
              ? this.interactTarget.acao
              : this.interactTarget.id
        : null,
      conditions: [...h.conditions],
      fps: this.fps.value,
      settings: this.settings,
      pads: [...this.pads.keys()],
      heroes: this.heroes.length,
      calls: this.gfx.renderer.info.render.calls,
      triangles: this.gfx.renderer.info.render.triangles,
    };
  }

  /** Runs survival for `seconds` of standing still where the player is. */
  debugSimulate(this: G, seconds: number): void {
    for (let t = 0; t < seconds; t += 0.25) this.updateMonster(this.p1, 0.25, 0);
  }

  debugSetSurvival(this: G, patch: Partial<MonsterState['survival']>): void {
    if (this.monster) Object.assign(this.monster.survival, patch);
  }

  /** Adds XP through the normal level-up path. */
  debugXp(this: G, amount: number): void {
    if (this.monster) this.grantXp(this.p1, amount);
  }

  debugPatchMonster(this: G, patch: { affinity?: Record<string, number>; desmaios?: number; care?: Record<string, number> }): void {
    const m = this.monster;
    if (!m) return;
    if (patch.affinity) Object.assign(m.affinity, patch.affinity);
    if (patch.desmaios !== undefined) m.care.desmaios = patch.desmaios;
    if (patch.care) Object.assign(m.care.seconds, patch.care);
  }

  /** Phase 11: set the clock (seconds) or force a weather (null = automatic). */
  debugWorld(this: G, patch: { clock?: number; hour?: number; weather?: WeatherId | null }): void {
    const s = this.session;
    if (!s) return;
    if (patch.clock !== undefined) s.clock = patch.clock;
    if (patch.hour !== undefined) s.clock = clockAtHour(s.clock, patch.hour);
    if (patch.weather !== undefined) this.weatherOverride = patch.weather;
    this.worldTimer = 0;
  }

  /** Forces a quest state (tests): 'ativa' also places the escort follower; null removes the quest. */
  debugSetQuest(this: G, id: string, state: 'ativa' | 'concluida' | 'entregue' | null): boolean {
    const s = this.session;
    const d = questDef(id);
    if (!s || !d) return false;
    if (state === null) {
      abandonQuest(s, id);
      return true;
    }
    s.world.quests[id] = { id, state, progress: state === 'ativa' ? 0 : goalOf(d.objective) };
    if (state === 'ativa' && d.objective.type === 'escoltar') s.world.escort = { quest: id, x: d.objective.fromX, z: d.objective.fromZ };
    if (state === 'ativa') s.world.tracked = id;
    this.worldTimer = 0;
    return true;
  }

  /** Feeds a quest event (bosses come in phase 12; tests use this). */
  debugQuestEvent(this: G, ev: QuestEvent): void {
    this.questEvents(ev);
  }

  debugSave(this: G): void {
    this.saveNow();
  }

  debugSetEnergy(this: G, v: number): void {
    if (this.session) this.session.energy = v;
  }

  /** Removes every wild (quiet tests). */
  /** Phase 13: adds a guest (slot 1-3, or 'teste' in the sandbox) on a gamepad index. Returns an error or null. */
  debugCoopJoin(this: G, source: GuestSource, pad: number): string | null {
    return this.joinGuest(source, pad);
  }

  debugCoopLeave(this: G, index: number): void {
    this.leaveGuest(index);
  }

  /** Moves or hurts any player (hp 0 knocks them out through the normal path). */
  debugHero(this: G, index: number, patch: { x?: number; z?: number; hp?: number }): boolean {
    const h = this.heroes[index];
    if (!h?.session) return false;
    if (patch.x !== undefined && patch.z !== undefined) {
      h.body.placeAt(patch.x, patch.z, this.world, h.body.facing);
      h.warp++;
    }
    if (patch.hp !== undefined) {
      h.session.monster.hp = Math.max(0, Math.round(patch.hp));
      if (h.session.monster.hp <= 0) this.knockOut(h);
    }
    return true;
  }

  /** A guest presses an action (as if on their pad). */
  debugGuestAction(this: G, index: number, action: string): void {
    const h = this.heroes[index];
    if (index > 0 && h?.session) this.onGuestAction(h, action as ActionId);
  }

  /**
   * Fase 30: troca a base e as costas do J1 (asas, por exemplo) pelo caminho normal de uma mutação:
   * modelo, escala e barra de ações refeitos. Devolve false se o pedido não vale.
   */
  debugCorpo(this: G, patch: { base?: string; costas?: string }): boolean {
    const h = this.p1;
    const m = h.session?.monster;
    if (!m) return false;
    if (patch.base !== undefined) {
      if (!BASE_IDS.includes(patch.base as BaseId)) return false;
      m.base = patch.base as BaseId;
    }
    if (patch.costas !== undefined) {
      const def = PARTS[patch.costas as PartId];
      if (!def || def.slot !== 'costas') return false;
      m.parts.costas = { id: def.id, tier: Math.max(1, m.parts.costas.tier), element: m.parts.costas.element };
    }
    h.model.setGenome(this.heroGenome(h, m));
    this.applyStageScale(h);
    this.refreshSpells(h, true);
    return true;
  }

  /** Fase 30: o voo do J1 agora (estado, fôlego, corrente, bloqueio, câmera de voo e o botão do toque). */
  debugVoo(this: G): Record<string, unknown> {
    const h = this.p1;
    const p = h.body;
    const jump = document.querySelector<HTMLElement>('.tc-jump');
    const barra = document.querySelector<HTMLElement>('.bar-folego');
    return {
      estado: p.flight.estado,
      folego: p.flight.folego,
      capacidade: p.flightCapacity,
      pode: p.flightAllowed,
      motivo: h.vooMotivo,
      naCorrente: !!p.flight.naCorrente,
      corrente: p.correnteSubida,
      emCombate: p.emCombate,
      altitude: p.altitude,
      teto: FLIGHT.teto,
      x: p.x,
      y: p.y,
      z: p.z,
      vy: p.vy,
      speed: p.speed,
      grounded: p.grounded,
      impactoVz: p.impactoVz,
      lutaDeChefe: this.lutaDeChefeAtiva(),
      fenda: !!this.rift,
      camera: { distanciaExtra: h.rig.distanciaExtra, pitchExtra: h.rig.pitchExtra, fov: this.gfx.camera.fov },
      inclinacao: h.model.root.rotation.z,
      clipe: h.model.clipeAtual,
      ventoDoVoo: h.ventoDoVoo,
      toque: jump
        ? {
            rotulo: jump.querySelector('.tc-rotulo')?.textContent ?? '',
            voo: jump.classList.contains('tc-voo'),
            corrente: jump.classList.contains('tc-corrente'),
          }
        : null,
      hudFolego: barra ? { visivel: !barra.classList.contains('hidden'), corrente: barra.classList.contains('na-corrente') } : null,
      sistemas: { ativos: this.sistemas.ids, desligados: [...this.sistemas.desligados] },
    };
  }

  /** Fase 30: pilares de vento a até `r` metros do J1 (dos blocos já carregados). */
  debugPilares(this: G, r = 80): Array<{ x: number; y: number; z: number; scale: number }> {
    const p = this.p1.body;
    return this.grid
      .perto(p.x, p.z, r)
      .filter((q) => q.kind === 'pilarVento')
      .map((q) => ({ x: q.x, y: q.y, z: q.z, scale: q.scale }));
  }

  /** Phase 15: endgame setup for tests (cycle, Fenda record, every boss beaten, level). */
  debugEndgame(this: G, patch: { ng?: number; best?: number; bosses?: boolean; oneBoss?: boolean; level?: number }): void {
    const s = this.p1.session;
    if (!s) return;
    if (patch.ng !== undefined) s.world.ng = Math.max(0, Math.floor(patch.ng));
    if (patch.best !== undefined) s.world.rift.best = Math.max(0, Math.floor(patch.best));
    if (patch.bosses) {
      for (const b of BOSS_IDS) s.world.bossWins[b] = Math.max(1, s.world.bossWins[b] ?? 0);
      s.world.stats.bosses = [...BOSS_IDS];
      s.world.mutations = [];
    }
    if (patch.level !== undefined) s.monster.level = Math.max(1, Math.min(30, Math.floor(patch.level)));
    if (patch.oneBoss && !s.world.stats.bosses.length) s.world.stats.bosses = [BOSS_IDS[0]];
  }

  debugDuel(this: G): boolean {
    this.tryStartDuel();
    return !!this.duel;
  }

  /** Fase 32: o estado do Combate 2.0 (lutador do J1, contagens, bandos, marcas e a luta do chefe novo). */
  debugC2(this: G): Record<string, unknown> {
    const c = this.c2;
    const l = c.lutadores.get(0);
    const n = c.chefe;
    const w = n ? this.combat.find(n.wildId) : null;
    const rosto = n ? this.combat.modelOf(n.wildId)?.rostoMontado : null;
    return {
      lutador: l
        ? {
            acao: l.acao?.passo.corrente ?? null,
            corrente: l.corrente,
            aparando: l.aparouEm !== null,
            esquivando: l.esquivouEm !== null,
            contra: l.contra?.mult ?? null,
            assistido: l.assistido,
          }
        : null,
      /** Fase 27: o clipe que o corpo do P1 toca agora. */
      clipe: this.p1.model.clipeAtual,
      /** Fase 30: a luta do chefe novo bloqueia o voo. */
      vooBloqueado: this.bloqueiosDeVoo.has('chefe'),
      contagem: structuredClone(c.contagem),
      ultimaReacao: c.ultimaReacao,
      escala: this.escalaDoMundoC2(),
      relogio: c.relogio,
      marcas: [...c.marcas.entries()].map(([id, m]) => ({ id, elemento: m.elemento })),
      campos: c.campos.length,
      // Leve (o smoke lê a cada quadro): modo e preparo de cada selvagem, e a assinatura do rosto de cada um.
      selvagens: this.combat.wilds.map((w) => ({ id: w.id, species: w.species, mode: w.mode, windup: w.windup, x: w.x, z: w.z, hp: w.hp })),
      rostos: this.combat.wilds.map((w) => ({ id: w.id, species: w.species, face: this.combat.modelOf(w.id)?.debugInfo().face ?? '' })),
      bandos: [...c.bandos.values()].map((b) => ({ id: b.id, membros: b.membros.map((m) => ({ id: m.id, papel: m.papel })), tokens: b.tokens })),
      chefe: n
        ? {
            id: n.luta.id,
            wildId: n.wildId,
            vida: n.luta.vida,
            vidaMax: n.luta.vidaMax,
            hp: w?.hp ?? null,
            fase: n.luta.fase,
            alvejavel: alvejavel(n.luta),
            nevoa: n.luta.nevoa.ativa,
            voo: n.luta.voo.noAr,
            espelhos: n.luta.espelhos.copias,
            escudo: n.luta.escudo.ativo,
            golpe: n.luta.golpe ? { id: n.luta.golpe.id, falta: n.luta.golpe.falta, defesa: golpeDe(n.luta, n.luta.golpe.id).defesa } : null,
            marca: n.marca,
            x: w?.x ?? null,
            z: w?.z ?? null,
            rosto: rosto ? assinaturaDoRosto(rosto) : null,
            reflexos: n.reflexos.length,
          }
        : null,
    };
  }

  /**
   * Fase 32: começa a luta de um chefe novo. Os do mundo: leva o J1 para a beira da arena (a arena acorda o chefe).
   * Os de masmorra (ou `aqui`): o chefe nasce a 10 m, na frente do J1. null encerra a luta.
   */
  debugChefeNovo(this: G, id: string | null, aqui = false): boolean {
    const s = this.session;
    if (!s) return false;
    this.encerrarChefeNovo(false, false);
    if (id === null) return true;
    if (!isChefeId(id)) return false;
    delete s.world.chefes[id];
    const def = CHEFES[id];
    const h = this.p1;
    if (def.local.tipo === 'bioma' && !aqui) {
      h.body.placeAt(def.posicao.x, def.posicao.z + def.arena * 0.5, this.world, Math.PI);
      h.rig.snapBehind(Math.PI);
      this.combat.calmAll();
      return this.acordarChefeNovo(id, def.posicao.x, def.posicao.z);
    }
    const p = h.body;
    return this.acordarChefeNovo(id, p.x + Math.sin(p.facing) * 10, p.z + Math.cos(p.facing) * 10 + Math.min(6, def.arena * 0.4));
  }

  /** Fase 32: põe uma marca elemental num selvagem (como se outro golpe tivesse acabado de acertar). */
  debugMarcar(this: G, id: number, elemento: string): boolean {
    const w = this.combat.find(id);
    if (!w || !(elemento in ELEMENTS)) return false;
    marcar(this.c2.marcas, id, elemento as ElementId, this.c2.relogio);
    return true;
  }

  /** Hits a wild for an exact amount (through the normal hit path: immunity, defeat, rewards). */
  debugHitWild(this: G, id: number, amount: number): boolean {
    const w = this.combat.find(id);
    if (!w || w.mode === 'morto') return false;
    this.combat.hit(w, { amount: Math.max(1, Math.round(amount)), crit: false, mult: 1 });
    return true;
  }

  /** Faints the monster now (checkpoint tests). */
  /** Phase 20: pretend the last input came from this device. */
  debugInputDevice(this: G, d: string): void {
    if (d === 'teclado' || d === 'controle' || d === 'toque') this.setInputDevice(d);
  }

  /** Phase 20: jumps the tip clock (time-based tips). */
  debugPlaySeconds(this: G, sec: number): void {
    this.playSeconds = sec;
    this.tipCheck = 0;
  }

  /** Phase 23: sets what each village has built (perf and look checks). */
  debugVillage(this: G, patch: { builds?: Partial<Record<VillageId, string[]>> }): boolean {
    const s = this.session;
    if (!s) return false;
    if (patch.builds)
      for (const v of VILLAGE_IDS) s.world.builds[v] = (patch.builds[v] ?? s.world.builds[v] ?? []).filter((b) => VILLAGE_BUILDS[v].includes(b));
    this.syncUpgrades(s);
    return true;
  }

  debugEmote(this: G, id: string): void {
    this.playEmote(this.p1, id as EmoteId);
  }

  debugFaint(this: G): void {
    const m = this.monster;
    if (!m || this.mode !== 'playing') return;
    m.hp = 0;
    this.faint(this.p1);
  }

  /** Adds an item (or Brilhos with id 'brilhos') to the bag. Returns how many fit. */
  debugGive(this: G, id: string, qty: number): number {
    const s = this.session;
    if (!s) return 0;
    if (id === 'brilhos') {
      s.wallet += qty;
      return qty;
    }
    return isItemId(id) ? addItem(s.inventory, id, qty) : 0;
  }

  /** Nearest shallow water to the spawn (a lake shore you can stand in). */
  debugFindWater(this: G): { x: number; z: number } | null {
    for (let r = 10; r < 200; r += 2) {
      for (let a = 0; a < 64; a++) {
        const x = Math.cos((a / 64) * Math.PI * 2) * r;
        const z = Math.sin((a / 64) * Math.PI * 2) * r;
        const h = this.world.heightAt(x, z);
        if (h < this.world.waterLevel - 0.1 && h > this.world.waterLevel - 0.6) return { x, z };
      }
    }
    return null;
  }

  /** Imports save text into the slot screen's chosen slot (no file dialog in tests). */
  debugImport(this: G, slot: SlotId, text: string): boolean {
    this.slotScreen.setImportTarget(slot);
    this.slotScreen.finishImport(text, true);
    return !!readSave(this.store, slot);
  }

  /**
   * Fase 35: o custo de desenho do último quadro (orçamento de desempenho).
   * memoryMB só existe nos navegadores que expõem performance.memory (Chrome).
   */
  debugRender(this: G): { calls: number; triangles: number; geometries: number; textures: number; programs: number; memoryMB: number | null } {
    const info = this.gfx.renderer.info;
    const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
    return {
      calls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      programs: info.programs?.length ?? 0,
      memoryMB: mem ? Math.round((mem.usedJSHeapSize / 1048576) * 10) / 10 : null,
    };
  }

  /** Fase 28: estado do motor de efeitos (o que está vivo, materiais, qualidade, tela). */
  debugEfeitos(this: G): Record<string, unknown> {
    const m = this.combat.effects.motor;
    return {
      vivos: m.vivos,
      materiais: m.materiais,
      qualidade: m.qualidadeAtual,
      fantasmasMax: m.fantasmas.max,
      tela: { ...m.tela.estado },
      calor: m.calor.length,
      controleExterno: this.combat.effects.controleExterno,
      passes: this.gfx.passes,
    };
  }

  debugExport(this: G, slot: SlotId): string | null {
    const data = readSave(this.store, slot);
    return data ? exportSave(data) : null;
  }
}

/**
 * Publica `window.__mer`, a API que os testes de navegador usam para dirigir o jogo.
 * Só é chamada no build de teste (`npm run build:teste`) e no servidor de desenvolvimento;
 * no build publicado (.exe, .apk, site) a chamada some e este arquivo nem entra no pacote.
 */
export function installDebugApi(game: Game): void {
  instalarPartes(game.constructor as { prototype: object }, [DepuracaoPart]);
  const g = game as G;
  // Fase 32: quantos eventos do Combate 2.0 a cena publicou, por tipo (o que o som e os efeitos escutam).
  const eventosC2: Record<string, number> = {};
  // E quantos efeitos da fase 28 estavam vivos no quadro seguinte a cada tipo (o EFEITOS escuta os mesmos eventos).
  const picoFx: Record<string, number> = {};
  ouvirCombate2((e) => {
    eventosC2[e.tipo] = (eventosC2[e.tipo] ?? 0) + 1;
    requestAnimationFrame(() => {
      const v = g.combat.effects.motor.vivos as unknown as Record<string, unknown>;
      const soma = Object.values(v).reduce<number>((a, x) => a + (typeof x === 'number' ? x : 0), 0);
      picoFx[e.tipo] = Math.max(picoFx[e.tipo] ?? 0, soma);
    });
  });
  (window as unknown as { __mer: unknown }).__mer = {
    state: () => g.debugState(),
    teleport: (x: number, z: number) => g.debugTeleport(x, z),
    simulate: (seconds: number) => g.debugSimulate(seconds),
    findWater: () => g.debugFindWater(),
    setSurvival: (patch: Record<string, number>) => g.debugSetSurvival(patch),
    give: (id: string, qty: number) => g.debugGive(id, qty),
    spawnWild: (species: string, level: number, dist?: number, elite?: boolean) => g.debugSpawnWild(species, level, dist, elite),
    boss: (id: string | null, wins?: number) => g.debugBoss(id, wins),
    hitWild: (id: number, amount: number) => g.debugHitWild(id, amount),
    coopJoin: (source: 1 | 2 | 3 | 'teste', pad: number) => g.debugCoopJoin(source, pad),
    coopLeave: (index: number) => g.debugCoopLeave(index),
    hero: (index: number, patch: { x?: number; z?: number; hp?: number }) => g.debugHero(index, patch),
    guestAction: (index: number, action: string) => g.debugGuestAction(index, action),
    duel: () => g.debugDuel(),
    endgame: (patch: { ng?: number; best?: number; bosses?: boolean; oneBoss?: boolean; level?: number }) => g.debugEndgame(patch),
    faint: () => g.debugFaint(),
    emote: (id: string) => g.debugEmote(id),
    village: (patch: Parameters<G['debugVillage']>[0]) => g.debugVillage(patch),
    inputDevice: (d: string) => g.debugInputDevice(d),
    playSeconds: (s: number) => g.debugPlaySeconds(s),
    clearWilds: () => g.debugClearWilds(),
    setEnergy: (v: number) => g.debugSetEnergy(v),
    xp: (n: number) => g.debugXp(n),
    patchMonster: (p: { affinity?: Record<string, number>; desmaios?: number; care?: Record<string, number> }) => g.debugPatchMonster(p),
    save: () => g.debugSave(),
    world: (patch: { clock?: number; hour?: number; weather?: 'limpo' | 'nublado' | 'chuva' | 'neve' | 'areia' | null }) => g.debugWorld(patch),
    setQuest: (id: string, state: 'ativa' | 'concluida' | 'entregue' | null) => g.debugSetQuest(id, state),
    questEvent: (ev: Parameters<G['debugQuestEvent']>[0]) => g.debugQuestEvent(ev),
    importSave: (slot: 1 | 2 | 3 | 'sandbox', text: string) => g.debugImport(slot, text),
    exportSave: (slot: 1 | 2 | 3 | 'sandbox') => g.debugExport(slot),
    /** Fase 35: números do renderizador para o orçamento de desempenho. */
    render: () => g.debugRender(),
    c2: () => g.debugC2(),
    eventosC2: () => ({ ...eventosC2 }),
    picoEfeitosC2: () => ({ ...picoFx }),
    chefeNovo: (id: string | null, aqui?: boolean) => g.debugChefeNovo(id, aqui),
    marcar: (id: number, elemento: string) => g.debugMarcar(id, elemento),
    /** Fase 28: motor de efeitos (o que está vivo, materiais, qualidade, tela). */
    efeitos: () => g.debugEfeitos(),
    /** Fase 30: corpo (base e costas), estado do voo e pilares de vento por perto. */
    corpo: (patch: { base?: string; costas?: string }) => g.debugCorpo(patch),
    voo: () => g.debugVoo(),
    pilares: (r?: number) => g.debugPilares(r),
    /** Fase 31: espaços, masmorra, Toca e eventos (jogo/mapa31.ts). */
    mapa31: g.apiMapa31(),
    /** Fase 29: o motor de som (volumes, camadas, paisagem, contagem de sons) e o sistema de áudio. */
    som: () => ({ motor: g.audio.depuracao(), sistema: estadoDoAudio(g), perfil: g.audio.perfilDeSaida }),
    /** Fase 29: publica eventos do Combate 2.0, como a cena faria (o som escuta). */
    combate2: (evs: EventoCombate2[]) => emitirCombate2(evs),
    /** Fase 29: põe o P1 num espaço interno só para o som (masmorra, casa ou Toca); null volta ao mundo. */
    espacoSom: (e: { tipo: 'masmorra' | 'casa' | 'toca'; id: string } | null) => {
      g.espacoAtual = e;
    },
    /** Fase 29: a fala de um morador (API do CONTEÚDO). Devolve a duração e as sílabas. */
    falar: (perfil: string, texto: string) => {
      const r = g.audio.voz.say(perfil, texto);
      return { duracao: r.duracao, silabas: r.silabas, truncada: r.truncada, audivel: r.audivel };
    },
    /** Fases 36 a 38: telas, companheiro, cozinha, cenas e desafios (src/jogo/depuracaoConteudo.ts). */
    conteudo: depuracaoConteudo(g),
    /** Fase 39: idioma, daltonismo, legendas, vibração, botões de toque e PWA. */
    acesso: {
      estado: () => ({
        idioma: idiomaAtual(),
        idiomaSalvo: g.settings.ui.idioma,
        lang: document.documentElement.lang,
        daltonismo: g.settings.access.daltonismo,
        corVida: getComputedStyle(document.documentElement).getPropertyValue('--cor-vida').trim(),
        legendasLigadas: g.settings.access.legendas,
        legendas: estadoDasLegendas(g)?.visiveis() ?? [],
        totalLegendas: estadoDasLegendas(g)?.total() ?? 0,
        vibracaoLigada: g.settings.access.vibracao,
        vibracoes: vibracoesDe(g),
        trocasDeIdioma: trocasDeIdiomaDe(g),
        toqueArrumando: g.input.touch.arrumando,
        touchLayout: { ...g.settings.controls.touchLayout },
        pwa: { ...estadoPwa },
        versao: __VERSAO__,
      }),
      /** Troca o idioma como o seletor das Configurações (vale na hora). */
      idioma: (id: string) => {
        if (!isIdioma(id)) return false;
        g.applySettings({ ...g.settings, ui: { ...g.settings.ui, idioma: id } });
        return true;
      },
      daltonismo: (m: string) => {
        if (!(MODOS_DALTONISMO as readonly string[]).includes(m)) return false;
        g.applySettings({ ...g.settings, access: { ...g.settings.access, daltonismo: m as ModoDaltonismo } });
        return true;
      },
      legendas: (ligadas: boolean) => g.applySettings({ ...g.settings, access: { ...g.settings.access, legendas: ligadas } }),
      vibracao: (ligada: boolean) => g.applySettings({ ...g.settings, access: { ...g.settings.access, vibracao: ligada } }),
      /** Um som no barramento, como o motor faria ao tocar (as legendas e a vibração escutam). */
      som: (s: SomTocado) => emitirSom(s),
      /** Uma chave traduzida no idioma atual. */
      t: (chave: string) => traduzir(chave),
      arrumarToque: () => g.organizarToque(),
      moverToque: (id: string, x: number, y: number) => g.input.touch.moverParaTeste(id, x, y),
    },
  };
}
