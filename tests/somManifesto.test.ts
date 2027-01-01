import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  AUDIO_EXTENSIONS,
  GENERATED_SAMPLE_IDS,
  isNonCommercial,
  PRELOAD_BUDGET,
  preloadBytes,
  validateManifest,
  type FoundFile,
  type ManifestEntry,
  type SoundManifest,
} from '../src/audio/soundManifest';
import { MANIFEST } from '../src/audio/sampleBank';

// Fase 29, critério do contrato: todo arquivo de som tem entrada no manifesto, com licença CC0 ou
// do projeto (CC-BY só com crédito), e o peso pré-carregado fica em até 2 MB.

const ROOT = join(__dirname, '..');
const SKIP = new Set(['node_modules', 'dist', 'release', '.git', 'build', '.gradle', '.idea']);

/** Todos os arquivos de áudio do repositório (fora de dependências e saídas de build). */
function audioFiles(dir = ROOT): FoundFile[] {
  const out: FoundFile[] = [];
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...audioFiles(full));
    else if (AUDIO_EXTENSIONS.test(name)) out.push({ path: relative(ROOT, full).replace(/\\/g, '/'), bytes: st.size });
  }
  return out;
}

const manifest = JSON.parse(readFileSync(join(ROOT, 'assets/audio/licencas.json'), 'utf8')) as SoundManifest;
const credits = existsSync(join(ROOT, 'CREDITS.md')) ? readFileSync(join(ROOT, 'CREDITS.md'), 'utf8') : null;

describe('manifesto de licenças do som (assets/audio/licencas.json)', () => {
  it('o repositório inteiro passa: todo arquivo de som tem entrada e a licença é aceita', () => {
    const files = audioFiles();
    expect(validateManifest(manifest, files, credits)).toEqual([]);
  });

  it('a varredura enxerga o repositório (guarda contra passar vazia)', () => {
    expect(readdirSync(ROOT)).toContain('package.json');
    expect(existsSync(join(ROOT, 'assets/audio/licencas.json'))).toBe(true);
  });

  it('o peso pré-carregado fica em até 2 MB', () => {
    expect(PRELOAD_BUDGET).toBe(2 * 1024 * 1024);
    expect(preloadBytes(manifest, audioFiles())).toBeLessThanOrEqual(PRELOAD_BUDGET);
  });

  it('toda amostra gerada pelo projeto está no manifesto, com licença do projeto', () => {
    for (const id of GENERATED_SAMPLE_IDS) {
      const e = manifest.amostras.find((a) => a.id === id);
      expect(e, id).toBeDefined();
      expect(e!.licenca).toBe('projeto');
      expect(e!.origem).toBe('gerado');
    }
  });

  it('o manifesto embutido no build é o mesmo do arquivo', () => {
    expect(MANIFEST).toEqual(manifest);
  });
});

describe('regras do validador', () => {
  const ok: ManifestEntry = {
    id: 'gota-cc0',
    arquivo: 'public/audio/gota.ogg',
    origem: 'terceiros',
    fonte: 'Freesound, som 12345',
    autor: 'autor do site',
    licenca: 'CC0',
    data: '2027-01-01',
    preload: true,
  };
  const generated = GENERATED_SAMPLE_IDS.map((id): ManifestEntry => ({
    id,
    arquivo: null,
    origem: 'gerado',
    fonte: 'src/audio/beds.ts',
    autor: 'projeto',
    licenca: 'projeto',
    data: '2027-01-01',
    preload: false,
  }));
  const m = (...extra: ManifestEntry[]): SoundManifest => ({ versao: 1, amostras: [...generated, ...extra] });
  const file: FoundFile = { path: 'public/audio/gota.ogg', bytes: 30_000 };

  it('aceita CC0 de terceiros com arquivo e entrada', () => {
    expect(validateManifest(m(ok), [file], null)).toEqual([]);
  });

  it('arquivo de som sem entrada reprova', () => {
    expect(validateManifest(m(), [file], null).join()).toMatch(/sem entrada/);
  });

  it('entrada apontando para arquivo que não existe reprova', () => {
    expect(validateManifest(m(ok), [], null).join()).toMatch(/não existe/);
  });

  it('CC-BY-NC e variações não comerciais são proibidas', () => {
    for (const lic of ['CC-BY-NC', 'CC BY-NC-SA 4.0', 'CC-BY-NC-ND', 'NonCommercial']) {
      expect(isNonCommercial(lic), lic).toBe(true);
      expect(validateManifest(m({ ...ok, licenca: lic }), [file], null).join(), lic).toMatch(/não comercial/);
    }
    expect(isNonCommercial('CC0')).toBe(false);
    expect(isNonCommercial('CC-BY')).toBe(false);
  });

  it('licença desconhecida reprova', () => {
    expect(validateManifest(m({ ...ok, licenca: 'GPL' }), [file], null).join()).toMatch(/não aceita/);
  });

  it('CC-BY só passa com crédito em CREDITS.md', () => {
    const by = { ...ok, licenca: 'CC-BY' };
    expect(validateManifest(m(by), [file], null).join()).toMatch(/CREDITS/);
    expect(validateManifest(m(by), [file], '- gota-cc0: autor do site (CC-BY)')).toEqual([]);
  });

  it('fonte com URL ou e-mail reprova (repositório público)', () => {
    expect(validateManifest(m({ ...ok, fonte: 'https://example.com/som' }), [file], null).join()).toMatch(/URL/);
    expect(validateManifest(m({ ...ok, autor: ['alguem', 'example.com'].join('@') }), [file], null).join()).toMatch(/URL/);
  });

  it('som de terceiros não pode se dizer do projeto', () => {
    expect(validateManifest(m({ ...ok, licenca: 'projeto' }), [file], null).join()).toMatch(/terceiros/);
  });

  it('peso pré-carregado acima de 2 MB reprova', () => {
    const big: FoundFile = { ...file, bytes: PRELOAD_BUDGET + 1 };
    expect(validateManifest(m(ok), [big], null).join()).toMatch(/pré-carregado/);
    expect(validateManifest(m({ ...ok, preload: false }), [big], null)).toEqual([]);
  });

  it('amostra gerada faltando, id repetido, data ruim e arquivo fora de public/audio reprovam', () => {
    expect(validateManifest({ versao: 1, amostras: [ok] }, [file], null).join()).toMatch(/leito:verdejante sem entrada/);
    expect(validateManifest(m(ok, ok), [file], null).join()).toMatch(/repetido/);
    expect(validateManifest(m({ ...ok, data: '01/01/2027' }), [file], null).join()).toMatch(/data/);
    expect(validateManifest(m({ ...ok, arquivo: 'src/gota.ogg' }), [{ path: 'src/gota.ogg', bytes: 10 }], null).join()).toMatch(/fora de public\/audio/);
  });
});
