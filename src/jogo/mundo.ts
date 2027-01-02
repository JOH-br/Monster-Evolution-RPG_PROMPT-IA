import { pesoDoPasso, superficieDoPasso } from './sistemas/audio';
import * as THREE from 'three';
import { ambienceFor, threatCount } from '../systems/music';
import { ELEMENTS } from '../data/elements';
import { CAMPFIRE, NPCS, FORGE, isVillager } from '../data/npcs';
import { SculptCreature } from '../render/sculpt/sculptCreature';
import { type Session } from '../systems/session';
import { el, textoDe } from '../ui/dom';
import { BIOMES } from '../world/biomes';
import { BOSS_IDS, BOSSES, CREATURES, isWildSpecies } from '../data/bosses';
import { buildAltar } from '../render/bossFx';
import { DUEL_RING } from '../systems/coop';
import { dayOf } from '../systems/training';
import { generateVeins } from '../world/veins';
import { type Prop } from '../world/props';
import { Hero } from '../hero';
import { BOARD, BOSS_ARENAS, TOTEM_IDS, TOTEMS, TRAVEL_SAFE, VILLAGE_IDS, VILLAGES, type TotemId } from '../data/places';
import { discover, expireDailies, fogIndex, questTick, revealAround, stepEscort } from '../systems/quests';
import { BOARD_SPOT } from '../data/villageLife';
import { buildVillageBoard } from '../render/worldModels';
import { isNight, nightChill, WEATHER, type WeatherId } from '../systems/worldtime';
import { climaDoSetor, setorDe } from '../systems/ecologia';
import { Totem } from '../render/worldModels';
import { STEP_DISTANCE, SPAWN, airTemperature } from './comum';
import type { Game } from '../game';

import { t as tr, L } from '../i18n';
/** Mundo e ambiente: construção dos lugares, clima, hora, temperatura, mapa, viagem, música e qualidade. Parte da classe Game: os métodos rodam com `this` = o jogo (veja docs/planos/fase-35.md). */
export class MundoPart {
  /** NPCs, the campfire and the bushes block movement like trees do. */
  villageColliders(this: Game): Prop[] {
    const c = (x: number, z: number, radius: number): Prop => ({ kind: 'rocha', x, y: 0, z, scale: 1, rotation: 0, radius });
    return [
      ...Object.values(NPCS)
        .filter((n) => !isVillager(n.id))
        .map((n) => c(n.x, n.z, 0.9)),
      ...VILLAGE_IDS.map((v) => c(BOARD_SPOT[v].x, BOARD_SPOT[v].z, 0.8)),
      c(CAMPFIRE.x, CAMPFIRE.z, 0.8),
      c(FORGE.x, FORGE.z, 0.7),
      ...this.bushes.map((b) => c(b.x, b.z, 0.7)),
      ...generateVeins(this.world).map((v) => c(v.x, v.z, 0.9)),
      ...this.villageBuilds.flatMap((v) => v.huts.map((hut) => c(hut.x, hut.z, hut.r))),
      ...TOTEM_IDS.map((id) => c(TOTEMS[id].x, TOTEMS[id].z, 0.7)),
      c(BOARD.x, BOARD.z, 0.9),
    ];
  }

  buildVillage(this: Game): void {
    for (const npc of Object.values(NPCS)) {
      const c = new SculptCreature(undefined, { role: 'wild' });
      c.setVillager(npc.id);
      this.npcCreatures.set(npc.id, c);
      const g = c.root;
      g.name = `npc-${npc.id}`;
      g.position.set(npc.x, this.world.heightAt(npc.x, npc.z), npc.z);
      g.rotation.y = npc.facing;
      this.npcModels.set(npc.id, g);
      this.npcSpot.set(npc.id, { x: npc.x, z: npc.z, facing: npc.facing, act: null, walking: false });
      this.gfx.scene.add(g);
      const mark = el('span', { class: 'npc-mark', 'aria-hidden': 'true' });
      this.npcMarks.set(npc.id, mark);
      this.overlay.set(
        `npc-${npc.id}`,
        el(
          'div',
          { class: 'npc-tag' },
          mark,
          textoDe(() => npc.name),
          el(
            'small',
            {},
            textoDe(() => npc.role),
          ),
        ),
        32,
      );
      this.overlay.move(`npc-${npc.id}`, npc.x, g.position.y + 2.5, npc.z);
    }
    this.campfire.group.position.set(CAMPFIRE.x, this.world.heightAt(CAMPFIRE.x, CAMPFIRE.z), CAMPFIRE.z);
    this.gfx.scene.add(this.campfire.group);
    this.setBushReady(() => true);
    this.forgeModel.position.set(FORGE.x, this.world.heightAt(FORGE.x, FORGE.z), FORGE.z);
    this.forgeModel.rotation.y = 0.5;
    this.overlay.set(
      'forja',
      el('div', { class: 'npc-tag forge-tag' }, L('jogo.mundo.buildVillage.bancada'), el('small', {}, L('jogo.mundo.buildVillage.forja'))),
      24,
    );
    this.overlay.move('forja', FORGE.x, this.forgeModel.position.y + 1.9, FORGE.z);
    this.setVeinReady(() => true);
  }

