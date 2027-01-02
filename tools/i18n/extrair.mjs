// Extrator de textos (fase 39): tira os textos visíveis de arquivos .ts para src/i18n/pt-BR/<area>.json
// e troca cada um por t('chave', { parâmetros }) (texto montado na hora) ou L('chave') (texto criado
// uma vez: tabelas de dados e elementos de tela feitos no construtor). Ferramenta de uma vez só,
// guardada para consulta e para extrair arquivos novos. Uso:
//   node tools/i18n/extrair.mjs [--seco] arquivo.ts [...]
// O que ela não sabe converter com segurança (template com parâmetros no nível do módulo, plural
// montado com `? 's' : ''`) fica como está e sai na lista "MANUAL" para revisão à mão.
import fs from 'node:fs';
import path from 'node:path';
import { analisar, candidato, contexto, nomeDaChamada, nomeDaChave, paiReal, pareceTexto, percorrer, textoDoTemplate } from './analise.mjs';

const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '../..');
const I18N = path.join(RAIZ, 'src', 'i18n');

/** Área (arquivo de tradução) de cada arquivo de código. */
export function areaDe(rel) {
  const r = rel.replace(/\\/g, '/');
  if (r.startsWith('src/ui/')) return 'interface';
  if (r.startsWith('src/jogo/') || ['src/game.ts', 'src/main.ts', 'src/hero.ts', 'src/trainingField.ts', 'src/combatScene.ts'].includes(r)) return 'jogo';
  if (r === 'src/gallery.ts') return 'galeria';
  if (r.startsWith('src/data/')) {
    const f = path.basename(r, '.ts');
    const MAPA = {
      achievements: 'conquistas',
      historia: 'historia',
      moradores: 'moradores', npcs: 'moradores', villageLife: 'moradores',
      quests: 'missoes', missoesV4: 'missoes',
      lore: 'lore',
      items: 'itens', gear: 'itens', receitas: 'itens', decoracao: 'itens', cosmetics: 'itens', market: 'itens',
      body: 'criaturas', forms: 'criaturas', species: 'criaturas', lineages: 'criaturas', aparencia: 'criaturas', spells: 'criaturas',
      elements: 'criaturas', cores: 'criaturas', clipes: 'criaturas', clipesBase: 'criaturas', clipesCombate: 'criaturas', clipesEmotes: 'criaturas', clipesKit: 'criaturas',
      combate2: 'combate', chefes: 'combate', reacoes: 'combate', papeis: 'combate',
    };
    return MAPA[f] ?? 'mundo';
  }
  return 'sistemas';
}

const semAcento = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export function slug(texto) {
  const palavras = semAcento(texto).toLowerCase().replace(/\{[^}]*\}/g, ' ').match(/[a-z0-9]+/g) ?? [];
  const uteis = palavras.filter((p) => !['o', 'a', 'os', 'as', 'de', 'do', 'da', 'dos', 'das', 'e', 'um', 'uma', 'no', 'na', 'em', 'para', 'com', 'que', 'se'].includes(p));
  const s = (uteis.length ? uteis : palavras).slice(0, 4).join('_').slice(0, 40);
  return s || 'txt';
}

const camel = (nome) => {
  if (/^[A-Z0-9_]+$/.test(nome)) return nome.toLowerCase().replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());
  return nome.charAt(0).toLowerCase() + nome.slice(1);
};
const segmento = (s) => String(s).replace(/[.\s]/g, '_');
const ehId = (v) => typeof v === 'string' && /^[A-Za-z][\w-]*$/.test(v) && v.length <= 40;

const FUNCOES = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression']);
const INVOLUCROS = new Set(['TSAsExpression', 'TSSatisfiesExpression', 'TSNonNullExpression', 'TSTypeAssertion', 'ParenthesizedExpression', 'SpreadElement', 'ConditionalExpression', 'LogicalExpression', 'TemplateLiteral', 'ChainExpression']);

/** Nome da função (ou método) em que o nó está. */
function nomeDaFuncao(pais) {
  for (let i = 0; i < pais.length; i++) {
    const p = pais[i];
    if (p.type === 'MethodDefinition') return nomeDaChave(p.key) === 'constructor' ? 'fixo' : nomeDaChave(p.key);
    if (p.type === 'FunctionDeclaration' && p.id) return p.id.name;
    if (p.type === 'VariableDeclarator' && p.init && FUNCOES.has(p.init.type) && p.id.type === 'Identifier') return p.id.name;
    if (p.type === 'PropertyDefinition') return nomeDaChave(p.key);
  }
  return 'geral';
}

