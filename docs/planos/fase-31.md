# Fase 31: mapa maior, em blocos, com dinâmica (plano do agente MAPA)

Este plano fecha a fase 31 do `CONTRATO.md` junto com os complementos da seção 14: dois biomes novos, cavernas e masmorras curtas com quebra-cabeças, interior das casas, a Toca do monstro e os eventos do mundo.

## 1. Ponto de partida (verificado no código em 2027-01-01)

Uma passada anterior já deixou pronta a base da fase 31. O que existe e funciona:
- Mapa de 1024 m (`DEFAULT_WORLD.size`), com o centro de 480 m idêntico à v3 (teste em `tests/mapa.test.ts`, com uma cópia do campo da v3 como referência).
- Blocos de 64 m (`src/world/chunks.ts`), malha por bloco com saia (`src/world/chunkTerrain.ts`), Web Worker (`src/render/chunkWorker.ts`), 3 níveis de detalhe (32, 16 e 8 segmentos), cache LRU de 120 malhas e o `ChunkStreamer` ligado ao jogo.
- Ecologia por setor de 256 m (`src/systems/ecologia.ts`), quatro totens novos e a exploração migrada da v3.

O que faltava, e foi o trabalho desta passada:
- As medições de navegador (FPS, chamadas de desenho, travada ao cruzar um bloco), que o roteiro de QA marcava como pendentes. Resultado na seção 12.
- Todos os complementos da seção 14 do contrato.

## 2. Decisões de tamanho (mundo denso, não enorme)

O mapa continua com **1024 m**. A pesquisa sobre mundos abertos (seção 9) é unânime: o que dá a sensação de tamanho é a densidade de lugares com algo a fazer, não a área.

Mas o anel novo (de 240 m a 512 m do centro) quase não tinha chão útil:
- a cordilheira da v3 descia ao longo de 160 m;
- a borda nova começava em 410 m.

Sobravam uns 10 a 50 m de vale por lado. A mudança é só fora dos 480 m:

| Número | Antes | Agora | Por quê |
| --- | --- | --- | --- |
| Descida da cordilheira da v3 | 240 → 400 m | 240 → 340 m | libera 60 m de chão no anel |
| Início da borda do mapa | 0,80 × 512 = 410 m | 0,88 × 512 = 451 m | mais 40 m de vale antes da parede |
| Faixa útil do anel | ~10 a 50 m | ~110 m | cabem os dois biomas novos e as masmorras |

Regra de densidade adotada: do ponto onde o jogador está, ele deve ver outro lugar com função (totem, entrada de masmorra, ninho, arena, aldeia) ou chegar a um em menos de 30 s de corrida (10,2 m/s, cerca de 300 m). O teste `tests/mapa31.test.ts` mede o maior vão entre lugares no anel.

## 3. Biomas novos

Os dois ficam no anel, fora dos 480 m da v3: por isso o centro continua idêntico.

O tipo `BiomeId` (3 biomas) fica como está, porque o jogo usa `Record<BiomeId, …>` em clima, música, missões, veios e save, e o `game.ts` está sendo dividido agora. Entra um tipo maior, `BiomaId = BiomeId | 'pantano' | 'planalto'`, com a função `world.biomaAt(x, z)`. Cada bioma novo tem um "bioma-pai" (`verdejante` nos dois): o `biomeAt` antigo devolve o pai, então todo o código atual continua coerente (clima, selvagens, música) até a integração trocar para o `biomaAt`.

### Pântano: Brejo das Brumas (leste)

- **Onde:** máscara `x > ~320 m`, faixa de `z` entre -190 e 60, com borda ondulada por ruído.
- **Relevo:** chão quase plano entre -1 e 1,8 m. Cerca de 30% fica abaixo da água, formando poças e canais rasos que dá para atravessar nadando. Nenhuma parede íngreme.
- **Cor:** verde-oliva escuro, lama marrom, musgo nas margens.
- **Temperatura base:** 24 °C, úmido.
- **Névoa:** 0,65 (a distância da neblina cai para 45% de dia e 30% à noite), com cor verde-acinzentada.
- **Cenário:** árvores mortas, cogumelos gigantes e juncos.
- **Veio:** Musgo do Brejo.

### Planalto de vento: Planalto dos Ventos (oeste)