  /** Bushes and veins: the map's own and the ones of the loaded blocks. */
  setBushReady(this: Game, isReady: (id: string) => boolean): void {
    this.bushField.setReady(isReady);
    this.streamer.setBushReady(isReady);
  }

  setVeinReady(this: Game, isReady: (id: string) => boolean): void {
    this.veinField.setReady(isReady);
    this.streamer.setVeinReady(isReady);
  }

  /** Weather of the sector the player is in (fase 31): a regional event can cover this sector alone. */
  weatherHere(this: Game, x: number, z: number, clock: number): WeatherId {
    return climaDoSetor(this.world.config.seed, this.world.biomeAt(x, z), setorDe(x, z), clock);
  }

  /** Villages, totems, the quest board, the escort follower and the weather particles. */
  buildWorldPlaces(this: Game): void {
    for (const v of this.villageBuilds) this.gfx.scene.add(v.group);
    for (const id of TOTEM_IDS) {
      const t = TOTEMS[id];
      const y = this.world.heightAt(t.x, t.z);
      const totem = new Totem(t.x, y, t.z);
      this.totems.set(id, totem);
      this.gfx.scene.add(totem.group);
      this.overlay.set(
        `totem-${id}`,
        el(
          'div',
          { class: 'place-tag' },
          textoDe(() => `🔥 ${t.name}`),
        ),
        26,
      );
      this.overlay.move(`totem-${id}`, t.x, y + 4, t.z);
    }
    this.boardModel.position.set(BOARD.x, this.world.heightAt(BOARD.x, BOARD.z), BOARD.z);
    this.boardModel.rotation.y = Math.atan2(SPAWN.x - BOARD.x, SPAWN.z - BOARD.z);
    this.overlay.set('quadro', el('div', { class: 'place-tag' }, L('jogo.mundo.buildWorldPlaces.quadro_avisos')), 24);
    this.overlay.move('quadro', BOARD.x, this.boardModel.position.y + 2.8, BOARD.z);
    for (const v of VILLAGE_IDS) {
      const b = buildVillageBoard(VILLAGES[v].roof);
      const at = BOARD_SPOT[v];
      b.position.set(at.x, this.world.heightAt(at.x, at.z), at.z);
      b.rotation.y = Math.atan2(VILLAGES[v].x - at.x, VILLAGES[v].z - at.z) + Math.PI * 0.15;
      this.villageBoards.set(v, b);
      this.gfx.scene.add(b);
      const mark = el('span', { class: 'npc-mark', 'aria-hidden': 'true' });
      this.boardMarks.set(v, mark);
      this.overlay.set(`vboard-${v}`, el('div', { class: 'place-tag' }, mark, L('jogo.mundo.buildWorldPlaces.pedidos')), 22);
      this.overlay.move(`vboard-${v}`, at.x, b.position.y + 2.4, at.z);
    }
    this.pipo.visible = false;
    this.pipo.name = 'pipo';
    this.pipoModel.setVillager('pipo');
    this.pipo.add(this.pipoModel.root);
    this.gfx.scene.add(this.boardModel, this.pipo, this.weatherFx.points);
    for (const id of BOSS_IDS) {
      const a = BOSS_ARENAS[id];
      const altar = buildAltar(new THREE.Color(ELEMENTS[BOSSES[id].element].color).getHex());
      altar.group.position.set(a.x, this.world.heightAt(a.x, a.z), a.z);
      this.altars.set(id, altar);
      this.gfx.scene.add(altar.group);
      this.overlay.set(
        `altar-${id}`,
        el(
          'div',
          { class: 'place-tag boss-place' },
          textoDe(() => `☠ ${a.name}`),
        ),
        34,
      );
      this.overlay.move(`altar-${id}`, a.x, altar.group.position.y + 3.6, a.z);
    }
    this.gfx.scene.add(this.bossFx.group);
    this.duelRing.position.set(DUEL_RING.x, this.world.heightAt(DUEL_RING.x, DUEL_RING.z), DUEL_RING.z);
    this.gfx.scene.add(this.duelRing);
    this.overlay.set('ringue', el('div', { class: 'place-tag' }, L('jogo.mundo.buildWorldPlaces.ringue_duelo')), 30);
    this.overlay.move('ringue', DUEL_RING.x, this.duelRing.position.y + 2.6, DUEL_RING.z);
  }