function nomeDoParam(expr, usados) {
  let n = 'valor';
  let e = expr;
  while (e && ['TSAsExpression', 'TSNonNullExpression', 'ParenthesizedExpression', 'ChainExpression'].includes(e.type)) e = e.expression;
  if (e?.type === 'Identifier') n = e.name;
  else if (e?.type === 'MemberExpression' && !e.computed) {
    const prop = e.property.name;
    if (prop === 'name' || prop === 'nome') n = 'nome';
    else if (['label', 'length', 'value', 'id', 'title', 'titulo'].includes(prop)) {
      const o = e.object;
      const base = o.type === 'Identifier' ? o.name : o.type === 'MemberExpression' && !o.computed ? o.property.name : o.type === 'MemberExpression' && o.object.type === 'Identifier' ? o.object.name : '';
      n = base && base !== 'this' ? base + prop.charAt(0).toUpperCase() + prop.slice(1) : prop;
    } else n = prop;
  } else if (e?.type === 'CallExpression') {
    const c = nomeDaChamada(e.callee) ?? '';
    const curto = c.slice(c.lastIndexOf('.') + 1);
    n = /^(round|floor|ceil|toFixed|max|min|abs|trunc)$/.test(curto) ? 'n' : curto === 'join' ? 'lista' : curto.replace(/^(get|fmt|format)/, '') || 'valor';
    n = n.charAt(0).toLowerCase() + n.slice(1);
    if (!/^[a-zA-Z]\w*$/.test(n)) n = 'valor';
  }
  n = n.replace(/^_+/, '') || 'valor';
  if (n === 'count' || n === 'qtd' || n === 'quantidade') n = 'n';
  let final = n;
  for (let i = 2; usados.has(final); i++) final = `${n}${i}`;
  usados.add(final);
  return final;
}

function inserirChave(arvore, chave, texto) {
  const partes = chave.split('.');
  let no = arvore;
  for (let i = 0; i < partes.length - 1; i++) {
    const p = partes[i];
    if (typeof no[p] === 'string') return false;
    no[p] ??= {};
    no = no[p];
  }
  const ult = partes[partes.length - 1];
  if (ult in no && (typeof no[ult] !== 'string' || no[ult] !== texto)) return false;
  no[ult] = texto;
  return true;
}

