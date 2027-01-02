// Confere as traduções (fase 39): mesmas chaves nas três línguas, os mesmos {parâmetros} em cada texto,
// plurais com as formas certas e espaços nas pontas iguais ao pt-BR (pedaços que se juntam a outros).
// Uso: node tools/i18n/conferir.mjs [area ...]   (sem área: todas)
import fs from 'node:fs';
import path from 'node:path';

const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '../..');
const DIR = path.join(RAIZ, 'src', 'i18n');
const FORMAS = new Set(['zero', 'one', 'two', 'few', 'many', 'other']);
const ehPlural = (v) => v && typeof v === 'object' && 'other' in v && Object.keys(v).every((k) => FORMAS.has(k));

function achatar(o, p = '', out = new Map()) {
  for (const [k, v] of Object.entries(o)) {
    const c = p ? `${p}.${k}` : k;
    if (typeof v === 'string' || ehPlural(v)) out.set(c, v);
    else if (v && typeof v === 'object') achatar(v, c, out);
    else out.set(c, v);
  }
  return out;
}
const params = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
const textos = (v) => (typeof v === 'string' ? [v] : Object.values(v));

export function conferir(areas) {
  const erros = [];
  const todas = fs.readdirSync(path.join(DIR, 'pt-BR')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
  for (const area of areas.length ? areas : todas) {
    const pt = achatar(JSON.parse(fs.readFileSync(path.join(DIR, 'pt-BR', `${area}.json`), 'utf8')));
    for (const lang of ['en', 'es']) {
      const arq = path.join(DIR, lang, `${area}.json`);
      if (!fs.existsSync(arq)) {
        erros.push(`${lang}/${area}.json não existe`);
        continue;
      }
      let outro;
      try {
        outro = achatar(JSON.parse(fs.readFileSync(arq, 'utf8')));
      } catch (e) {
        erros.push(`${lang}/${area}.json: JSON inválido: ${e.message}`);
        continue;
      }
      for (const [k, v] of pt) {
        if (!outro.has(k)) {
          erros.push(`${lang}/${area}: falta ${k}`);
          continue;
        }
        const w = outro.get(k);
        if (typeof w !== 'string' && !ehPlural(w)) {
          erros.push(`${lang}/${area}: ${k} não é texto`);
          continue;
        }
        if (ehPlural(v) !== ehPlural(w)) erros.push(`${lang}/${area}: ${k}: plural em uma língua e não na outra`);
        const pv = params(textos(v)[0]);
        for (const x of textos(w)) if (params(x) !== pv && !(ehPlural(w) && params(x).replace('n', '') === pv.replace('n', ''))) erros.push(`${lang}/${area}: ${k}: parâmetros {${params(x)}} ≠ pt {${pv}}`);
        const a = textos(v)[0];
        for (const x of textos(w)) {
          if (!x.trim() && a.trim()) erros.push(`${lang}/${area}: ${k}: vazio`);
          if (/^\s/.test(a) !== /^\s/.test(x) || /\s$/.test(a) !== /\s$/.test(x)) erros.push(`${lang}/${area}: ${k}: espaço nas pontas diferente do pt`);
        }
      }
      for (const k of outro.keys()) if (!pt.has(k)) erros.push(`${lang}/${area}: chave a mais ${k}`);
    }
  }
  return erros;
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  const erros = conferir(process.argv.slice(2));
  console.log(erros.length ? erros.join('\n') : 'ok: mesmas chaves e parâmetros');
  process.exit(erros.length ? 1 : 0);
}
