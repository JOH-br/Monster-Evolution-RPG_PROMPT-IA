// Análise de textos visíveis no código (fase 39). Usada pelo extrator (tools/i18n/extrair.mjs) e pelo
// teste tests/i18n.test.ts, que reprova qualquer texto visível que fique fora dos arquivos de tradução.
// O analisador de TypeScript é o do próprio Vite (rolldown/parseAst, licença MIT).
import { parseAst } from 'rolldown/parseAst';

/** Atributos de elemento que aparecem para o jogador (ou para o leitor de tela). */
export const ATRIBUTOS_VISIVEIS = new Set(['title', 'aria-label', 'placeholder', 'alt', 'aria-description', 'aria-valuetext', 'label', 'data-tip']);

/** Propriedades que nunca são texto para o jogador (ids, classes, nomes de arquivo, sons, cenas...). */
export const PROPS_TECNICAS = new Set([
  'id', 'icon', 'icone', 'class', 'className', 'kind', 'tipo', 'type', 'cor', 'color', 'key', 'code', 'cena', 'anim', 'clip', 'clipe',
  'model', 'modelo', 'som', 'sound', 'emote', 'face', 'role', 'for', 'href', 'src', 'download', 'wave', 'filter', 'shape', 'forma',
  'action', 'acao', 'act', 'slot', 'part', 'parte', 'base', 'core', 'species', 'especie', 'element', 'elemento', 'stat', 'buff', 'place',
  'lugar', 'village', 'aldeia', 'npc', 'item', 'quest', 'missao', 'boss', 'chefe', 'bioma', 'biome', 'material', 'estilo', 'style',
  'em', 'p', 'vida', 'font', 'cursor', 'display', 'mode', 'modo', 'state', 'estado', 'event', 'evento', 'voz', 'voice', 'musica', 'tema',
  'theme', 'receita', 'familia', 'family', 'tier', 'cat', 'category', 'categoria', 'gatilho', 'trigger', 'alvo', 'target', 'origem',
  'destino', 'papel', 'golpe', 'reacao', 'defesa', 'status', 'efeito', 'effect', 'ligacao', 'rig', 'osso', 'bone', 'superficie',
  'surface', 'piso', 'ambiente', 'periodo', 'camera', 'grupo', 'input', 'tecla', 'botao', 'button', 'bind', 'evt', 'name_id',
]);

/** Chamadas cujo argumento de texto é técnico (seletores, classes, eventos, chaves de armazenamento, erros...). */
const CHAMADAS_TECNICAS = new Set([
  'querySelector', 'querySelectorAll', 'getElementById', 'closest', 'matches', 'createElement', 'addEventListener',
  'removeEventListener', 'getAttribute', 'removeAttribute', 'hasAttribute', 'toggleAttribute', 'dispatchEvent', 'getContext',
  'setProperty', 'getPropertyValue', 'postMessage', 'importScripts', 'require', 'matchMedia', 'getItem', 'setItem',
  'removeItem', 'fetch', 'open', 'assign', 'replaceState', 'pushState', 'startsWith', 'endsWith', 'includes', 'indexOf',
  'split', 'replace', 'replaceAll', 'padStart', 'padEnd', 'join', 'localeCompare', 'toggle', 'contains', 'add', 'remove',
  'has', 'delete', 'get', 'set', 'getObjectByName', 'play', 'criatura', 'marcador', 'combate2', 'clipe', 'playClip', 'setClip',
  'Symbol', 'atob', 'btoa', 'encodeURIComponent', 'decodeURIComponent', 'measureText', 'createLinearGradient', 'RegExp',
]);
const OBJETOS_TECNICOS = new Set(['console', 'classList', 'dataset', 'style', 'localStorage', 'sessionStorage', 'JSON', 'store', 'Object', 'Reflect', 'navigator', 'Math']);
const CONSTRUTORES_TECNICOS = new Set(['Error', 'TypeError', 'RangeError', 'Event', 'CustomEvent', 'Worker', 'URL', 'Blob', 'RegExp', 'Intl.PluralRules', 'Map', 'Set', 'BroadcastChannel', 'Audio', 'Date', 'File']);
/** Funções que já recebem chave de tradução. */
const FUNCOES_I18N = new Set(['t', 'L', 'temChave', 'textoVivo', 'atributoVivo']);