  /** Air temperature here and now: biome, campfire, night chill and weather. */
  airAt(this: Game, s: Session, x: number, z: number): number {
    return airTemperature(this.world.temperatureAt(x, z) + nightChill(s.clock) + WEATHER[this.weather].temp + this.villagePerkTemp(s, x, z), x, z);
  }

  /** Escort every frame; fog, discoveries, bestiary, quests, day, night and weather a few times a second. */
  updateWorld(this: Game, h: Hero, dt: number): void {
    const s = h.session;
    if (!s) return;
    const p = h.body;
    const w = s.world;
    const es = stepEscort(s, p.x, p.z, dt);
    if (es === 'espera' && !this.escortWarned) {
      this.escortWarned = true;
      this.toast(tr('jogo.mundo.updateWorld.pipo_ficou_tras_espera'), 'warn');
    } else if (es === 'segue') this.escortWarned = false;

    this.worldTimer -= dt;
    if (this.worldTimer > 0) return;
    this.worldTimer = 0.25;
    const cell = fogIndex(p.x, p.z);
    if (cell !== this.lastFog) {
      this.lastFog = cell;
      revealAround(w, p.x, p.z);
    }
    const found = discover(w, p.x, p.z);
    for (const t of found.totems) {
      this.totems.get(t)?.setLit(true);
      this.toast(tr('jogo.mundo.updateWorld.totem_aceso_viagem_rapida', { nome: TOTEMS[t].name, keyText: this.keyText('mapa') }), 'good');
      this.audio.jump();
      this.questEvents({ type: 'totem', totem: t }, h);
    }
    for (const v of found.villages) this.toast(tr('jogo.mundo.updateWorld.descobriu', { nome: VILLAGES[v].name }), 'good');
    for (const wild of this.combat.wilds) {
      const sp = wild.species;
      if (!isWildSpecies(sp) || w.seen.includes(sp) || Math.hypot(wild.x - p.x, wild.z - p.z) > 20) continue;
      w.seen.push(sp);
      this.toast(tr('jogo.mundo.updateWorld.bestiario_registrado', { nome: CREATURES[wild.species].name, keyText: this.keyText('diario') }), 'info');
    }
    for (const d of questTick(s, p.x, p.z)) this.questReady(d);
    this.updateBoss(h);

    const day = dayOf(s.clock);
    if (day !== this.lastDay) {
      this.lastDay = day;
      expireDailies(s);
      this.toast(tr('jogo.mundo.updateWorld.novo_dia_quadro_avisos'), 'info');
    }
    const night = isNight(s.clock);
    this.combat.aggroMult = night ? 1.3 : 1;
    if (this.nightShown !== null && night !== this.nightShown)
      this.toast(night ? tr('jogo.mundo.updateWorld.anoiteceu_selvagens_ficam_mais') : tr('jogo.mundo.updateWorld.amanheceu'), 'info');
    this.nightShown = night;
    this.weather = this.weatherOverride ?? this.weatherHere(p.x, p.z, s.clock);
    if (this.weatherShown !== null && this.weather !== this.weatherShown) {
      const wd = WEATHER[this.weather];
      this.toast(`${wd.icon} ${wd.name}${this.weather === 'chuva' ? tr('jogo.mundo.updateWorld.mata_sede_fortalece_agua') : ''}.`, 'info');
    }
    this.weatherShown = this.weather;
    this.weatherFx.set(this.weather);
    this.checkProfile(s);
  }