- **Onde:** máscara `x < ~-300 m`, faixa de `z` entre -180 e 50.
- **Relevo:** mesa a cerca de 24 m, em terraços de 3 m (inclinação menor que o limite de subida do corpo, 1,5).
- **Cor:** capim dourado, pedra ocre nos degraus.
- **Temperatura base:** 14 °C, mais o frio da altitude (cerca de 8 °C em cima).
- **Vento:** multiplicador 2,4 sobre o vento do mundo (no pântano é 0,35; nos biomas antigos, 1). Isso soma à subida do voo da fase 30 e alimenta o som.
- **Cenário:** pilares de pedra esculpidos pelo vento e capim alto.
- **Veio:** Pedra-Vento.

### Para o agente SOM (clima e som desejados)

| Bioma | Clima | Ambiente sonoro desejado |
| --- | --- | --- |
| Pântano | Névoa quase sempre; garoa 35% do tempo, chuva 20%; noite mais escura (névoa sobe). | Coaxar grave e espaçado (2 a 6 s), borbulhas de lama, zumbido de insetos à noite, gotas caindo na água, pássaro distante de dia. Passos: lama (chapinhado curto). Vento quase ausente. Música: tom menor, lenta, com pedal grave. |
| Planalto | Céu limpo 60% do tempo; rajadas fortes a cada 60 s (regra do `vento.ts`); às vezes tempestade de poeira leve. | Vento contínuo com assobio que sobe e desce com a força (`ventoEm`), rajadas com estalo de capim, sinos de pedra (pilares ocos) raros, ave de rapina longe. Passos: capim seco e pedra. Música: aberta, com notas longas e intervalo de quinta. |

A força do vento e a névoa por posição saem de `atmosferaEm(world, x, z, clock)` em `src/world/regioes.ts`. O som pode ler daí.

## 4. Lugares novos (`src/data/lugares31.ts`)

Todos têm posição fixa e teste de "dentro do mapa, com folga de 20 m da borda, em terra firme, com inclinação baixa e longe de outros lugares".
- **2 totens novos:** um no pântano e um no planalto. Total: 12.
- **6 entradas de masmorra:** uma em cada bioma (3 antigos e 2 novos) e uma ruína no anel norte.
- **4 arenas reservadas** para o agente RPG: 2 no mundo e 2 dentro de masmorras, com posição e raio.
- **A entrada da Toca do monstro**, perto da Clareira.
- **Ninhos** (eventos).

Os blocos do anel não põem árvore nem pedra em cima desses lugares: o `chunkProps` consulta o círculo reservado de cada um.

### Arenas reservadas para o agente RPG

| Id | Onde | Centro | Raio | Observação |
| --- | --- | --- | --- | --- |
| `arenaPantano` | mundo, Brejo das Brumas | ver `ARENAS_31` | 18 m | Chão plano e seco no centro, poças em volta: dá para um chefe de água ou veneno. |
| `arenaPlanalto` | mundo, Planalto dos Ventos | ver `ARENAS_31` | 18 m | Topo de terraço, vento forte: dá para um chefe de vento que empurra. |
| `arenaForno` | masmorra Forno Antigo, sala final | local (0, -10) | 7 m | Sala de 16 × 16 m, fechada até o quebra-cabeça ser resolvido. |
| `arenaEstelar` | masmorra Observatório Caído, sala final | local (0, -8) | 7 m | Sala de 16 × 16 m, com luz e sombra. |

As coordenadas exatas estão em `src/data/lugares31.ts` (`ARENAS_31`), e o teste garante que cada arena do mundo é plana o bastante e que cada arena de masmorra cabe na sala.

## 5. Masmorras curtas com quebra-cabeças

### Formato

- Cada masmorra é um **espaço** próprio: uma grade de ladrilhos de 2 m, escrita como texto no arquivo de dados (`src/data/masmorras.ts`), com coordenadas locais centradas em (0, 0).
- O jogo troca o chão (`heightAt`, `limit`, `resolve`) pelo do espaço ao entrar, do mesmo jeito que a Fenda já é uma cena à parte.
- Duração-alvo: de 4 a 8 minutos. São de 2 a 4 salas, 1 ideia principal e 1 variação.
- Tudo é resolvível com o que há dentro: uma **fonte elemental** dá uma carga do elemento, então o jogador não depende da afinidade do monstro. Quem tem magia daquele elemento pode usá-la direto (atalho).

