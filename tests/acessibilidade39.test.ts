import { describe, expect, it } from 'vitest';
import { memoryStore } from '../src/core/storage';
import { exportSave, importSave, makeSave, validarImportacao, SAVE_IMPORT_MAX, SAVE_VERSION } from '../src/systems/save';
import { CHAVE_VERSAO_VISTA, avisoDeVersao, compararVersoes, conferirVersao } from '../src/systems/versao';
import { FilaDeLegendas, LEGENDAS_MAX, direcaoNaTela, legendaDoSom } from '../src/systems/legendas';
import { INTERVALO_MINIMO_MS, PADROES, RitmoDeVibracao, eventoDeDano } from '../src/systems/vibracao';
import { deveRegistrarSw, type AmbienteSw } from '../src/platform/pwa';
import { PREFIXO_CACHE, montarServiceWorker } from '../tools/pwa/swModelo';
import { syllabify } from '../src/audio/babble';
import { emitirSom, ouvirSons, type SomTocado } from '../src/audio/barramento';
import { comTextos, definirIdioma, L, ativarTextos, temChave } from '../src/i18n';
import { novaSessao } from './v4helpers';

/** Fase 39: importação de save, aviso de versão, legendas, vibração, PWA e balbucio nas três línguas. */

describe('fase 39: importar save por arquivo', () => {
  const bom = exportSave(makeSave(novaSessao(), { x: 1, z: 2, facing: 0 }, 123));

  it('um save exportado volta igual', () => {
    const r = validarImportacao(bom);
    expect(r.ok).toBe(true);
    expect(importSave(bom)?.session.monster.name).toBe(novaSessao().monster.name);
    // Arquivo salvo por um editor de texto com BOM e quebra de linha no fim também entra.
    expect(validarImportacao(`\uFEFF${bom}\n`).ok).toBe(true);
  });

  it('cada arquivo ruim diz o motivo', () => {
    const motivo = (s: string) => {
      const r = validarImportacao(s);
      return r.ok ? 'ok' : r.motivo;
    };
    expect(motivo('')).toBe('vazio');
    expect(motivo('   \n')).toBe('vazio');
    expect(motivo('x'.repeat(SAVE_IMPORT_MAX + 1))).toBe('grande');
    expect(motivo('isto não é json')).toBe('naoJson');
    expect(motivo('{"game":"monster-evolution", "version": 2')).toBe('naoJson');
    expect(motivo('[1,2,3]')).toBe('outroJogo');
    expect(motivo('{"junk":1}')).toBe('outroJogo');
    expect(motivo('{"game":"outro-jogo","version":1,"session":{}}')).toBe('outroJogo');
    expect(motivo('{"game":"monster-evolution"}')).toBe('corrompido');
    const futuro = JSON.parse(bom) as Record<string, unknown>;
    futuro.version = SAVE_VERSION + 1;
    expect(motivo(JSON.stringify(futuro))).toBe('versaoNova');
    const semMonstro = JSON.parse(bom) as { session: Record<string, unknown> };
    delete semMonstro.session.monster;
    expect(motivo(JSON.stringify(semMonstro))).toBe('corrompido');
  });

  it('todo motivo tem mensagem nas traduções', () => {
    for (const m of ['vazio', 'grande', 'naoJson', 'outroJogo', 'versaoNova', 'corrompido'])
      expect(temChave(`interface.slotScreen.importar.${m}`), m).toBe(true);
  });
});

describe('fase 39: aviso de versão (sem rede)', () => {
  it('compara versões', () => {
    expect(compararVersoes('4.1.0', '4.0.9')).toBe(1);
    expect(compararVersoes('4.0.0', '4.0.0-beta')).toBe(0);
    expect(compararVersoes('3.9', '4.0.0')).toBe(-1);
    expect(compararVersoes('10.0.0', '9.9.9')).toBe(1);
    expect(avisoDeVersao('4.0.0', null)).toBe('primeira');
    expect(avisoDeVersao('4.0.0', '4.0.0')).toBe('igual');
  });

  it('avisa uma vez quando o aparelho abre uma versão mais nova', () => {
    const store = memoryStore();
    expect(conferirVersao(store, '4.0.0')).toBe('primeira');
    expect(store.get(CHAVE_VERSAO_VISTA)).toBe('4.0.0');
    expect(conferirVersao(store, '4.0.0')).toBe('igual');
    expect(conferirVersao(store, '4.1.0')).toBe('nova');
    expect(conferirVersao(store, '4.1.0')).toBe('igual');
    expect(conferirVersao(store, '4.0.5')).toBe('antiga');
  });
});

