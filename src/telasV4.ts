import './styles/main.css';
import './styles/v2.css';
import { memoryStore } from './core/storage';
import { BOSS_IDS } from './data/bosses';
import type { ItemId } from './data/items';
import { MORADOR_IDS } from './data/moradores';
import type { NpcId } from './data/npcs';
import { darPresente, ganharAfinidade } from './systems/afinidade';
import { ajudarSelvagem, convidarCompanheiro, dispensarCompanheiro, renomearCompanheiro } from './systems/companheiro';
import { cozinhar, estacaoPerto } from './systems/culinaria';
import {
  fecharCorrida,
  iniciarCorrida,
  recordeSemFim,
  registrarTentativa,
  resgatarMarco,
  semanaDe,
  vitoriaNaCorrida,
  type DesafioSemanal,
} from './systems/fimDeJogo';
import { addItem } from './systems/inventory';
import { desbloquearLore, loreCheck } from './systems/lore';
import { genomeOf, hatch } from './systems/monster';
import { carregarPlacar, mesclarRecordesDoSave, registrarNoPlacar, salvarPlacar } from './systems/placar';
import { emptyProfile } from './systems/profile';
import { aprenderReceita } from './systems/extrasState';
import { createSession } from './systems/session';
import { AparenciaScreen } from './ui/aparenciaScreen';
import { CompanheiroScreen } from './ui/companheiroScreen';
import { el, type Screen } from './ui/dom';
import { FimDeJogoScreen } from './ui/fimDeJogoScreen';
import { LoreScreen } from './ui/loreScreen';
import { MoradoresScreen } from './ui/moradoresScreen';
import { PlacarScreen } from './ui/placarScreen';
import { ReceitasScreen } from './ui/receitasScreen';

/**
 * Página de teste das telas das fases 36 a 38 (só no servidor de desenvolvimento, para o smoke e para olhar
 * as telas sem jogar até lá). Monta uma sessão de exemplo e liga cada tela às regras de verdade.
 */

const s = createSession(hatch('rubro', 77, 'bipede'));
s.monster.level = 28;
const perfil = emptyProfile();
for (const id of ['naturalista', 'cartografo', 'mutante', 'ato4', 'fendas10']) perfil.unlocked[id] = { at: Date.now(), monster: 'Teste' };

// Cozinha: algumas receitas a mais e ingredientes para uma delas.
aprenderReceita(s.extras, 'peixeBrasa');
aprenderReceita(s.extras, 'pocaoCoruja');
for (const [i, n] of [
  ['frutaDoce', 5],
  ['peixe', 2],
  ['mel', 2],
  ['erva', 3],
  ['cogumeloLume', 1],
] as Array<[ItemId, number]>)
  addItem(s.inventory, i, n);

// Lore, bestiário e chefes.
s.kills.rasteiro = 12;
s.kills.geadinho = 3;
s.world.seen.push('rasteiro', 'geadinho', 'escaldante');
s.world.bossWins[BOSS_IDS[0]] = 1;
loreCheck(s);
desbloquearLore(s, 'masmorra:porta');

// Afinidade: um pouco com cada morador, bastante com os três primeiros.
MORADOR_IDS.forEach((id, i) => ganharAfinidade(s, id, i < 3 ? 65 - i * 20 : 6));

// Companheiro: um selvagem ajudado de verdade (com o item que ele pede) e chamado para o grupo.
addItem(s.inventory, 'erva', 2);
const ajuda = ajudarSelvagem(s, { id: 11, species: 'rasteiro', level: 12 }, 'ferido');
ajudarSelvagem(s, { id: 23, species: 'rasteiro', level: 9 }, 'ferido');
if (ajuda.ajudado) convidarCompanheiro(s, ajuda.ajudado.uid, 0, 0);

// Placar local numa memória (o jogo usa browserStore).
const store = memoryStore();
const placar = carregarPlacar(store);
const agora = Date.UTC(2026, 11, 30, 12);
const semana = semanaDe(agora);
const r1 = registrarTentativa(s, semana, 4210, 'Rubi', agora - 3600_000);
if (r1.recorde) registrarNoPlacar(placar, r1.recorde);
for (const [nome, pts] of [
  ['Bolota', 3890],
  ['Faísca', 5120],
] as Array<[string, number]>)
  registrarNoPlacar(placar, { modo: `semana:${semana}`, nome, pontos: pts, em: agora - 7200_000 });
