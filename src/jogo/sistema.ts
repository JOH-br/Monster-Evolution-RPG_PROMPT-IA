/**
 * Sistemas do jogo (fase 35): o jeito padrão de ligar algo novo ao jogo sem crescer o game.ts.
 *
 * Um sistema é um objeto com ganchos opcionais. O jogo chama cada gancho na hora certa,
 * na ordem da lista em `sistemas/index.ts`. O contexto (`C`) é o próprio jogo: tudo o que a
 * classe Game tem (cena, mundo, heróis, HUD, áudio, toast, saveNow...) está à mão.
 *
 * Um erro dentro de um sistema não derruba o jogo: ele vai para o console uma vez e o sistema é desligado.
 */
export interface Quadro {
  /** Segundos do quadro já com a escala de tempo da caixa de areia (use para a simulação). */
  simDt: number;
  /** O jogador está no mundo, sem menu aberto. */
  jogando: boolean;
  /** Pausa ou menu aberto (a cena congela). */
  congelado: boolean;
}

export interface SistemaDoJogo<C> {
  /** Nome único, curto, em minúsculas (aparece no console se o sistema falhar). */
  readonly id: string;
  /** Uma vez, no fim do construtor do jogo: cena, HUD e menus já existem. */
  init?(jogo: C): void;
  /** A cada quadro (título, pausa e jogo). dt: segundos reais do quadro. */
  update?(jogo: C, dt: number, quadro: Quadro): void;
  /** O jogador entrou no mundo (novo jogo ou continuar um save). */
  aoEntrarNoMundo?(jogo: C): void;
  /** O jogador vai voltar ao título. Roda ANTES do último salvamento: dá para guardar algo na sessão. */
  aoSairDoMundo?(jogo: C): void;
  /** As configurações mudaram (também na abertura do jogo). */
  aoMudarConfiguracoes?(jogo: C): void;
  /** O jogo está sendo desmontado: solte o que o sistema criou (malhas, ouvintes, timers). */
  dispose?(jogo: C): void;
}

type Gancho = 'init' | 'aoEntrarNoMundo' | 'aoSairDoMundo' | 'aoMudarConfiguracoes' | 'dispose';

/** A lista de sistemas ligados, com a proteção contra erro. */
export class ListaDeSistemas<C> {
  private readonly ativos: SistemaDoJogo<C>[];
  readonly desligados: string[] = [];

  constructor(sistemas: readonly SistemaDoJogo<C>[]) {
    const ids = new Set<string>();
    for (const s of sistemas) {
      if (ids.has(s.id)) throw new Error(`Sistema repetido: ${s.id}`);
      ids.add(s.id);
    }
    this.ativos = [...sistemas];
  }

  get ids(): string[] {
    return this.ativos.map((s) => s.id);
  }

  /** Chama um gancho em todos os sistemas (dispose vai na ordem inversa). */
  emitir(gancho: Gancho, jogo: C): void {
    const lista = gancho === 'dispose' ? [...this.ativos].reverse() : [...this.ativos];
    for (const s of lista) this.proteger(s, () => s[gancho]?.(jogo));
  }

  update(jogo: C, dt: number, quadro: Quadro): void {
    for (const s of [...this.ativos]) if (s.update) this.proteger(s, () => s.update!(jogo, dt, quadro));
  }

  private proteger(s: SistemaDoJogo<C>, fn: () => void): void {
    try {
      fn();
    } catch (err) {
      const i = this.ativos.indexOf(s);
      if (i >= 0) this.ativos.splice(i, 1);
      this.desligados.push(s.id);
      console.error(`Sistema "${s.id}" falhou e foi desligado.`, err);
    }
  }
}