### Peças

| Símbolo | Peça | Regra |
| --- | --- | --- |
| `#` | parede | bloqueia |
| `.` | chão | livre |
| `S` | entrada/saída | onde o jogador aparece |
| `L` | alavanca | alterna ligada e desligada quando o jogador a usa ao lado |
| `P` | placa de pressão | apertada enquanto o jogador ou um bloco está em cima |
| `B` | bloco | empurrado um ladrilho por vez, não passa por parede, porta, outro bloco nem buraco |
| `D` | porta | abre quando a condição dela é verdadeira (lista de placas e alavancas) |
| `~` | fosso ou água funda | bloqueia até virar ponte (elemento) |
| `G` | parede de gelo | some com fogo |
| `V` | cipó | some com fogo |
| `R` | laje de terra | com terra, ergue uma ponte sobre o fosso ligado |
| `T` | turbina | com vento, abre a comporta ligada |
| `C` | cristal apagado | com luz, acende e abre a porta de luz ligada |
| `F` | fonte elemental | dá uma carga do elemento dela (uma por vez) |
| `X` | arena de chefe ou altar final | objetivo |
| `$` | baú | recompensa opcional |

**Sequência de alavancas.** Uma porta pode pedir alavancas numa ordem. Errar desliga todas, a regra "errou, reinicia" da pesquisa.

### As 6 masmorras

| Id | Nome | Bioma | Ideia | Elemento | Final |
| --- | --- | --- | --- | --- | --- |
| `grutaMusgo` | Gruta do Musgo | Verdejante | alavanca abre porta; bloco numa placa segura a outra | terra (ponte) | altar com baú |
| `cavernaCristal` | Caverna Cristalina | Gélido | derreter gelo para liberar um bloco; dois blocos em duas placas | fogo | altar com baú |
| `fornoAntigo` | Forno Antigo | Brasa | sequência de 3 alavancas; cipó queimado | fogo e terra | **arena de chefe** |
| `cisternaBrejo` | Cisterna Afogada | Pântano | placa que só segura com bloco; ponte de terra sobre a água | terra | altar com baú |
| `fendaVentos` | Fenda dos Ventos | Planalto | turbinas abrem comportas; bloco numa placa | vento | altar com baú |
| `observatorio` | Observatório Caído | Gélido, anel norte | cristais de luz e sequência de alavancas | luz | **arena de chefe** |

Critério próprio: um **resolvedor** (busca em largura sobre o estado: posição do jogador, blocos, alavancas, cargas e obstáculos destruídos) usa as mesmas funções da regra do jogo e prova, em teste, que cada masmorra chega ao final só com o que tem dentro. O teste também garante que nenhuma chega ao final sem passar pelo quebra-cabeça: com as portas travadas, o final fica inalcançável.

### Progresso no save

`session.mundo.masmorras[id] = { feita, bau }`. O estado do quebra-cabeça não é salvo: as salas são curtas e reiniciam ao entrar. Masmorra feita abre com as portas abertas.

## 6. Interior das casas das aldeias

- Cada aldeia tem 4 casas (posição e porta já definidas em `buildVillage`, com ângulos 0,4 / 1,9 / 3,3 / 4,6).
- `casasDaAldeia(v)` devolve as mesmas posições, como regra pura.
- `interiorDaCasa(v, i)` gera o interior: um espaço redondo de 7 m com cama, mesa, baú e lareira ou fogareiro, conforme o bioma. Os móveis variam pela semente da casa e são sempre os mesmos para a mesma casa.
- A porta fica de frente para o centro da aldeia, como no modelo 3D.
- Entrar pela porta (a até 1,6 m dela) troca o chão para o interior.

## 7. A Toca do monstro

- A entrada é uma gruta perto da Clareira, numa posição livre de cenário (teste).
- Dentro, uma sala de 12 × 10 ladrilhos de 1 m, com:
  - uma porta;
  - paredes que aceitam peças de parede;
  - chão que aceita móveis e tapetes.
- **Catálogo:** 24 peças. Cada uma tem:
  - tamanho (largura × fundo);
  - camada (tapete, móvel ou parede);
  - origem (achado, forja ou troféu);
  - custo em itens que já existem no jogo, ou uma condição, como chefe vencido ou masmorra feita.
