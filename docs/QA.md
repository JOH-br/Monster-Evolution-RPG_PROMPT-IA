# Roteiro de QA — Monster Evolution v4.1

Este arquivo junta o roteiro da v3 (fase 23) e o de cada fase do contrato 4. Cada item com [x] foi conferido por
teste automático, por smoke de navegador ou em jogo; [ ] é o que falta alguém jogar e olhar.
Use esta lista de novo antes de cada versão.

## Roteiro do dono (v4.1): um passeio de uns 40 minutos

Tudo o que os testes automáticos não conseguem julgar (se está bonito, se é gostoso de jogar, aparelho real)
ficou nesta lista. Cada linha aponta a seção com o detalhe. Comece por um jogo novo no .exe e termine no celular.

**Galeria (botão Galeria de modelos na tela inicial), 5 minutos**
- [ ] Vista "Rostos": cada monstro tem um rosto diferente e bonito; "Sortear rostos" mostra outros 24. (seção 23)
- [ ] Vista "Moradores e chefes": cada um com o próprio rosto. (seção 23)
- [ ] Vista "Comparar": o GLB (direita) fica melhor ou igual ao esculpido (meio). (seção 23)
- [ ] Vista "GLB: 5 bases" com "Silhueta": cada base se reconhece só pelo contorno. (seções 12 e 23)
- [ ] Vista "Clipes": as 5 bases tocando o mesmo golpe, sem salto na troca. (seção 27)

**Primeira luta e Combate 2.0, 10 minutos**
- [ ] A dica "Aparar" aparece antes da primeira mordida; aviso amarelo se apara (Z), vermelho só se esquiva (C). (seção 19)
- [ ] Um selvagem comum não cai em um segundo; trocando golpes parado é disputado, aparando fica fácil. (seção 19)
- [ ] Golpe leve (1) em combo, pesado (X), aparo e esquiva: o corpo se mexe no tempo do som e o efeito sai no impacto. (seções 13, 25 e 27)
- [ ] As reações entre elementos se reconhecem sem ler o texto. (seção 25)
- [ ] Bando: o atirador se afasta, o curandeiro para de curar quando apanha, sem o líder o bando foge. (seção 19)

**Voo, 5 minutos** (precisa de asas e do ramo Voo; o sandbox F1 ajuda)
- [ ] A decolagem (segurar Espaço no ar) é clara e não sai num pulo comum. (seção 14)
- [ ] O teto de 10 m parece natural; planar é gostoso; o pouso é suave. (seção 26)
- [ ] 4 s de fôlego de base é pouco ou muito? Anote o número que achar melhor. (seção 26)
- [ ] No planalto, a corrente do pilar leva para cima e dá vontade de pular de terraço em terraço. (seção 26)

**Mapa, masmorras e Toca, 10 minutos**
- [ ] Andar até o pântano e o planalto: terreno novo em blocos, sem buraco nem degrau; neblina e vento. (seções 16 e 22)
- [ ] Jogar uma masmorra inteira (alavanca, placa, porta de elemento) até o baú. (seção 22)
- [ ] Entrar numa casa da aldeia e na Toca; decorar a Toca e descansar lá. (seção 22)
- [ ] Um chefe novo (a Brumagoa fica no pântano): difícil, mas dá para vencer no nível recomendado. (seções 18 e 19)

**Conteúdo novo, 5 minutos**
- [ ] Editor de aparência muda o modelo e o rosto continua o do monstro. (seção 20)
- [ ] Companheiro segue e luta; cozinhar uma receita e ver o efeito no HUD. (seção 20)
- [ ] Um presente a um morador e uma página nova no diário de lore (L). (seção 20)

**Som, 3 minutos** (de fone)
- [ ] A música sobe quando os selvagens atacam e volta devagar; cada bioma tem ambiente próprio; a caverna tem eco. (seção 21)
- [ ] As vozes dos selvagens soam de onde eles estão; os moradores têm balbucio próprio. (seção 21)

**Celular (APK), 5 minutos**
- [ ] Instalar o APK por cima da 4.0.0 (mesma chave) e abrir o save.
- [ ] Toque: golpe, segurar para o pesado, defesa, segurar Pular para voar. (seções 14 e 26)
- [ ] A saída de som "Automática" escolhe Celular e o alto-falante não distorce. (seção 21)
- [ ] Ler o QR de um convite pela câmera e, como reserva, por foto. (seção 7)
- [ ] "Medir latência" na página de sons: anotar o total (meta: até 50 ms). (seção 21)

## 0. Pipeline de arte — fase 25

- [x] O GLB do piloto do Bípede carrega no Three.js com `MeshoptDecoder`.
- [x] O piloto cabe no orçamento de triângulos e ossos e pesa menos de 400 KB.
- [x] Uma falha de carregamento retorna à malha procedural.
- [ ] Abertura da galeria em `gallery.html`, revisão visual e aprovação do dono do piloto.

## Como conferir

- `npm test`: testes de regras (missões, conquistas, perfil, aldeias, combate, save…).
- `npx tsc --noEmit`: tipos.
- `npm run build` e `npx vite preview`: a versão de navegador, igual à que vai para o .exe e o .apk.
- Os testes de navegador (Playwright) jogam o jogo pelo `window.__mer` (só existe em
  desenvolvimento e na prévia) e tiram fotos de cada tela.

## 1. Primeiros minutos

- [x] Tela inicial com versão, Novo jogo, Continuar, slots, Configurações e Controles.
- [x] Escolher núcleo, nomear e chocar; o monstro aparece na clareira.
- [x] Dicas da primeira vez (mover, câmera, falar…), uma de cada vez, sem cobrir menus.
- [x] Falar com o Velho Tomo, aceitar a primeira missão, caçar, subir de nível.
- [x] Salvar sozinho, sair e Continuar no mesmo lugar; exportar e importar um slot.

## 2. Sobrevivência

- [x] Fome, sede e temperatura do corpo descem e avisam; comer e beber pela bolsa ou pelos atalhos.
- [x] Noite mais fria e escura; chuva mata a sede; nevasca e tempestade de areia.
- [x] Descansar cura mais rápido e não funciona com selvagem por perto.
- [x] Desmaiar leva de volta à clareira (ou à beira da arena) e custa 10% dos Brilhos.

## 3. Combate

- [x] Ataque, magias, esquiva com invulnerável curto, travar alvo.
- [x] Elites com traços; os 4 chefes com fases, golpes marcados no chão e ponto de controle.
- [x] Fenda (ondas) e Novo Jogo+; no NG+ as obras das aldeias ficam.

## 4. Corpo, ofícios e mundo

- [x] Mesclagem e evolução, peças, mutações, árvore de habilidades e genealogia.
- [x] Campos de treino com medalhas; mineração, forja, runas e equipamento.
- [x] 3 aldeias, reputação, totens, mapa com névoa e viagem rápida, bestiário.

## 5. Aldeias (v3)

- [x] 6 moradores novos com rotina: trabalho de dia, praça no fim da tarde, casa (dormindo) à noite.
- [x] Linha de 6 missões por aldeia, aberta pelo ato da aldeia.
- [x] Defesa em ondas: começa ao entrar na aldeia com a missão ativa; sair dela ou desmaiar adia.
- [x] Obras aparecem na aldeia e dão vantagens: cesta do celeiro, forno quente, cisterna, toldos, festa.
- [x] Escolhas nas conversas mudam a recompensa e ficam no save.
- [x] Quadro de pedidos de cada aldeia (2 por dia); ❗ e ❔ sobre quem dá ou recebe missões.

## 6. Conquistas (v3)

- [x] 87 conquistas no perfil do aparelho, valendo para todos os saves; as da v2 entram sozinhas.
- [x] Tela com resumo, filtros, barras de progresso, secretas como ???, linha do tempo.
- [x] Recompensas de aparência: título no cartão, molduras na foto e no cartão, paletas, Rugir e Girar.
- [x] No sandbox nada conta para o perfil.

## 7. Amigos

- [x] Co-op local em tela dividida (até 4), caídos e reanimar, duelo no ringue.
- [x] Sala pela rede local (código ou QR, experimental), cada um na sua tela.

## 8. Controles e interface

- [x] Teclado e mouse, controle (todos os menus navegáveis) e toque, com avisos que seguem o aparelho em uso.
- [x] Tela Controles e troca de teclas; HUD completo, compacto e mínimo; tamanho do texto.
- [x] Modo foto, cartão do monstro, salvar e compartilhar (PC, navegador e Android).

## 9. Sons

Todos feitos na hora pelo Web Audio (nenhum arquivo de som).

