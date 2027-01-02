import '../styles/conteudo.css';
import {
  ACESSORIO_IDS,
  ACESSORIOS,
  AMOSTRAS,
  ENCAIXE_LABEL,
  ENCAIXES,
  INTENSIDADE_MAX,
  INTENSIDADE_MIN,
  PADRAO_IDS,
  PADROES,
  ZONA_LABEL,
  ZONAS_COR,
  type ZonaCor,
} from '../data/aparencia';
import { ACHIEVEMENT_MAP } from '../data/achievements';
import type { Genome } from '../data/body';
import {
  acessorioLiberado,
  aparenciaIgual,
  aparenciaPadrao,
  aplicarAparencia,
  detalhesVisuais,
  escolherPadrao,
  padraoLiberado,
  pintar,
  vestir,
} from '../systems/aparencia';
import type { Aparencia } from '../systems/extrasState';
import type { Profile } from '../systems/profile';
import { el, Screen } from './dom';

import { t as tr, L, ativarTextos } from '../i18n';
/**
 * Editor de aparência (fase 36): cores por zona, padrão e acessórios ganhos em conquistas, com uma prévia 2D.
 * A tela só edita um rascunho; "Salvar" entrega a aparência ao jogo (null = a original).
 */
export type AparenciaTab = 'cores' | 'padrao' | 'acessorios';
const TAB_LABEL: Record<AparenciaTab, string> = {
  cores: L('interface.aparenciaScreen.tabLabel.cores'),
  padrao: L('interface.aparenciaScreen.tabLabel.padrao'),
  acessorios: L('interface.aparenciaScreen.tabLabel.acessorios'),
};

export interface AparenciaActions {
  /** A aparência salva, o perfil (conquistas) e o genoma do monstro (para a prévia). */
  get: () => { aparencia: Aparencia | null; perfil: Profile; genoma: Genome; nome: string };
  salvar: (ap: Aparencia | null) => void;
  fechar: () => void;
}

const hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;