- **Regras puras:**
  - a peça cabe na sala;
  - não sobrepõe outra da mesma camada (o tapete fica embaixo de móvel);
  - peça de parede só fica encostada na parede;
  - a porta e um caminho livre da porta até a cama ficam sempre abertos;
  - no máximo 40 peças.
- **Conforto:** soma das peças, com bônus por variedade, limitado a 100. Vira um bônus de descanso quando o jogador dorme na Toca (a regra está pronta; o efeito no jogo é integração).
- **Save:** `session.mundo.toca = { pecas: [{ peca, x, z, rot }], guardadas: { peca: n } }`. Save antigo sem o campo abre com a Toca vazia e a cama de palha inicial.

## 8. Eventos do mundo e ecologia

Tudo é função pura de (semente, dia ou relógio), sem dado novo no save, exceto o que o jogador colheu (que já vai em `session.harvested`).

- **Chuva de meteoros.**
  - Em 1 de cada 4 dias (sorteio pela semente e pelo dia), entre 21h e 3h, num setor de 256 m do anel ou do centro.
  - Caem de 3 a 5 meteoros em terra firme, longe de aldeias. Cada um deixa um veio de **Minério Estelar** (item novo, raro) que dura 2 dias do jogo.
  - A id é `meteoro-<dia>-<n>`, então a colheita vai no save como qualquer veio.
- **Migração de selvagens.**
  - A regra de borda dia/noite continua.
  - Entra a migração de bando: a cada 3 dias, um bando de 4 a 6 selvagens de um bioma cruza para um bioma **vizinho** por uma rota de pontos, andando ao longo do dia.
  - A lista de vizinhos é um dado (`VIZINHOS`), e um teste confere, amostrando o mapa, que cada par declarado se toca de verdade.
- **Ninhos.**
  - Pontos fixos por bioma (2 em cada). Cada ninho tem ovos quando está "ativo", num ciclo de 5 dias com 3 dias ativos.
  - Enquanto tem ovos, fica guardado por um adulto agressivo.
  - Pegar o ovo marca o ninho como colhido até o próximo ciclo. A chave fica em `harvested`.
- **Ecologia determinística.** Mesma semente e mesmo dia dão o mesmo resultado. A migração só vai para bioma vizinho (teste).

## 9. Selvagens novos (dados; a arte é do agente ARTE)

São 4 espécies, 2 por bioma novo, cada uma com **rosto próprio**.
- O campo `rosto` descreve, em dados: formato e número de olhos, pupila, boca, dentes e marcas.
- O teste garante que, entre as 4, cada par difere em pelo menos 5 campos do rosto. O vocabulário segue o genoma de rosto do agente ARTE (`docs/planos/rostos.md` no ramo dele).

| Id | Nome | Bioma | Base | Elemento | Cor (corpo / detalhe) | Rosto |
| --- | --- | --- | --- | --- | --- | --- |
| `lodoso` | Lodoso | Pântano | lesma | água | verde-lodo / bege | olhos altos e salientes (de sapo), pupila horizontal, boca larga sem dentes, pintas nas bochechas |
| `brumeiro` | Brumeiro | Pântano | cauda (corpo de serpente) | sombra | cinza-azulado / lilás | 4 olhos pequenos em losango, pupila em fenda, boca fina com 2 presas, máscara escura |
| `ventania` | Ventania | Planalto | nuvem, com asas | vento | areia / azul-céu | olhos grandes redondos voltados para a frente (de coruja), bico curto, penacho na testa |
| `rochedo` | Rochedo | Planalto | bípede | terra | ocre / musgo | olhos fundos sob uma sobrancelha de pedra, boca quadrada com dentes retos, rachaduras na face |

## 10. Renderização

- **Bioma novo no terreno.** A cor por vértice vem da mistura dos 5 biomas. O worker já constrói com a cor, então nada muda no streamer.
- **Cenário novo:**
  - `arvoreMorta`, `cogumelo` e `pilarVento` são `PropKind`s novos, com forma perto e longe em `scenery.ts`;
  - os juncos e o capim entram como decoração (`DecorKind` `junco` e `capim`).
