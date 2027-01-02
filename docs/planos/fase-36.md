# Fase 36: o monstro do jeito do jogador

Agente: CONTEÚDO (branch `v4/conteudo`). Três entregas: editor de aparência, companheiro selvagem, culinária e poções.
Tudo o que decide o jogo fica em `src/data` e `src/systems` (sem `three`), com testes Vitest. As telas ficam em `src/ui`.
A ligação com o `game.ts` é da próxima onda (o alicerce está dividindo o arquivo agora); a API está no fim deste plano.

## 1. Referências pesquisadas (só ideias de gênero)

| Fonte | Licença | O que aproveitei |
| --- | --- | --- |
| Game Developer, "A good companion: balancing emotions and practicality when designing companion characters" | artigo (só leitura) | O companheiro tem de ser útil e nunca atrapalhar: não morre de vez, não bloqueia o caminho, se teleporta quando fica para trás. |
| Artigo acadêmico "Adaptive Companions in FPS Games" (McGill) | artigo (só leitura) | Dois modos simples, "seguir" e "atacar o que ameaça o jogador", e um alvo escolhido pela ameaça ao jogador, não pelo mais próximo do companheiro. |
| Sessões do GDC sobre IA de companheiros (resumos públicos) | só leitura | O jogador fica no centro: o companheiro reage ao que o jogador faz (quem o jogador trava, quem morde o jogador). |
| Wikis de jogos de fazenda e de vida no campo (seções de presentes e de culinária) | só leitura | Receitas com poucos ingredientes, efeitos com duração clara no HUD, beber de novo renova e não acumula. |

Nada foi copiado: nomes, receitas, acessórios e textos são do projeto.

## 2. Editor de aparência

**Dados** (`src/data/aparencia.ts`):
- 9 zonas de cor: corpo, barriga, detalhe, núcleo e as 6 partes (cabeça, chifres, orelhas, braços, costas, cauda).
- 24 amostras de cor fixas (o jogador escolhe entre elas, então todo save tem cores válidas e com contraste).
- 7 padrões: liso, listras, pintas, manchas, escamas, anéis e degradê. Os 4 primeiros vêm liberados; escamas, anéis e degradê saem de conquistas.
- Padrão com cor própria e intensidade de 20% a 100%, em passos de 10%.
- 19 acessórios em 5 encaixes (cabeça, rosto, pescoço, costas e cauda). Cada acessório nasce de uma conquista (`fonte`): o que não foi ganho aparece com cadeado e o nome da conquista.

**Regras** (`src/systems/aparencia.ts`):
- `aparenciaPadrao()`: nenhuma cor trocada, padrão liso, sem acessórios.
- `sanitizeAparencia(raw)`: aceita qualquer coisa e devolve uma aparência válida (cor fora da lista cai para a amostra mais próxima; acessório no encaixe errado é descartado).
- `acessorioLiberado(p, id)` e `padraoLiberado(p, id)` leem o perfil (conquistas valem para todos os saves).
- `aplicarAparencia(genoma, ap)`: troca a paleta do genoma (corpo, barriga, detalhe, núcleo e brilho) e devolve, à parte, o que só o desenho usa (`detalhesVisuais`: tinta por parte, padrão e acessórios). O genoma (forma, partes, rosto) não muda: o rosto do monstro continua vindo do genoma.
- A aparência fica em `session.extras.aparencia` (null = nunca escolhida). Save da v3: null.

**Tela** (`src/ui/aparenciaScreen.ts`): abas Cores, Padrão e Acessórios, prévia 2D desenhada em `<canvas>` (silhueta com o padrão e os acessórios), botões Salvar, Restaurar original e Fechar. Navegável por teclado e controle (botões normais, como as outras telas).

## 3. Companheiro

**Como nasce:** alguns selvagens aparecem precisando de ajuda (ferido, faminto ou com sede). É determinístico: `necessidadeDe(idDoSelvagem, dia)` usa o hash do id e do dia, com 12% de chance. Um selvagem assim fica manso (não ataca). O jogador oferece o item certo (erva para ferido, a comida preferida da espécie para faminto, cantil para sede) com `ajudarSelvagem`. Ele vira "grato" e entra na lista `ajudados` (até 6, os mais novos ficam).

**Como entra no grupo:** `convidarCompanheiro(s, ajudado)` cria o companheiro. Só existe um de cada vez: com outro já no grupo, o convite falha, a não ser que o jogador confirme a troca (o antigo volta para casa, e fica na lista de ajudados para ser chamado de novo).