const SO_UNIDADE = /^[\s\d.,:;/()%+\-×x·…!?'"→←↑↓|#[\]]*(s|m|h|ms|km|px|fps|min|seg|kg|lv|x|hp|xp)?[\s\d.,:;/()%+\-×x·…!?'"→←↑↓|#[\]]*$/i;

/** Tem cara de texto para gente: letras e (espaço, acento ou Maiúscula seguida de minúsculas). */
export function pareceTexto(s, contextoVisivel = false) {
  if (!/\p{L}/u.test(s)) return false;
  if ([...s].length <= 1) return false;
  if (/(void main|gl_\w|uniform |varying |#include|precision )/.test(s)) return false;
  if (SO_UNIDADE.test(s)) return false;
  if (/^(https?:|\.{0,2}\/|data:|blob:|#[0-9a-f]{3,8}$|rgba?\(|hsla?\(|var\(--|url\()/i.test(s)) return false;
  if (/\.(png|jpe?g|svg|glb|gltf|json|css|html|js|ts|wav|ogg|mp3|webmanifest)$/i.test(s)) return false;
  if (/^[a-z0-9]+(-[a-z0-9]+)+$/.test(s)) return false; // classe-css ou data-action
  if (/:not\(|\[[\w-]+(=[^\]]*)?\]/.test(s) && !/[À-ÖØ-öø-ÿ]/.test(s)) return false; // seletor de CSS
  if (/^[\w.-]+\.[\w.-]+$/.test(s) && !/\s/.test(s)) return false; // chave.com.ponto
  if (/^(Key[A-Z]|Digit\d|Arrow(Up|Down|Left|Right)|(Shift|Control|Alt|Meta)(Left|Right)?|Numpad\w+|Mouse\w*|Page(Up|Down)|CapsLock|Backspace|Enter|Escape|Tab|Space|F\d{1,2})$/.test(s)) return false;
  if (/^[a-z][a-zA-Z0-9_]*$/.test(s)) return contextoVisivel && s.length > 2; // id, enum, classe
  if (/^[A-Z][a-z]+[A-Z]\w*$/.test(s)) return false; // CamelCase técnico
  if (/^[A-Z0-9_]+$/.test(s)) return contextoVisivel && s.length > 1; // SIGLA
  return /\s/.test(s) || /[À-ÖØ-öø-ÿ]/.test(s) || /^[A-ZÀ-Ý][a-zà-ÿ]/.test(s) || /[.!?…:]$/.test(s) || contextoVisivel;
}

export function analisar(codigo) {
  return parseAst(codigo, { lang: 'ts' });
}

const ehNo = (v) => v && typeof v === 'object' && typeof v.type === 'string';

/** Percorre a árvore chamando `visita(no, pais)`; `pais` vai do mais perto ao mais longe. */
export function percorrer(raiz, visita) {
  const pais = [];
  const andar = (no) => {
    if (visita(no, pais) === false) return;
    pais.unshift(no);
    for (const [k, v] of Object.entries(no)) {
      if (k === 'typeAnnotation' || k === 'returnType' || k === 'typeParameters' || k === 'typeArguments' || k === 'superTypeArguments' || k === 'decorators') continue;
      if (Array.isArray(v)) for (const x of v) ehNo(x) && andar(x);
      else if (ehNo(v)) andar(v);
    }
    pais.shift();
  };
  andar(raiz);
}

export const nomeDaChave = (k) => (k?.type === 'Identifier' ? k.name : k?.type === 'Literal' ? String(k.value) : null);

/** Nome da função chamada: `el`, `this.toast` -> `toast`, `console.log` -> `console.log`. */
export function nomeDaChamada(callee) {
  if (!callee) return null;
  if (callee.type === 'Identifier') return callee.name;
  if (callee.type === 'MemberExpression' && !callee.computed) {
    const obj = callee.object;
    const objNome = obj.type === 'Identifier' ? obj.name : obj.type === 'MemberExpression' && !obj.computed ? obj.property.name : obj.type === 'ThisExpression' ? 'this' : null;
    return `${objNome ?? '?'}.${callee.property.name}`;
  }
  return null;
}

const TIPOS_TS_EXPR = new Set(['TSAsExpression', 'TSSatisfiesExpression', 'TSNonNullExpression', 'TSTypeAssertion', 'ParenthesizedExpression', 'TSInstantiationExpression']);

/** Sobe pelos invólucros de tipo e parênteses: o pai "de verdade" de uma expressão. */
export function paiReal(pais) {
  let i = 0;
  while (i < pais.length && TIPOS_TS_EXPR.has(pais[i].type)) i++;
  return { pai: pais[i], i };
}

/**
 * Classifica um literal (string ou template) pelo lugar em que está.
 * Devolve null (técnico, ignorar) ou { visivel: boolean } (visivel = contexto de tela).
 */
export function contexto(no, pais) {
  // Dentro de tipos TS, importações e exportações: nunca.
  for (const p of pais) {
    if (p.type.startsWith('TS') && !TIPOS_TS_EXPR.has(p.type)) return null;
    if (p.type === 'ImportDeclaration' || p.type === 'ExportAllDeclaration' || p.type === 'ImportExpression') return null;
    if (p.type === 'ExportNamedDeclaration' && p.source) return null;
  }
  const { pai, i } = paiReal(pais);
  if (!pai) return { visivel: false };
  const filho = i > 0 ? pais[i - 1] : no;
  switch (pai.type) {
    case 'Property': {
      if (pai.key === filho && !pai.computed) return null;
      if (pai.computed && pai.key === filho) return null;
      const k = nomeDaChave(pai.key);
      // Atributos de el(): só os visíveis.
      const obj = pais[i + 1];
      const chamada = pais[i + 2];
      if (obj?.type === 'ObjectExpression' && chamada?.type === 'CallExpression' && nomeDaChamada(chamada.callee) === 'el' && chamada.arguments[1] === obj) {
        return ATRIBUTOS_VISIVEIS.has(k) ? { visivel: true } : null;
      }
      if (k && (k.startsWith('data-') || (k.startsWith('aria-') && !ATRIBUTOS_VISIVEIS.has(k)))) return null;
      // Nome técnico (id, cor, estilo...): só conta se o valor for claramente frase (Maiúscula, sem unidades).
      if (k && PROPS_TECNICAS.has(k)) return { visivel: false, tecnica: true };
      return { visivel: ['name', 'nome', 'label', 'rotulo', 'title', 'titulo', 'text', 'texto', 'description', 'descricao', 'desc', 'hint', 'dica'].includes(k) };
    }
    case 'MemberExpression':
      return null; // obj['x'] ou 'x'.length
    case 'BinaryExpression':
      if (['===', '!==', '==', '!=', 'in', 'instanceof', '<', '>', '<=', '>='].includes(pai.operator)) return null;
      return { visivel: false };
    case 'SwitchCase':
      return pai.test === filho ? null : { visivel: false };
    case 'NewExpression': {
      const n = nomeDaChamada(pai.callee);
      return n && CONSTRUTORES_TECNICOS.has(n) ? null : { visivel: false };
    }
    case 'CallExpression': {
      const n = nomeDaChamada(pai.callee);
      if (!n) return { visivel: false };
      const curto = n.includes('.') ? n.slice(n.lastIndexOf('.') + 1) : n;
      const obj = n.includes('.') ? n.slice(0, n.indexOf('.')) : '';
      if (FUNCOES_I18N.has(curto)) return null;
      if (OBJETOS_TECNICOS.has(obj) || n.startsWith('console.')) return null;
      if (n === 'el' || n === 'document.createElement') return pai.arguments[0] === filho ? null : { visivel: true };
      if (curto === 'setAttribute') return pai.arguments[0] === filho ? null : { visivel: ATRIBUTOS_VISIVEIS.has(pai.arguments[0]?.value) };
      if (CHAMADAS_TECNICAS.has(curto) && obj !== 'this') return null;
      const idx = pai.arguments.indexOf(filho);
      const VIS = { toast: 0, show: 0, setMessage: 0, note: 0, anunciar: 0, aviso: 0, mostrar: 0, dica: 0, tip: 0, say: 1, falar: 1 };
      if (curto in VIS) return { visivel: VIS[curto] === idx };
      return { visivel: false };
    }
    case 'AssignmentExpression': {
      const alvo = pai.left;
      const prop = alvo?.type === 'MemberExpression' && !alvo.computed ? alvo.property.name : null;
      if (prop === 'textContent' || prop === 'innerText' || prop === 'innerHTML' || prop === 'title' || prop === 'placeholder' || prop === 'ariaLabel' || prop === 'data' || prop === 'nodeValue') return { visivel: true };
      if (prop && (prop === 'className' || prop === 'id' || prop === 'name' || prop === 'cssText' || prop === 'src' || prop === 'href' || prop === 'font' || prop === 'fillStyle' || prop === 'strokeStyle' || prop === 'textAlign' || prop === 'textBaseline' || prop === 'cursor' || prop === 'hash' || prop === 'type' || prop === 'lang')) return null;
      if (alvo?.type === 'MemberExpression' && alvo.object?.type === 'MemberExpression' && !alvo.object.computed && ['style', 'dataset'].includes(alvo.object.property.name)) return null;
      return { visivel: false };
    }
    case 'ThrowStatement':
      return null;
    default:
      return { visivel: false };
  }
}

/** Texto de um template sem as expressões (para decidir se tem letras). */
export const textoDoTemplate = (no) => no.quasis.map((q) => q.value.cooked ?? q.value.raw).join('');

/** Um literal é um candidato a texto visível? */
export function candidato(no, pais) {
  if (no.type === 'Literal' && typeof no.value === 'string') {
    const c = contexto(no, pais);
    if (c?.tecnica) return /^[A-ZÀ-Ý][a-zà-ÿ]/.test(no.value) && !/\d(px|em|rem|%)|\(/.test(no.value) && pareceTexto(no.value, false);
    return !!c && pareceTexto(no.value, c.visivel);
  }
  if (no.type === 'TemplateLiteral') {
    const { pai } = paiReal(pais);
    if (pai?.type === 'TaggedTemplateExpression') return false;
    const c = contexto(no, pais);
    if (!c) return false;
    const s = textoDoTemplate(no);
    if (no.expressions.length === 0) return pareceTexto(s, c.visivel);
    // Com expressões: só conta se as partes fixas tiverem palavras (não só unidades e pontuação).
    // Pedaços de chave ou nome interno (`npc-${id}`, `leito:${x}`): sem espaço, sem Maiúscula, sem acento.
    if (!/\s/.test(s.trim()) && !/^[A-ZÀ-Ý]/.test(s) && !/[À-ÖØ-öø-ÿ]/.test(s) && !/[!?…]/.test(s)) return false;
    const letras = s.replace(/\b(s|m|h|ms|km|px|x|min|hp|xp|lv)\b/gi, '');
    return /\p{L}{2,}/u.test(letras) || /[À-ÖØ-öø-ÿ]/.test(letras);
  }
  return false;
}

/** Lista os candidatos de um arquivo: [{ no, pais (cópia), texto }]. */
export function candidatosDe(codigo) {
  const ast = analisar(codigo);
  const out = [];
  percorrer(ast.program ?? ast, (no, pais) => {
    if ((no.type === 'Literal' || no.type === 'TemplateLiteral') && candidato(no, pais)) {
      out.push({ no, pais: [...pais], texto: no.type === 'Literal' ? no.value : textoDoTemplate(no) });
      return false;
    }
    return true;
  });
  return { ast, candidatos: out };
}