- **Travada ao cruzar um bloco.**
  - Antes, o streamer refazia todos os `InstancedMesh` de cenário e descartava os materiais a cada bloco novo. Descartar o material pode obrigar o navegador a compilar o shader de novo.
  - A ideia era guardar os materiais em cache e limitar a recontagem a uma vez a cada 250 ms. A medição mostrou que não é preciso: com o cenário novo, o pior quadro perto de uma troca ficou em 20 a 33 ms e não houve nenhuma travada acima de 50 ms (seção 12). O streamer ficou como estava.
  - A página `mundo.html` faz a medição e o smoke `tests/browser/smoke31_voo.py` a confere.
- **Névoa por região.** O novo `GameRenderer.setRegiao(atm, blend)` escurece a neblina e a aproxima no pântano; no planalto, deixa o céu mais claro.
- **Espaços (masmorra, casa, Toca).**
  - `src/render/espacoRender.ts` monta um `THREE.Group` a partir da grade: chão, paredes por `InstancedMesh`, portas, alavancas, placas, blocos, obstáculos e móveis.
  - Ele atualiza só o que muda (porta, alavanca, placa, bloco).

## 11. API de integração (para quem liga ao `game.ts`)

Tudo abaixo existe e está testado.

**Ligado ao jogo na onda de integração** (sobre a divisão da fase 35):
- A parte `src/jogo/mapa31.ts` (`Mapa31Part`) tem os métodos que as outras partes chamam. O estado fica em `jogo.mapa31` (`EstadoMapa31`), criado pelo sistema `src/jogo/sistemas/mundo31.ts`, que chama `atualizarMapa31` a cada quadro.
- Mudanças pequenas nas partes de outras áreas, todas marcadas com "Fase 31":
  - `aldeias.ts`: dentro de um espaço, só as peças dele interagem; as portas e os ovos entram depois dos moradores; os veios de meteoro entram na busca de veios; o tipo de interação novo `mapa31`;
  - `heroi.ts`: chão, colisão e câmera do espaço; sem voo e sem vento dentro; bônus de descanso da Toca;
  - `fluxo.ts`: o save guarda a porta quando o jogador está dentro;
  - `montagem.ts`: os círculos reservados na lista `clear`, a colisão das bocas e o sorteio de espécie por `biomaMigratorioEm`;
  - `combate.ts`, `quests.ts` e `journalScreen.ts`: o bioma pai nas tabelas da v3;
  - `game.ts`: o campo `mapa31`, a parte na lista, o nome do lugar no HUD, a sombra no chão do espaço e a camada de rótulos escondida dentro.
- Como um espaço funciona no jogo:
  - ele fica em coordenadas locais em volta de (0, 0); o jogador vai para lá;
  - o chão e as paredes são os do espaço;
  - a cena do mundo é escondida a cada quadro, e `GameRenderer.setInterior` tira o céu e a neblina;
  - os selvagens de fora somem e não nascem enquanto o jogador está dentro;
  - ao sair, tudo volta e o jogador aparece na porta.
  - Se outra regra o leva para longe (desmaio, viagem), o espaço se fecha sozinho.
- Empurrar um bloco: a colisão marca o bloco encostado; depois de 0,3 s empurrando, o bloco anda um ladrilho (`andar`).
- Elementos: as magias que o monstro tem servem como a carga de uma fonte (`usar(..., elementos)`).
- Para o agente RPG:
  - o gancho `recompensaDaMasmorra(id)` devolve o prêmio do baú e pode ser estendido;
  - as arenas de masmorra ficam nas coordenadas locais de `ARENAS_31`, que durante a visita são as mesmas do mundo, em volta de (0, 0);
  - o chão de dentro é `jogo.mapa31.espaco.chao`.

### Ao montar a cena

- `circulosReservados()` (`src/world/reservas.ts`) entra na lista `clear` que o jogo passa ao `ChunkStreamer`. Os lugares novos já ficam sem árvore pela própria geração (`reservadoFase31`); a lista só tira a decoração miúda.
- Os selvagens novos: `WILD31` (`src/data/wild31.ts`) traz espécie, base do corpo, elemento, cor e `rosto` de cada um. `selvagensDaRegiao('pantano' | 'planalto')` dá a lista por bioma novo.

### A cada quadro, no mundo aberto

