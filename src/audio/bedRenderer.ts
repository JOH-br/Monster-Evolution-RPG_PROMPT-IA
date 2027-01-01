import type { OverlayId, SoundscapeId } from '../data/soundscapes';
import { renderOverlayBed, renderSoundscapeBed } from './beds';

/**
 * Renderiza leitos sem travar o jogo: num Worker quando dá; sem Worker (ou se ele falhar),
 * na linha principal, mas fora do quadro atual (num `setTimeout`). Pedidos repetidos da mesma
 * chave esperam a mesma renderização.
 */
export class BedRenderer {
  private worker: Worker | null = null;
  private readonly waiting = new Map<string, Array<(d: Float32Array) => void>>();
  /** Milissegundos de cada renderização (depuração). */
  readonly tempos: Record<string, number> = {};
  private readonly started = new Map<string, number>();

  constructor() {
    try {
      this.worker = new Worker(new URL('./bedWorker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e: MessageEvent<{ key: string; data: Float32Array }>) => this.done(e.data.key, e.data.data);
      this.worker.onerror = () => this.fallback();
    } catch {
      this.worker = null;
    }
  }

  get usaWorker(): boolean {
    return this.worker !== null;
  }

  render(key: string): Promise<Float32Array> {
    return new Promise((resolve) => {
      const list = this.waiting.get(key);
      if (list) {
        list.push(resolve);
        return;
      }
      this.waiting.set(key, [resolve]);
      this.started.set(key, performance.now());
      if (this.worker) this.worker.postMessage({ key });
      else setTimeout(() => this.done(key, renderLocal(key)), 0);
    });
  }

  private done(key: string, data: Float32Array): void {
    const t0 = this.started.get(key);
    if (t0 !== undefined) this.tempos[key] = Math.round(performance.now() - t0);
    const list = this.waiting.get(key) ?? [];
    this.waiting.delete(key);
    for (const r of list) r(data);
  }

  /** O Worker falhou: tudo o que estava esperando é renderizado aqui. */
  private fallback(): void {
    this.worker?.terminate();
    this.worker = null;
    for (const key of [...this.waiting.keys()]) setTimeout(() => this.done(key, renderLocal(key)), 0);
  }
}

function renderLocal(key: string): Float32Array {
  const [kind, id] = key.split(':');
  return kind === 'leito' ? renderSoundscapeBed(id as SoundscapeId) : renderOverlayBed(id as OverlayId);
}