/** Desenha uma silhueta simples do monstro com as cores, o padrão e os acessórios (só a prévia do editor). */
export function desenharPrevia(ctx: CanvasRenderingContext2D, w: number, h: number, genoma: Genome, ap: Aparencia | null): void {
  const g = aplicarAparencia(genoma, ap);
  const det = detalhesVisuais(ap);
  const p = g.palette;
  const parte = (slot: keyof typeof det.partes, d: number) => hex(det.partes[slot] ?? d);
  ctx.clearRect(0, 0, w, h);
  const cx = w * 0.5;
  const cy = h * 0.58;
  const r = Math.min(w, h) * 0.26;
  // Sombra.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(cx, h * 0.9, r * 1.3, r * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cauda.
  ctx.strokeStyle = parte('cauda', p.body);
  ctx.lineWidth = r * 0.28;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx + r * 0.8, cy + r * 0.2);
  ctx.quadraticCurveTo(cx + r * 1.7, cy + r * 0.1, cx + r * 1.6, cy - r * 0.7);
  ctx.stroke();
  ctx.fillStyle = hex(p.core);
  ctx.beginPath();
  ctx.arc(cx + r * 1.6, cy - r * 0.75, r * 0.16, 0, Math.PI * 2);
  ctx.fill();
  // Braços e costas.
  ctx.fillStyle = parte('bracos', p.body);
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(cx + sx * r * 0.75, cy + r * 0.45, r * 0.18, r * 0.35, sx * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = parte('costas', p.accent);
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.5 + i * r * 0.5, cy - r * 0.86);
    ctx.lineTo(cx - r * 0.35 + i * r * 0.5, cy - r * 1.12);
    ctx.lineTo(cx - r * 0.2 + i * r * 0.5, cy - r * 0.86);
    ctx.fill();
  }
  // Corpo, com o padrão recortado dentro.
  const corpo = new Path2D();
  corpo.ellipse(cx, cy, r, r * 0.9, 0, 0, Math.PI * 2);
  ctx.fillStyle = hex(p.body);
  ctx.fill(corpo);
  if (det.padrao) {
    ctx.save();
    ctx.clip(corpo);
    ctx.globalAlpha = det.padrao.intensidade;
    ctx.fillStyle = hex(det.padrao.cor);
    ctx.strokeStyle = hex(det.padrao.cor);
    const id = det.padrao.id;
    if (id === 'listras') for (let i = -3; i <= 3; i++) ctx.fillRect(cx + i * r * 0.32 - r * 0.07, cy - r, r * 0.14, r * 2);
    else if (id === 'pintas')
      for (let i = 0; i < 14; i++) dot(ctx, cx + Math.cos(i * 2.4) * r * (0.2 + (i % 4) * 0.2), cy + Math.sin(i * 2.4) * r * (0.15 + (i % 3) * 0.22), r * 0.09);
    else if (id === 'manchas') for (let i = 0; i < 5; i++) blob(ctx, cx + Math.cos(i * 1.7) * r * 0.55, cy + Math.sin(i * 1.7) * r * 0.45, r * 0.28);
    else if (id === 'escamas')
      for (let y = -4; y <= 4; y++) for (let x = -5; x <= 5; x++) arcTop(ctx, cx + x * r * 0.2 + (y % 2) * r * 0.1, cy + y * r * 0.2, r * 0.1);
    else if (id === 'aneis') for (let i = -2; i <= 2; i++) ring(ctx, cx + i * r * 0.42, cy, r * 0.08, r * 0.9);
    else if (id === 'degrade') {
      const gr = ctx.createLinearGradient(cx, cy - r, cx, cy + r);
      gr.addColorStop(0, hex(det.padrao.cor));
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gr;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
    ctx.restore();
  }
  // Barriga.
  ctx.fillStyle = hex(p.belly);
  ctx.beginPath();
  ctx.ellipse(cx, cy + r * 0.25, r * 0.55, r * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cabeça, orelhas e chifres.
  const hx = cx - r * 0.15;
  const hy = cy - r * 1.05;
  ctx.fillStyle = parte('orelhas', p.body);
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(hx + sx * r * 0.5, hy - r * 0.1, r * 0.14, r * 0.26, sx * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = parte('chifres', p.accent);
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(hx + sx * r * 0.2, hy - r * 0.3);
    ctx.lineTo(hx + sx * r * 0.32, hy - r * 0.72);
    ctx.lineTo(hx + sx * r * 0.38, hy - r * 0.26);
    ctx.fill();
  }
  ctx.fillStyle = parte('cabeca', p.body);
  ctx.beginPath();
  ctx.arc(hx, hy, r * 0.48, 0, Math.PI * 2);
  ctx.fill();
  // Rosto: olhos e boca só para a prévia (o rosto de verdade vem do genoma, no modelo 3D).
  ctx.fillStyle = '#10131c';
  for (const sx of [-1, 1]) dot(ctx, hx + sx * r * 0.17, hy - r * 0.02, r * 0.07);
  ctx.strokeStyle = '#10131c';
  ctx.lineWidth = r * 0.04;
  ctx.beginPath();
  ctx.arc(hx, hy + r * 0.12, r * 0.12, 0.2, Math.PI - 0.2);
  ctx.stroke();
  // Acessórios (o ícone no encaixe).
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `${Math.round(r * 0.42)}px system-ui, sans-serif`;
  const onde: Record<string, [number, number]> = {
    cabeca: [hx, hy - r * 0.62],
    rosto: [hx, hy - r * 0.02],
    pescoco: [hx + r * 0.05, hy + r * 0.52],
    costas: [cx + r * 0.55, cy - r * 0.45],
    cauda: [cx + r * 1.55, cy - r * 0.35],
  };
  for (const a of det.acessorios) {
    const [x, y] = onde[a.encaixe];
    ctx.fillText(ACESSORIOS[a.id].icone, x, y);
  }
}

function dot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}
function blob(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.7, x * 0.01, 0, Math.PI * 2);
  ctx.fill();
}
function arcTop(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.lineWidth = r * 0.35;
  ctx.beginPath();
  ctx.arc(x, y, r, Math.PI, 0);
  ctx.stroke();
}
function ring(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  ctx.fillRect(x - w / 2, y - h, w, h * 2);
}