```ts
streamer.update(p.x, p.z);                                   // já ligado
const atm = atmosferaEm(world, p.x, p.z, s.clock, noite);    // névoa, vento (força e direção), cores do céu
gfx.setRegiao(atm, Math.min(1, dt * 2));                     // depois de setAtmosphere, com o mesmo blend
const bioma = world.biomaAt(p.x, p.z);                       // 5 biomas: HUD, música, som (biomeAt continua dando o pai)
const ev = eventosAtivos(world, s.clock, s.harvested);       // { chuva, meteoros, veios, bando, ninhos }
```

- **HUD:** hoje o jogo mostra `BIOMES[world.biomeAt()]`, que no pântano e no planalto dá "Campos de Verdelume". Trocar por `nomeDoBioma(world.biomaAt(x, z))`, e a temperatura por `world.temperatureAt`, que já considera as regiões.
- **Veios de meteoro:** `ev.veios` usa o mesmo tipo `Vein`, com `material: 'minerioEstelar'`. Junte a eles os veios do bloco na busca de interação; `mineVein` já usa `materialDoVeio`. O `id` vai para `harvested`, como nos veios normais. `ev.meteoros` são os riscos no céu das 21 h às 3 h.
- **Espécie sorteada:** o sorteio de spawn passa a usar `biomaMigratorioEm(world, x, z, s.clock)` (`src/systems/ecologia.ts`), que devolve um `BiomaId` e, perto da borda, às vezes o de um bioma vizinho. `ev.bando` dá espécie, rota e posição de um bando em trânsito, das 7 h às 20 h a cada 3 dias.
- **Ninhos:** `ev.ninhos` são os ninhos ativos que ainda têm ovo. Quando o jogador pega o ovo, a chave `chaveOvo` vai em `s.harvested` e `s.mundo.ovos` soma 1 (o contador libera peças da Toca); o guardião aparece só enquanto o ninho está ativo.

### Entrar e sair de um espaço (masmorra, casa, Toca)

```ts
const e = entradaPerto(p.x, p.z);                            // { tipo: 'masmorra' | 'casa' | 'toca', id, x, z, nome } ou null
// masmorra:
const { estado, chao, inicio } = abrirMasmorra(e.id, s.mundo, () => jogadorTile);
const view = new MasmorraView(estado, gradeDaMasmorra(estado, () => jogadorTile));
// casa:
const casa = abrirCasa(e.id);                                // { interior, chao }; montarCasa(casa.interior) dá o Group
// Toca:
const toca = abrirToca(s.mundo);                             // { chao, inicio }; montarToca(s.mundo.toca, gradeDaToca(s.mundo.toca))
```

- O `chao` (`ChaoEspaco`) tem `heightAt`, `waterLevel` e `limit`, como o `Ground` do mundo, e mais `resolve(x, z, raio)`, que empurra o corpo para fora das paredes. Passe-o ao `player` enquanto estiver dentro.
- Enquanto dentro: esconda o `ChunkStreamer`, a água e o céu; tire a neblina. Na saída, volte o jogador para a entrada (`e.x`, `e.z`), um pouco para fora do raio.
- Para liberar: `view.dispose()` na masmorra e `liberarGrupo(grupo)` na casa e na Toca.
- No jogo, `jogo.espacoAtual` fica `{ tipo, id }` enquanto o jogador está dentro e `null` fora (o som lê daqui).

### Dentro da masmorra, a cada quadro

```ts
const t = ladrilhoDe(grade, p.x, p.z);                        // ladrilho do jogador, em índice
if (mudouDeLadrilho) jogadorTile = andar(estado, jogadorTile, dir);   // empurra bloco quando for o caso
if (apertouInteragir) usar(estado, jogadorTile, alvoAFrente, elementosDoMonstro); // alavanca, fonte, baú, obstáculo
view.sync(jogadorTile, dt);                                   // portas, alavancas, placas, blocos
if (chegouAoFim(estado, jogadorTile)) concluirMasmorra(s.mundo, id);
```