| Momento | Som |
| --- | --- |
| Passos, pulo, queda, água | passos abafados, subida curta, baque, respingo |
| Golpe, crítico, levar dano | estalo filtrado com tom, mais agudo no crítico; tom grave |
| Magias | tom por elemento (Terra com ronco) |
| Selvagem prestes a morder | rosnado curto |
| Vitória e onda vencida | duas notas para cima |
| Subir de nível | arpejo de 4 notas |
| Conquista | 2 notas (Bronze), 3 (Prata), 4 e brilho (Ouro) |
| Missão entregue | fanfarra curta que termina num acorde |
| Obra pronta | três marteladas e fim alegre |
| Aldeia atacada | trompa grave |
| Comer e beber | dois goles |
| Abrir menu ou conversa | nota suave para cima |
| Sem energia ou proibido | zumbido curto |
| Música | acordes por bioma e clima, tema de luta por chefe, mais rápido a cada fase |

Volume geral, de música e de efeitos nas Configurações.

## 10. Metas de FPS

| Aparelho | Qualidade | Meta |
| --- | --- | --- |
| PC com placa de vídeo | Alta | 60 FPS |
| Notebook comum | Média | 60 FPS (mínimo 45) |
| Celular médio | Baixa (automática) | 30 FPS ou mais |

A qualidade automática (padrão no celular) desce um nível se o jogo ficar 5 segundos abaixo
de 30 FPS. Moradores a mais de 140 m não são desenhados.

Medição desta passada:

Placa integrada de notebook (Intel Iris Xe), Chrome, 1366×768. FPS mediano / mínimo de cada cena;
as chamadas de desenho e os triângulos não dependem da máquina.

| Cena | Baixa | Média | Alta | Chamadas (Média) | Triângulos (Média) |
| --- | --- | --- | --- | --- | --- |
| Clareira, andando | 60 / 54 | 60 / 52 | 60 / 56 | 418 | 369 mil |
| Aldeia do Vale com todas as obras, fim de tarde | 60 / 60 | 60 / 58 | 56 / 50 | 509 | 375 mil |
| Defesa da Vila Geada (onda chegando) | 60 / 60 | 60 / 60 | 60 / 60 | 454 | 215 mil |
| Luta com o Guardião do Vale | 60 / 60 | 60 / 56 | 60 / 56 | 464 | 338 mil |
| 8 selvagens em volta | 60 / 60 | 60 / 60 | 56 / 47 | 439 | 430 mil |

Todas as metas foram cumpridas: a Média fica em 60 FPS em todas as cenas, e a Alta não cai
abaixo de 47 mesmo numa placa integrada.

### Medida do fechamento da v4.1 (2027-01-02, máquina sem outra carga)

`tests/browser/perf_fps.py`, Chrome sem janela com a GPU (Intel Iris Xe, Direct3D 11), 2 rodadas. FPS mediano (mínimo):

| Cena | Baixa | Média, rodada 1 | Média, rodada 2 |
| --- | --- | --- | --- |
| Clareira | 60 (50 a 58) | 60 (47) | 60 (56) |
| Vale com obras | 60 (60) | 49 (47) | 58 (49) |
| Defesa da aldeia | 60 (60) | 54 (49) | 60 (60) |
| Chefe | 60 (60) | 52 (41) | 60 (54) |
| 8 selvagens em volta | 60 (60) | 58 (54) | 58 (50) |

- [x] Baixa nunca abaixo de 30: 60 em todas as cenas.
- [x] Média na Clareira: 60.
- [ ] Média com 8 selvagens em volta: 58 de mediana nas duas rodadas, 2 abaixo da meta de 60. A qualidade automática
  desce um nível se a queda durar. Fica para a passada de desempenho da V5.
- Chamadas de desenho (Média): 394 a 517, abaixo do limite de 600.

## 11. Achados desta passada

- **Novo Jogo+ apagava as obras das aldeias.** Agora as obras ficam, como o mapa e os totens, e a linha de missões pode ser jogada de novo.
- **Dica da primeira vez por cima dos menus.** A dica fecha quando um menu ou uma conversa abre (ela já conta como vista).
- **Quadro de pedidos disputava o "Interagir" com o moleiro, que passa por perto na rotina.** O quadro foi para um canto livre da praça e agora vale sempre o mais próximo.
- **Bandeirolas da festa custavam 66 chamadas de desenho por aldeia.** Agora são uma só (instâncias), com o mesmo balanço.
- **Sons iguais para momentos diferentes.** Subir de nível, conquista (por nível), missão entregue, obra pronta, ataque à aldeia, comer e beber e abrir menus ganharam sons próprios.
- Os testes de navegador das fases antigas foram revistos para o que mudou na v3 (12 moradores e o resumo de conquistas no Diário). Todos passam: 19 roteiros com cerca de 670 verificações, mais 343 testes de regras.

## 12. Corpo: modelagem e partes (fases 25–26)

- [ ] Galeria (`gallery.html`), todas as bases, estágios 1 a 5: a silhueta de cada base se reconhece sem cor (regra de `docs/arte.md` §2). Aprovação do dono pendente.
- [ ] Asas (`asas`) e barbatana-vela (`nadadeira`) aparecem nas costas, de frente e de lado, sem sumir no corpo.
- [ ] Joelho e cotovelo dobram sem rasgar a pele na animação de andar e de correr.
- [ ] Olhos sentados no rosto, sem brilho estranho nem cratera, com as pálpebras da fase 17.
- [x] Um save da v3 abre com a mesma base e as mesmas peças (`tests/glbModelos.test.ts`).
- [ ] Celular (nível baixo): os selvagens perto continuam leves (o teste mede até 4 mil triângulos no baixo).
## 13. Animação de corpo e habilidades (fases 27 e 28)

Testes automáticos: `tests/animacao.test.ts` (engine de clipes, biblioteca, efeitos por elemento e ramo, IK do pé)
e `tests/animacaoCorpo.test.ts` (ossos de três.js no Node: salto da ponta da mão por quadro na fusão).