export class AparenciaScreen extends Screen {
  private readonly tabsEl: HTMLElement;
  private readonly bodyEl: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly msgEl: HTMLElement;
  private tab: AparenciaTab = 'cores';
  private zona: ZonaCor = 'corpo';
  private rascunho: Aparencia = aparenciaPadrao();

  constructor(private readonly actions: AparenciaActions) {
    const tabsEl = el('div', { class: 'forge-tabs', role: 'tablist' });
    const bodyEl = el('div', { class: 'v4-body' });
    const canvas = el('canvas', { class: 'ap-preview', width: '420', height: '300', 'aria-label': L('interface.aparenciaScreen.fixo.previa_aparencia') });
    const msgEl = el('p', { class: 'v4-msg', role: 'status' });
    super(
      L('interface.aparenciaScreen.fixo.v4_screen_aparencia_screen'),
      el(
        'div',
        { class: 'panel panel-wide', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'ap-title' },
        el('div', { class: 'panel-head' }, el('h2', { id: 'ap-title' }, L('interface.aparenciaScreen.fixo.aparencia'))),
        el('div', { class: 'v4-cols' }, el('div', { class: 'ap-side' }, canvas, msgEl), el('div', {}, tabsEl, bodyEl)),
        el(
          'div',
          { class: 'panel-actions' },
          el(
            'button',
            { class: 'btn btn-ghost', type: 'button', 'data-action': 'restaurar-aparencia', onclick: () => this.restaurar() },
            L('interface.aparenciaScreen.fixo.restaurar_original'),
          ),
          el(
            'button',
            { class: 'btn', type: 'button', 'data-action': 'fechar-aparencia', onclick: () => actions.fechar() },
            L('interface.aparenciaScreen.fixo.fechar'),
          ),
          el(
            'button',
            { class: 'btn btn-primary', type: 'button', 'data-action': 'salvar-aparencia', onclick: () => this.salvar() },
            L('interface.aparenciaScreen.fixo.salvar'),
          ),
        ),
      ),
    );
    this.tabsEl = tabsEl;
    this.bodyEl = bodyEl;
    this.canvas = canvas;
    this.msgEl = msgEl;
  }

  override show(): void {
    const { aparencia } = this.actions.get();
    this.rascunho = aparencia ? structuredClone(aparencia) : aparenciaPadrao();
    this.msg('');
    this.render();
    super.show();
  }

  /** O rascunho atual (para testes e para o jogo mostrar a prévia 3D, se quiser). */
  get atual(): Aparencia {
    return this.rascunho;
  }

  setTab(t: AparenciaTab): void {
    this.tab = t;
    this.render();
  }

  private msg(t: string, ok = false): void {
    this.msgEl.textContent = t;
    this.msgEl.classList.toggle('ok', ok);
  }

  private salvar(): void {
    const ap = aparenciaIgual(this.rascunho, aparenciaPadrao()) ? null : this.rascunho;
    this.actions.salvar(ap);
    this.msg(tr('interface.aparenciaScreen.salvar.aparencia_salva'), true);
  }

  private restaurar(): void {
    this.rascunho = aparenciaPadrao();
    this.msg(tr('interface.aparenciaScreen.restaurar.volta_cores_nascenca_salve'));
    this.render();
  }

