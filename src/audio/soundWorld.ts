import type { MusicLayer, MusicThemeId } from '../data/musicThemes';
import { periodoDe, SOUNDSCAPES, soundscapeFor, type OverlayId, type PlaceKind, type SoundscapeId } from '../data/soundscapes';
import { AmbienceEngine } from './ambienceEngine';
import type { StingerKind } from './composer';
import { MusicDirector, type MusicOutput } from './musicDirector';
import { MusicEngine } from './musicEngine';
import type { NotePlayer } from './notePlayer';

/**
 * Fachada do "mundo sonoro" (fase 29): recebe o estado do jogo e distribui para a música em
 * camadas e para o ambiente. O jogo só precisa chamar `atualizar` (a cada quadro ou quando algo
 * muda); o mundo roda o próprio relógio (100 ms) com o tempo do AudioContext.
 *
 * Enquanto o jogo usa só a API antiga (`setAmbience`, `setCombat`, `setBattle`), o AudioEngine
 * traduz essas chamadas com `legado`. Quando `atualizar` é chamado pela primeira vez, a entrada
 * antiga passa a ser ignorada.
 */

export interface WorldSoundState {
  /** Bioma do mundo (aceita os ids novos da fase 31, com ou sem acento). */
  bioma: string;
  /** Hora do dia, 0 a 24 (`hourOf(clock)`). */
  hora: number;
  lugar: PlaceKind;
  /** Perigo alvo, 0 a 1 (`perigoDe`). */
  perigo: number;
  /** Luta de chefe: nota raiz (`BossDef.music`) e fase; null fora da luta. */
  chefe: { raiz: number; fase: number } | null;
  /** Proximidade (0 a 1) de água, fogo, e intensidade de chuva e vento forte. */
  agua: number;
  fogo: number;
  chuva: number;
  vento: number;
}

export const DEFAULT_WORLD_STATE: WorldSoundState = {
  bioma: 'verdejante',
  hora: 12,
  lugar: 'aberto',
  perigo: 0,
  chefe: null,
  agua: 0,
  fogo: 0,
  chuva: 0,
  vento: 0,
};

const WORLD_TICK_MS = 100;

export interface WorldWiring {
  ctx: AudioContext;
  musica: AudioNode;
  ambiente: AudioNode;
  player: NotePlayer;
  /** Ajusta o envio para a reverberação (0 a 1). */
  setReverb: (amount: number) => void;
}

export interface WorldSnapshot {
  estado: WorldSoundState;
  moderno: boolean;
  tema: MusicThemeId | null;
  temaTocando: MusicThemeId | null;
  paisagem: SoundscapeId;
  perigo: number;
  camadas: Record<MusicLayer, number> | null;
  alvos: Record<MusicLayer, number> | null;
  notasAgendadas: Record<MusicLayer, number> | null;
  musicaLigada: boolean;
  leitosEmCache: string[];
  disparos: Record<string, number>;
  marcadores: StingerKind[];
  /** Leitos renderizados no Worker? E quanto tempo cada um levou (ms). */
  renderLeitos: { worker: boolean; tempos: Record<string, number> } | null;
}

export class SoundWorld {
  readonly director = new MusicDirector();
  private state: WorldSoundState = { ...DEFAULT_WORLD_STATE };
  private modern = false;
  private music: MusicEngine | null = null;
  private ambience: AmbienceEngine | null = null;
  private wiring: WorldWiring | null = null;
  private timer: number | null = null;
  private lastTime = 0;
  private musicWanted = false;
  private last: MusicOutput | null = null;
  private readonly stingerLog: StingerKind[] = [];
  /** Controle manual da música (página de teste): substitui a saída do diretor. */
  private manual: MusicOutput | null = null;

  /** Liga o mundo ao grafo de áudio (no primeiro gesto do jogador). */
  attach(w: WorldWiring): void {
    if (this.wiring) return;
    this.wiring = w;
    this.music = new MusicEngine(w.ctx, w.musica, w.player);
    this.ambience = new AmbienceEngine(w.ctx, w.ambiente, w.player);
    this.lastTime = w.ctx.currentTime;
    this.ambience.start();
    this.timer = window.setInterval(() => this.tick(), WORLD_TICK_MS);
    this.tick();
    if (this.musicWanted) this.music.start();
  }

