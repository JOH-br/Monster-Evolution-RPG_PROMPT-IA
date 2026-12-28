/// <reference lib="webworker" />
/**
 * Meshes monsters off the main thread (phase 17), so a new species never stalls a frame.
 * Receives a genome + resolution, answers with typed arrays (transferred, not copied).
 */
import { appendMesh, emptyMesh, sculpt, tube } from './field';
import { recipe } from './recipes';
import type { Genome } from '../../data/body';

interface Job {
  id: number;
  genome: Genome;
  res: number;
  sides: number;
}

self.onmessage = (e: MessageEvent<Job>) => {
  const { id, genome, res, sides } = e.data;
  const spec = recipe(genome);
  const data = sculpt(spec.prims, { res, colors: spec.colors });
  const t = emptyMesh();
  for (const s of spec.tubes) tube({ ...s, sides: sides || s.sides }, t);
  appendMesh(data, t);
  const out = {
    id,
    pos: new Float32Array(data.pos),
    nor: new Float32Array(data.nor),
    col: new Float32Array(data.col),
    mask: new Float32Array(data.mask),
    glow: new Float32Array(data.glow),
    skinI: new Uint16Array(data.skinI),
    skinW: new Float32Array(data.skinW),
    idx: new Uint32Array(data.idx),
  };
  (self as unknown as Worker).postMessage(out, [
    out.pos.buffer,
    out.nor.buffer,
    out.col.buffer,
    out.mask.buffer,
    out.glow.buffer,
    out.skinI.buffer,
    out.skinW.buffer,
    out.idx.buffer,
  ]);
};
