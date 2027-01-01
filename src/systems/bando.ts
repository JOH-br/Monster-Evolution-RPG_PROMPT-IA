/**
 * Bandos de selvagens com papéis (fase 32, §14) e uma IA de grupo simples:
 * - tokens de ataque: só `tokens` selvagens mordem ao mesmo tempo; os outros esperam num lugar em volta do
 *   jogador (não se empilham), e o token passa para o próximo quando alguém cai ou se afasta;
 * - atirador mantém distância, foge se o jogador chega perto e atira com aviso (o tiro pode ser aparado);
 * - curandeiro fica atrás, canaliza a cura no aliado mais ferido, e um golpe interrompe;
 * - escudeiro se põe entre o jogador e o aliado mais frágil e segura de frente até a postura quebrar;
 * - líder fortalece quem está perto, ordena cercos, e quando cai o bando pode fugir.
 * A IA não move ninguém sozinha: ela devolve, por selvagem, um destino e se pode morder (`ctxDoMembro`), e a cena
 * passa isso ao `stepWild` de sempre (que cuida do chão, da água e dos estados). Pure: sem three.
 */
import { wrapAngle } from '../core/math';
import type { Rng } from '../core/rng';
import { posturaEscudeiro } from '../data/combate2';
import { IA_PAPEL, PAPEIS, vidaEmGrupo, type PapelId } from '../data/papeis';
import { novaPostura, quebrada, somarPostura, type Postura } from './combate2';
import type { EventoCombate2 } from './eventosCombate';
import type { WildContext, WildState } from './wild';

export interface Membro {
  id: number;
  papel: PapelId;
  /** Mordida e velocidade sem o bônus do líder (o bônus é refeito a cada passo). */
  baseAtaque: number;
  baseVelocidade: number;
  /** ms até a próxima ação do papel (tiro, cura). */
  recarga: number;
  /** Cura em andamento. */
  canal: { alvo: number; falta: number } | null;
  fugindo: boolean;
  /** Postura do escudeiro (null nos outros papéis). */
  postura: Postura | null;
  /** O que a cena deve passar ao stepWild deste selvagem neste passo. */
  destino: { x: number; z: number } | null;
  podeMorder: boolean;
}

export interface Disparo {
  de: number;
  /** Onde cai (o jogador no momento do tiro). */
  x: number;
  z: number;
  falta: number;
  dano: number;
}

export interface Bando {
  id: number;
  membros: Membro[];
  tokens: number;
  /** Quem tem token agora. */
  comToken: number[];
  liderVivo: boolean;
  ordemCd: number;
  cercoAte: number;
  tempo: number;
  disparos: Disparo[];
}

/** Papéis do bando pelo nível (ver docs/planos/fase-32.md §3.5). */
export function composicaoPorNivel(nivel: number, rng: Rng): PapelId[] {
  if (nivel <= 2) return ['comum', 'comum'];
  if (nivel <= 5) return ['comum', rng() < 0.5 ? 'atirador' : 'curandeiro'];
  if (nivel <= 9) return ['escudeiro', 'comum', rng() < 0.5 ? 'atirador' : 'curandeiro'];
  return ['lider', 'escudeiro', 'atirador', 'curandeiro'];
}

/**
 * Forma o bando com selvagens já criados (createWild): aplica vida e mordida do papel e a vida em grupo.
 * `tokens` vem das janelas do combate (2 no normal, 1 no assistido).
 */
export function criarBando(id: number, ws: readonly WildState[], papeis: readonly PapelId[], tokens: number): Bando {
  const f = vidaEmGrupo(ws.length);
  const membros = ws.map((w, i): Membro => {
    const papel = papeis[i] ?? 'comum';
    const p = PAPEIS[papel];
    w.maxHp = Math.max(1, Math.round(w.maxHp * p.vida * f));
    w.hp = w.maxHp;
    w.attack *= p.mordida;
    return {
      id: w.id,
      papel,
      baseAtaque: w.attack,
      baseVelocidade: w.speedMult,
      recarga: papel === 'atirador' ? IA_PAPEL.atirador.recarga * 0.5 : 0,
      canal: null,
      fugindo: false,
      postura: papel === 'escudeiro' ? novaPostura(posturaEscudeiro(w.level)) : null,
      destino: null,
      podeMorder: true,
    };
  });
  return {
    id,
    membros,
    tokens: Math.max(1, tokens),
    comToken: [],
    liderVivo: papeis.includes('lider'),
    ordemCd: IA_PAPEL.lider.ordemCada,
    cercoAte: 0,
    tempo: 0,
    disparos: [],
  };
}