- `usar` aceita os elementos do monstro (a magia queima cipó, a terra faz ponte, o vento liga turbina, a luz acende cristal) ou a carga de uma fonte da sala. O resolvedor usa só as fontes, então toda masmorra se resolve sem depender do elemento do jogador.
- O baú: `abrirBauDaMasmorra(s.mundo, id, inventario, recompensa)` dá o prêmio uma vez só; a recompensa de cada baú fica a cargo do agente RPG.
- Lore (fase 37): `salasLore` de cada masmorra marca um retângulo de ladrilhos. Entrar nele chama `desbloquearLore(s, id)`: o salão das raízes (Gruta do Musgo) abre `masmorra:raiz` e o poço de cristal (Caverna Cristalina) abre `masmorra:cristal`. As páginas `masmorra:porta` e `masmorra:eco` o CONTEÚDO abre na porta.
- Chefes: as arenas `arenaForno` e `arenaEstelar` (`ARENAS_31`) dão a posição local e o raio na sala final.

### Salvar

- `session.mundo` é criado por `criarMundo()` em `createSession` e lido por `mundoDoSave(raw)` em `sanitizeSession` (`src/systems/save.ts`). Save sem o campo, como o da v3, abre com o mundo vazio.
- A Toca:
  - `decorar(s.mundo, inv, chefesVencidos, { peca, i, j, rot })` valida, desconta o custo e devolve o motivo quando não pode (`fora`, `sobrepoe`, `parede`, `porta`, `tranca`, `limite`, `custo`, `requisito`, `peca`);
  - `guardarPeca(s.mundo, n)` devolve a peça para `guardadas`;
  - `catalogoParaTela(...)` dá a lista para a tela de decoração;
  - `bonusDescanso(confortoDaToca(s.mundo.toca))` multiplica a recuperação ao descansar na Toca.

## 12. Critérios de aceite (resultado em 2027-01-01)

Medições de navegador: Chrome headless com a GPU de verdade (ANGLE Direct3D 11, placa integrada Intel Iris Xe), tela 1366 × 768, qualidade Média, voo a 30 m/s (três vezes a corrida) por 2,4 km da rota, passando pelos 5 biomas.

### Do contrato

- [x] Altura, bioma e temperatura iguais à v3 em todo o centro de 480 m: o teste da v3 continua (`tests/mapa.test.ts`), e `tests/mapa31.test.ts` acrescenta uma caminhada de 1 m em toda a borda dos 240 m e confere que `biomaAt` e `biomeAt` dão o mesmo bioma no centro.
- [x] Lugares, totens, arenas, entradas de masmorra, Toca e ninhos dentro do mapa, com folga, em terra seca e pouco inclinada; cada um no seu bioma e a pelo menos 25 m dos outros.
- [x] Ecologia determinística; a tabela de vizinhos é simétrica e bate com a vizinhança amostrada no mapa; a migração só vai para um bioma vizinho.
- [x] Chamadas de desenho até 600: 52 no voo (só o mundo); no jogo, 61 a 121 nos biomas novos e no anel, e 294 a 324 na aldeia inicial.
- [x] Nenhuma travada acima de 50 ms ao cruzar um bloco: 40 trocas, 0 travadas, pior quadro perto de uma troca entre 20 e 33 ms; o pior custo de CPU do streaming num quadro ficou entre 17 e 19 ms.
- [x] 60 FPS na Média: média de 59,3 a 59,7 no voo; 60 parado no pântano e no planalto, com quedas curtas a 47 a 54 quando nascem selvagens.
- [x] Até 120 geometrias de terreno no pico: 63 malhas de terreno e 66 geometrias ao todo no voo (o cache LRU segura 120).
- [x] Um save da v3 abre com o jogador no mesmo lugar (teste existente) e com `mundo` vazio (teste novo em `tests/toca.test.ts`).

### Meus

- [x] Cada uma das 6 masmorras tem solução pelo resolvedor, e nenhuma se resolve com as portas travadas. A solução também roda até a saída na página `mundo.html` (smoke).

  | Masmorra | Passos | Usos | Estados visitados |
  | --- | --- | --- | --- |
  | Gruta do Musgo | 31 | 3 | 1.022 |
  | Caverna Cristalina | 49 | 2 | 161.649 |
  | Forno Antigo | 49 | 7 | 13.641 |
  | Cisterna Afogada | 43 | 2 | 162.695 |
  | Fenda dos Ventos | 47 | 6 | 3.218 |
  | Observatório Caído | 59 | 9 | 6.911 |

