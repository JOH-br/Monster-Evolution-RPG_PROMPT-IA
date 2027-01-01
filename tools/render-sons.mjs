// Fase 29: exporta em WAV as amostras que o projeto gera (leitos de ambiente e respostas de
// impulso da caverna), para ouvir fora do jogo. É o mesmo código que o navegador roda.
//
// Uso: node tools/render-sons.mjs [pasta_saida]   (padrão: dist/sons-audicao, fora do Git)
//
// Os arquivos gerados aqui NÃO vão para o repositório nem para o jogo: no jogo, as amostras são
// renderizadas no aparelho. Se um dia virarem arquivo em public/audio/, cada um precisa de
// entrada no manifesto assets/audio/licencas.json (o teste de manifesto reprova sem ela).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createServer } from 'vite';

const out = resolve(process.argv[2] ?? 'dist/sons-audicao');
mkdirSync(out, { recursive: true });

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const beds = await server.ssrLoadModule('/src/audio/beds.ts');
  const dsp = await server.ssrLoadModule('/src/audio/dsp.ts');
  const scapes = await server.ssrLoadModule('/src/data/soundscapes.ts');
  const write = (name, channels, rate) => {
    const file = join(out, `${name}.wav`);
    writeFileSync(file, dsp.encodeWav(channels, rate));
    console.log(`${name}.wav  ${(channels[0].length / rate).toFixed(1)} s  rms ${dsp.rms(channels[0]).toFixed(3)}  pico ${dsp.peak(channels[0]).toFixed(3)}`);
  };
  for (const id of scapes.SOUNDSCAPE_IDS) {
    const t0 = performance.now();
    const b = beds.renderSoundscapeBed(id);
    console.log(`(render de leito-${id}: ${(performance.now() - t0).toFixed(1)} ms)`);
    // Duas voltas do laço, para ouvir a emenda.
    const twice = new Float32Array(b.length * 2);
    twice.set(b);
    twice.set(b, b.length);
    write(`leito-${id}`, [twice], beds.BED_RATE);
  }
  for (const id of scapes.OVERLAY_IDS) write(`camada-${id}`, [beds.renderOverlayBed(id)], beds.BED_RATE);
  for (const [name, spec] of Object.entries(beds.IR_SPEC)) write(`ir-caverna-${name}`, beds.impulseResponse(spec), spec.rate);
  console.log(`Pronto: ${out}`);
} finally {
  await server.close();
}