const vivo = (w: WildState | undefined): w is WildState => !!w && w.mode !== 'morto';
const dist = (ax: number, az: number, bx: number, bz: number) => Math.hypot(ax - bx, az - bz);
const mordedor = (p: PapelId) => p === 'comum' || p === 'escudeiro' || p === 'lider';

export interface CtxBando {
  px: number;
  pz: number;
  dtMs: number;
  rng: Rng;
  /** Ids dos selvagens que levaram golpe neste passo (interrompe a cura). */
  golpeados?: ReadonlySet<number>;
}

/** Um tiro do atirador que chegou agora (a cena resolve com resolverImpacto: é aparável). */
export interface ImpactoDisparo {
  de: number;
  x: number;
  z: number;
  dano: number;
}

/**
 * Um passo da IA do bando. Atualiza destino e podeMorder de cada membro, o bônus do líder, a cura, os tiros e
 * a fuga. Devolve os eventos (para som e efeitos) e os tiros que caíram agora.
 */
export function passoBando(b: Bando, por: ReadonlyMap<number, WildState>, ctx: CtxBando): { eventos: EventoCombate2[]; impactos: ImpactoDisparo[] } {
  const out: EventoCombate2[] = [];
  const impactos: ImpactoDisparo[] = [];
  const dt = ctx.dtMs;
  b.tempo += dt;
  const ref = (id: number) => ({ lado: 'selvagem' as const, id });
  const vivos = b.membros.filter((m) => vivo(por.get(m.id)));

  // Tiros em voo (antes dos tiros novos: um tiro novo não anda no quadro em que saiu).
  for (let i = b.disparos.length - 1; i >= 0; i--) {
    const t = b.disparos[i];
    t.falta -= dt;
    if (t.falta > 0) continue;
    b.disparos.splice(i, 1);
    impactos.push({ de: t.de, x: t.x, z: t.z, dano: t.dano });
  }

  // Líder caiu: o bônus some e cada um pode perder a moral.
  const lider = b.membros.find((m) => m.papel === 'lider');
  if (b.liderVivo && lider && !vivo(por.get(lider.id))) {
    b.liderVivo = false;
    out.push({ tipo: 'papel', ator: ref(lider.id), papel: 'lider', acao: 'moralQuebrada' });
    for (const m of vivos) {
      if (ctx.rng() < IA_PAPEL.lider.fuga) {
        m.fugindo = true;
        out.push({ tipo: 'papel', ator: ref(m.id), papel: m.papel, acao: 'fuga' });
      }
    }
  }
  // Curandeiro sozinho foge.
  const outrosVivos = (m: Membro) => vivos.filter((o) => o !== m);
  for (const m of vivos) {
    if (m.papel === 'curandeiro' && !m.fugindo && outrosVivos(m).every((o) => o.papel === 'curandeiro')) {
      m.fugindo = true;
      m.canal = null;
      out.push({ tipo: 'papel', ator: ref(m.id), papel: m.papel, acao: 'fuga' });
    }
  }

  // Bônus do líder.
  const lw = lider && b.liderVivo ? por.get(lider.id) : undefined;
  for (const m of vivos) {
    const w = por.get(m.id)!;
    const perto = !!lw && m !== lider && dist(w.x, w.z, lw.x, lw.z) <= IA_PAPEL.lider.raio;
    w.attack = m.baseAtaque * (perto ? 1 + IA_PAPEL.lider.mordida : 1);
    w.speedMult = m.baseVelocidade * (perto ? 1 + IA_PAPEL.lider.velocidade : 1);
  }
  if (lw) {
    b.ordemCd -= dt;
    if (b.ordemCd <= 0) {
      b.ordemCd = IA_PAPEL.lider.ordemCada;
      b.cercoAte = b.tempo + 2000;
      out.push({ tipo: 'papel', ator: ref(lider!.id), papel: 'lider', acao: 'ordem' });
    }
  }

  // Tokens: quem está mordendo segura o seu; os lugares vagos vão para os mais perto do jogador.
  const podeTer = vivos.filter((m) => mordedor(m.papel) && !m.fugindo);
  b.comToken = b.comToken.filter((id) =>
    podeTer.some((m) => m.id === id && (por.get(id)!.mode === 'preparar' || dist(por.get(id)!.x, por.get(id)!.z, ctx.px, ctx.pz) < 12)),
  );
  const fila = podeTer
    .filter((m) => !b.comToken.includes(m.id))
    .sort((a, c) => dist(por.get(a.id)!.x, por.get(a.id)!.z, ctx.px, ctx.pz) - dist(por.get(c.id)!.x, por.get(c.id)!.z, ctx.px, ctx.pz));
  while (b.comToken.length < b.tokens && fila.length) b.comToken.push(fila.shift()!.id);

  // Lugares de espera em volta do jogador: um ângulo para cada um, sem empilhar. No cerco, pelos lados.
  const esperando = podeTer.filter((m) => !b.comToken.includes(m.id));
  const baseAng = lw ? Math.atan2(lw.x - ctx.px, lw.z - ctx.pz) : 0;
  const cerco = b.tempo < b.cercoAte;
  esperando.forEach((m, i) => {
    const passo = cerco ? Math.PI / 2 : (Math.PI * 2) / Math.max(3, esperando.length + b.comToken.length);
    const a = baseAng + (cerco ? (i % 2 === 0 ? 1 : -1) * passo : passo * (i + 1));
    const r = IA_PAPEL.cerco + 1.8;
    m.destino = { x: ctx.px + Math.sin(a) * r, z: ctx.pz + Math.cos(a) * r };
    m.podeMorder = false;
  });
  for (const id of b.comToken) {
    const m = b.membros.find((x) => x.id === id)!;
    m.destino = null;
    m.podeMorder = true;
  }

  for (const m of vivos) {
    const w = por.get(m.id)!;
    const d = dist(w.x, w.z, ctx.px, ctx.pz);
    if (m.fugindo) {
      const a = Math.atan2(w.x - ctx.px, w.z - ctx.pz);
      m.destino = { x: ctx.px + Math.sin(a) * 30, z: ctx.pz + Math.cos(a) * 30 };
      m.podeMorder = false;
      continue;
    }
    if (m.papel === 'escudeiro') {
      const frageis = outrosVivos(m).sort((a, c) => fragilidade(a, por) - fragilidade(c, por));
      const alvo = frageis[0] && frageis[0].papel !== 'comum' ? por.get(frageis[0].id)! : null;
      if (alvo && !b.comToken.includes(m.id)) {
        const dd = dist(ctx.px, ctx.pz, alvo.x, alvo.z) || 1;
        const k = IA_PAPEL.escudeiro.distanciaDoProtegido / dd;
        m.destino = { x: alvo.x + (ctx.px - alvo.x) * k, z: alvo.z + (ctx.pz - alvo.z) * k };
        m.podeMorder = false;
        if (b.tempo % 3000 < dt) out.push({ tipo: 'papel', ator: ref(m.id), papel: 'escudeiro', acao: 'proteger' });
      }
    }
    if (m.papel === 'atirador') {
      const ia = IA_PAPEL.atirador;
      const a = Math.atan2(w.x - ctx.px, w.z - ctx.pz);
      if (d < ia.min) m.destino = { x: ctx.px + Math.sin(a) * ((ia.min + ia.max) / 2), z: ctx.pz + Math.cos(a) * ((ia.min + ia.max) / 2) };
      else if (d > ia.max) m.destino = { x: ctx.px + Math.sin(a) * ((ia.min + ia.max) / 2), z: ctx.pz + Math.cos(a) * ((ia.min + ia.max) / 2) };
      else m.destino = { x: w.x, z: w.z };
      m.podeMorder = false;
      m.recarga -= dt;
      if (m.recarga <= 0 && d >= ia.perto && d <= ia.max + 2 && w.freezeT <= 0 && w.stunT <= 0) {
        m.recarga = ia.recarga;
        b.disparos.push({ de: m.id, x: ctx.px, z: ctx.pz, falta: ia.aviso, dano: w.attack * ia.poder });
        out.push({ tipo: 'aviso', origem: ref(m.id), golpe: 'tiro', ms: ia.aviso, defesa: 'aparavel' });
        out.push({ tipo: 'papel', ator: ref(m.id), papel: 'atirador', acao: 'disparo' });
      }
    }
    if (m.papel === 'curandeiro') {
      const ia = IA_PAPEL.curandeiro;
      const aliados = outrosVivos(m).map((o) => por.get(o.id)!);
      // Fica atrás do grupo, longe do jogador.
      const cx = aliados.reduce((s, o) => s + o.x, 0) / Math.max(1, aliados.length);
      const cz = aliados.reduce((s, o) => s + o.z, 0) / Math.max(1, aliados.length);
      const a = Math.atan2(cx - ctx.px, cz - ctx.pz);
      m.destino = { x: ctx.px + Math.sin(a) * ia.distancia, z: ctx.pz + Math.cos(a) * ia.distancia };
      m.podeMorder = false;
      m.recarga -= dt;
      if (m.canal) {
        m.destino = { x: w.x, z: w.z };
        if (ctx.golpeados?.has(m.id)) {
          m.canal = null;
          m.recarga = ia.recarga / 2;
          out.push({ tipo: 'papel', ator: ref(m.id), papel: 'curandeiro', acao: 'curaInterrompida' });
        } else {
          m.canal.falta -= dt;
          if (m.canal.falta <= 0) {
            const alvo = por.get(m.canal.alvo);
            if (vivo(alvo)) alvo.hp = Math.min(alvo.maxHp, alvo.hp + alvo.maxHp * ia.cura);
            m.canal = null;
            m.recarga = ia.recarga;
            out.push({ tipo: 'papel', ator: ref(m.id), papel: 'curandeiro', acao: 'cura' });
          }
        }
      } else if (m.recarga <= 0) {
        const ferido = aliados.filter((o) => o.hp / o.maxHp < ia.limiar).sort((x, y) => x.hp / x.maxHp - y.hp / y.maxHp)[0];
        if (ferido) {
          m.canal = { alvo: ferido.id, falta: ia.canal };
          out.push({ tipo: 'aviso', origem: ref(m.id), golpe: 'cura', ms: ia.canal, defesa: 'area' });
        }
      }
    }
  }

  return { eventos: out, impactos };
}