describe('fase 39: legendas dos sons', () => {
  it('só os sons que dão informação viram legenda', () => {
    expect(legendaDoSom({ tipo: 'combate2', som: 'avisoAparavel' })?.chave).toBe('interface.legendas.avisoAparavel');
    expect(legendaDoSom({ tipo: 'marcador', kind: 'vitoria' })?.chave).toBe('interface.legendas.vitoria');
    expect(legendaDoSom({ tipo: 'marcador', kind: 'descoberta' })?.chave).toBe('interface.legendas.descoberta');
    expect(legendaDoSom({ tipo: 'chefe', fase: 0 })?.chave).toBe('interface.legendas.chefe');
    // Criatura: só fora da tela, perto, e só alerta/ataque.
    const s: SomTocado = { tipo: 'criatura', id: 'lodoso', call: 'ataque', distancia: 10 };
    expect(legendaDoSom(s, { naTela: true, direcao: 'esquerda' })).toBeNull();
    const fora = legendaDoSom(s, { naTela: false, direcao: 'atras' });
    expect(fora?.chave).toBe('interface.legendas.ataqueForaDaTela');
    expect(fora?.direcao).toBe('atras');
    expect(legendaDoSom({ ...s, distancia: 90 }, { naTela: false, direcao: 'esquerda' })).toBeNull();
  });

  it('toda legenda tem texto nas três línguas', () => {
    const sons: SomTocado[] = [
      { tipo: 'combate2', som: 'avisoAparavel' },
      { tipo: 'combate2', som: 'avisoEsquivavel' },
      { tipo: 'combate2', som: 'avisoArea' },
      { tipo: 'marcador', kind: 'vitoria' },
      { tipo: 'marcador', kind: 'descoberta' },
      { tipo: 'marcador', kind: 'faseChefe' },
      { tipo: 'marcador', kind: 'perigo' },
      { tipo: 'chefe', fase: 1 },
      { tipo: 'criatura', id: 'x', call: 'ataque', distancia: 5 },
      { tipo: 'criatura', id: 'x', call: 'alerta', distancia: 5 },
    ];
    for (const s of sons) {
      const l = legendaDoSom(s, { naTela: false, direcao: 'direita' });
      expect(l, JSON.stringify(s)).not.toBeNull();
      expect(temChave(l!.chave)).toBe(true);
    }
  });

  it('direção pela posição na tela', () => {
    expect(direcaoNaTela(-0.4, false)).toBe('esquerda');
    expect(direcaoNaTela(0.9, false)).toBe('direita');
    expect(direcaoNaTela(0.1, true)).toBe('atras');
    // Atrás da câmera a projeção espelha o x.
    expect(direcaoNaTela(0.9, true)).toBe('esquerda');
  });

  it('no máximo três, o mesmo aviso troca, a de menor prioridade sai, e elas somem no tempo', () => {
    const f = new FilaDeLegendas();
    const l = (id: string, prioridade: number, duracao = 2) => ({ id, chave: `k.${id}`, direcao: null, prioridade, duracao });
    f.mostrar(l('a', 1), 0);
    f.mostrar(l('b', 3), 0.1);
    f.mostrar(l('c', 2), 0.2);
    f.mostrar(l('d', 2), 0.3);
    expect(f.ativas(0.4).map((x) => x.id)).toEqual(['b', 'c', 'd']);
    expect(f.ativas(0.4).length).toBe(LEGENDAS_MAX);
    f.mostrar(l('c', 2, 5), 0.5);
    expect(f.ativas(0.6).filter((x) => x.id === 'c').length).toBe(1);
    expect(f.ativas(3).map((x) => x.id)).toEqual(['c']);
    expect(f.ativas(6)).toEqual([]);
  });

  it('o barramento entrega a quem escuta e um ouvinte com erro não derruba os outros', () => {
    const vistos: string[] = [];
    const a = ouvirSons(() => {
      throw new Error('quebrado');
    });
    const b = ouvirSons((s) => vistos.push(s.tipo));
    const erro = console.error;
    console.error = () => undefined;
    emitirSom({ tipo: 'chefe', fase: 0 });
    console.error = erro;
    a();
    b();
    emitirSom({ tipo: 'chefe', fase: 0 });
    expect(vistos).toEqual(['chefe']);
  });
});

describe('fase 39: vibração', () => {
  it('desligada não vibra; ritmo segura o zumbido; dano forte passa', () => {
    const r = new RitmoDeVibracao();
    expect(r.pedir('dano', 0, false)).toBeNull();
    expect(r.pedir('dano', 0, true)).toEqual(PADROES.dano);
    expect(r.pedir('aviso', INTERVALO_MINIMO_MS / 2, true)).toBeNull();
    expect(r.pedir('danoForte', INTERVALO_MINIMO_MS / 2 + 1, true)).toEqual(PADROES.danoForte);
    expect(r.pedir('aviso', 1000, true)).toEqual(PADROES.aviso);
  });

  it('padrões dentro dos limites do controle e do celular', () => {
    for (const v of Object.values(PADROES)) {
      expect(v.ms).toBeGreaterThan(0);
      expect(v.ms).toBeLessThanOrEqual(500);
      for (const m of [v.forte, v.fraco]) expect(m >= 0 && m <= 1).toBe(true);
    }
    expect(eventoDeDano(5, 100, false)).toBe('dano');
    expect(eventoDeDano(30, 100, false)).toBe('danoForte');
    expect(eventoDeDano(30, 100, true)).toBe('desmaio');
    expect(eventoDeDano(0, 100, false)).toBeNull();
  });
});

