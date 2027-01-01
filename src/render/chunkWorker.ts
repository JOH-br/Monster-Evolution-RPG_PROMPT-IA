/// <reference lib="webworker" />
/**
 * Malha dos blocos do terreno fora da thread principal (fase 31), no padrão de `sculptWorker.ts`.
 * Recebe semente, bloco e resolução, e responde com arrays tipados (transferidos, não copiados).
 */
import { buildChunkTerrain } from '../world/chunkTerrain';
import { WorldField, type WorldConfig } from '../world/worldField';

export interface ChunkJob {
  id: number;
  config: WorldConfig;
  cx: number;
  cz: number;
  segments: number;
}

let field: WorldField | null = null;
let fieldKey = '';

self.onmessage = (e: MessageEvent<ChunkJob>) => {
  const { id, config, cx, cz, segments } = e.data;
  const key = `${config.seed}|${config.size}|${config.waterLevel}`;
  if (!field || fieldKey !== key) {
    field = new WorldField(config);
    fieldKey = key;
  }
  const d = buildChunkTerrain(field, cx, cz, segments, true);
  (self as unknown as Worker).postMessage({ id, ...d }, [d.positions.buffer, d.normals.buffer, d.colors.buffer, d.indices.buffer]);
};
