import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  IDIOMAS,
  L,
  achatar,
  ativarTextos,
  carregarTodos,
  chavesDe,
  chavesFaltando,
  definirIdioma,
  fmtLista,
  fmtListaOu,
  fmtNum,
  idiomaAtual,
  idiomaDoSistema,
  marcasSoltas,
  t,
  usarIdioma,
  type Arquivo,
} from '../src/i18n';
// @ts-expect-error módulo .mjs de ferramenta (sem tipos)
import { candidatosDe } from '../tools/i18n/analise.mjs';
// @ts-expect-error módulo .mjs de ferramenta (sem tipos)
import { conferir } from '../tools/i18n/conferir.mjs';
import { defaultSettings, sanitizeSettings } from '../src/core/settings';
import { ELEMENTS } from '../src/data/elements';
import { ITEMS } from '../src/data/items';

/**
 * Fase 39: nenhum texto visível fora dos arquivos de tradução; as três línguas com as mesmas chaves;
 * troca de idioma ao vivo (sem recarregar), plurais, números e listas no formato de cada língua.
 */

const RAIZ = path.resolve(__dirname, '..');
const SRC = path.join(RAIZ, 'src');

/**
 * Arquivos que podem ter texto no código, cada um com o motivo. src/ui e src/jogo não têm nenhum.
 * As páginas de teste e aprovação de arte (galeria, sons, efeitos, mundo, voo, ícones) são
 * ferramentas de desenvolvimento, fora do jogo e do PWA: ficam em pt-BR de propósito.
 */
const EXCECOES: Record<string, string> = {
  'src/gallery.ts': 'página de aprovação de arte (ferramenta, fora do jogo)',
  'src/sons.ts': 'bancada de sons (ferramenta, fora do jogo)',
  'src/efeitosTeste.ts': 'bancada de efeitos (ferramenta, fora do jogo)',
  'src/mundoTeste.ts': 'bancada do mundo (ferramenta, fora do jogo)',
  'src/vooTeste.ts': 'bancada de voo (ferramenta, fora do jogo)',
  'src/audio/soundManifest.ts': 'erros de validação do manifesto de sons (para quem desenvolve, nos testes)',
  'src/audio/synthNotes.ts': 'erros de validação de notas (para quem desenvolve)',
  'src/audio/dsp.ts': 'cabeçalho de arquivo WAV ("fmt "), não é texto',
  'src/net/qr.ts': 'alfabeto do código QR, não é texto',
  'src/net/signal.ts': 'linhas do protocolo de conexão (SDP), não é texto',
  'src/render/particles.ts': 'código de shader',
  'src/render/fx/shaders.ts': 'código de shader',
  'src/render/fx/tela.ts': 'regra de CSS, não é texto',
  'src/render/glb/glbLibrary.ts': 'mensagem de registro no console (desenvolvimento)',
};

function arquivosTs(dir: string): string[] {
  const out: string[] = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name !== 'i18n') out.push(...arquivosTs(p));
    } else if (e.name.endsWith('.ts') && !e.name.endsWith('.d.ts')) out.push(p);
  }
  return out;
}

const rel = (p: string): string => path.relative(RAIZ, p).split(path.sep).join('/');

