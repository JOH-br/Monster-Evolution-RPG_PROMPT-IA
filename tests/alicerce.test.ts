import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { ListaDeSistemas, type SistemaDoJogo } from '../src/jogo/sistema';
import { instalarPartes } from '../src/jogo/partes';

// Fase 35: o game.ts dividido em partes, a lista de sistemas e a API de depuração só no build de teste.

const SRC = join(__dirname, '..', 'src');
const ler = (p: string) => readFileSync(join(SRC, p), 'utf-8');

describe('lista de sistemas', () => {
  type Ctx = { log: string[] };
  const sistema = (id: string, extra: Partial<SistemaDoJogo<Ctx>> = {}): SistemaDoJogo<Ctx> => ({
    id,
    init: (c) => c.log.push(`init:${id}`),
    update: (c, dt) => c.log.push(`update:${id}:${dt}`),
    dispose: (c) => c.log.push(`dispose:${id}`),
    ...extra,
  });

  it('chama os ganchos na ordem da lista e o dispose ao contrário', () => {
    const ctx: Ctx = { log: [] };
    const lista = new ListaDeSistemas([sistema('a'), sistema('b')]);
    lista.emitir('init', ctx);
    lista.update(ctx, 0.5, { simDt: 0.5, jogando: true, congelado: false });
    lista.emitir('dispose', ctx);
    expect(ctx.log).toEqual(['init:a', 'init:b', 'update:a:0.5', 'update:b:0.5', 'dispose:b', 'dispose:a']);
    expect(lista.ids).toEqual(['a', 'b']);
  });

  it('ganchos são opcionais', () => {
    const ctx: Ctx = { log: [] };
    const lista = new ListaDeSistemas<Ctx>([{ id: 'vazio' }]);
    lista.emitir('aoEntrarNoMundo', ctx);
    lista.update(ctx, 1, { simDt: 1, jogando: true, congelado: false });
    expect(ctx.log).toEqual([]);
  });

  it('recusa dois sistemas com o mesmo id', () => {
    expect(() => new ListaDeSistemas([sistema('x'), sistema('x')])).toThrow(/repetido/);
  });

  it('um sistema que falha é desligado e os outros seguem', () => {
    const erro = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const ctx: Ctx = { log: [] };
    const lista = new ListaDeSistemas([
      sistema('ruim', {
        update: () => {
          throw new Error('quebrou');
        },
      }),
      sistema('bom'),
    ]);
    lista.update(ctx, 1, { simDt: 1, jogando: true, congelado: false });
    lista.update(ctx, 2, { simDt: 2, jogando: true, congelado: false });
    expect(ctx.log).toEqual(['update:bom:1', 'update:bom:2']);
    expect(lista.desligados).toEqual(['ruim']);
    expect(lista.ids).toEqual(['bom']);
    expect(erro).toHaveBeenCalledTimes(1);
    erro.mockRestore();
  });
});

