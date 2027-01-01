/**
 * Starts a requestAnimationFrame loop. `dt` is in seconds and capped at 50 ms so a stalled tab does not
 * teleport things (below 20 FPS the game runs in slow motion). `rawDt` is the real elapsed time.
 * `maxDt` muda o teto; só o build de teste usa (testes no GitHub, sem placa de vídeo, rodam a ~5 FPS).
 */
/** Teto do passo de simulação (s). */
export const MAX_DT = 0.05;

export function startLoop(frame: (dt: number, rawDt: number) => void, maxDt = MAX_DT): () => void {
  let last = performance.now();
  let raf = 0;
  let running = true;
  const tick = (now: number) => {
    if (!running) return;
    const rawDt = Math.max(0, (now - last) / 1000);
    last = now;
    frame(Math.min(maxDt, rawDt), rawDt);
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return () => {
    running = false;
    cancelAnimationFrame(raf);
  };
}

/** Frames-per-second counter over half-second windows. Feed it the real (uncapped) frame time. */
export class FpsMeter {
  private acc = 0;
  private frames = 0;
  value = 0;

  tick(dt: number): void {
    this.acc += dt;
    this.frames++;
    if (this.acc >= 0.5) {
      this.value = Math.round(this.frames / this.acc);
      this.acc = 0;
      this.frames = 0;
    }
  }
}