- [ ] Parado, andando, correndo, nadando e no ar trocam entre si sem salto visível (fusão de 0,2 s).
- [ ] Ataque, tranco (levar golpe) e comemorar tocam o próprio clipe, e o golpe cai no quadro de impacto.
- [ ] Cada ramo de habilidade (golpe, investida, área, projétil, buff) tem movimento de corpo próprio: a Mordida Sombria usa o clipe de golpe, o Lampejo usa o de buff.
- [ ] Cada elemento tem forma de impacto própria: Fogo (brasas), Água (respingo), Vento (corte), Terra (poeira), Luz (halo), Sombra (pulso).
- [ ] Projéteis de magia (Bola de Fogo, Jato d'Água, Lâmina de Vento, Faísca) deixam rastro em fita.
- [ ] Os emotes seguem com o código antigo (o peso do clipe cai para zero durante o emote).
- [ ] Metas de FPS da seção 10 medidas com a Média, nas cenas "8 selvagens em volta" e "Clareira, andando" (pendente: não medido nesta passada).
- [ ] Pés no passo antigo (`poseLegs`): a regra de passo sem deslize (`pePlano`) está testada, mas ainda não foi ligada ao passo do jogo (pendente de ajuste de cadência).
## 14. Voo com fôlego (fase 30)

Regras em `src/systems/flight.ts`; testes automáticos em `tests/flight.test.ts`. Quem voa: base Bípede
ou Nuvem, com Asas (ou Asas do Vazio) nas costas e o ramo Voo. Decola segurando o pulo no ar por 0,25 s
(Espaço, V, A no controle ou Pular no toque). Teto de 10 m acima do terreno. Margem do teste de equilíbrio:
o build voador pode ter até 5% a mais de poder que o terrestre com o mesmo status (fração no ar de 2/3).

Automáticos (passam): fôlego de 4 s a 12 s conforme Velocidade, gasta 1 s por segundo só no ar, recupera 2 s
por segundo no chão; velocidade horizontal de 8 m/s e teto de 10 m; bloqueios de voo (caído, luta de chefe,
Fenda, ringue, água); selvagem de perto acerta só até 3 m; dano corpo a corpo no ar ×0,75; magia no ar ×1,25
de energia; pulo de 1,5 m sem voo inalterado.

Em jogo (aprovação do dono, com o número final de tuning dele):

- [ ] Com Asas e ramo Voo, segurar Espaço no ar por um instante decola e sobe até o teto de 10 m.
- [ ] Soltar o botão planam devagar; segurar de novo volta a subir.
- [ ] O HUD mostra a barra Fôlego só em quem pode voar; ela esvazia no ar e enche no chão.
- [ ] Com o fôlego zerado, o monstro desce a 4 m/s e pousa sem dano.
- [ ] Sem asas, o pulo continua igual (1,5 m) e não decola.
- [ ] Em luta de chefe, na Fenda, no ringue e na água, o voo não começa e aparece o aviso.
- [ ] Selvagem de perto não acerta o voador acima de 3 m ("Voou alto!").
- [ ] Controle: segurar A decola; toque: segurar o botão Pular decola.
- [ ] Quadrúpede, Cauda e Lesma não voam, mesmo com asas.
## 15. Sistemas de RPG (fase 32)

Conferido por teste automático (regras puras, com save antigo):

- [x] Resistências numéricas por monstro: a espécie e a linhagem dão a base, a afinidade soma (`tests/resistance.test.ts`).
- [x] Estados empilham até 3 golpes; duração, cancelamento e efeito por pilha estão em `src/data/statusRules.ts` (`tests/stacks.test.ts`).
- [x] Missão com ramificação: a festa do Vale abre uma de duas missões, muda a reputação e o estilo da festa (`tests/branching.test.ts`).
- [x] Preço da banca reage às compras e às vendas, limitado a ±30%, e volta em 3 dias do jogo (`tests/market.test.ts`).
- [x] Forja com graus de material: um refino na bolsa dá uma peça de grau maior (`tests/forge.test.ts`).
- [x] Modificador diário nas Fendas, uma regra por dia (`tests/rift.test.ts`).
- [x] Saves da fase 23 abrem e recebem os padrões dos campos novos (`tests/save32.test.ts`).

Em aberto:

- [ ] Simulação de 1000 combates contra os selvagens (40% a 70% de vitória): **não cumprida, por decisão do dono**. O dono decidiu não deixar os selvagens mais fortes: o desafio fica nos chefes (seção 18). Ver `tests/balance.test.ts` (`it.fails`, continua assim).
- [ ] Em jogo: a banca sobe e desce de preço, o refino aparece na forja, a regra do dia aparece ao entrar na Fenda e a escolha da festa abre a missão certa.
## 16. Mapa de 1024 m, em blocos (fase 31)

Testes automáticos (já passam): o centro de 480 m tem a mesma altura, bioma e temperatura da v3; os lugares e os totens ficam dentro do mapa com folga; a ecologia é determinística e migra só entre biomas vizinhos; blocos de 64 m, carga e descarga ao cruzar uma divisa, costura de borda entre blocos e entre níveis de detalhe; um save da v3 abre no mesmo lugar com a exploração migrada.

Roteiro no jogo (a conferir a cada passada):

- [ ] Andar até a borda do mapa: o terreno novo aparece em blocos, sem buraco, e a borda de montanha fecha o mapa.
- [ ] Cruzar uma divisa de bloco andando em linha reta: nenhuma árvore ou pedra aparece sobre o jogador, e o chão não tem degrau visível.
- [ ] Os quatro totens novos (Cume Gélido, Dunas do Leste, Ruína do Sul, Margem Oeste) acendem e viajam entre si.
- [ ] Um save da v3 abre no mesmo lugar e com o mapa explorado no mesmo lugar.
- [ ] Em algum setor de 256 m chove, neva ou há areia enquanto o setor vizinho está limpo.
- [ ] Arbustos e veios dos blocos novos são colhidos e voltam depois do intervalo.

Medições (a registrar com a placa de referência, Intel Iris Xe, qualidade Média):

- [x] 60 FPS andando pelo mapa novo: 59,3 a 59,7 no voo pelos 5 biomas (Média, GPU integrada; `docs/planos/fase-31.md` §12).
- [x] Chamadas de desenho até 600: 61 a 121 nos biomas novos, 294 a 324 na aldeia inicial (`docs/planos/fase-31.md` §12).
- [x] Nenhuma travada acima de 50 ms ao cruzar um bloco: 40 trocas, 0 travadas, pior quadro 20 a 33 ms (`docs/planos/fase-31.md` §12).
- [x] Até 120 geometrias de terreno no pico. Verificado por teste: com o raio de carga de 320 m e descarga um bloco além, nunca passam de 120 blocos.

## 17. Dinâmicas do mapa (fase 31, segunda passada)

Regras e limites: ver `docs/mapa.md`.

Testes automáticos (já passam): erosão térmica com bordas fixas e massa conservada no interior; escoamento e poças sem água do nada e sem chegar à borda do bloco; chuva e evaporação que nunca deixam volume negativo; bloco com erosão igual nas divisas e desvio de até 1,2 m do campo; vento determinístico, sem costura entre setores e sem salto no tempo; subida do vento no voo, sem passar do teto; fogo que termina, nunca volta a verde, para na água e na chuva, e sopra mais para onde o vento vai; neve que acumula só no alto e com frio, e derrete; luz limitada entre 0 e 1, com sombra de copa só de dia e tocha com queda até o raio; densidade da floresta que volta em três dias depois do fogo.

Roteiro no jogo (a conferir; nada disto foi visto no navegador nesta passada):

- [ ] Um bloco com poça mostra a água pintada no fundo, sem degrau na divisa com o bloco vizinho.
- [ ] Nas paredes mais íngremes, a malha erodida não parece cortada; um prop de rocha não flutua nem afunda mais de 1 m.
- [ ] Voando numa encosta de frente para o vento, o voo sobe mais fácil que no plano, e não passa do teto.
- [ ] Os blocos com poça (cerca de um terço) são os mesmos em todas as partidas com a mesma semente.

Pendente (não feito nesta passada): fogo acendido pelo jogo; chuva enchendo as poças durante a partida; neve desenhada sobre os picos; luz ligada ao céu e às tochas; balanço de folhas e arbustos com o vento.

## 18. Chefes: desafio medido

Regras puras em `src/systems/boss.ts` (teste em `tests/boss.test.ts`) e números em `src/data/bosses.ts`. A simulação
(`tests/balance.test.ts`) roda a luta com as regras de verdade: acerto, elemento, resistências, estados, golpes marcados,
poças, adaptação e fúria. Semente fixa, 1000 combates por chefe e por build.

**Metas (testadas)**

| Build | O que é | Vitória do monstro |
| --- | --- | --- |
| Preparado | nível recomendado do chefe; o elemento que vence o do chefe é a afinidade maior | entre 55% e 75% |
| Despreparado | 3 níveis abaixo do recomendado; sem esse elemento | 45% ou menos (perde a maioria) |
| Spam | nível recomendado; sempre a mesma habilidade | 10% ou menos |

**Resultados desta medição** (1000 combates, semente 20330101)

| Chefe (nível recomendado) | Preparado | Despreparado | Spam |
| --- | --- | --- | --- |
| Guardião do Vale (9) | 64,2% | 20,7% | 0,0% |
| Guardião do Gelo (15) | 66,4% | 40,0% | 0,3% |
| Guardião da Brasa (15) | 69,2% | 28,1% | 1,2% |
| O Vazio (24) | 57,3% | 40,0% | 0,0% |

**Números e regras de desafio**

- Vida, mordida e defesa de cada chefe estão em `BOSS_CREATURES`. Crescem por nível com a própria curva (`BOSS_GROWTH`: vida +10%, mordida +8% e defesa +0,7 por nível acima do 1), não com a dos selvagens. Os selvagens não mudaram.
- Elemento: o chefe resiste ao próprio elemento (10 pontos) e leva 1,5 vez de dano do elemento que o vence.
- Contra o spam: o chefe aprende a habilidade repetida. Os dois primeiros golpes seguidos que acertam são livres; cada golpe a mais da mesma habilidade tira 12% do dano dela, até 48%. Trocar de habilidade zera a conta. Vale para o golpe básico e para as magias.
- Fúria: depois de 75 s de luta, o intervalo entre os golpes especiais cai para 65%.
- Golpes marcados no chão (como antes): quem fica na marca apanha; quem sai a tempo não.

**Premissas da medição** (o número depende delas)

- Jogador atento: sai de 70% das marcas antes do golpe cair. Sensibilidade desta premissa: com 50% a faixa preparada cai para 51% a 64% (Vazio abaixo de 55%); com 90%, sobe para 64% a 79% (e o spam da Brasa passa de 10%, 10,8%). Com outra semente (777001), nenhum número muda mais de 2,5 pontos.
- Uma vida só: desmaiar conta como derrota do monstro (o ponto de controle não entra na medição).
- Sem equipamento e sem itens, que ajudariam o jogador (número conservador nisso). Também sem co-op e sem os selvagens que o chefe chama na fase 2 em diante, que deixariam a luta mais difícil (número otimista nisso).
- O número final de tuning é do dono.

**Em aberto**

- Mini-chefe: não há dados de mini-chefe no repositório. Os elites (★, selvagens raros com traços) não mudaram. Se o dono quiser um mini-chefe, é preciso definir o conteúdo antes de medir.
- Em jogo (aprovação do dono):
  - [ ] Repetir o mesmo golpe três vezes seguidas na luta avisa "se acostumou com o mesmo golpe" e o dano cai.
  - [ ] Depois de 75 s o chefe enfurece e os golpes especiais vêm mais rápido.
  - [ ] Monstro no nível recomendado com o elemento certo: a luta é difícil e dá para vencer; sem preparo, perde-se na maioria das vezes.


## 19. Fase 32: Combate 2.0 e equilíbrio (v4/rpg)

Plano completo, números e API de integração: `docs/planos/fase-32.md`. Desde a onda de integração (§9 do plano), tudo está ligado ao jogo: `src/jogo/combate2.ts` (ações e respostas) e o sistema `src/jogo/sistemas/combate2.ts` (a cada quadro).

**Troca de golpes contra o selvagem do bioma (contrato):** 1000 lutas por bioma, semente fixa, monstro no nível do selvagem, parado, sem esquiva, sem itens e sem equipamento (`tests/balance.test.ts`).

| Bioma | Antes | Agora |
| --- | --- | --- |
| Verdejante (Rasteiro) | 100% | 64,8% (55,0% antes do começo gentil) |
| Brasa (Escaldante) | 100% | 62,3% |
| Gélido (Geadinho) | 100% | 55,9% |

Do nível 1 ao 20 (500 lutas por ponto, mesmo nível): entre 48% e 68% em todas as espécies. A luta de troca de golpes dura de 4 a 6 s (antes, cerca de 1 s).

**Começo do jogo (integração):** o primeiro Rasteiro (nível 1) era o ponto mais duro da curva dele, 49% na troca de golpes. Com o começo gentil (`WILD_COMECO`: a mordida de nível 1 fica em 0,92) ele vai para 59%, e o Verdejante inteiro fica em 64,8% (dentro dos 40% a 70% do contrato). Na primeira luta de um jogo novo (monstro nível 1, corrente leve e a ativa mais forte, 1000 lutas): 65,5% sem defender nada, 79,9% defendendo um quarto das mordidas, mediana de 3,7 s. Uma dica nova ("Aparar") aparece na primeira vez que um selvagem vem para cima, antes de apanhar. No jogo de verdade (build de teste, 6 lutas em cada modo, antes do começo gentil): só golpe leve venceu 3 de 6 em cerca de 7 s; golpe leve e aparar na preparação venceu 6 de 6 em 5 a 6 s.

**Chefes novos:** 1000 lutas por chefe e perfil, semente fixa, nível recomendado (`tests/chefes.test.ts`, simulação em `tests/helpers/simChefe.ts`). Perfis: *atento* (tenta se defender de 90% dos golpes, aperta 90 ± 70 ms antes, usa Quebra-guarda); *casual* (70%, 170 ± 130 ms, só golpe leve, modo assistido); *casual sem ajuda* (o mesmo, sem o assistido); *parado* (não se defende, só golpe leve e magias).

| Chefe (nível) | Atento | Casual no assistido | Casual sem ajuda | Parado | Duração média (atento) |
| --- | --- | --- | --- | --- | --- |
| Brumagoa (12) | 55,1% | 61,3% | 26,4% | 0% | 44 s |
| Altaneiro (18) | 62,4% | 63,5% | 16,9% | 0% | 45 s |
| Grilhão (10) | 63,6% | 64,4% | 1,8% | 0% | 56 s |
| Lumiara (20) | 75,8% | 62,5% | 14,2% | 0% | 62 s |

Com outra semente (777001), o perfil atento muda no máximo 4,7 pontos (Altaneiro, 57,7%). O "casual sem ajuda" perde quase sempre para o Grilhão porque só usa golpe leve e a guarda deixa passar 15%: é o caso que o modo assistido (guarda deixa passar 70%) e as dicas do chefe resolvem.

**Premissas da medição**
- Uma vida só, sem itens nem equipamento, sem co-op.
- O jogador fica sempre ao alcance (a simulação não anda); a área é evitada com uma esquiva dentro da janela.
- Esquiva com a recarga do jogo (1,1 s). Aparar e esquivar passam pelas janelas reais do `combate2`.

**Guardiões antigos de novo, com combos e reações** (pendência da primeira onda; `tests/balance.test.ts`, 1000 lutas, mesma semente): o corpo a corpo vira a corrente leve (Patada, Patada dupla, Rodopio) e as ativas reagem por marca.

| Guardião | Preparado (faixa 55% a 75%) | 3 níveis abaixo, sem contra-elemento (até 45%) | Repetindo uma habilidade (até 10%) |
| --- | --- | --- | --- |
| Guardião do Vale | 65,9% | 18,2% | 0% |
| Guardião do Gelo | 69,4% | 38,3% | 0,3% |
| Guardião da Brasa | 68,2% | 25,5% | 1,2% |
| Vazio | 65,4% | 39,0% | 0% |

Tudo dentro da faixa: a vida dos guardiões não mudou.

**Smoke de jogo** `tests/browser/smoke32_combate2.py` (build de teste, `window.__mer`, GPU): 33/33. Ele aperta as teclas do jogo no quadro certo (de dentro da página) e confere: Z apara a mordida; C no tempo certo dá esquiva perfeita e desacelera o mundo; 1-1-1 fecha o Rodopio e X sai o golpe pesado; a ativa de fogo reage com a marca de água (Vapor), entra no diário e avisa "Reação descoberta"; dois Rasteiros com rostos diferentes; os quatro chefes novos com rostos próprios e diferentes; a Brumagoa acorda na Lagoa Turva, avisa os golpes no chão, a barra aparece, a vitória é anotada e o aviso de vitória fica na tela; a cena publica os eventos do Combate 2.0 que o som e os efeitos escutam (`window.__mer.eventosC2()`). Fotos conferidas a olho (rosto do Altaneiro com bico e crista; olhos saltados da Brumagoa; marca amarela do golpe aparável).

**Em jogo**
- [x] Aparar no tempo certo não tira vida ("Aparou!", selvagem tonto). *(smoke32)*
- [ ] Cedo demais leva metade ("Guarda"); aviso amarelo apara, vermelho só esquiva. *(a conferir pelo dono)*
- [x] Esquiva perfeita dá a câmera lenta curta. *(smoke32)* Com "Reduzir movimento" ligado, não (regra testada em `tests/combate2.test.ts`).
- [x] Leve, leve, leve sai o Rodopio; o golpe pesado sai no X. *(smoke32)* Leve, leve, pesado = Quebra-guarda (regra testada).
- [x] Reação entre elementos mostra o nome e a primeira de cada tipo entra no diário. *(smoke32: Vapor)*
- [ ] Bando: só dois mordem ao mesmo tempo (um no assistido); o atirador se afasta; o curandeiro para de curar quando apanha; o escudeiro fica na frente; sem o líder, o bando foge.
- [ ] Cada chefe novo é vencível com o monstro no nível recomendado, e também no modo assistido sem dominar aparar. *(simulação: sim; no jogo, a Brumagoa foi vencida pelo smoke com golpes diretos; falta o dono jogar)*
- [x] Os quatro chefes novos aparecem com rosto próprio, diferente entre si. *(smoke32)*
- [x] Dois selvagens da mesma espécie têm rostos diferentes (`faceSeed` = id). *(smoke32)*
- [x] Grilhão e Lumiara acordam na sala final do Forno Antigo e do Observatório. *(smoke32: o Grilhão no Forno Antigo, no chão do espaço; a Lumiara usa a mesma regra)*
- [ ] Um selvagem comum já não cai em um segundo: parado trocando golpes, a luta é disputada; esquivando, fica fácil. *(build de teste: 3 de 6 só batendo, 6 de 6 aparando; falta o dono jogar)*
- [ ] Na primeira luta de um jogo novo a dica "Aparar" aparece antes da primeira mordida.

## 20. Fases 36 a 38 (conteúdo): aparência, companheiro, culinária, atos 4 e 5, afinidade, lore e fim de jogo

**Automático**

- `npx tsc --noEmit` limpo; `npx vitest run`: 58 arquivos, 725 testes passando + 1 falha esperada (a mesma de antes).
- Testes novos: `aparencia`, `companheiro`, `culinaria`, `missoesV4` (início e entrega de cada missão nova), `historia` (os quatro finais alcançáveis, escolhas no save, cenas contínuas, campanha sem depender de afinidade), `afinidade`, `lore`, `fimDeJogo` (desafio de uma semana gravado no teste), `placar`, `saveV4` (save da v3 abre com os extras vazios) e `telasV4`.
- `npx vite build` passa.

**Integração (no jogo de verdade, smoke `tests/browser/smoke27_conteudo.py`, build de teste)**

Verificado pelo smoke, com as fotos olhadas uma a uma:

- [x] Pausa com o bloco das 7 telas novas; cada tela abre no jogo e fecha com Esc; O abre e fecha o livro de receitas.
- [x] Fogueira interagível; cozinhar dois espetinhos conclui "Cozinha de campo"; comer dá Fartura e a fome cai bem mais devagar (4,0 contra 2,4 em 60 s).
- [x] Entregar a missão nova à Dona Fivela ensina a receita do prêmio; a mercadora fala com voz (a boca mexe por sílaba).
- [x] Editor de aparência: o herói aparece à esquerda como prévia 3D, com cor, listras e a coroa de folhas; depois de salvar, tudo fica no modelo.
- [x] Selvagem com sede perto; E ajuda, ele vira companheiro (modelo e rosto próprios, plaquinha, HUD), conta para "Um amigo selvagem", segue o jogador e luta com um selvagem hostil.
- [x] Conversar com a Mestra Trigal soma afinidade; a primeira fala tem "Amizade ♥", que abre Moradores; o presente muda a afinidade.
- [x] Final da campanha: escolhas fechadas aparecem com 🔒 e o motivo; "Deixar o Tomo selar" toca a cena do final (faixas de cinema, fala embaixo, pular) e o epílogo; o final fica gravado.
- [x] Desafio da semana na arena da Fenda, com a regra da semana; termina com pontos e o recorde vai para o placar.
- [x] Fenda sem fim desce de andar quando vence e grava o recorde ao sair; a corrida de chefes acorda o primeiro chefe no nível da corrida e, perdendo, fecha sem recorde.

**Em jogo (aprovação do dono)**

- [ ] O editor de aparência muda o modelo 3D (cores, padrão e acessórios) e o rosto continua o do monstro.
- [ ] O companheiro desmaia e volta; nunca há dois; trocar pela tela Companheiro.
- [ ] Cozinhar no caldeirão do Tomo e no forno da Geada; o efeito aparece no HUD e dura o tempo do livro.
- [ ] Atos 4 e 5 jogados do começo, com as cenas de câmera de cada missão.
- [ ] Histórias dos moradores nos corações 1, 3 e 5; páginas novas no diário de lore.
- [ ] Corrida de chefes completa (os quatro), resgate do bestiário e o placar depois de importar um save.

## 21. Fase 29: sons em camadas

**Automático**
- `npx vitest run tests/som*.test.ts tests/audio.test.ts`: manifesto, música, ambiente, passos, vozes, balbucio e mixagem.
- Smokes (build de teste, pelo executor): `python -I tests/browser/run_all.py --only 29` roda `smoke29_sons.py` (sala de som) e `smoke29_som_jogo.py` (o som dentro do jogo).

**Sala de som** (`sons.html`, no build; no PC ou no celular)
- [ ] "Ligar o som": a música do campo entra devagar; o painel mostra contexto `running`.
- [ ] Música: cada tema e cada camada tocam sozinhos; "todas" soa junto e no tempo; "diretor" devolve o controle.
- [ ] Perigo 0 → 1: melodia sai, tensão e combate entram, toca o marcador de perigo; perigo 0: a luta sai devagar (uns 5 s).
- [ ] Ambiente: cada paisagem tem cara própria (brisa e folhas; vento uivando; vento seco; pântano úmido com bolhas; planalto com vento forte; caverna com gotas e eco; aldeia). Trocar de paisagem cruza em 3 s, sem estalo nem travada.
- [ ] Hora 6h/12h/18h30/23h: pássaros de dia, grilos e coruja à noite.
- [ ] Passos: grama, neve ("crec"), areia, pedra, madeira oca, água rasa e lama soam diferentes; pesado é mais grave.
- [ ] Vozes: algumas espécies de cada linhagem; filhote agudo, forma final grave, chefe enorme.
- [ ] Balbucio: "Todos falam": cada morador com voz própria; pergunta sobe no fim; a música abaixa enquanto falam.
- [ ] Mixagem: cada controle muda só a sua categoria; Mestre em 0 cala tudo.
- [ ] Saída "celular" no telefone: som mais cheio no alto-falante, sem distorcer.
- [ ] "Medir latência": total (motor + aparelho) até 50 ms no PC do dono e no celular. Anotar os números aqui.

**No jogo** (integração: `src/jogo/sistemas/audio.ts`; [x] = conferido pelo `smoke29_som_jogo.py`, 41/41, headless com GPU; o ouvido do dono ainda confere cada item)
- [x] Campo de dia: paisagem e tema do campo, sem camada de combate; passos na grama ao andar.
- [x] Selvagens caçando: o perigo sobe, melodia sai, tensão e combate entram; eles gemem de dor e desmaiam com voz própria; depois da luta, combate e tensão saem devagar e a melodia volta.
- [x] Pântano: ambiente e tema do pântano (leito renderizado no Worker), vento quase ausente, passos em lama; chuva liga a camada de chuva.
- [x] Masmorra: ambiente e tema de caverna, sem chuva nem vento, passos em pedra, marcador de descoberta; casa e Toca soam como interior; sair devolve o pântano. (A entrada real das masmorras é do MAPA; o smoke põe o espaço direto em `jogo.espacoAtual`.)
- [x] Combate 2.0: golpe leve e pesado, aviso de golpe (aparável), aparo perfeito, esquiva perfeita e reação (com os timbres dos dois elementos) tocam; aparo e câmera lenta abaixam a música.
- [x] Fala de morador (`audio.voz.say`): sílabas, duração até 4 s, e a música e o ambiente abaixam.
- [x] Chefe: tema do chefe e camada chefe; a troca de fase dá o marcador de fase; vencer dá o marcador de vitória e o tema do lugar volta.
- [x] Configurações: Ambiente, Vozes, Interface e Saída (Automática, Fones e caixas, Celular) mudam o motor na hora e valem depois de recarregar; um settings da v3 herda o volume de efeitos nos três novos.
- [ ] No celular de verdade: "Automática" escolhe Celular e o som fica cheio no alto-falante, sem distorcer.
- [ ] Ouvir: as vozes dos selvagens soam de onde eles estão (esquerda e direita pela câmera) e somem com a distância.
- [ ] Ouvir: perto da fogueira e da forja entra o crepitar; perto de lago e rio, a água; voando alto, o vento cresce.
- Pendente de outras áreas: a entrada real das masmorras, casas e Toca (MAPA preenche `jogo.espacoAtual`); a cena publicar os eventos do Combate 2.0 (RPG, `emitirCombate2`); as falas dos moradores chamarem `audio.voz.say` (CONTEÚDO).

## 22. Mapa maior: biomas novos, masmorras, casas, Toca e eventos (fase 31, terceira passada)

Plano, regras e API de integração: `docs/planos/fase-31.md`.

Testes automáticos (já passam):
- `tests/mapa31.test.ts`:
  - o centro de 480 m igual à v3 numa caminhada de 1 m em toda a borda;
  - pântano e planalto com área mínima, água no pântano e subida possível no planalto;
  - lugares, arenas, entradas, Toca e ninhos dentro do mapa, secos, no bioma certo e afastados;
  - cenário fora dos círculos reservados;
  - vizinhança dos 5 biomas igual à do mapa;
  - meteoros, bandos e ninhos determinísticos;
  - interiores das casas;
  - rosto próprio de cada selvagem novo.
- `tests/masmorra.test.ts`: as 6 masmorras têm solução e nenhuma se resolve pulando o quebra-cabeça; placas, alavancas em sequência, blocos empurrados e cargas de elemento.
- `tests/toca.test.ts`: regras de decoração, conforto, custo e requisito; a Toca vai no save; um save antigo abre com o jogador no mesmo lugar e a Toca nova.

Smoke headless: `tests/browser/smoke31_voo.py` (antes em `tools/smokes/`), contra a página `mundo.html` do build de teste. Resultado: 19 de 19 passaram.
- O teste roda no Chrome headless com a GPU real (ANGLE Direct3D 11, Intel Iris Xe), em 1366 × 768, na qualidade Média.
- Ele voa 2,4 km a 30 m/s pelos 5 biomas.
- Também roda a solução das 6 masmorras, abre 2 casas e a Toca, e leva o jogo real ao pântano, ao planalto e ao anel norte.

Medições (placa de referência, qualidade Média):

| Critério | Medido | Limite |
| --- | --- | --- |
| FPS no voo | 59,3 a 59,7 | 60 |
| FPS parado no pântano e no planalto | 60 (quedas curtas a 47 a 54 quando nascem selvagens) | 60 |
| Chamadas de desenho, só o mundo (voo) | 52 | 600 |
| Chamadas de desenho no jogo, biomas novos e anel | 61 a 121 | 600 |
| Chamadas de desenho no jogo, aldeia inicial | 294 a 324 | 600 |
| Trocas de bloco no voo | 40 | — |
| Travadas acima de 50 ms perto de uma troca | 0 (pior quadro: 20 a 33 ms) | 0 |
| Pior custo de CPU do streaming num quadro | 17 a 19 ms | 50 ms |
| Malhas de terreno no pico | 63 | 120 |
| Geometrias no pico (voo) | 66 | — |
| Chamadas numa masmorra, numa casa, na Toca | até 24 | — |

Fase 31 no jogo (onda de integração): smoke `tests/browser/smoke31_mapa.py`, no jogo de verdade pelo `window.__mer.mapa31`, roda com e sem GPU.
- Ele anda com o corpo do jogador (entrada, colisão, empurrão de bloco) e usa as peças pela mesma interação da tecla E.
- Resultado: 30 de 30 passaram depois de juntar o SOM e o CONTEÚDO. Fotos na pasta de saída: `pantano.png`, `planalto.png`, `grutaMusgo_*.png`, `fornoAntigo_*.png`, `cavernaCristal_poco.png`, `toca_tela.png`, `toca_sala.png`, `meteoro.png` e `casa.png`.

Roteiro no jogo. [x] = conferido pelo smoke no jogo; [ ] = falta o dono jogar.

- [x] No pântano o HUD diz "Brejo das Brumas" e a névoa fecha a vista (neblina até cerca de 120 m); no planalto, "Planalto dos Ventos", sem névoa (cerca de 220 m).
- [ ] A neblina do brejo fica mais densa à noite; as poças dá para atravessar nadando; no planalto o vento ajuda o voo.
- [ ] Os totens Brejo das Brumas e Planalto dos Ventos acendem e entram na viagem (12 totens).
- [x] A Gruta do Musgo (31 passos) e o Forno Antigo (49 passos, fontes de fogo e terra e alavancas em sequência) se resolvem dentro do jogo, andando e apertando Interagir. Elas ficam concluídas no save.
- [ ] As outras 4 masmorras jogadas à mão (o resolvedor e a página `mundo.html` já provam que têm solução).
  - Placa solta volta a fechar a porta.
  - Alavanca fora de ordem reinicia a sequência.
  - Bloco empurrado para a parede não se perde.
- [x] Sair da masmorra devolve o jogador à porta, com céu, neblina e mundo de volta.
- [x] Dentro de um espaço, `jogo.espacoAtual` diz o tipo e o id (o som lê daqui); fora, fica vazio.
- [x] O salão das raízes (Gruta do Musgo) e o poço de cristal (Caverna Cristalina) abrem as páginas de lore deles no diário.
- [ ] Entrar de novo numa masmorra feita abre todas as portas; o baú dá o prêmio uma vez só.
- [x] Uma casa da aldeia abre o interior e sai de volta.
- [ ] Cada casa das aldeias tem um interior diferente, com cama e fonte de calor do bioma.
- [x] Na Toca, Interagir abre a tela de decoração. Duas peças postas pela tela voltam iguais depois de salvar, recarregar a página e continuar.
- [ ] Na Toca, a tela recusa uma peça sobre outra, na porta ou num lugar que tranque um móvel, com o motivo escrito.
- [x] Numa noite de chuva de meteoros fica veio de Minério Estelar em terra seca. Minerar dá o minério, e o veio minerado some.
- [ ] Os riscos dos meteoros cruzam o céu das 21 h às 3 h.
- [ ] Um bando de uma espécie vizinha cruza a borda de um bioma durante o dia (aviso na tela).
- [x] Um ninho ativo tem um guardião; afastado o guardião, o ovo sai uma vez por ciclo.
- [ ] Descansar na Toca cura mais, conforme o conforto mostrado na tela.

Pendente:
- A arte final das peças da Toca, dos móveis e dos 4 selvagens novos, a cargo do agente ARTE. Hoje as peças são formas simples, cada uma com silhueta própria.
- Os chefes das 4 arenas reservadas, a cargo do agente RPG. Gancho para o baú: `recompensaDaMasmorra`.
- O som dos biomas novos, a cargo do agente SOM (ele lê `jogo.espacoAtual` para o som de dentro).

## 23. V4: rostos únicos e modelos GLB das 5 bases (fases 25 e 26, ARTE)

**O que mudou**

- Rostos únicos: cada monstro tem um genoma de rosto (`src/render/sculpt/faceGenome.ts`) tirado da base, da forma e do elemento. Ele define olhos (forma, tamanho, espaço, inclinação, de 1 a 4 olhos em casos raros, cor da íris, pupila redonda, em fenda, horizontal ou estrela), pálpebras, sobrancelhas, nariz (botão, focinho, bico, chato, tromba, narinas), boca, dentes e presas, bigodes e marcas. Os 13 moradores e os 4 chefes têm rosto feito à mão. As expressões (piscar, emotes, ataque, dor, alegria) continuam.
- Modelos GLB: as 5 bases e todas as peças do corpo feitas pelo Blender em modo de fundo (`python -I tools/pipeline/build_modelos.py`). Cada base tem 2 arquivos (alto e baixo), comprimidos com meshopt, com esqueleto, peças por encaixe e shape keys do rosto (`boca`, `sorriso`, `bravo`, `surpresa`). O manifesto `public/modelos/manifesto.json` lista arquivo, triângulos, ossos, KB, SHA-256 e autor.
- A galeria tem as vistas "GLB: 5 bases" (frente: GLB; atrás: esculpido), "Rostos" (24 monstros sorteados, com close) e "Moradores e chefes", mais as opções "Modelos GLB (Blender)" e "Silhueta".

**Números medidos**

| Arquivo | Triângulos (corpo + maior peça de cada encaixe) | Ossos | KB |
| --- | --- | --- | --- |
| bipede.glb / _baixo | 10 607 / 3 745 | 27 | 282 / 179 |
| quadrupede.glb / _baixo | 9 093 / 3 336 | 27 | 217 / 146 |
| cauda.glb / _baixo | 10 686 / 3 793 | 22 | 268 / 169 |
| nuvem.glb / _baixo | 10 683 / 3 790 | 21 | 275 / 170 |
| lesma.glb / _baixo | 10 678 / 3 784 | 21 | 276 / 173 |

- Rostos: 1000 genomas simulados dão pelo menos 95% de assinaturas de rosto diferentes; os 17 moradores e chefes, todos diferentes.
- Montagem GLB: 1000 genomas simulados dão pelo menos 99% de montagens diferentes. Montar um monstro a partir do GLB leva cerca de 90 ms (o esculpido alto, cerca de 600 ms no Worker).
- Galeria com 10 monstros (GLB), Chrome sem janela com GPU: 60 quadros por segundo (limite da tela).

**Aprovação do dono (em aberto)**

- [ ] Galeria, vista "Rostos": cada monstro tem um rosto diferente e bonito. "🎲 Sortear rostos" mostra outros 24.
- [ ] Galeria, vista "Moradores e chefes": cada morador e cada chefe tem o próprio rosto.
- [ ] Galeria, vista "Comparar": o modelo GLB (direita) fica melhor ou igual ao esculpido (meio).
- [ ] Galeria, vista "GLB: 5 bases" com "Silhueta": cada base se reconhece só pelo contorno.
- [ ] No jogo (depois da integração): os monstros usam o GLB e, sem o arquivo, caem para o esculpido sem erro.

## 24. Alicerce: FPS antes e depois da divisão do game.ts (fase 35)

Notebook com placa integrada (Intel Iris Xe), Chrome sem janela com GPU (`--enable-gpu
--ignore-gpu-blocklist --use-angle=d3d11`), 1366×768, qualidade Média, `tests/browser/perf_fps.py`.
"Antes" é a `main` (commit fbe0e91) e "depois" é a branch da fase 35. As duas versões ficaram no ar
ao mesmo tempo e foram medidas alternadas, seis vezes cada (A B A B, depois B A), com outros agentes
usando a máquina. Por isso há quedas soltas nas duas colunas.

| Cena | FPS mediano: antes → depois | Mínimo (mediana): antes → depois | Chamadas | Triângulos |
| --- | --- | --- | --- | --- |
| Clareira | 60 → 59 (média das 6: 56,3 → 58,7) | 48 → 52 | 437 → 436 | 325 mil → 323 mil |
| Aldeia do Vale com todas as obras, fim de tarde | 60 → 59 (56,2 → 56,3) | 54 → 57 | 541 → 541 | 336 mil → 334 mil |
| Defesa da Vila Geada | 60 → 60 (58,2 → 60,0) | 60 → 60 | 471 → 471 | 177 mil → 175 mil |
| Luta com o Guardião do Vale | 60 → 60 (57,8 → 57,2) | 58 → 58 | 492 → 492 | 297 mil → 296 mil |
| 8 selvagens em volta | 60 → 60 (60,0 → 57,5) | 57 → 60 | 472 → 470 | 391 mil → 390 mil |

Resultado: **sem perda na Média**. As diferenças ficam dentro do ruído da máquina carregada, e a
média das seis medidas sobe em três cenas e cai em duas. O que a placa desenha é o mesmo: chamadas
e triângulos iguais. Por quadro, a divisão acrescenta só a passada pela lista de sistemas (hoje um
sistema, a qualidade automática, que já rodava antes).

Orçamento de desempenho: a partir desta fase, `tests/browser/smoke26_orcamento.py` reprova se uma
dessas cenas passar do limite de `tests/browser/orcamento.json` (medida + 25%; memória JS + 40%).

- [x] `game.ts` com menos de 1500 linhas (~580); smokes 07 a 26 e a conferência do build publicado: 21/21 (702 verificações).
- [x] `window.__mer` ausente no build publicado (conferido no navegador e no pacote).

## 25. Fase 28: animação de habilidades e efeitos visuais (EFEITOS)

Página de teste: `efeitos.html` (entrada extra do Vite; `?q=baixa|media|alta`, `?fundo=clareira|pantano|masmorra`, `?bloom=0|1`, `?reduzir=1`). Cada botão dispara um efeito; "Tempestade" solta um efeito a cada 0,12 s em volta de 8 selvagens. Smoke: `tests/browser/smoke28_efeitos.py` (com GPU mede FPS e chamadas; sem GPU o FPS vira informação). Medidas e API no `docs/planos/fase-28.md`, seções 6 e 7.

- [ ] Cada magia (6 elementos × golpe, investida, área, projétil, buff): o preparo converge no ponto de saída, o impacto sai no quadro em que o golpe acerta (não no comando) e o fim se dissolve; a cor do elemento se reconhece, sem mancha branca.
- [ ] Habilidades sem elemento (ramos de corpo): estalo e poeira sem brilho (não acendem o bloom).
- [ ] As 15 reações: cada uma se reconhece sem ler o texto (vapor sobe, lama fica no chão pelo tempo do campo, tempestade com raio, cristal com lascas, eclipse que implode...).
- [ ] Aparar perfeito: faísca e anel entre os dois; guarda: estalo menor, sem brilho.
- [ ] Esquiva perfeita: três fantasmas do monstro, fita e vinheta azulada na câmera lenta. Com "Reduzir movimento": sem vinheta, um fantasma só, clarão fraco.
- [ ] Postura quebrada: cacos e estrelas girando sobre a cabeça pelo tempo da quebra.
- [ ] Aviso do chefe: aparável (anel dourado que fecha no alvo), esquivável (vermelho, setas; em linha vira faixa do chefe até o alvo), área (laranja com listras) e o lampejo sobre a cabeça do chefe.
- [ ] Chefes novos: névoa da Brumagoa (some quando ela aparece), voo e pouso do Altaneiro, guarda quebrada e fúria do Grilhão, escudo em hexágonos e espelhos da Lumiara (cada pilar some quando o reflexo quebra).
- [ ] Média: 60 FPS com os 8 selvagens e a tempestade; Baixa nunca abaixo de 30.
- [ ] Alta: ondas de calor perto de labareda, brasa e fúria; na Média não aparecem.

Conferido em jogo (`tests/browser/smoke28_efeitos_jogo.py`, caixa de areia, Média com bloom, Iris Xe):

- [x] O sistema `efeitos` liga sozinho: qualidade do motor igual à das configurações e, na Média, sem passe de calor.
- [x] Bola de Fogo num Rasteiro: as formas do impacto aparecem no quadro do clipe (7 formas vivas).
- [x] Reação vapor no selvagem: nuvem de vapor em volta dele.
- [x] Aparo perfeito, esquiva perfeita (3 fantasmas do monstro e vinheta da câmera lenta) e aviso aparável (anel dourado que fecha).
- [x] Seis voltas de tudo: depois de 6 s o motor volta a zero; materiais (12) e programas de shader (58) não crescem; sem erro de página.
- [ ] Na captura da magia o selvagem fica entre a câmera e o herói e tapa o efeito; conferir olhando no jogo.

## 26. Voo, fase 30: roteiro completo (segunda passada, VOO)

Plano e números em `docs/planos/fase-30.md`. Regras em `src/systems/flight.ts` e `src/systems/correntes.ts`;
câmera em `src/entities/cameraVoo.ts`. Testes: `tests/flight.test.ts` e `tests/voo30.test.ts`.
Página de teste: `voo.html` (Planalto dos Ventos, pilares com correntes, monstro Bípede com asas).
Smoke: `tests/browser/smoke30_voo.py` (mede na página, em tempo de simulação).

Automáticos (passam):

- [x] Fôlego só cai no ar, recupera 2 s por segundo no chão e zera em 4 s (Velocidade 0), 8 s (10) e 12 s (20 ou mais). No navegador: 4,0 s para zerar e 2,0 s para encher.
- [x] Horizontal no ar até 8 m/s, subida somada (batida, vento e corrente) até 3 m/s e teto de 10 m (nunca sobe acima dele; sobre chão que desce, só desce), nas 5 bases, com Velocidade 200 e a corrente mais forte. No navegador: 8,0 m/s, 3,0 m/s e 10,0 m.
- [x] Voo não começa sem asas, em luta de chefe, na Fenda, no ringue nem desmaiado; aparece o aviso uma vez por tentativa (no navegador, os cinco casos).
- [x] Selvagem de perto acerta o voador até 3 m; golpe no ar ×0,75; magia no ar ×1,25 da energia; o golpe do jogador voando só alcança alvo no chão a até 3 m.
- [x] Regressão: corrida = andar × 1,7 (10,2 m/s com andar de 6) e um toque no pulo sobe 1,5 m, com ou sem asas.
- [x] Corrente do pilar: planando, o monstro sobe sozinho e fica entre 8 e 10 m sem gastar fôlego; em combate, gasta 1 s por segundo; com fôlego zero, não segura.
- [x] Pouso suave: toca o chão a 0,8 m/s (com fôlego) ou 2 m/s (sem fôlego), sem o baque do pulo.
- [x] Câmera: afasta até 4 m e abre o campo de visão até 8° com a velocidade; com "Reduzir movimento", campo de visão e inclinação zerados.
- [x] Toque: segurar o botão Pular decola; o botão mostra Voar/Subir e o anel de fôlego.

Integração no jogo de verdade (smoke `tests/browser/smoke30_voo_jogo.py`, 50 verificações, build de teste), conferido no jogo:

- [x] Jogo novo, monstro sem asas no Planalto dos Ventos: o voo não é permitido, segurar o pulo só pula e a barra de fôlego fica escondida.
- [x] Asas entram pelo caminho da mutação (modelo, escala e barra de ações refeitos): a barra de fôlego aparece e segurar o pulo decola (salto, decolagem, voo); voando, a subida não passa de 3 m/s e o fôlego cai.
- [x] Câmera de voo no jogo: afasta no ar e volta ao normal no chão (campo de visão de volta a 60°); o botão do toque vira Subir no ar e volta a Pular no chão.
- [x] Corrente de um pilar de verdade (blocos carregados pelo mundo): o monstro decola ao lado do pilar, solta o botão e sobe sozinho até ficar planando entre 8 e 10 m; subindo, nunca passa de 10 m; fora de combate o fôlego não cai; a barra de fôlego e o botão do toque ganham o selo da corrente.
- [x] Lá em cima, um selvagem caçando por perto põe o voo em combate (a corrente passa a gastar fôlego) e o golpe (tecla 1) não alcança o selvagem lá embaixo (vida igual).
- [x] Saindo da coluna, plana até o chão e o pouso é suave (sem o baque do pulo); no chão o fôlego enche de novo; o modelo inclina no máximo 0,35 rad; o vento do voo para o som fica entre 0 e 1.
- [x] Luta de chefe (Guardião do Vale): voo proibido com o aviso "Sem voo em luta de chefe." e segurar o pulo não decola; no fim da luta o voo volta.
- [x] Fenda 1: voo proibido com o aviso "Sem voo na Fenda." e segurar o pulo não decola.
- [x] Pose (clipes da fase 27): subindo, o modelo toca o clipe "voar" (braços no ritmo das asas); planando, o clipe "planar" (braços abertos); no pulo comum continua o "noAr".
- [x] O sistema de voo (`src/jogo/sistemas/voo.ts`) fica ligado o começo ao fim, sem erro na página.
- [x] Dentro da Toca (lugar fechado da fase 31): voo proibido com o aviso "Sem voo em lugar fechado." e segurar o pulo não decola; saindo, o voo volta.

Em jogo, com o dono (o número final de tuning é dele). Abra o jogo (ou `voo.html` para as medidas). No jogo, um monstro precisa de asas nas costas (mutação ou evolução) e de base que voe (Bípede ou Nuvem):

1. Chão: ande e corra. Nada mudou no chão (corrida e pulo iguais aos da v3).
2. Decolar: pule e segure Espaço (ou A no controle, ou o botão Pular no celular). Em 0,25 s no ar o monstro decola com uma batida e um anel de poeira; a barra de fôlego começa a esvaziar.
   - [ ] A decolagem é clara e não sai num pulo comum (um toque rápido só pula).
3. Subir até o teto: segure. Sobe a 3 m/s e para a 10 m do chão.
   - [ ] O teto parece um limite natural, não uma parede.
4. Planar: solte. As asas abrem e param de bater; desce devagar (1,5 m/s). Segure de novo: volta a subir.
   - [ ] Planar é gostoso de controlar; 8 m/s na horizontal parece bom.
5. Fôlego: voe até acabar. Aviso "Sem fôlego"; desce a 4 m/s e pousa sem dano. No chão, enche em metade do tempo do voo.
   - [ ] 4 s de base é pouco ou muito? Anote o número que achar melhor (hoje: 4 s + 0,4 s por Velocidade, teto 12 s).
6. Pouso: toque o chão planando. O monstro amacia no último metro, sem o baque do pulo.
   - [ ] O pouso parece suave.
7. Corrente: no planalto, vá até um pilar de pedra (a espiral de poeira mostra a coluna). Decole perto dele e solte o botão.
   - [ ] O monstro sobe sozinho até perto do teto, a barra fica azul e não gasta.
   - [ ] Com um selvagem perto (em combate), a corrente ainda sobe, mas a barra gasta.
8. Beira do terraço (botão "Beira do terraço" na página): saia voando. O monstro plana até voltar a 10 m do chão de baixo.
   - [ ] Dá vontade de pular de terraço em terraço.
9. Câmera: voando rápido, a câmera se afasta e o campo de visão abre um pouco; nas curvas, inclina de leve.
   - [ ] Ligue "Reduzir movimento" (Configurações, ou o botão da página): sem campo de visão que pulsa, sem inclinação, sem rastros nas asas. Nada enjoa.
10. Bloqueios: em luta de chefe, na Fenda, no ringue, na água e caído, segurar o pulo no ar mostra o aviso e o monstro só cai.
11. Combate: voando a mais de 3 m, o selvagem de perto erra ("Voou alto!"); abaixo disso, acerta. O golpe no ar sai mais fraco e a magia custa mais.
    - [ ] O voo não vira fuga fácil nem esconderijo.
12. Celular: o botão Pular mostra "Voar" no ar, "Subir" voando, o anel de fôlego e o selo "Corrente".
    - [ ] Dá para voar com um dedo só no botão e o outro no joystick.
13. Desempenho: voando pelo planalto, 60 FPS na Média (medido: 60,2 FPS, 57 chamadas de desenho na página de voo, Intel Iris Xe).

## 27. Movimento do corpo por clipes e troca de modelo sem vazamento (fase 27, ARTE)

Plano e tabela de clipes e eventos em `docs/planos/fase-27.md`.

- [x] Cada base tem todos os clipes (estado, combate RPG, 6 emotes): `tests/animacaoClipes.test.ts`.
- [x] Transição sem salto: nenhuma ponta de osso anda mais de 0,15 m por quadro entre estados de locomoção
  (5 bases × motor puro e mixer) nem no monstro inteiro passando por parado, andar, correr, nadar e no ar.
- [x] Pés: menos de 0,05 m de deslize por passo (bípede e quadrúpede a 1,1 e 2,6 m/s).
- [x] Eventos de quadro ('preparo', 'impacto', 'passo', …) disparam uma vez, no quadro certo, nos dois motores.
- [x] Escamas da Cauda sem serrilhado (padrão suavizado, ampliado e com relevo pintado; sem relevo pela normal).
- [x] GLB "longe" volta ao esculpido: o nível longe cabe em 1,8 mil triângulos (smoke19).
- [x] Troca de modelo devolve tudo: `tests/vazamentoModelo.test.ts` (esculpido, setGenome, equipamento,
  acessórios, 60 selvagens diferentes), caso GLB em `tests/glbModelos.test.ts` e, no navegador, o smoke19 troca as 5 bases
  4 vezes e o `renderer.info.memory` volta ao mesmo valor. Causas corrigidas: textura dos ossos sem dispose,
  geometria do equipamento e dos acessórios, cache de olhos sem limite (rostos únicos) e cache de geometria do GLB sem limite.

FPS (Média, `tests/browser/perf_fps.py` com GPU, 1366×768), medido com a máquina cheia de outros agentes
rodando suítes ao mesmo tempo: as duas versões ficam bem abaixo de 60 e variam muito de uma rodada para outra.
"Antes" é a branch de integração sem a fase 27 (7ac71ac); seis rodadas alternadas (A B A B B A).

| Cena | FPS mediano: antes (3 rodadas) | depois (3 rodadas) | Média: antes → depois |
| --- | --- | --- | --- |
| Clareira | 36, 35, 27 | 58, 19, 38 | 32,7 → 38,3 |
| 8 selvagens em volta | 39, 27, 35 | 30, 20, 47 | 33,7 → 32,3 |

Resultado: sem diferença acima do ruído. Chamadas e triângulos iguais nas duas versões. Custo de CPU do
`animate()` de 8 monstros (microteste no Node, 600 quadros, mediana de 7): 0,29 → 0,52 ms por quadro numa
medida e 0,95 → 0,98 ms na outra, ou seja, no pior caso +0,03 ms por monstro, muito abaixo dos 16,7 ms do quadro.
A meta de 60 FPS precisa ser conferida de novo numa máquina sem carga (o dono ou o fim da integração).

- [ ] Galeria, vista "Clipes (fase 27)": as 5 bases tocando o mesmo golpe; trocar o clipe na lista.
- [ ] No jogo (depois da integração): golpes L/P, aparo e esquiva com o corpo se mexendo no tempo do som.

## Fase 39: idiomas, acessibilidade, save em arquivo e PWA (IDIOMAS)

Plano, decisões de nomes e exceções em `docs/planos/fase-39.md`.

- [x] Nenhum texto visível no código fora dos arquivos de tradução (varredura de todo o `src`, exceções
  justificadas, nenhuma em `src/ui` e `src/jogo`): `tests/i18n.test.ts`.
- [x] pt-BR, inglês e espanhol com as mesmas 3415 chaves, os mesmos `{parâmetros}` e plurais:
  `tests/i18n.test.ts` e `node tools/i18n/conferir.mjs`.
- [x] Troca de idioma ao vivo, sem recarregar: tabelas de dados (teste) e telas abertas, HUD, pausa,
  placas dos moradores no mundo e tela de slots (smoke39).
- [x] Primeira vez na língua do sistema; configurações antigas ganham os campos novos.
- [x] Cada modo de daltonismo passa o contraste (WCAG 3:1) e a separação das cores depois da simulação:
  `tests/daltonismo.test.ts`.
- [x] Legenda de som aparece quando o motor de som toca o aviso de golpe (smoke39) e não aparece na pausa.
- [x] Save: exportado em .json e importado de volta por arquivo; arquivo vazio, grande, quebrado, de outro
  programa ou de versão mais nova mostra o motivo; slot ocupado pergunta antes.
- [x] Celular em pé (390 px) em inglês e espanhol: título, Configurações e slots sem texto cortado ou fora da tela.
- [x] Botões de toque arrastados ficam no lugar depois de recarregar.
- [x] PWA: service worker só com `?sw=1` no build de teste; sem rede (`set_offline`) o jogo abre e roda.
- [ ] Conferir no aparelho: vibração de verdade num celular Android e num controle com motor (o navegador
  sem janela não vibra; o teste confere só a decisão de vibrar).
- [ ] Conferir no aparelho: "Instalar app" no Chrome do celular e o aviso "Versão nova" depois de publicar
  uma versão seguinte.