const c = iniciarCorrida();
for (const t of [62, 75, 91, 80, 104]) vitoriaNaCorrida(c, t);
fecharCorrida(s, c, 'Rubi', agora);
recordeSemFim(s, 13, 'Rubi', agora);
mesclarRecordesDoSave(placar, s);
salvarPlacar(store, placar);

let estacaoAtual: 'fogueira' | 'caldeirao' | null = estacaoPerto(s, 0, -9);
let npcPerto: NpcId | null = 'guia';
const log: string[] = [];
const telas: Record<string, Screen> = {};
const fechar = () => Object.values(telas).forEach((t) => t.hide());

telas.aparencia = new AparenciaScreen({
  get: () => ({ aparencia: s.extras.aparencia, perfil, genoma: genomeOf(s.monster), nome: s.monster.name }),
  salvar: (ap) => {
    s.extras.aparencia = ap;
    log.push('aparencia:salva');
  },
  fechar,
});
telas.receitas = new ReceitasScreen({ get: () => ({ s, estacao: estacaoAtual }), cozinhar: (id) => cozinhar(s, id, estacaoAtual), fechar });
telas.lore = new LoreScreen({ get: () => ({ s }), fechar });
telas.moradores = new MoradoresScreen({ get: () => ({ s, perto: npcPerto }), presentear: (npc, item) => darPresente(s, npc, item), fechar });
telas.companheiro = new CompanheiroScreen({
  get: () => ({ s }),
  convidar: (uid, trocar) => convidarCompanheiro(s, uid, 0, 0, trocar),
  dispensar: () => void dispensarCompanheiro(s),
  renomear: (nome) => (s.extras.companheiro ? renomearCompanheiro(s.extras.companheiro, nome) : false),
  fechar,
});
telas.fim = new FimDeJogoScreen({
  get: () => ({ s, agora, placar }),
  iniciarDesafio: (d: DesafioSemanal, vale: boolean) => log.push(`desafio:${d.semana}:${vale ? 'vale' : 'treino'}`),
  iniciarCorrida: () => log.push('corrida'),
  iniciarSemFim: () => log.push('semFim'),
  resgatar: (id) => resgatarMarco(s, id),
  fechar,
});
telas.placar = new PlacarScreen({ get: () => ({ placar, semanaAtual: semana }), fechar });

const barra = el(
  'nav',
  { class: 'v4-row', style: 'position:fixed;bottom:8px;left:8px;z-index:50' },
  ...Object.keys(telas).map((k) =>
    el(
      'button',
      {
        class: 'chip',
        type: 'button',
        'data-abrir': k,
        onclick: () => {
          fechar();
          telas[k].show();
        },
      },
      k,
    ),
  ),
);
document.body.append(barra, ...Object.values(telas).map((t) => t.root));

/** Para o smoke: abrir telas, mudar o contexto e ler o estado. */
(window as unknown as { __telas: unknown }).__telas = {
  abrir: (k: string) => {
    fechar();
    telas[k].show();
  },
  visivel: () => Object.keys(telas).filter((k) => telas[k].visible),
  estacao: (e: 'fogueira' | 'caldeirao' | null) => (estacaoAtual = e),
  perto: (n: NpcId | null) => (npcPerto = n),
  estado: () => ({
    aparencia: s.extras.aparencia,
    receitas: s.extras.receitas.length,
    cozinhados: s.extras.cozinhados,
    lore: s.extras.lore.length,
    companheiro: s.extras.companheiro ? { nome: s.extras.companheiro.nome, especie: s.extras.companheiro.especie } : null,
    ajudados: s.extras.ajudados.length,
    afinidade: Object.fromEntries(Object.entries(s.extras.afinidade).map(([k, v]) => [k, v?.pontos ?? 0])),
    bestiario: s.extras.fim.bestiario,
    wallet: s.wallet,
    log: [...log],
  }),
};