  /** Paints biomes, height and water into the map canvas (2 m per pixel block). */
  paintMap(this: Game, ctx: CanvasRenderingContext2D, size: number): void {
    const img = ctx.createImageData(size, size);
    const hex = (c: string) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
    const colors = Object.fromEntries(Object.entries(BIOMES).map(([id, b]) => [id, hex(b.uiColor)])) as Record<string, number[]>;
    const step = 2;
    const half = this.world.half;
    for (let py = 0; py < size; py += step) {
      for (let px = 0; px < size; px += step) {
        const x = (px / size) * half * 2 - half;
        const z = (py / size) * half * 2 - half;
        const hgt = this.world.heightAt(x, z);
        let rgb: number[];
        if (Math.abs(x) > this.world.limit || Math.abs(z) > this.world.limit) rgb = [40, 44, 52];
        else if (hgt < this.world.waterLevel) rgb = [70, 130, 190];
        else {
          const base = colors[this.world.biomeAt(x, z)];
          const shade = 0.55 + Math.max(0, Math.min(0.6, (hgt - this.world.waterLevel) / 30));
          rgb = base.map((c) => Math.min(255, c * shade));
        }
        for (let dy = 0; dy < step; dy++) {
          for (let dx = 0; dx < step; dx++) {
            const i = ((py + dy) * size + px + dx) * 4;
            img.data[i] = rgb[0];
            img.data[i + 1] = rgb[1];
            img.data[i + 2] = rgb[2];
            img.data[i + 3] = 255;
          }
        }
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  /** Map → lit totem. Not with a hostile wild near, nor while escorting Pipo. */
  fastTravel(this: Game, id: TotemId): void {
    const h = this.p1;
    const s = h.requireSession();
    const p = h.body;
    if (!s.world.totems.includes(id)) return;
    if (s.world.escort) {
      this.audio.denied();
      this.mapScreen.note(tr('jogo.mundo.fastTravel.pipo_tem_medo_totens'));
      return;
    }
    if (this.combat.threatNear(p.x, p.z, TRAVEL_SAFE)) {
      this.audio.denied();
      this.mapScreen.note(tr('jogo.mundo.fastTravel.ha_selvagem_bravo_por'));
      return;
    }
    const t = TOTEMS[id];
    this.closeMenu();
    const facing = Math.atan2(SPAWN.x - t.x, SPAWN.z - t.z);
    p.placeAt(t.x + Math.sin(facing) * 2.4, t.z + Math.cos(facing) * 2.4, this.world, facing);
    h.rig.snapBehind(facing);
    this.lastFog = -1;
    this.worldTimer = 0;
    this.audio.jump();
    this.toast(tr('jogo.mundo.fastTravel.viajou', { nome: t.name }), 'good');
    this.saveNow();
  }

  /** Music follows the game (phase 15): biome and night pick the chords, hunting wilds bring the combat layer. */
  updateMusic(this: Game, dt: number): void {
    const h = this.p1;
    const s = h.session;
    if (!s || this.mode === 'title' || this.mode === 'creating') {
      this.audio.setCombat(false);
      return;
    }
    const amb = ambienceFor(this.world.biomeAt(h.body.x, h.body.z), isNight(s.clock));
    if (amb.key !== this.audio.ambienceKey) this.audio.setAmbience(amb);
    const boss = this.net?.joined ? !!this.net.boss : !!this.fight;
    const players = this.screens.map((x) => ({ x: x.body.x, z: x.body.z }));
    const mood = this.moodTracker.update(dt, { boss, threats: threatCount(this.combat.wilds, players) });
    this.audio.setCombat(mood === 'combate');
  }

  playMovementSounds(this: Game, h: Hero, dt: number): void {
    const p = h.body;
    // Monstro com asas nas costas bate as asas ao pular, em vez do pulo simples.
    const back = h.monster?.parts.costas.id;
    if (p.jumped) {
      if (back === 'asas' || back === 'asasVazio') this.audio.flap();
      else this.audio.jump();
    }
    if (p.landed) this.audio.land();
    if (p.inWater && !h.wasInWater) this.audio.splash();
    h.wasInWater = p.inWater;
    if (p.grounded && !p.inWater && p.speed > 0.5) {
      h.stepDistance += p.speed * dt;
      if (h.stepDistance >= STEP_DISTANCE) {
        h.stepDistance = 0;
        // Fase 29: o passo soa pela superfície (grama, neve, areia, pedra, madeira, água rasa, lama) e pelo peso.
        this.audio.passo(superficieDoPasso(this, h), { peso: pesoDoPasso(h), correndo: p.speed > p.walkSpeed * 1.2 });
      }
    }
  }
}
