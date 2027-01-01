# Fase 37: histórias e moradores

Agente: CONTEÚDO (branch `v4/conteudo`). Atos 4 e 5 com cenas de câmera e quatro finais; afinidade com os 12 moradores; diário de lore; 33 missões novas; perfil de voz de cada morador.

## 1. Referências pesquisadas (só ideias de gênero)

| Fonte | Licença | O que aproveitei |
| --- | --- | --- |
| Blog de design narrativo de Emily Short ("Beyond branching", "Storylets: you want them") | só leitura | Poucas variáveis de qualidade decidem muito: o final sai de duas contagens (fragmentos entregues e vezes que o Eco foi poupado) e de uma escolha final. Cada escolha só aparece quando as variáveis a sustentam. |
| Artigo acadêmico "Sketching a map of the storylets design space" | só leitura | Cada pedaço de história tem pré-condição clara e não se repete; as histórias dos moradores são "storylets" liberadas por corações. |
| Game Developer, "Designing side quests? Study these 7 games" e "Ghost of Tsushima: the art of compelling quest design" | só leitura | Missão secundária boa é pessoal e muda algo; evitar "traga 10 itens": cada pedido usa uma mecânica (cozinhar, vigiar à noite, escoltar, ajudar um selvagem, trazer o companheiro, vencer a Fenda). |
| Game Informer, "Side quest syndrome" | só leitura | A recompensa não é o ponto: cada pedido fecha um pedaço da história do morador. |
| Wikis de jogos de vida no campo (seções de presentes e amizade) | só leitura | Presentes em faixas (amado, gostou, neutro, não gostou), um presente por dia, repetição perde força, um dia especial por morador dobra. |

## 2. A campanha: atos 4 e 5

Tom: o mesmo dos atos 1 a 3 (frases curtas, carinho, um pouco de humor; o Velho Tomo chama o monstro de "pequeno").

**Ato 4: Os Ecos.** Com a Fenda fechada, sobra um zumbido. O Vazio deixou um Eco: uma sombra pequena e com medo. O Tomo confessa que, antes dos guardiões, havia o Círculo, um anel de pedras que equilibrava os elementos. O Círculo rachou quando ele era jovem, e ele fugiu. Cada aldeia guarda um fragmento do Círculo como herança. O monstro pede (ou não) o fragmento a cada chefe.

| Missão | Quem dá | Objetivo | Escolha |
| --- | --- | --- | --- |
| c4_silencio: O silêncio depois | Tomo | Vigiar a Fenda fechada à noite (20h às 4h) | — (cena: o Eco foge) |
| c4_circulo: O Círculo antigo | Tomo | Ler as pedras da Ruína do Oeste | — (cena: as pedras acendem) |
| c4_vale: A pedra do trigal | Trigal | Cozinhar uma Torta de mel para a mesa da colheita | O fragmento fica no Vale ou vai para o Círculo |
| c4_geada: A pedra do lago | Nevasco | Ver a aurora no lago congelado (22h às 3h) | idem |
| c4_oasis: A pedra das dunas | Zaira | Escoltar a Velha Sarça até o Oásis | idem |
| c4_eco: O Eco faminto | Tomo | Achar o Eco na campina da Fenda, à noite | Poupar o Eco ou dissipá-lo |

**Ato 5: O Coração de Verdelume.**

| Missão | Quem dá | Objetivo | Escolha |
| --- | --- | --- | --- |
| c5_chamado: O chamado | Tomo | Acender o totem da Ruína do Sul (nível 24) | — |
| c5_eco2: O Eco cresceu | Tomo | Acalmar 8 selvagens agitados (nível 18 ou mais) | Poupar de novo ou dissipar |
| c5_aliados: Quem vem junto | Tomo | Ter um companheiro ao lado | — |
| c5_vazio: A sombra inteira | Tomo | Vencer o Vazio de novo (nível 26) | — (cena) |
| c5_coracao: O Coração de Verdelume | Tomo | Chegar ao Coração, na Ruína do Sul | O final |

**Variáveis (poucas, de propósito):**
- `fragmentos`: quantos chefes entregaram o fragmento (0 a 3).
- `misericordia`: quantas vezes o Eco foi poupado (0 a 2).

**Os quatro finais** (a escolha só aparece se a condição vale):

