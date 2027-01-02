import { cardInfo, pictureName } from '../systems/card';
import { drawCard, drawFrame, PHOTO_FILTERS } from '../ui/photoMode';
import { type Session } from '../systems/session';
import { checkAchievements, hasReward } from '../systems/achievements';
import { bump, saveProfile } from '../systems/profile';
import { TIER_LABEL } from '../data/achievements';
import { FRAMES, TITLES } from '../data/cosmetics';
import { type ChoosableKind } from '../ui/achievementsScreen';
import type { Game } from '../game';

import { t } from '../i18n';
/** Perfil e conquistas: perfil do aparelho, cosméticos, fotos e cartas. Parte da classe Game: os métodos rodam com `this` = o jogo (veja docs/planos/fase-35.md). */
export class PerfilPart {
  /** Unlocks what is due, with a toast per tier, and keeps the profile on disk. */
  checkProfile(this: Game, s: Session): void {
    const got = checkAchievements(s, this.prof);
    for (const a of got) {
      this.toast(
        t('jogo.perfil.checkProfile.conquista', {
          icon: a.icon,
          valor: TIER_LABEL[a.tier],
          nome: a.name,
          valor2: a.reward ? t('jogo.perfil.checkProfile.recompensa_nova_conquistas') : '',
        }),
        'good',
      );
      this.audio.achievement(a.tier);
    }
    if (got.length || this.profileDirty) this.storeProfile();
  }

  storeProfile(this: Game): void {
    this.profileDirty = false;
    if (!this.sandbox) saveProfile(this.store, this.profile);
  }

  /** Title, frame or colours chosen in the achievements screen (only rewards already earned). */
  chooseCosmetic(this: Game, kind: ChoosableKind, id: string | null): void {
    const p = this.prof;
    if (id !== null && !hasReward(p, kind, id)) return;
    if (kind === 'titulo') p.title = id;
    else if (kind === 'moldura') p.frame = id;
    else {
      p.palette = id;
      const h = this.p1;
      if (h.session) h.model.setGenome(this.heroGenome(h, h.session.monster));
    }
    this.storeProfile();
    const s = this.p1.session;
    if (s) this.checkProfile(s);
  }

  /** Counts a profile event (never in the sandbox). */
  count(this: Game, key: string, n = 1): void {
    if (this.sandbox) return;
    bump(this.prof, key, n);
    this.profileDirty = true;
  }

  /** The current view as a plain 2D canvas (read right after drawing, in the same task). */
  grabView(this: Game): HTMLCanvasElement {
    this.gfx.render();
    const src = this.gfx.renderer.domElement;
    const c = document.createElement('canvas');
    c.width = src.width;
    c.height = src.height;
    c.getContext('2d')!.drawImage(src, 0, 0);
    return c;
  }

  savePhoto(this: Game, filter: string): void {
    const shot = this.grabView();
    const css = PHOTO_FILTERS[filter]?.css ?? 'none';
    const out = document.createElement('canvas');
    out.width = shot.width;
    out.height = shot.height;
    const g = out.getContext('2d')!;
    if (css !== 'none') g.filter = css;
    g.drawImage(shot, 0, 0);
    g.filter = 'none';
    const frame = this.prof.frame ? FRAMES[this.prof.frame] : undefined;
    if (frame) drawFrame(g, out.width, out.height, frame);
    this.count('fotos');
    this.offerPicture(out, 'foto');
  }

  saveCard(this: Game, filter: string): void {
    const s = this.p1.session;
    if (!s) return;
    const shot = this.grabView();
    // The middle of the view: the monster is there in third person.
    const side = Math.round(Math.min(shot.width, shot.height) * 0.8);
    const portrait = document.createElement('canvas');
    portrait.width = Math.round(side * 1.3);
    portrait.height = side;
    portrait.getContext('2d')!.drawImage(shot, (shot.width - portrait.width) / 2, (shot.height - side) / 2, portrait.width, side, 0, 0, portrait.width, side);
    const frame = this.prof.frame ? (FRAMES[this.prof.frame] ?? null) : null;
    const honor = this.prof.title ? (TITLES[this.prof.title] ?? '') : '';
    const card = drawCard(cardInfo(s, { ...this.cardExtra(s), honor }), portrait, PHOTO_FILTERS[filter]?.css ?? 'none', frame);
    this.count('cartoes');
    this.offerPicture(card, 'cartao');
  }

  /** NG+ cycle and best Fenda for the card (phase 15.3 fills them in). */
  cardExtra(this: Game, s: Session): { cycle?: number; rift?: number } {
    return { cycle: s.world.ng, rift: s.world.rift.best };
  }

  offerPicture(this: Game, canvas: HTMLCanvasElement, kind: 'foto' | 'cartao'): void {
    const name = pictureName(kind, this.p1.requireSession().monster.name, new Date());
    this.lastPicture = { kind, width: canvas.width, height: canvas.height, name };
    this.photoMode.showPreview(canvas.toDataURL('image/png'), name);
    this.audio.click();
  }
}