  render(): void {
    const { perfil, genoma } = this.actions.get();
    const ctx = this.canvas.getContext('2d');
    if (ctx) desenharPrevia(ctx, this.canvas.width, this.canvas.height, genoma, this.rascunho);
    this.tabsEl.replaceChildren(
      ...(Object.keys(TAB_LABEL) as AparenciaTab[]).map((t) =>
        el(
          'button',
          {
            class: `tab ${t === this.tab ? 'active' : ''}`,
            type: 'button',
            role: 'tab',
            'aria-selected': String(t === this.tab),
            'data-tab': t,
            onclick: () => this.setTab(t),
          },
          TAB_LABEL[t],
        ),
      ),
    );
    if (this.tab === 'cores') this.bodyEl.replaceChildren(this.cores(genoma));
    else if (this.tab === 'padrao') this.bodyEl.replaceChildren(this.padrao(perfil));
    else this.bodyEl.replaceChildren(this.acessorios(perfil));
  }

  private cores(genoma: Genome): HTMLElement {
    const atual = this.rascunho.cores[this.zona];
    return el(
      'div',
      {},
      el(
        'div',
        { class: 'v4-row', role: 'radiogroup', 'aria-label': tr('interface.aparenciaScreen.cores.zona_corpo') },
        ...ZONAS_COR.map((z) =>
          el(
            'button',
            { class: `chip ${z === this.zona ? 'active' : ''}`, type: 'button', 'data-zona': z, onclick: () => ((this.zona = z), this.render()) },
            this.rascunho.cores[z] !== undefined ? el('span', { class: 'pal-swatch', style: `background:${hex(this.rascunho.cores[z]!)}` }) : null,
            ZONA_LABEL[z],
          ),
        ),
      ),
      el('h3', { class: 'mini-title' }, tr('interface.aparenciaScreen.cores.cor', { toLowerCase: ZONA_LABEL[this.zona].toLowerCase() })),
      el(
        'div',
        { class: 'ap-swatches' },
        ...AMOSTRAS.map((c) =>
          el('button', {
            class: `ap-swatch ${atual === c ? 'active' : ''}`,
            type: 'button',
            style: `background:${hex(c)}`,
            'data-cor': hex(c),
            'aria-label': tr('interface.aparenciaScreen.cores.cor2', { hex: hex(c) }),
            onclick: () => {
              this.rascunho = pintar(this.rascunho, this.zona, c);
              this.render();
            },
          }),
        ),
      ),
      el(
        'div',
        { class: 'panel-actions' },
        el(
          'button',
          {
            class: 'btn btn-ghost',
            type: 'button',
            'data-action': 'cor-original',
            onclick: () => {
              this.rascunho = pintar(this.rascunho, this.zona, null);
              this.render();
            },
          },
          tr('interface.aparenciaScreen.cores.cor_original_desta_zona'),
        ),
      ),
      el('p', { class: 'muted' }, tr('interface.aparenciaScreen.cores.forma_rosto_continuam_nascenca', { base: genoma.base })),
    );
  }