| Final | Opção | Condição | O que muda no epílogo |
| --- | --- | --- | --- |
| Círculo restaurado | "Restaurar o Círculo" | fragmentos ≥ 2 | Os elementos ficam calmos; o Tomo volta a ser guardião. |
| O Eco acolhido | "Acolher o Eco" | misericordia = 2 | O Eco vira um pequeno elemento de sombra que vive na clareira. |
| Círculo quebrado | "Deixar o Círculo partido" | fragmentos ≤ 1 | Cada aldeia cuida do próprio equilíbrio; o mundo fica mais selvagem. |
| A vigília do Tomo | "Deixar o Tomo selar" | sempre | O Tomo vira pedra e selo; a clareira ganha uma estátua. |

O epílogo tem uma linha por aldeia, que muda conforme o fragmento ficou ou foi (6 variações) e uma linha do Eco (poupado, dissipado ou misto). O final fica em `session.extras.historia` (final, ciclo do NG+, finais já vistos). As escolhas ficam em `session.world.choices`, como as da fase 32. No NG+ a campanha recomeça e dá para ver outro final; a lista de finais vistos fica.

**Cenas de câmera** (`src/data/historia.ts`, `CENAS`): cada cena é uma lista de tomadas com posição da câmera, alvo, duração, fala e efeito (tremor, clarão, escurecer). `src/systems/historia.ts` tem o diretor puro: `iniciarCena`, `passoCena(dt)` devolve a pose interpolada (suavizada) e a fala da vez; `pularCena`. Cenas: o Eco foge, as pedras acendem, a aurora, o Eco na campina, o chamado, a sombra inteira e uma por final.

## 3. Afinidade com os moradores

- Os 12 moradores (Tomo, Fivela, Malho, Trigal, Nevasco, Zaira, Grão, Tita Colmeia, Bruma, Vovó Lã, Duna e Ferrolho) têm de 0 a 100 pontos; cada 20 pontos é um coração (0 a 5).
- Conversa do dia: +2, uma vez por dia.
- Presente: um por dia por morador. Amado +8, gostou +4, neutro +1, não gostou −2 (nunca abaixo de 0). O mesmo item entre os 3 últimos presentes cai uma faixa. No dia favorito do morador (um dia da semana do jogo) o ganho dobra.
- Pedido pessoal: uma missão por morador, aberta com 2 corações, que dá +15 pontos na entrega.
- História curta: 3 trechos por morador, abertos com 1, 3 e 5 corações. Com 5 corações o morador dá um presente (uma receita ou um item raro).

**Pedidos pessoais** (nenhum é "traga 10 itens"):

| Morador | Pedido | Mecânica |
| --- | --- | --- |
| Tomo | O caderno do Tomo | explorar o velho acampamento |
| Fivela | A balança misteriosa | vigiar a banca à noite |
| Malho | O martelo do avô | forjar uma peça épica |
| Trigal | Sementes que andam | ajudar 2 selvagens |
| Nevasco | Palavras difíceis | levar um recado ao Bruma |
| Zaira | A última lanterna | vigiar as dunas à noite |
| Grão | Comida de moinho | cozinhar um Ensopado quente |
| Tita Colmeia | A rainha fujona | escoltar a rainha das abelhas |
| Bruma | Pescador paciente | prata no campo de Mente |
| Vovó Lã | Um gorro para quem? | trazer o companheiro |
| Duna | Mapa de estrelas | acender o totem das Dunas do Leste |
| Ferrolho | Pedra de outro lugar | vencer a Fenda 3 |

## 4. Diário de lore

24 páginas (`src/data/lore.ts`) em 5 capítulos: Criaturas (uma por espécie selvagem, aberta ao derrotar 5), Guardiões (uma por chefe, aberta ao vencer), Ruínas (uma por ruína com totem aceso), Masmorras (4 páginas com ids `masmorra:*` que o agente MAPA dispara), e O Círculo (abertas pela campanha dos atos 4 e 5). Cada página bloqueada mostra a pista de onde achar. Algumas páginas ensinam receitas.

## 5. Vozes

