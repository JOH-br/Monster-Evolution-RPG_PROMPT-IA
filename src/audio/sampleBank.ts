import { sampleUrl, type SoundManifest } from './soundManifest';

/**
 * Banco de amostras em arquivo (fase 29): carrega no início, com `decodeAudioData`, os arquivos
 * do manifesto marcados com `preload`. Nesta fase o jogo não distribui nenhum arquivo de som (as
 * amostras são geradas pelo projeto na hora), então o banco começa vazio; ele fica pronto para
 * sons CC0 ou do projeto que entrarem depois, sempre pelo manifesto testado.
 */

const found = import.meta.glob('/assets/audio/licencas.json', { eager: true, import: 'default' }) as Record<string, unknown>;

/** O manifesto embutido no build (ou um vazio se o arquivo faltar). */
export const MANIFEST: SoundManifest = (Object.values(found)[0] as SoundManifest | undefined) ?? { versao: 1, amostras: [] };

export class SampleBank {
  private readonly buffers = new Map<string, AudioBuffer>();
  bytes = 0;

  constructor(private readonly ctx: BaseAudioContext) {}

  /** Carrega as amostras pré-carregadas do manifesto. Falha de uma não derruba as outras. */
  async preload(manifest: SoundManifest = MANIFEST): Promise<{ carregadas: number; erros: string[] }> {
    const erros: string[] = [];
    let carregadas = 0;
    const list = manifest.amostras.filter((e) => e.preload && e.arquivo);
    await Promise.all(
      list.map(async (e) => {
        try {
          const res = await fetch(sampleUrl(e.arquivo!));
          const data = await res.arrayBuffer();
          this.bytes += data.byteLength;
          this.buffers.set(e.id, await this.ctx.decodeAudioData(data));
          carregadas++;
        } catch (err) {
          erros.push(`${e.id}: ${String(err)}`);
        }
      }),
    );
    return { carregadas, erros };
  }

  get(id: string): AudioBuffer | undefined {
    return this.buffers.get(id);
  }

  get size(): number {
    return this.buffers.size;
  }
}