describe('fase 39: textos fora do código', () => {
  const arquivos = arquivosTs(SRC);

  it('nenhum texto visível no código fora das exceções justificadas', () => {
    const achados: string[] = [];
    for (const f of arquivos) {
      const r = rel(f);
      if (r in EXCECOES) continue;
      const { candidatos } = candidatosDe(fs.readFileSync(f, 'utf8')) as { candidatos: Array<{ texto: string }> };
      for (const c of candidatos) achados.push(`${r}: ${JSON.stringify(c.texto).slice(0, 90)}`);
    }
    expect(achados).toEqual([]);
  }, 60_000);

  it('src/ui e src/jogo não têm exceção nenhuma, e toda exceção ainda existe e tem motivo', () => {
    for (const [f, motivo] of Object.entries(EXCECOES)) {
      expect(f.startsWith('src/ui/') || f.startsWith('src/jogo/'), f).toBe(false);
      expect(fs.existsSync(path.join(RAIZ, f)), f).toBe(true);
      expect(motivo.length).toBeGreaterThan(10);
    }
    expect(arquivos.some((f) => rel(f).startsWith('src/ui/'))).toBe(true);
    expect(arquivos.some((f) => rel(f).startsWith('src/jogo/'))).toBe(true);
  });

  it('o detector acha texto solto de verdade (não passa por estar cego)', () => {
    const codigo = [
      "el('button', {}, 'Salvar jogo');",
      "this.toast('Você achou um baú!', 'good');",
      "const x = { label: 'Olá' };",
      "el('div', { class: 'painel-x', 'data-action': 'abrir' });",
      "t('interface.algo');",
    ].join('\n');
    const textos = (candidatosDe(codigo) as { candidatos: Array<{ texto: string }> }).candidatos.map((c) => c.texto);
    expect(textos).toEqual(['Salvar jogo', 'Você achou um baú!', 'Olá']);
  });
});

describe('fase 39: as três línguas', () => {
  beforeAll(async () => {
    await carregarTodos();
  });
  afterAll(() => usarIdioma('pt-BR'));

  it('mesmas chaves, mesmos {parâmetros} e plurais nas três (tools/i18n/conferir.mjs)', () => {
    expect(conferir([])).toEqual([]);
  });

  it('as tabelas carregadas têm o mesmo conjunto de chaves', () => {
    const pt = [...chavesDe('pt-BR').keys()].sort();
    expect(pt.length).toBeGreaterThan(3000);
    for (const l of IDIOMAS) expect([...chavesDe(l).keys()].sort()).toEqual(pt);
  });

  it('nenhum texto em inglês ou espanhol ficou igual ao pt-BR por esquecimento (só nomes próprios e curtos)', () => {
    const pt = chavesDe('pt-BR');
    const en = chavesDe('en');
    const iguais = [...pt].filter(([k, v]) => typeof v === 'string' && v === en.get(k) && v.split(/\s+/).length > 4);
    expect(iguais.map(([k]) => k)).toEqual([]);
  });

  it('nenhum arquivo de tradução tem endereço, e-mail ou caminho de máquina', () => {
    for (const l of IDIOMAS) {
      for (const f of fs.readdirSync(path.join(SRC, 'i18n', l))) {
        const s = fs.readFileSync(path.join(SRC, 'i18n', l, f), 'utf8');
        expect(/https?:\/\/|[\w.-]+@[\w-]+\.\w|[A-Z]:[\\/]Users/i.test(s), `${l}/${f}`).toBe(false);
      }
    }
  });
});

