import { OVERLAY_IDS, SOUNDSCAPE_IDS } from '../data/soundscapes';

/**
 * Manifesto de licenças do som (fase 29): `assets/audio/licencas.json`. Toda amostra do jogo,
 * seja arquivo ou gerada pelo projeto, tem uma entrada. A validação é pura: o teste passa a
 * lista de arquivos de áudio encontrados no repositório e o texto de `CREDITS.md`.
 *
 * Regras:
 * - licença aceita: CC0 (terceiros ou próprio), "projeto" (feito pelo projeto) e CC-BY (só com
 *   crédito em `CREDITS.md`); qualquer licença não comercial (NC) ou desconhecida reprova;
 * - a fonte não leva URL nem e-mail (o repositório é público): nome do site e id do som, ou o
 *   caminho do código que gera;
 * - arquivos ficam em `public/audio/` e o peso pré-carregado soma até 2 MB.
 */

export type SampleOrigin = 'gerado' | 'proprio' | 'terceiros';
export type SampleLicense = 'CC0' | 'projeto' | 'CC-BY';

export interface ManifestEntry {
  id: string;
  /** Caminho do arquivo no repositório (ex.: `public/audio/gota.ogg`) ou null se é gerado na hora. */
  arquivo: string | null;
  origem: SampleOrigin;
  /** De onde veio: nome do site + id do som, ou caminho do código que gera. Sem URL. */
  fonte: string;
  autor: string;
  licenca: string;
  /** Data de entrada (AAAA-MM-DD). */
  data: string;
  /** Carregado no início (conta no orçamento de 2 MB). */
  preload: boolean;
}

export interface SoundManifest {
  versao: number;
  amostras: ManifestEntry[];
}

/** Peso máximo pré-carregado (bytes). */
export const PRELOAD_BUDGET = 2 * 1024 * 1024;
export const AUDIO_EXTENSIONS = /\.(mp3|wav|ogg|oga|m4a|flac|aac|opus|webm|weba)$/i;
export const AUDIO_DIR = 'public/audio/';

/** Amostras geradas pelo projeto na hora (leitos e respostas de impulso). */
export const GENERATED_SAMPLE_IDS: readonly string[] = [
  ...SOUNDSCAPE_IDS.map((id) => `leito:${id}`),
  ...OVERLAY_IDS.map((id) => `camada:${id}`),
  'ir:caverna-pc',
  'ir:caverna-celular',
];

const ALLOWED: readonly string[] = ['CC0', 'projeto', 'CC-BY'];

/** Licença não comercial em qualquer grafia (CC-BY-NC, CC BY-NC-SA, "NonCommercial"...). */
export const isNonCommercial = (lic: string): boolean => /(^|[^A-Z])NC([^A-Z]|$)/i.test(lic) || /non.?commercial|não.?comercial/i.test(lic);

export interface FoundFile {
  path: string;
  bytes: number;
}

/** Confere o manifesto; devolve a lista de problemas (vazia = tudo certo). */
export function validateManifest(m: SoundManifest, files: readonly FoundFile[], credits: string | null): string[] {
  const out: string[] = [];
  if (m.versao !== 1) out.push(`versão do manifesto desconhecida: ${m.versao}`);
  const ids = new Set<string>();
  const byFile = new Map<string, ManifestEntry>();
  for (const e of m.amostras) {
    const where = `amostra ${e.id}`;
    if (!e.id) out.push('amostra sem id');
    if (ids.has(e.id)) out.push(`${where}: id repetido`);
    ids.add(e.id);
    if (isNonCommercial(e.licenca)) out.push(`${where}: licença não comercial (${e.licenca}) é proibida`);
    else if (!ALLOWED.includes(e.licenca)) out.push(`${where}: licença não aceita (${e.licenca})`);
    if (e.licenca === 'projeto' && e.origem === 'terceiros') out.push(`${where}: som de terceiros não pode ter licença do projeto`);
    if (e.licenca === 'CC-BY' && !(credits && credits.includes(e.autor) && credits.includes(e.id))) out.push(`${where}: CC-BY sem crédito em CREDITS.md`);
    if (/https?:|:\/\/|www\.|@/i.test(`${e.fonte} ${e.autor}`)) out.push(`${where}: fonte ou autor com URL ou e-mail (repositório público)`);
    if (!e.fonte.trim() || !e.autor.trim()) out.push(`${where}: fonte e autor são obrigatórios`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(e.data)) out.push(`${where}: data fora do formato AAAA-MM-DD`);
    if (e.origem === 'gerado') {
      if (e.arquivo !== null) out.push(`${where}: amostra gerada não tem arquivo`);
      if (e.preload) out.push(`${where}: amostra gerada não é pré-carregada`);
    } else {
      if (!e.arquivo) out.push(`${where}: amostra de arquivo sem caminho`);
      else {
        if (!e.arquivo.startsWith(AUDIO_DIR)) out.push(`${where}: arquivo fora de ${AUDIO_DIR}`);
        byFile.set(e.arquivo, e);
      }
    }
  }
  for (const id of GENERATED_SAMPLE_IDS) if (!ids.has(id)) out.push(`amostra gerada ${id} sem entrada no manifesto`);
  const onDisk = new Set(files.map((f) => f.path));
  for (const f of files) if (!byFile.has(f.path)) out.push(`arquivo de som sem entrada no manifesto: ${f.path}`);
  for (const path of byFile.keys()) if (!onDisk.has(path)) out.push(`manifesto cita arquivo que não existe: ${path}`);
  const pre = preloadBytes(m, files);
  if (pre > PRELOAD_BUDGET) out.push(`peso pré-carregado ${pre} bytes passa de ${PRELOAD_BUDGET}`);
  return out;
}

/** Soma dos arquivos marcados para pré-carregar. */
export function preloadBytes(m: SoundManifest, files: readonly FoundFile[]): number {
  const size = new Map(files.map((f) => [f.path, f.bytes]));
  return m.amostras.filter((e) => e.preload && e.arquivo).reduce((s, e) => s + (size.get(e.arquivo!) ?? 0), 0);
}

/** URL servida de um arquivo do manifesto (o Vite serve `public/` na raiz). */
export const sampleUrl = (arquivo: string): string => `./${arquivo.replace(/^public\//, '')}`;
