# Roteiro de QA — Monster Evolution v3

Passada final da v3 (fase 23). Cada item foi conferido em jogo ou por teste automático.
Use esta lista de novo antes de cada versão.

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

## 11. Achados desta passada

- **Novo Jogo+ apagava as obras das aldeias.** Agora as obras ficam, como o mapa e os totens, e a linha de missões pode ser jogada de novo.
- **Dica da primeira vez por cima dos menus.** A dica fecha quando um menu ou uma conversa abre (ela já conta como vista).
- **Quadro de pedidos disputava o "Interagir" com o moleiro, que passa por perto na rotina.** O quadro foi para um canto livre da praça e agora vale sempre o mais próximo.
- **Bandeirolas da festa custavam 66 chamadas de desenho por aldeia.** Agora são uma só (instâncias), com o mesmo balanço.
- **Sons iguais para momentos diferentes.** Subir de nível, conquista (por nível), missão entregue, obra pronta, ataque à aldeia, comer e beber e abrir menus ganharam sons próprios.
- Os testes de navegador das fases antigas foram revistos para o que mudou na v3 (12 moradores e o resumo de conquistas no Diário). Todos passam: 19 roteiros com cerca de 670 verificações, mais 343 testes de regras.

## 12. Mapa de 1024 m, em blocos (fase 31)

Testes automáticos (já passam): o centro de 480 m tem a mesma altura, bioma e temperatura da v3; os lugares e os totens ficam dentro do mapa com folga; a ecologia é determinística e migra só entre biomas vizinhos; blocos de 64 m, carga e descarga ao cruzar uma divisa, costura de borda entre blocos e entre níveis de detalhe; um save da v3 abre no mesmo lugar com a exploração migrada.

Roteiro no jogo (a conferir a cada passada):

- [ ] Andar até a borda do mapa: o terreno novo aparece em blocos, sem buraco, e a borda de montanha fecha o mapa.
- [ ] Cruzar uma divisa de bloco andando em linha reta: nenhuma árvore ou pedra aparece sobre o jogador, e o chão não tem degrau visível.
- [ ] Os quatro totens novos (Cume Gélido, Dunas do Leste, Ruína do Sul, Margem Oeste) acendem e viajam entre si.
- [ ] Um save da v3 abre no mesmo lugar e com o mapa explorado no mesmo lugar.
- [ ] Em algum setor de 256 m chove, neva ou há areia enquanto o setor vizinho está limpo.
- [ ] Arbustos e veios dos blocos novos são colhidos e voltam depois do intervalo.

Medições (a registrar com a placa de referência, Intel Iris Xe, qualidade Média):

- [ ] 60 FPS andando pelo mapa novo. **Pendente:** não medido nesta passada.
- [ ] Chamadas de desenho até 600. **Pendente:** não medido nesta passada.
- [ ] Nenhuma travada acima de 50 ms ao cruzar um bloco. **Pendente:** não medido no navegador. Medido em Node: o terreno de um bloco leva cerca de 5 ms no nível perto (33 × 33 vértices, no worker), 1 ms no médio e menos de 0,5 ms no longe.
- [ ] Até 120 geometrias de terreno no pico. Verificado por teste: com o raio de carga de 320 m e descarga um bloco além, nunca passam de 120 blocos.