describe('partes da classe Game', () => {
  it('instala os métodos das partes no protótipo', () => {
    class Alvo {
      n = 2;
    }
    class ParteA {
      dobro(this: Alvo): number {
        return this.n * 2;
      }
    }
    instalarPartes(Alvo, [ParteA]);
    expect((new Alvo() as unknown as ParteA).dobro.call(new Alvo())).toBe(4);
  });

  it('recusa um nome de método repetido', () => {
    class Alvo {}
    class P1 {
      f(): number {
        return 1;
      }
    }
    class P2 {
      f(): number {
        return 2;
      }
    }
    expect(() => instalarPartes(Alvo, [P1, P2])).toThrow(/repetido/);
  });

  const game = ler('game.ts');
  const partes = readdirSync(join(SRC, 'jogo')).filter((f) => f.endsWith('.ts'));
  const classes = partes.flatMap((f) => [...ler(`jogo/${f}`).matchAll(/^export class (\w+Part) \{/gm)].map((m) => ({ arquivo: f, classe: m[1] })));

  it('game.ts fica abaixo de 1500 linhas', () => {
    expect(game.split('\n').length).toBeLessThan(1500);
  });

  it('toda parte (menos a de depuração) está instalada e tipada em Game', () => {
    const instalar = /instalarPartes\(Game, \[([^\]]+)\]\)/.exec(game)?.[1] ?? '';
    const heranca = /export interface Game\s+extends\s+([^{]+)\{/.exec(game)?.[1] ?? '';
    const normais = classes.filter((c) => c.classe !== 'DepuracaoPart');
    expect(normais.length).toBeGreaterThanOrEqual(10);
    for (const { classe } of normais) {
      expect(instalar, classe).toContain(classe);
      expect(heranca, classe).toContain(classe);
    }
    expect(instalar).not.toContain('DepuracaoPart');
  });

  it('nenhum método aparece em duas partes nem repete um membro de Game', () => {
    const vistos = new Map<string, string>();
    for (const f of partes) {
      for (const m of ler(`jogo/${f}`).matchAll(/^ {2}(?:async )?(\w+)(?:<[^>]*>)?\(\s*this: (?:Game|G)\b/gm)) {
        expect(vistos.get(m[1]), `${m[1]} em ${f}`).toBeUndefined();
        vistos.set(m[1], f);
      }
    }
    const membrosGame = [...game.matchAll(/^ {2}(?:get )?(\w+)\(/gm)].map((m) => m[1]);
    for (const nome of membrosGame) expect(vistos.get(nome), nome).toBeUndefined();
    expect(vistos.size).toBeGreaterThan(200);
  });
});

describe('API de depuração só no build de teste', () => {
  it('main.ts liga window.__mer só no modo de teste ou de desenvolvimento', () => {
    const main = ler('main.ts');
    expect(main).toMatch(/if \(import\.meta\.env\.DEV \|\| import\.meta\.env\.MODE === 'teste'\) installDebugApi\(game\);/);
    expect(main).not.toMatch(/__mer\s*=/);
  });

  it('só depuracao.ts escreve window.__mer', () => {
    const arquivos: string[] = [];
    const varrer = (dir: string) => {
      for (const e of readdirSync(join(SRC, dir), { withFileTypes: true })) {
        if (e.isDirectory()) varrer(`${dir}/${e.name}`);
        else if (e.name.endsWith('.ts')) arquivos.push(`${dir}/${e.name}`.replace(/^\.\//, ''));
      }
    };
    varrer('.');
    const escrevem = arquivos.filter((f) => /\.__mer\s*=/.test(ler(f)));
    expect(escrevem).toEqual(['jogo/depuracao.ts']);
  }, 30_000); // varre todo o src: com a máquina carregada passa dos 5 s padrão
});

describe('fluxo do GitHub (testes a cada envio)', () => {
  const wf = readFileSync(join(__dirname, '..', '.github', 'workflows', 'testes.yml'), 'utf-8').replace(/\r\n/g, '\n');

  it('roda em todo push e pull request', () => {
    expect(wf).toMatch(/^on:\n {2}push:\n {2}pull_request:\n/m);
  });

  it('usa só actions oficiais presas num commit exato', () => {
    const usos = [...wf.matchAll(/uses: (\S+)(.*)$/gm)];
    expect(usos.length).toBeGreaterThanOrEqual(3);
    for (const [, alvo, resto] of usos) {
      expect(alvo, alvo).toMatch(/^actions\/[a-z-]+@[0-9a-f]{40}$/);
      expect(resto, alvo).toMatch(/# v\d+\.\d+\.\d+$/);
    }
  });

  it('roda tipos, testes, build e os testes de navegador, nessa ordem', () => {
    const passos = ['npm ci', 'npm run typecheck', 'npx vitest run', 'npm run build', 'tests/browser/run_all.py'];
    const posicoes = passos.map((p) => (wf.indexOf(`run: ${p}`) >= 0 ? wf.indexOf(`run: ${p}`) : wf.indexOf(p)));
    for (const [i, p] of posicoes.entries()) expect(p, passos[i]).toBeGreaterThan(0);
    expect([...posicoes].sort((a, b) => a - b)).toEqual(posicoes);
  });

  it('YAML sem tabulação e com recuo de dois em dois', () => {
    for (const linha of wf.split('\n')) {
      expect(linha).not.toContain('\t');
      const recuo = linha.length - linha.trimStart().length;
      if (linha.trim()) expect(recuo % 2, linha).toBe(0);
    }
  });

  it('o Playwright do fluxo tem versão exata', () => {
    expect(wf).toMatch(/playwright==\d+\.\d+\.\d+/);
  });
});

describe('orçamento de desempenho', () => {
  const orc = JSON.parse(readFileSync(join(__dirname, 'browser', 'orcamento.json'), 'utf-8')) as {
    medida_base: Record<string, Record<string, number>>;
    cenas: Record<string, Record<string, number>>;
  };

  it('cobre as cenas do roteiro de QA com todos os números', () => {
    expect(Object.keys(orc.cenas).sort()).toEqual(['aldeia', 'chefe', 'clareira', 'oito_selvagens']);
    for (const limites of Object.values(orc.cenas)) expect(Object.keys(limites).sort()).toEqual(['calls', 'geometries', 'memoryMB', 'textures', 'triangles']);
  });

  it('cada limite tem margem sobre a medida, sem folga exagerada', () => {
    for (const [cena, limites] of Object.entries(orc.cenas)) {
      for (const [m, lim] of Object.entries(limites)) {
        const base = orc.medida_base[cena][m];
        expect(lim, `${cena}.${m}`).toBeGreaterThan(base * 1.1);
        expect(lim, `${cena}.${m}`).toBeLessThan(base * 1.6);
      }
    }
  });
});

describe('smokes que só rodam com GPU', () => {
  it('a lista é curta e conhecida (ninguém pula smoke sem querer)', () => {
    const dir = join(__dirname, 'browser');
    const marcados = readdirSync(dir)
      .filter((f) => /^smoke\d+_.*\.py$/.test(f) && /^PRECISA_GPU = True/m.test(readFileSync(join(dir, f), 'utf-8')))
      .sort();
    // Dependem de tempo real a cada quadro: no GitHub (sem GPU) ficam de fora; na máquina com GPU rodam sempre.
    expect(marcados).toEqual([
      'smoke07_basico.py',
      'smoke10_habilidades.py',
      'smoke11_forja.py',
      'smoke12_missoes.py',
      'smoke13_chefes.py',
      'smoke14_coop.py',
      'smoke15_lan.py',
      'smoke16_efeitos.py',
      'smoke17_foto.py',
      'smoke22_controles.py',
      // Fase 32: o aparo tem janela de 160 ms; a ~4 quadros por segundo, sem GPU, o quadro é maior que a janela.
      'smoke32_combate2.py',
    ]);
  });
});