  /** Para os relógios do mundo (página de teste, troca de contexto). */
  detach(): void {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    this.music?.stop();
    this.ambience?.stop();
  }

  /** Estado do jogo (parcial: o que não vier fica como estava). Entrada moderna. */
  atualizar(patch: Partial<WorldSoundState>): void {
    this.modern = true;
    this.state = { ...this.state, ...patch };
  }

  /** Entrada da API antiga; ignorada depois que o jogo passa a chamar `atualizar`. */
  legado(patch: Partial<WorldSoundState>): void {
    if (this.modern) return;
    this.state = { ...this.state, ...patch };
  }

  /** Luta de chefe (vale nas duas entradas: é um evento claro do jogo). */
  definirChefe(chefe: { raiz: number; fase: number } | null): void {
    this.state = { ...this.state, chefe };
  }

  /** Marcador por evento: `vitoria`, `faseChefe`, `descoberta` (os do dia e do perigo são automáticos). */
  marcador(kind: StingerKind): void {
    this.director.marcador(kind);
  }

  /** Página de teste: toca o tema e as camadas pedidas, ignorando o diretor; null devolve o controle. */
  forcarMusica(out: MusicOutput | null): void {
    this.manual = out;
  }

  startMusic(): void {
    this.musicWanted = true;
    this.music?.start();
  }

  stopMusic(): void {
    this.musicWanted = false;
    this.music?.stop();
  }

  get musicEngine(): MusicEngine | null {
    return this.music;
  }

  get ambienceEngine(): AmbienceEngine | null {
    return this.ambience;
  }

  get paisagem(): SoundscapeId {
    return soundscapeFor(this.state.bioma, this.state.lugar);
  }

  get estado(): WorldSoundState {
    return { ...this.state };
  }

  private tick(): void {
    const w = this.wiring;
    if (!w || !this.music || !this.ambience) return;
    const now = w.ctx.currentTime;
    const dt = Math.min(1, Math.max(0, now - this.lastTime));
    this.lastTime = now;
    const s = this.state;
    const out = this.director.update(dt, { bioma: s.bioma, lugar: s.lugar, hora: s.hora, perigo: s.perigo, chefe: s.chefe });
    this.last = out;
    for (const k of out.marcadores) {
      this.stingerLog.push(k);
      if (this.stingerLog.length > 20) this.stingerLog.shift();
    }
    if (this.musicWanted) this.music.apply(this.manual ?? out, () => this.director.nextVariant());
    const paisagem = this.paisagem;
    const camadas: Partial<Record<OverlayId, number>> = {
      agua: s.agua,
      fogo: s.fogo,
      chuva: s.lugar === 'caverna' || s.lugar === 'masmorra' || s.lugar === 'interior' ? 0 : s.chuva,
      vento: s.vento,
    };
    this.ambience.set({ paisagem, periodo: periodoDe(s.hora), camadas });
    w.setReverb(SOUNDSCAPES[paisagem].reverb);
  }

  snapshot(): WorldSnapshot {
    return {
      estado: { ...this.state },
      moderno: this.modern,
      tema: this.last?.tema ?? null,
      temaTocando: this.music?.theme ?? null,
      paisagem: this.paisagem,
      perigo: this.director.perigo,
      camadas: this.music?.layerLevels() ?? null,
      alvos: this.music?.layerTargets() ?? null,
      notasAgendadas: this.music ? { ...this.music.scheduled } : null,
      musicaLigada: this.music?.running ?? false,
      leitosEmCache: this.ambience?.cachedBeds() ?? [],
      disparos: { ...(this.ambience?.fired ?? {}) },
      marcadores: [...this.stingerLog],
      renderLeitos: this.ambience?.renderInfo() ?? null,
    };
  }
}