export function extrairArquivo(abs, opcoes = {}) {
  const rel = path.relative(RAIZ, abs).replace(/\\/g, '/');
  const area = areaDe(rel);
  const stem = path.basename(abs, '.ts');
  const codigo = fs.readFileSync(abs, 'utf8');
  const ast = analisar(codigo);
  const prog = ast.program ?? ast;
  const arvore = opcoes.arvores[area] ?? {};
  opcoes.arvores[area] = arvore;
  const manual = [];
  /** edições: { s, e, txt } */
  let edicoes = [];
  let usaT = false;
  let usaL = false;
  let usaTopo = false;
  const porTexto = new Map(); // ctx|texto -> chave
  // Se o arquivo já usa `t` como nome local, a função de tradução entra como `tr`.
  let sombreado = false;
  percorrer(prog, (no) => {
    if (no.type === 'Identifier' && no.name === 't') sombreado = true;
    return !sombreado;
  });
  const T = sombreado ? 'tr' : 't';

  // Nomes chamados no nível do módulo (construtores de tabela como `a(...)`, `m({...})`).
  const chamadasNoTopo = new Set();
  percorrer(prog, (no, pais) => {
    if (FUNCOES.has(no.type)) return false;
    if (no.type === 'CallExpression' && no.callee.type === 'Identifier') chamadasNoTopo.add(no.callee.name);
    return true;
  });
  // Parâmetros das funções do arquivo (para nomear argumentos de construtores de tabela).
  const params = new Map();
  percorrer(prog, (no) => {
    if (no.type === 'VariableDeclarator' && no.id.type === 'Identifier' && no.init && FUNCOES.has(no.init.type))
      params.set(no.id.name, no.init.params.map((p) => (p.type === 'Identifier' ? p.name : p.type === 'AssignmentPattern' && p.left.type === 'Identifier' ? p.left.name : null)));
    if (no.type === 'FunctionDeclaration' && no.id) params.set(no.id.name, no.params.map((p) => (p.type === 'Identifier' ? p.name : p.type === 'AssignmentPattern' && p.left.type === 'Identifier' ? p.left.name : null)));
    return true;
  });

  const trecho = (s, e) => {
    const dentro = edicoes.filter((x) => x.s >= s && x.e <= e).sort((a, b) => a.s - b.s);
    let out = '';
    let pos = s;
    for (const x of dentro) {
      out += codigo.slice(pos, x.s) + x.txt;
      pos = x.e;
    }
    return out + codigo.slice(pos, e);
  };
  const substituir = (s, e, txt) => {
    edicoes = edicoes.filter((x) => !(x.s >= s && x.e <= e));
    edicoes.push({ s, e, txt });
  };

  /** Modo: 'topo' (nível do módulo), 'fixo' (construtor ou campo de classe), 'montador' (função chamada no topo) ou 'hora'. */
  function modo(pais) {
    for (let i = 0; i < pais.length; i++) {
      const p = pais[i];
      if (p.type === 'PropertyDefinition') return 'fixo';
      if (FUNCOES.has(p.type)) {
        const dono = pais[i + 1];
        if (dono?.type === 'MethodDefinition' && nomeDaChave(dono.key) === 'constructor') return 'fixo';
        // Função com nome, chamada no topo, e o literal não está dentro de outra função aninhada.
        let nome = null;
        if (p.type === 'FunctionDeclaration' && p.id) nome = p.id.name;
        if (dono?.type === 'VariableDeclarator' && dono.id.type === 'Identifier') nome = dono.id.name;
        // A função mais de fora decide: se ela é chamada no topo, o texto nasce na carga do módulo.
        for (let j = pais.length - 1; j >= i; j--) {
          const q = pais[j];
          if (!FUNCOES.has(q.type)) continue;
          const d = pais[j + 1];
          const n2 = q.type === 'FunctionDeclaration' && q.id ? q.id.name : d?.type === 'VariableDeclarator' && d.id.type === 'Identifier' ? d.id.name : null;
          if (n2 && chamadasNoTopo.has(n2)) return 'montador';
          break;
        }
        void nome;
        return 'hora';
      }
    }
    return 'topo';
  }

  /** Caminho de chave para um literal no nível do módulo. */
  function caminhoNoTopo(no, pais) {
    const cadeia = [no, ...pais];
    const segs = [];
    let idVisto = null;
    for (let i = cadeia.length - 1; i > 0; i--) {
      const p = cadeia[i];
      const filho = cadeia[i - 1];
      if (p.type === 'VariableDeclarator' && p.id.type === 'Identifier') {
        const nome = camel(p.id.name);
        if (nome.toLowerCase() !== stem.toLowerCase()) segs.push(nome);
      } else if (p.type === 'Property' && p.value === filho) {
        const k = nomeDaChave(p.key);
        if (k !== null && !p.computed) {
          segs.push(k);
          if (ehId(k)) idVisto = k;
        }
      } else if (p.type === 'ArrayExpression') {
        const idx = p.elements.indexOf(filho);
        const id = idDe(filho);
        if (id && id !== idVisto) {
          segs.push(id);
          idVisto = id;
        } else segs.push(String(idx));
      } else if (p.type === 'CallExpression' && p.arguments.includes(filho)) {
        const j = p.arguments.indexOf(filho);
        const a0 = p.arguments[0];
        if (filho.type === 'ObjectExpression' || filho.type === 'ArrayExpression') continue;
        const cal = p.callee.type === 'Identifier' ? p.callee.name : null;
        if (!cal) continue;
        if (a0?.type === 'Literal' && ehId(a0.value) && j > 0 && a0.value !== idVisto && segs[segs.length - 1] !== a0.value) {
          segs.push(a0.value);
          idVisto = a0.value;
        }
        const nomes = cal ? params.get(cal) : null;
        segs.push(nomes?.[j] ?? `a${j}`);
      } else if (p.type === 'ObjectExpression') {
        const id = idDe(p);
        if (id && id !== idVisto && segs[segs.length - 1] !== id) {
          segs.push(id);
          idVisto = id;
        }
      }
    }
    return segs.map(segmento);
  }
  function idDe(n) {
    if (!n) return null;
    if (n.type === 'ObjectExpression') {
      const p = n.properties.find((q) => q.type === 'Property' && nomeDaChave(q.key) === 'id' && q.value.type === 'Literal');
      return p && ehId(p.value.value) ? p.value.value : null;
    }
    if (n.type === 'SpreadElement') return idDe(n.argument);
    if (n.type === 'CallExpression') {
      const a0 = n.arguments[0];
      if (a0?.type === 'Literal' && ehId(a0.value)) return a0.value;
      if (a0?.type === 'ObjectExpression') return idDe(a0);
    }
    return null;
  }

  function registrar(chaveBase, texto) {
    let chave = chaveBase;
    for (let i = 2; !inserirChave(arvore, chave.slice(area.length + 1), texto); i++) chave = `${chaveBase}${i}`;
    return chave;
  }

  /** Monta a mensagem e os parâmetros de um template ou de uma soma de textos. */
  function mensagem(partes) {
    // partes: [{ texto } | { expr }]
    const usados = new Set();
    let msg = '';
    const ps = [];
    for (const p of partes) {
      if ('texto' in p) msg += p.texto; // {acao} do texto original fica (as dicas trocam por teclas)
      else {
        let e = p.expr;
        while (e && ['TSAsExpression', 'TSNonNullExpression', 'ParenthesizedExpression'].includes(e.type)) e = e.expression;
        if (e?.type === 'ConditionalExpression' && e.consequent.type === 'Literal' && e.alternate.type === 'Literal' && typeof e.consequent.value === 'string' && String(e.consequent.value).length <= 3)
          manual.push(`${rel}: plural montado à mão: ${codigo.slice(p.expr.start, p.expr.end)}`);
        const nome = nomeDoParam(p.expr, usados);
        ps.push([nome, trecho(p.expr.start, p.expr.end)]);
        msg += `{${nome}}`;
      }
    }
    return { msg, ps };
  }

  function emitir(no, pais, partes, textoPuro) {
    const m = modo(pais);
    const { msg, ps } = mensagem(partes);
    if (!pareceTexto(msg.replace(/\{\w+\}/g, ' x '), true) && ps.length) return;
    const ctxNome = nomeDaFuncao(pais);
    let chaveBase;
    if (m === 'topo') chaveBase = [area, stem, ...caminhoNoTopo(no, pais)].join('.');
    else if (m === 'montador') chaveBase = [area, stem, ctxNome, slug(msg)].join('.');
    else chaveBase = [area, stem, ctxNome, slug(msg)].join('.');
    if ((m === 'topo' || m === 'montador') && ps.length) {
      manual.push(`${rel}:${linha(no.start)} template no nível do módulo: ${codigo.slice(no.start, Math.min(no.end, no.start + 80))}`);
      return;
    }
    if (m === 'topo' && caminhoNoTopo(no, pais).length === 0) chaveBase = [area, stem, 'geral', slug(msg)].join('.');
    const memo = `${chaveBase.split('.').slice(0, -1).join('.')}|${msg}`;
    let chave = m === 'hora' || m === 'fixo' ? porTexto.get(memo) : undefined;
    if (!chave) {
      chave = registrar(chaveBase, msg);
      porTexto.set(memo, chave);
    }
    const { pai } = paiReal(pais);
    const preguicoso = m === 'topo' || m === 'montador' || (m === 'fixo' && !ps.length && ['CallExpression', 'Property', 'ArrayExpression', 'NewExpression'].includes(pai?.type));
    let txt;
    if (preguicoso) {
      usaL = true;
      if (m === 'topo' || m === 'montador') usaTopo = true;
      txt = `L('${chave}')`;
    } else {
      usaT = true;
      const args = ps.map(([n, v]) => (n === v ? n : `${n}: ${v}`));
      txt = ps.length ? `${T}('${chave}', { ${args.join(', ')} })` : `${T}('${chave}')`;
    }
    // Propriedade curta `{ nome }` não existe para literal; chave de objeto literal já foi filtrada.
    substituir(no.start, no.end, txt);
    void textoPuro;
  }

  const linha = (pos) => codigo.slice(0, pos).split('\n').length;

  // Pós-ordem: filhos primeiro, assim o pai monta o texto com as trocas dos filhos.
  const pilha = [];
  function andar(no) {
    pilha.unshift(no);
    for (const [k, v] of Object.entries(no)) {
      if (['typeAnnotation', 'returnType', 'typeParameters', 'typeArguments', 'superTypeArguments', 'decorators'].includes(k)) continue;
      if (Array.isArray(v)) for (const x of v) x && typeof x.type === 'string' && andar(x);
      else if (v && typeof v.type === 'string') andar(v);
    }
    pilha.shift();
    const pais = pilha;
    if (no.type === 'BinaryExpression' && no.operator === '+' && !(pais[0]?.type === 'BinaryExpression' && pais[0].operator === '+')) {
      const ops = [];
      const achatar = (n) => (n.type === 'BinaryExpression' && n.operator === '+' ? (achatar(n.left), achatar(n.right)) : ops.push(n));
      achatar(no);
      const temTexto = ops.some((o) => o.type === 'Literal' && typeof o.value === 'string' && /\p{L}{2,}/u.test(o.value));
      const c = contexto(no, pais);
      if (temTexto && c && ops.some((o) => o.type === 'Literal' && typeof o.value === 'string' && pareceTexto(o.value, true))) {
        const partes = ops.map((o) => (o.type === 'Literal' && typeof o.value === 'string' ? { texto: o.value } : o.type === 'TemplateLiteral' && o.expressions.length === 0 ? { texto: textoDoTemplate(o) } : { expr: o }));
        emitir(no, pais, partes);
      }
      return;
    }
    if (no.type === 'Literal' && typeof no.value === 'string') {
      if (pais[0]?.type === 'BinaryExpression' && pais[0].operator === '+') return;
      if (candidato(no, pais)) emitir(no, pais, [{ texto: no.value }]);
      return;
    }
    if (no.type === 'TemplateLiteral') {
      if (pais[0]?.type === 'BinaryExpression' && pais[0].operator === '+') return;
      if (!candidato(no, pais)) return;
      const partes = [];
      no.quasis.forEach((q, i) => {
        partes.push({ texto: q.value.cooked ?? q.value.raw });
        if (i < no.expressions.length) partes.push({ expr: no.expressions[i] });
      });
      emitir(no, pais, partes.filter((p) => !('texto' in p) || p.texto !== ''));
    }
  }
  andar(prog);

  if (!edicoes.length) return { rel, n: 0, manual };
  let novo = trecho(0, codigo.length);
  // Importação.
  const dirRel = path.relative(path.dirname(abs), path.join(RAIZ, 'src', 'i18n')).replace(/\\/g, '/');
  const caminhoImp = dirRel.startsWith('.') ? dirRel : `./${dirRel}`;
  const nomes = [usaT && (sombreado ? 't as tr' : 't'), usaL && 'L', usaTopo && 'ativarTextos'].filter(Boolean);
  const reImp = new RegExp(`import \\{([^}]*)\\} from '${caminhoImp.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}';`);
  const ja = novo.match(reImp);
  if (ja) {
    const atuais = new Set(ja[1].split(',').map((s) => s.trim()).filter(Boolean));
    nomes.forEach((n) => atuais.add(n));
    novo = novo.replace(reImp, `import { ${[...atuais].join(', ')} } from '${caminhoImp}';`);
  } else {
    const imps = [...novo.matchAll(/^import [^;]+;\s*$/gm)];
    const pos = imps.length ? imps[imps.length - 1].index + imps[imps.length - 1][0].length : 0;
    const linhaImp = `import { ${nomes.join(', ')} } from '${caminhoImp}';`;
    novo = pos ? `${novo.slice(0, pos)}\n${linhaImp}${novo.slice(pos)}` : `${linhaImp}\n${novo}`;
  }
  // Ativação: toda const do topo que não é função.
  if (usaTopo) {
    const consts = [];
    for (const st of prog.body) {
      const d = st.type === 'ExportNamedDeclaration' ? st.declaration : st;
      if (d?.type !== 'VariableDeclaration') continue;
      for (const v of d.declarations) if (v.id.type === 'Identifier' && v.init && !FUNCOES.has(v.init.type)) consts.push(v.id.name);
    }
    novo = `${novo.trimEnd()}\n\n// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.\nativarTextos(${consts.join(', ')});\n`;
  }
  if (!opcoes.seco) fs.writeFileSync(abs, novo);
  return { rel, n: edicoes.length, manual };
}

export function salvarArvores(arvores) {
  for (const [area, arv] of Object.entries(arvores)) {
    const dir = path.join(I18N, 'pt-BR');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${area}.json`), `${JSON.stringify(arv, null, 2)}\n`);
  }
}

export function carregarArvores() {
  const dir = path.join(I18N, 'pt-BR');
  const out = {};
  if (!fs.existsSync(dir)) return out;
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.json')) out[f.slice(0, -5)] = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  return out;
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  const args = process.argv.slice(2);
  const seco = args.includes('--seco');
  const arquivos = args.filter((a) => !a.startsWith('--'));
  const arvores = carregarArvores();
  let total = 0;
  const manual = [];
  for (const a of arquivos) {
    const r = extrairArquivo(path.resolve(a), { arvores, seco });
    total += r.n;
    manual.push(...r.manual);
    console.log(`${r.rel}: ${r.n}`);
  }
  if (!seco) salvarArvores(arvores);
  console.log(`total ${total}`);
  if (manual.length) console.log(`MANUAL (${manual.length}):\n${manual.join('\n')}`);
}