`src/data/vozes.ts` define o perfil de cada morador: timbre (seno, triângulo, quadrada, serra ou sopro), altura base (Hz), variação (semitons), ritmo (sílabas por segundo), pausa entre frases e brilho (0 a 1). O agente SOM faz o sintetizador: `voice.say(perfil, texto)`. Teste: todos os moradores têm perfil, os valores estão nas faixas, e não há dois perfis iguais.

## 6. Missões novas (33)

- 11 da campanha (atos 4 e 5).
- 12 pedidos pessoais.
- 4 laterais: Um amigo selvagem (ajudar), Cozinha de campo (cozinhar 2), Pedras que falam (3 páginas de lore), Olhos de coruja (cozinhar a poção).
- 6 para os biomas novos, com o lugar como dado a preencher (`LUGARES_NOVOS` em `src/data/missoesV4.ts`; objetivo `lugarNovo`): Luzes no brejo e A rã cantora (pântano), O vento que fala e Pipas do planalto (planalto), A porta de pedra e O eco na caverna (masmorra). Enquanto o lugar for `null`, a missão não é oferecida. O agente MAPA preenche `{ x, z, label }`.

Objetivos novos: `cozinhar`, `ajudar`, `lore`, `vigiar` (lugar + faixa de horas), `companheiro`, `fenda` e `lugarNovo`. Eventos novos: `cook`, `help`, `rift`.

## 7. Critérios de aceite

Do contrato:
- [x] Cerca de 30 missões novas, cada uma com teste de início e de entrega (`tests/missoesV4.test.ts`, um teste por missão).
- [x] Teste: cada final é alcançável e as escolhas que o decidem ficam no save (`tests/historia.test.ts`).

Meus:
- [x] As escolhas ficam no save, com migração testada de um save da v3 (`tests/saveV4.test.ts`).
- [x] As histórias são originais, em português do Brasil, com o tom do jogo (revisão de texto e teste de que nenhum texto está vazio nem passa do limite: 220 caracteres nas falas de missão e histórias, 260 nas páginas de lore).
- [x] Opção de final sem condição cumprida é recusada na entrega.
- [x] Afinidade: um presente por dia, faixas, repetição, dia favorito, corações e histórias (`tests/afinidade.test.ts`).
- [x] Cena: a pose é contínua e a cena termina (`tests/historia.test.ts`).
- [x] A campanha não depende de afinidade: o c4_circulo ensina a Torta de mel que o c4_vale pede (a Tita também ensina, com 3 corações).
- [x] Telas: diário de lore e moradores (afinidade, gostos revelados aos poucos, histórias, pedido, presente) no smoke `tools/smokes/smoke_conteudo.py`.
- [ ] Integração no jogo (próxima onda): cenas tocadas pela câmera, balbucio nas falas, telas no menu.

## 8. API de integração

| Quando | Chamada |
| --- | --- |
| Diálogo com um morador | `conversarHoje(s, npc)`; opções "Presentear" (`darPresente(s, npc, item)`) e "Histórias" (`historiasAbertas`). Fala com `voice.say(VOZES[npc], texto)`. |
| Diálogo de escolha de missão | `opcoesDisponiveis(s, def)` para desenhar as opções (as fechadas aparecem apagadas); `turnInQuest(s, id, giver, pick)`. |
| Ao aceitar ou entregar missão | `def.cena?.inicio` / `def.cena?.fim` → `iniciarCena(CENAS[id])`; a cada quadro `passoCena`; tecla de pular → `pularCena`. Final: `cenaDoFinal(s)`, `epilogo(s)`. |
| A cada segundo | `loreCheck(s)` → toast "Nova página no diário". |
| Ao entrar numa masmorra ou ruína | `desbloquearLore(s, 'masmorra:<id>')`. |
| Fenda vencida | questEvent `{ type: 'rift', tier, won }`. |
| Menu | `LoreScreen({ get → { s }, fechar })`; `MoradoresScreen({ get → { s, perto }, presentear?(npc, item) → PresenteResult, fechar })` (com `perto` igual ao morador do diálogo, a tela mostra a bolsa para dar presente). |

## 9. Para o README e o CONTRATO

- README: atos 4 e 5 e os quatro finais; afinidade; diário de lore; `src/data/vozes.ts` como contrato com o sintetizador do agente SOM.
- CONTRATO §14, fase 37: critérios marcados; o teste "the campaign has three acts" passou a esperar 5 atos.