describe('fase 39: PWA', () => {
  const base: AmbienteSw = {
    temSw: true,
    producao: true,
    modo: 'production',
    protocolo: 'https:',
    userAgent: 'Mozilla/5.0',
    capacitor: false,
    pedidoDoTeste: false,
  };

  it('o service worker entra só no navegador, em produção', () => {
    expect(deveRegistrarSw(base)).toBe(true);
    expect(deveRegistrarSw({ ...base, protocolo: 'http:' })).toBe(true);
    expect(deveRegistrarSw({ ...base, producao: false, modo: 'development' })).toBe(false); // vite dev
    expect(deveRegistrarSw({ ...base, temSw: false })).toBe(false);
    expect(deveRegistrarSw({ ...base, protocolo: 'file:' })).toBe(false); // .exe
    expect(deveRegistrarSw({ ...base, userAgent: 'Mozilla/5.0 Electron/30.0.0' })).toBe(false);
    expect(deveRegistrarSw({ ...base, capacitor: true })).toBe(false); // Android
    expect(deveRegistrarSw({ ...base, protocolo: 'capacitor:' })).toBe(false);
    // Build de teste dos smokes: só quando o smoke pede.
    expect(deveRegistrarSw({ ...base, modo: 'teste' })).toBe(false);
    expect(deveRegistrarSw({ ...base, modo: 'teste', pedidoDoTeste: true })).toBe(true);
  });

  it('service worker: cache com a versão, espera o "Atualizar", limpa caches velhos, só o próprio endereço', () => {
    const sw = montarServiceWorker('4.2.0', ['./', './index.html', './assets/a.js']);
    expect(sw).toContain(`"${PREFIXO_CACHE}4.2.0"`);
    expect(sw).toContain('["./","./index.html","./assets/a.js"]');
    expect(sw).toMatch(/tipo === 'atualizar'\) self\.skipWaiting\(\)/);
    // Instalar não assume sozinho (sem skipWaiting no install).
    const install = sw.slice(sw.indexOf("'install'"), sw.indexOf("'activate'"));
    expect(install).not.toContain('skipWaiting');
    expect(sw).toContain('url.origin !== self.location.origin');
    expect(sw).toContain("req.method !== 'GET'");
    expect(sw).toMatch(/startsWith\("mer-"\) && k !== CACHE/);
    expect(/https?:\/\//.test(sw)).toBe(false);
    // O texto gerado é JavaScript válido.
    expect(() => new Function(sw)).not.toThrow();
  });
});

describe('fase 39: balbucio nas três línguas', () => {
  const textos = (s: string) => syllabify(s).map((x) => x.texto);

  it('espanhol: ñ, acentos e ¿ ¡', () => {
    const s = syllabify('¿Dónde está la niña? ¡Vamos!');
    expect(s.length).toBeGreaterThan(6);
    expect(textos('niña')).toEqual(['ni', 'ña']);
    expect(s.find((x) => x.texto === 'ña')?.consoante).toBe('nasal');
    expect(s.filter((x) => x.fimDeFrase).map((x) => x.fimDeFrase)).toEqual(['?', '!']);
    expect(s.every((x) => x.vogal)).toBe(true);
  });

  it('inglês: y, consoantes juntas e pontuação', () => {
    const s = syllabify('Hey! Want some flour, yes?');
    expect(s.length).toBeGreaterThan(5);
    expect(s.every((x) => x.vogal)).toBe(true);
    expect(s.filter((x) => x.fimDeFrase).map((x) => x.fimDeFrase)).toEqual(['!', '?']);
  });

  it('as falas dos moradores em inglês e espanhol dão sílabas', async () => {
    for (const lang of ['en', 'es'] as const) {
      await definirIdioma(lang);
      const tabela = { fala: L('interface.toque.arrumarDica') };
      ativarTextos(tabela);
      expect(syllabify(tabela.fala).length).toBeGreaterThan(5);
    }
    await definirIdioma('pt-BR');
  });
});

describe('fase 39: cópias de tabelas continuam no idioma atual', () => {
  it('comTextos guarda os getters', async () => {
    const origem = { id: 'x', nome: L('interface.toque.pronto') };
    ativarTextos(origem);
    const copia = comTextos(origem, { extra: 1 });
    await definirIdioma('pt-BR');
    const pt = copia.nome;
    await definirIdioma('es');
    expect(copia.nome).not.toBe(pt);
    expect(copia).toMatchObject({ id: 'x', extra: 1 });
    await definirIdioma('pt-BR');
  });
});