/** Ordem de proteção: curandeiro e atirador primeiro, depois quem tem menos vida. */
function fragilidade(m: Membro, por: ReadonlyMap<number, WildState>): number {
  const w = por.get(m.id)!;
  const papel = m.papel === 'curandeiro' ? 0 : m.papel === 'atirador' ? 1 : m.papel === 'lider' ? 2 : 3;
  return papel + w.hp / w.maxHp;
}

/**
 * O contexto do stepWild para um membro: o destino entra no lugar do jogador (o selvagem anda até ele) e, sem
 * token, não prepara mordida. A cena usa este ctx em vez do de sempre para quem está num bando.
 */
export function ctxDoMembro(m: Membro, base: WildContext): WildContext {
  return { ...base, destino: m.destino ?? undefined, semMordida: !m.podeMorder };
}

/**
 * Golpe num escudeiro: de frente (dentro do ângulo) e com a guarda inteira, passa só `frente` (30%) e soma
 * postura (dobrada com Quebra-guarda). Quebrada a postura, leva tudo. Devolve o fator e se quebrou agora.
 */
export function golpeNoEscudeiro(
  m: Membro,
  w: WildState,
  de: { x: number; z: number },
  golpe: { postura: number; quebraGuarda?: boolean },
  agora: number,
): { mult: number; quebrou: boolean } {
  const p = m.postura;
  if (!p) return { mult: 1, quebrou: false };
  if (quebrada(p, agora)) return { mult: 1, quebrou: false };
  const quer = Math.atan2(de.x - w.x, de.z - w.z);
  const deFrente = Math.abs(wrapAngle(quer - w.facing)) <= IA_PAPEL.escudeiro.anguloFrente;
  if (!deFrente) return { mult: 1, quebrou: false };
  const quebrou = somarPostura(p, golpe.postura * (golpe.quebraGuarda ? 2 : 1), agora);
  return { mult: quebrou ? 1 : IA_PAPEL.escudeiro.frente, quebrou };
}

/** O tiro aparado volta para o atirador com o mesmo dano. */
export const danoDevolvido = (t: ImpactoDisparo): number => t.dano;

/** Tokens em uso nunca passam do limite (para teste e depuração). */
export const tokensEmUso = (b: Bando): number => b.comToken.length;