**Regras de luta** (`passoCompanheiro`):
- Segue o jogador a 2,5 m a 4 m, com a velocidade do monstro; a mais de 40 m, aparece ao lado (viagem rápida, masmorra).
- Alvo: quem o jogador travou; senão, quem está mordendo o jogador; senão, o selvagem hostil mais perto do jogador, num raio de 10 m. Nunca persegue a mais de 16 m do jogador.
- Morde com recarga de 1,4 s, dano = ataque × (0,85 a 1,15 pela semente do passo); o jogo aplica a defesa do alvo.
- Recebe dano com `ferirCompanheiro`. Com vida 0, desmaia por 30 s (não é alvo, não luta) e volta ao lado do jogador com 50% da vida.
- Nível: acompanha o jogador (nível do jogador − 2, no mínimo o nível em que foi ajudado). Atributos da espécie pela mesma fórmula dos selvagens.
- Fora de luta, recupera 2% da vida por segundo.

**Rosto próprio:** o companheiro é um selvagem, e o rosto vem do genoma dele, pelo agente ARTE. Aqui, o genoma completo (base, partes, paleta, forma e semente) é salvo em `session.extras.companheiro.genoma`, e é o mesmo a cada carga. A forma (`shape`) sai da semente, então dois Rasteiros companheiros não ficam iguais.

## 4. Culinária e poções

13 receitas (`src/data/receitas.ts`), 6 comidas na fogueira e 7 poções no caldeirão. Cada uma dá um item que entra na bolsa e usa o caminho normal de comer (`consume`), com um efeito nomeado que aparece no HUD com a contagem regressiva (o HUD já lista `s.buffs`).

| Receita | Onde | Ingredientes | Efeito | Duração |
| --- | --- | --- | --- | --- |
| Espetinho de fruta | fogueira | 2 Fruta-doce | Fartura: fome cai 40% mais devagar | 300 s |
| Ensopado quente | fogueira | Raiz assada, Carne tostada, Chá quente | Agasalhado: +20° contra o frio | 360 s |
| Peixe na brasa | fogueira | Peixe | Fôlego: nada 60% mais rápido | 300 s |
| Torta de mel | fogueira | Mel, 2 Fruta-doce | Regenerando: +1,5 de vida por segundo | 180 s |
| Salada gelada | fogueira | Fruta-doce, Cristal de gelo | Fresco: +18° contra o calor | 360 s |
| Carne apimentada | fogueira | Carne tostada, Escama quente | Fúria: +15% de dano | 240 s |
| Poção de brasa interna | caldeirão | Âmbar, Chá quente | Brasa interna: +30° contra o frio | 480 s |
| Poção de orvalho | caldeirão | Cristal de gelo, Suco gelado | Orvalho: +30° contra o calor | 480 s |
| Poção do fôlego | caldeirão | Erva, Cantil, Escama | Fôlego: nada 60% mais rápido | 480 s |
| Poção olho-de-coruja | caldeirão | Cogumelo-lume, Erva | Olho-de-coruja: enxerga no escuro | 420 s |
| Poção casca-dura | caldeirão | Pedra-ferro, Erva | Casca: +20% de defesa | 240 s |
| Poção pluma | caldeirão | 2 Fibra, Cantil | Pluma: pulo 40% mais alto e queda lenta | 240 s |
| Tônico da mente | caldeirão | Mel, Erva | Mente: energia volta 50% mais rápido | 240 s |

Decisões de número:
- Beber de novo a mesma poção renova o tempo (fica o maior) e não soma o efeito, como os buffs de hoje.
- Efeitos de mesmo tipo (dois de frio) somam, porque são itens diferentes e caros.
- Durações até 480 s, abaixo do limite de 600 s que o save já aceita para buffs.
- Começam conhecidas: Espetinho, Ensopado, Salada e a Poção de brasa interna. As outras se aprendem em missões, na afinidade com os moradores e no diário de lore.
- Três ingredientes novos: Peixe (Geadinhos deixam às vezes), Mel (a Fivela vende) e Cogumelo-lume (Rasteiros deixam às vezes).
- Estações: a fogueira da clareira e o forno comunal da Geada (quando construído) cozinham comida; o caldeirão fica ao lado do Velho Tomo.

Frio e calor já funcionam sem mexer no `game.ts`: os novos efeitos entram em `toleranceMods`. Os outros (nado, visão no escuro, dano, defesa, pulo, fome, energia e regeneração) saem de `modificadoresDeEfeito(s)`, que o jogo lê na integração.

## 5. Critérios de aceite

Do contrato:
- [x] Teste: a aparência escolhida vai no save e volta igual; um save da v3 abre sem aparência escolhida (`tests/aparencia.test.ts`, `tests/saveV4.test.ts`).
- [x] Teste: o companheiro segue, luta, desmaia e volta; nunca há mais de um (`tests/companheiro.test.ts`).
- [x] Teste de cada receita e da duração dos efeitos (`tests/culinaria.test.ts`).

Meus:
- [x] Acessório só se usa com a conquista; a tela mostra qual conquista libera.
- [x] O genoma do companheiro fica no save e volta igual; dois companheiros da mesma espécie têm forma diferente.
- [x] O companheiro nunca persegue longe do jogador e se teleporta quando fica para trás.
- [x] Nenhuma receita aceita ingrediente que falta; cozinhar fora da estação falha com motivo.
- [ ] Integração no jogo (próxima onda): HUD do companheiro, prévia 3D e efeitos lidos pelo jogo.