describe('fase 39: troca ao vivo', () => {
  beforeAll(async () => {
    await carregarTodos();
  });
  afterAll(() => usarIdioma('pt-BR'));

  it('tabelas de dados seguem o idioma sem recarregar', async () => {
    await definirIdioma('pt-BR');
    const fogo = ELEMENTS.fogo.name;
    const item = ITEMS.frutaDoce.name;
    await definirIdioma('en');
    expect(idiomaAtual()).toBe('en');
    expect(ELEMENTS.fogo.name).toBe('Fire');
    expect(ELEMENTS.fogo.name).not.toBe(fogo);
    expect(ITEMS.frutaDoce.name).not.toBe(item);
    await definirIdioma('es');
    expect(ELEMENTS.fogo.name).toBe('Fuego');
    await definirIdioma('pt-BR');
    expect(ELEMENTS.fogo.name).toBe(fogo);
  });

  it('nenhum texto de dados ficou preso no pt-BR (tabelas de src/data, src/world e src/systems)', async () => {
    const mods = {
      ...import.meta.glob('../src/data/*.ts', { eager: true }),
      ...import.meta.glob('../src/world/*.ts', { eager: true }),
    } as Record<string, Record<string, unknown>>;
    // Textos do pt-BR que mudam em inglês (sem parâmetros): se um deles aparece igual depois da troca,
    // foi lido uma vez só (t() no carregamento) e não segue o idioma.
    const pt = chavesDe('pt-BR');
    const en = chavesDe('en');
    // Fica de fora: palavra solta em minúscula (ids como 'pedra', 'lama') e texto que em alguma chave
    // fica igual em inglês (nome próprio que coincide com outro texto).
    const ptQueMuda = new Set<string>();
    const igualEmAlguma = new Set<string>();
    for (const [k, v] of pt) {
      if (typeof v !== 'string' || v.includes('{') || v.length <= 3 || /^[a-zà-ÿ]+$/.test(v)) continue;
      if (v === en.get(k)) igualEmAlguma.add(v);
      else ptQueMuda.add(v);
    }
    for (const v of igualEmAlguma) ptQueMuda.delete(v);

    const coletar = (): Map<string, string> => {
      const out = new Map<string, string>();
      const vistos = new WeakSet<object>();
      const andar = (v: unknown, c: string, fundo: number): void => {
        if (typeof v === 'string') {
          out.set(c, v);
          return;
        }
        if (fundo > 7 || typeof v !== 'object' || v === null || vistos.has(v)) return;
        const proto = Object.getPrototypeOf(v);
        if (proto !== Object.prototype && proto !== null && !Array.isArray(v) && !(v instanceof Map)) return;
        vistos.add(v);
        if (v instanceof Map) for (const [k, x] of v) andar(x, `${c}[${String(k)}]`, fundo + 1);
        else for (const k of Object.keys(v)) andar((v as Record<string, unknown>)[k], `${c}.${k}`, fundo + 1);
      };
      for (const [arq, m] of Object.entries(mods)) for (const [nome, v] of Object.entries(m)) andar(v, `${arq}:${nome}`, 0);
      return out;
    };

    await definirIdioma('pt-BR');
    const antes = coletar();
    expect(marcasSoltas([...Object.values(mods)].map((m) => ({ ...m })))).toEqual([]);
    await definirIdioma('en');
    const depois = coletar();
    const presos = [...antes].filter(([c, v]) => ptQueMuda.has(v) && depois.get(c) === v).map(([c, v]) => `${c} = ${v}`);
    expect(presos).toEqual([]);
    await definirIdioma('pt-BR');
  }, 60_000);

  it('marcas L() viram getters e acompanham a troca', async () => {
    const tabela = { a: { nome: L('interface.settingsPanel.idioma.rotulo') }, lista: [L('interface.toque.pronto')] };
    ativarTextos(tabela);
    await definirIdioma('pt-BR');
    const pt = tabela.a.nome;
    await definirIdioma('en');
    expect(tabela.a.nome).not.toBe(pt);
    expect(tabela.lista[0]).toBe(t('interface.toque.pronto'));
    expect(marcasSoltas(tabela)).toEqual([]);
    await definirIdioma('pt-BR');
  });

  it('nenhuma chave pedida ficou sem texto', () => {
    expect(chavesFaltando()).toEqual([]);
  });
});

