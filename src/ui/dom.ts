import { aoTrocarIdioma, ehMarca, t } from '../i18n';

type Child = Node | string | null | undefined | false;
type AttrValue = string | number | boolean | null | undefined | ((e: Event) => void);

/**
 * Textos vivos (fase 39): quando `el()` recebe uma marca de `L('chave')`, o texto é lido no idioma
 * atual e o nó (ou o atributo) entra nesta lista. Na troca de idioma, todos são reescritos, sem
 * redesenhar a tela. A lista usa referências fracas: um elemento descartado sai sozinho.
 */
type Vivo = { no: WeakRef<Text>; chave: string } | { el: WeakRef<Element>; attr: string; chave: string } | { no: WeakRef<Text>; f: () => string };
const vivos = new Set<Vivo>();

/**
 * Telas redesenhadas criam textos vivos novos o tempo todo; os nós descartados só saem da lista numa
 * varredura. Ela roda quando a lista dobra de tamanho desde a última (custo amortizado constante).
 */
let limiteDaLista = 1024;
function guardar(v: Vivo): void {
  vivos.add(v);
  if (vivos.size < limiteDaLista) return;
  for (const x of vivos) if (!('no' in x ? x.no.deref() : x.el.deref())) vivos.delete(x);
  limiteDaLista = Math.max(1024, vivos.size * 2);
}

/** Tamanho da lista de textos vivos (teste de vazamento). */
export const totalDeTextosVivos = (): number => vivos.size;

aoTrocarIdioma(() => {
  for (const v of vivos) {
    if ('no' in v) {
      const n = v.no.deref();
      if (n) n.data = 'f' in v ? v.f() : t(v.chave);
      else vivos.delete(v);
    } else {
      const e = v.el.deref();
      if (e) e.setAttribute(v.attr, t(v.chave));
      else vivos.delete(v);
    }
  }
});

/** Um nó de texto que acompanha o idioma. */
export function textoVivo(chave: string): Text {
  const n = document.createTextNode(t(chave));
  guardar({ no: new WeakRef(n), chave });
  return n;
}

/**
 * Um nó de texto montado por uma função (nomes de tabelas de dados, textos com parâmetros), refeito na
 * troca de idioma. Para placas que ficam no mundo o jogo inteiro (moradores, forja, campos de treino).
 */
export function textoDe(f: () => string): Text {
  const n = document.createTextNode(f());
  guardar({ no: new WeakRef(n), f });
  return n;
}

/** Um atributo que acompanha o idioma. */
export function atributoVivo(node: Element, attr: string, chave: string): void {
  node.setAttribute(attr, t(chave));
  guardar({ el: new WeakRef(node), attr, chave });
}

/** Troca o texto de um elemento por um texto vivo (ou um texto fixo, se não for marca). */
export function definirTexto(node: Element, texto: string): void {
  node.replaceChildren(ehMarca(texto) ? textoVivo(texto.slice(1)) : texto);
}

/**
 * Tiny element builder. `onclick: fn` adds a listener, `class` sets className,
 * `true` adds an empty attribute, `false`/null/undefined skip it. Marks from `L()` become live text.
 */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, AttrValue> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === null || value === false) continue;
    if (typeof value === 'function') node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key === 'class') node.className = String(value);
    else if (value === true) node.setAttribute(key, '');
    else if (ehMarca(value)) atributoVivo(node, key, value.slice(1));
    else node.setAttribute(key, String(value));
  }
  for (const child of children) if (child) node.append(ehMarca(child) ? textoVivo(child.slice(1)) : child);
  return node;
}

/** A modal layer that can be shown and hidden. */
export class Screen {
  readonly root: HTMLElement;

  constructor(className: string, ...children: Child[]) {
    this.root = el('div', { class: `screen ${className} hidden` }, ...children);
  }

  get visible(): boolean {
    return !this.root.classList.contains('hidden');
  }

  show(): void {
    this.root.classList.remove('hidden');
    const first = this.root.querySelector<HTMLElement>('button:not([disabled])');
    first?.focus({ preventScroll: true });
  }

  hide(): void {
    this.root.classList.add('hidden');
  }
}