## 6. API de integração (o que o jogo chama e quando)

| Quando | Chamada |
| --- | --- |
| Ao montar o modelo do herói | `aplicarAparencia(genomeOf(m), s.extras.aparencia)` no lugar de `genomeOf(m)`; `detalhesVisuais(ap)` vai para o modelo (tinta por parte, padrão, acessórios). |
| Menu (pausa ou bolsa) | `new AparenciaScreen({ get, salvar, fechar })`; `salvar(ap)` grava em `s.extras.aparencia` e chama `setGenome`. |
| Ao criar um selvagem | `necessidadeDe(w.id, dayOf(s.clock))`: se vier, o selvagem fica manso e mostra um balão. |
| Interagir com um selvagem necessitado | `itemParaNecessidade(especie, necessidade)`; `ajudarSelvagem(s, w, necessidade)`; questEvent `{ type: 'help' }`. |
| Diálogo com um ajudado ou menu | `convidarCompanheiro(s, uid, px, pz, trocar)`; `dispensarCompanheiro(s)`; `renomearCompanheiro(c, nome)`. Tela: `CompanheiroScreen({ get, convidar, dispensar, renomear, fechar })`. O modelo 3D usa `c.genoma` (salvo; o rosto vem do agente ARTE a partir dele). |
| A cada quadro | `passoCompanheiro(c, ctx)` → aplicar a mordida no alvo com o dano do combate; `ferirCompanheiro(c, dano)` quando um selvagem morde o companheiro. |
| Ao subir de nível | `sincronizarNivel(c, m.level)`. |
| Perto da fogueira ou do caldeirão | `estacaoPerto(s, x, z)`; tela `ReceitasScreen`; `cozinhar(s, receita, estacao)`; questEvent `{ type: 'cook', receita }`. |
| A cada quadro (efeitos) | `modificadoresDeEfeito(s)`: `nado`, `visaoNoturna`, `dano`, `defesa`, `pulo`, `quedaLenta`, `fome`, `energia`, `regen`. |

### Telas (src/ui) e página de teste

Cada tela é uma `Screen` (de `ui/dom.ts`) que recebe um objeto de ações; o jogo só precisa pôr `tela.root` no `document.body`, chamar `show()`/`hide()` e ligar as ações às regras. Todas importam `src/styles/conteudo.css`.

| Tela | Ações |
| --- | --- |
| `AparenciaScreen` | `get → { aparencia, perfil, genoma, nome }`, `salvar(ap \| null)`, `fechar()`. Prévia 2D em canvas; `null` quando igual à original. |
| `ReceitasScreen` | `get → { s, estacao }`, `cozinhar(id) → CozinharResult`, `fechar()`. |
| `CompanheiroScreen` | `get → { s }`, `convidar(uid, trocar)`, `dispensar()`, `renomear(nome)`, `fechar()`. |

A página de teste das telas saiu na integração: as telas agora vivem no jogo (`src/jogo/conteudo.ts` e o sistema `src/jogo/sistemas/conteudo.ts`) e o smoke é `tests/browser/smoke27_conteudo.py`, no jogo de verdade.

### Como ficou ligado no jogo (integração)

- Pausa: bloco "Aventura" logo depois do Diário com Aparência, Companheiro, Receitas, Moradores, Diário de lore, Desafios e Placar. Atalhos: O (receitas), L (lore), N (companheiro); a mesma tecla fecha.
- Aparência: o próprio herói é a prévia 3D (o painel vai para a direita e a câmera gira devagar na frente do monstro); cores pelo genoma (`heroGenome` chama `aplicarAparencia`), tinta por parte no GLB e nas receitas, padrão no shader da pele e acessórios em malha nos ossos.
- Companheiro: modelo com o genoma salvo e `faceSeed` = semente do ajudado (cada um com o próprio rosto), plaquinha com o nome, HUD embaixo do painel do monstro, segue, morde com o dano do combate e apanha de quem enfrenta.
- Selvagens que precisam de ajuda mostram 🩹, 🍖 ou 💧 e quase não saem do lugar; E ajuda (sem companheiro, o ajudado já vem junto).
- Fogueira da clareira, caldeirão novo ao lado do Tomo e o forno da Geada (construído) abrem as receitas com E. Efeitos: fome, energia, nado, pulo, queda lenta, dano, defesa, regeneração e olho-de-coruja (o céu não escurece de todo).

## 7. Para o README e o CONTRATO (o orquestrador junta)

- README, arquitetura: `src/systems/extrasState.ts` guarda o estado novo da v4 (`session.extras`), com o sanitizador; `src/systems/aparencia.ts`, `companheiro.ts`, `culinaria.ts`.
- CONTRATO §14, fase 36: marcar os três critérios como feitos por teste; a integração fica para a onda seguinte.