  private padrao(perfil: Profile): HTMLElement {
    const ap = this.rascunho;
    return el(
      'div',
      {},
      el(
        'div',
        { class: 'v4-row' },
        ...PADRAO_IDS.map((id) => {
          const livre = padraoLiberado(perfil, id);
          const fonte = PADROES[id].fonte ? ACHIEVEMENT_MAP.get(PADROES[id].fonte!) : undefined;
          return el(
            'button',
            {
              class: `chip ${ap.padrao === id ? 'active' : ''} ${livre ? '' : 'locked'}`,
              type: 'button',
              'data-padrao': id,
              disabled: livre ? undefined : 'true',
              title: livre ? PADROES[id].descricao : tr('interface.aparenciaScreen.padrao.ganhe', { valor: fonte && !fonte.secret ? fonte.name : '???' }),
              onclick: () => {
                const r = escolherPadrao(this.rascunho, perfil, id);
                this.rascunho = r.ap;
                if (!r.ok) this.msg(r.motivo ?? '');
                this.render();
              },
            },
            livre ? PADROES[id].nome : `🔒 ${PADROES[id].nome}`,
          );
        }),
      ),
      el('h3', { class: 'mini-title' }, tr('interface.aparenciaScreen.padrao.cor_padrao')),
      el(
        'div',
        { class: 'ap-swatches' },
        ...AMOSTRAS.map((c) =>
          el('button', {
            class: `ap-swatch ${ap.corPadrao === c ? 'active' : ''}`,
            type: 'button',
            style: `background:${hex(c)}`,
            'data-cor-padrao': hex(c),
            'aria-label': tr('interface.aparenciaScreen.padrao.cor_padrao2', { hex: hex(c) }),
            onclick: () => {
              this.rascunho = { ...this.rascunho, corPadrao: c };
              this.render();
            },
          }),
        ),
      ),
      el('h3', { class: 'mini-title' }, tr('interface.aparenciaScreen.padrao.intensidade', { n: Math.round(ap.intensidade * 100) })),
      el('input', {
        class: 'ap-range',
        type: 'range',
        min: String(INTENSIDADE_MIN),
        max: String(INTENSIDADE_MAX),
        step: '0.1',
        value: String(ap.intensidade),
        'data-action': 'intensidade',
        'aria-label': tr('interface.aparenciaScreen.padrao.intensidade_padrao'),
        onchange: (e: Event) => {
          this.rascunho = { ...this.rascunho, intensidade: Math.round(Number((e.target as HTMLInputElement).value) * 10) / 10 };
          this.render();
        },
      }),
    );
  }

  private acessorios(perfil: Profile): HTMLElement {
    const ap = this.rascunho;
    return el(
      'div',
      {},
      ...ENCAIXES.map((enc) =>
        el(
          'section',
          { class: 'ap-slot', 'data-encaixe': enc },
          el('h4', {}, ENCAIXE_LABEL[enc]),
          el(
            'div',
            { class: 'v4-row' },
            el(
              'button',
              {
                class: `chip ${!ap.acessorios[enc] ? 'active' : ''}`,
                type: 'button',
                'data-acessorio': `${enc}:nenhum`,
                onclick: () => this.vestir(perfil, null, enc),
              },
              tr('interface.aparenciaScreen.acessorios.nada'),
            ),
            ...ACESSORIO_IDS.filter((id) => ACESSORIOS[id].encaixe === enc).map((id) => {
              const livre = acessorioLiberado(perfil, id);
              const fonte = ACHIEVEMENT_MAP.get(ACESSORIOS[id].fonte);
              return el(
                'button',
                {
                  class: `chip reward ${ap.acessorios[enc] === id ? 'active' : ''} ${livre ? '' : 'locked'}`,
                  type: 'button',
                  'data-acessorio': id,
                  disabled: livre ? undefined : 'true',
                  title: livre
                    ? ACESSORIOS[id].nome
                    : tr('interface.aparenciaScreen.acessorios.ganhe_conquista', { valor: fonte && !fonte.secret ? fonte.name : '???' }),
                  onclick: () => this.vestir(perfil, id, enc),
                },
                el('span', { 'aria-hidden': 'true' }, ACESSORIOS[id].icone),
                livre ? ACESSORIOS[id].nome : `🔒 ${ACESSORIOS[id].nome}`,
              );
            }),
          ),
        ),
      ),
      el('p', { class: 'muted' }, tr('interface.aparenciaScreen.acessorios.acessorios_saem_conquistas_valem')),
    );
  }

  private vestir(perfil: Profile, id: (typeof ACESSORIO_IDS)[number] | null, enc: (typeof ENCAIXES)[number]): void {
    const r = vestir(this.rascunho, perfil, id, enc);
    this.rascunho = r.ap;
    if (!r.ok) this.msg(r.motivo ?? '');
    this.render();
  }
}

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(TAB_LABEL);