describe('fase 39: formatos de cada língua', () => {
  beforeAll(async () => {
    await carregarTodos();
  });
  afterAll(() => usarIdioma('pt-BR'));

  it('números, listas e plurais', () => {
    const arq: Arquivo = { p: { um: { one: '{n} monstro', other: '{n} monstros' } as unknown as Arquivo } };
    expect(achatar('x', arq).get('x.p.um')).toEqual({ one: '{n} monstro', other: '{n} monstros' });

    usarIdioma('pt-BR');
    expect(fmtNum(1234.5)).toBe('1.234,5');
    expect(fmtLista(['fogo', 'água', 'vento'])).toBe('fogo, água e vento');
    expect(fmtListaOu(['fogo', 'água'])).toBe('fogo ou água');
    usarIdioma('en');
    expect(fmtNum(1234.5)).toBe('1,234.5');
    expect(fmtLista(['fire', 'water', 'wind'])).toBe('fire, water, and wind');
    usarIdioma('es');
    expect(fmtListaOu(['fuego', 'agua'])).toBe('fuego o agua');
    expect(fmtNum(1234.5, { minimumFractionDigits: 1, maximumFractionDigits: 1 })).toMatch(/^1.?234,5$/);

    // Plurais de verdade nos arquivos: escolhe a forma pelo n.
    const plurais = [...chavesDe('en')].filter(([, v]) => typeof v === 'object');
    expect(plurais.length).toBeGreaterThan(10);
    const [chave, formas] = plurais[0] as [string, { one?: string; other: string }];
    usarIdioma('en');
    expect(t(chave, { n: 1 })).toBe((formas.one ?? formas.other).replace(/\{(\w+)\}/g, (_, p: string) => (p === 'n' ? '1' : `{${p}}`)));
    expect(t(chave, { n: 5 })).toBe(formas.other.replace(/\{(\w+)\}/g, (_, p: string) => (p === 'n' ? '5' : `{${p}}`)));
  });

  it('parâmetros: número formatado, vazio some, desconhecido fica (atalhos {tecla} das dicas)', () => {
    usarIdioma('pt-BR');
    expect(t('interface.placarScreen.valor.pontos', { n: 12500 })).toBe('12.500 pts');
    expect(t('interface.slotScreen.importar.substituir', { slot: 2, nome: null, level: 3 })).toContain('por  (Nv 3)');
    const dica = [...chavesDe('pt-BR')].find(([k, v]) => k.startsWith('sistemas.tips.') && typeof v === 'string' && /\{\w+\}/.test(v));
    expect(dica).toBeDefined();
    expect(t(dica![0])).toMatch(/\{\w+\}/);
  });
});

describe('fase 39: idioma nas configurações', () => {
  it('primeira vez: a língua do sistema', () => {
    expect(idiomaDoSistema(['en-US', 'pt-BR'])).toBe('en');
    expect(idiomaDoSistema(['es-MX'])).toBe('es');
    expect(idiomaDoSistema(['pt-PT'])).toBe('pt-BR');
    expect(idiomaDoSistema(['fr-FR', 'de'])).toBe('pt-BR');
    expect(idiomaDoSistema(['fr-FR', 'es-AR'])).toBe('es');
    expect(idiomaDoSistema(undefined)).toBe('pt-BR');
    expect(defaultSettings({ touch: false, idiomas: ['es-419'] }).ui.idioma).toBe('es');
  });

  it('configurações antigas (sem os campos da fase 39) ganham os padrões e a língua do sistema', () => {
    const padrao = defaultSettings({ touch: true, idiomas: ['en-GB'] });
    const antiga = { ui: { hud: 'minimo', tips: false }, access: { textScale: 1.2, reduceMotion: true, highContrast: false }, controls: { sensitivity: 1.5 } };
    const s = sanitizeSettings(antiga, padrao);
    expect(s.ui).toEqual({ hud: 'minimo', tips: false, idioma: 'en' });
    expect(s.access.reduceMotion).toBe(true);
    expect(s.access.daltonismo).toBe('nenhum');
    expect(s.access.legendas).toBe(false);
    expect(s.access.vibracao).toBe(true);
    expect(s.controls.touchLayout).toEqual({});
  });

  it('valores ruins são limpos (idioma, daltonismo, layout de toque)', () => {
    const padrao = defaultSettings({ touch: true });
    const s = sanitizeSettings(
      {
        ui: { idioma: 'klingon' },
        access: { daltonismo: 'azul', legendas: 'sim', vibracao: 0 },
        controls: { touchLayout: { 'tc-jump': { x: 2, y: -1 }, 'nao-e-botao': { x: 0.5, y: 0.5 }, 'tc-spell1': { x: 'a', y: 0.2 } } },
      },
      padrao,
    );
    expect(s.ui.idioma).toBe('pt-BR');
    expect(s.access.daltonismo).toBe('nenhum');
    expect(s.access.legendas).toBe(false);
    expect(s.access.vibracao).toBe(true);
    expect(s.controls.touchLayout).toEqual({ 'tc-jump': { x: 1, y: 0 } });
    const bom = sanitizeSettings({ ui: { idioma: 'es' }, access: { daltonismo: 'tritanopia', legendas: true, vibracao: false } }, padrao);
    expect([bom.ui.idioma, bom.access.daltonismo, bom.access.legendas, bom.access.vibracao]).toEqual(['es', 'tritanopia', true, false]);
  });
});