- [x] A decoração da Toca vai no save e volta igual; peça inválida é descartada; save sem Toca abre.
- [x] Regras da Toca: cabe, não sobrepõe, parede só na parede, porta livre, nenhum móvel fechado, limite de 40 peças, custo e requisito.
- [x] Meteoros determinísticos (de 30 a 70 chuvas em 200 dias), em terra seca, dentro do mapa e longe das aldeias; o veio dura 2 dias.
- [x] Ninhos com ovo 3 dias em 5, guardião só enquanto há ovo, um ovo por ciclo.
- [x] As 4 espécies novas têm rosto próprio: cada par difere em pelo menos 5 campos do rosto.
- [x] Pântano e planalto existem no mapa, com cerca de 4,4 e 4,9 hectares; 30% do pântano fica abaixo da água; menos de 1% do planalto é íngreme demais para subir.
- [x] O interior de cada casa é o mesmo para a mesma casa, tem cama e fonte de calor, e todos os móveis são alcançáveis da porta.

## 13. Referências pesquisadas (sem link; só ideias de gênero)

| Fonte | Licença | O que aproveitei |
| --- | --- | --- |
| Fórum do three.js, tópicos sobre terreno infinito e LOD | texto de fórum, só leitura | A saia vertical para esconder a fresta entre níveis de detalhe (já usada) e histerese na troca de nível. |
| Tutorial "Three.js From Zero", seção de mundos procedurais | só leitura | O número de referência de cerca de 10 ms para gerar um bloco 64 × 64 na thread principal, que confirma o worker. |
| Artigo do site PulseGeek sobre costura de terreno | só leitura | Grade de tamanho fixo e regra de borda determinística (a borda vem do campo, não do bloco). Também o orçamento de streaming com pré-carga à frente (já usado: `heading`). |
| Blog da Cinevva, "open world in the browser" | só leitura | Anéis de detalhe com neblina do céu para esconder o limite de carga. Por isso a névoa do pântano encurta a vista sem custo. |
| Pacote `@interverse/three-terrain-lod` (npm) | não usado | Lido só o resumo. Não entra como dependência: o nosso streamer já cobre o caso, e o pacote é pequeno e recente. |
| Palestra de GDC 2024 sobre ruínas com quebra-cabeças ambientais (estúdio de jogos de ação) | só leitura | Mecânicas de combate e travessia que servem de ferramenta de quebra-cabeça. Por isso as magias do jogador abrem caminho. |
| Blog do Giant Bomb, introdução ao design de quebra-cabeças | só leitura | Um objeto com mais de um uso (o bloco segura placa e serve de degrau) e salas curtas e legíveis num jogo de ação. |
| Blog do Dungeonscrawl, quebra-cabeças de masmorra | só leitura | Sequência de alavancas com gabarito e "errou, reinicia". |
| Site Zarban, quebra-cabeças ambientais | só leitura | Placa que só segura enquanto há peso e sala sem objeto que distraia. |
| Site Game Developer, quebra-cabeças aninhados | só leitura | Pequenos quebra-cabeças que abrem um maior (a sala final depende das anteriores). |
| PC Gamer, "Size isn't everything in open-world games" | só leitura | Mundo menor e denso em vez de maior e vazio. |
| Artigos da GFinity e da G2A sobre escala em mundo aberto | só leitura | Lugares à vista uns dos outros e a pergunta "o que os próximos minutos têm de novo" (regra dos 30 s). |
| Site 80.lv, entrevista sobre mundos maiores nem sempre melhores | só leitura | A mesma ideia, do ponto de vista de produção. |

Nenhum código, arte, nome ou fase de jogo existente foi copiado. Os nomes, as salas e as regras são deste projeto.

## 14. O que entra no README e no CONTRATO (para o orquestrador)

- **README, arquitetura:**
  - `src/world/regioes.ts` (biomas novos);
  - `src/world/espacos.ts` (espaços internos);
  - `src/data/lugares31.ts`, `src/data/masmorras.ts`, `src/data/decoracao.ts` e `src/data/wild31.ts`;
  - `src/systems/masmorra.ts`, `src/systems/toca.ts`, `src/systems/eventosMundo.ts` e `src/systems/mundo.ts`;
  - `src/render/espacoRender.ts`;
  - a página `mundo.html`.
- **CONTRATO, fase 31:** marcar os critérios que passaram, com as medições do roteiro de QA, e citar este plano.
