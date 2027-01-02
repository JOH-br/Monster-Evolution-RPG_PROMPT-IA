# Fase 30: voo com fôlego e regras de equilíbrio (VOO)

Este plano fecha a fase 30 do `CONTRATO.md`. A primeira passada (commit "Fase 30: voo com fôlego e regras de equilíbrio") já trouxe a máquina de voo em `src/systems/flight.ts`, o corpo em `src/entities/player.ts`, a barra de fôlego no HUD e os bloqueios. Esta passada completa o que faltava para a fase fechar com todos os critérios e acrescenta o pedido do orquestrador: correntes de ar dos pilares do planalto, planar de asas abertas, pouso suave, câmera de voo, controles no toque, respeito a "Reduzir movimento", uma página de teste (`voo.html`) dirigida por um smoke headless e a API de integração para o jogo, o SOM e os EFEITOS.

Restrição desta onda: `src/game.ts` e `src/main.ts` não são editados (o ALICERCE está dividindo o `game.ts`). Tudo o que precisa do jogo está na seção 8 (integração).

## 1. O que já existia e o que muda

| Peça | Antes | Agora |
| --- | --- | --- |
| Máquina de voo | chão, salto, decolagem, voo, planando, pousando | a mesma, mais eventos, corrente de ar, pouso suave e limite único de subida |
| Subida | 3 m/s segurando, mas o vento de encosta somava por cima (podia passar de 3 m/s) | toda subida (batida, vento de encosta, corrente) somada e limitada a 3 m/s; o teto de 10 m continua absoluto |
| Fôlego | gasta 1 s/s no ar, recupera 2 s/s no chão | igual; dentro de uma corrente e fora de combate, não gasta |
| Planar | desce a 1,5 m/s ao soltar o botão | igual, com a pose de asas abertas (sem bater) |
| Pouso | bate no chão na velocidade da descida | arremate no último 1,2 m: a descida cai para 0,8 m/s (com fôlego) ou 2 m/s (sem fôlego) |
| Câmera | a mesma do chão | afasta, sobe um pouco, abre o campo de visão com a velocidade e inclina na curva; com "Reduzir movimento", só afasta e suaviza |
| Toque | segurar Pular decola | o botão mostra "Voar"/"Subir", um anel de fôlego e o aviso de corrente; soltar o botão plana (como no teclado) |
| Bloqueio | o voo não começa, sem aviso | evento `bloqueado` uma vez por pulo, com o motivo (texto curto) |

## 2. Referências pesquisadas (só ideias de gênero)

Nenhuma arte, nome, número ou fase de jogo foi copiada. Fontes citadas pelo nome, sem endereço.

| Fonte | Licença / tipo | O que aproveitei |
| --- | --- | --- |
| Diretrizes de acessibilidade do Xbox, n.º 117 (movimento e distrações visuais) | texto, só leitura | o enjoo vem do que os olhos veem sem o corpo sentir; deixar campo de visão, balanço de câmera e efeitos de velocidade desligáveis. Daí: com "Reduzir movimento", campo de visão fixo, sem inclinação, sem linhas de vento e com suavização maior. |
| Opções de conforto de jogos de tiro e de voo (telas de acessibilidade: desfoque radial, tremor, linhas de velocidade de 0 a 100%) | texto de fórum e de análise | cada efeito de velocidade é separado e pode sumir sem mudar a regra do jogo. |
| Fóruns de jogadores sobre enjoo em montarias voadoras | texto | a câmera que gira junto com a curva e o campo de visão que pulsa são os maiores vilões. A inclinação aqui é pequena (até 0,1 rad) e some no modo reduzido. |
| Análises de jogos de mundo aberto com planador (wikis e matérias) | texto | fôlego compartilhado ou próprio; o que acontece com fôlego zero varia: queda com dano, queda livre ou descida lenta. Escolha nossa (já no contrato): descida a 4 m/s, sem dano, e nunca fatal. |
| Visão geral de planar e voar em mundos abertos (texto de divulgação) | texto | correntes de ar e pontos do cenário como forma de recuperar altura sem gastar. Daí as correntes dos pilares. |
| Diário de desenvolvimento de um jogo independente sobre sustentação térmica (itch.io) | texto | a corrente lida por posição no chão e amaciada com a altura. Daí o perfil da coluna: cheia até 8 m e some até o teto. |
| Diário de um jogo independente de planar (itch.io) | texto | a sensação de planar vem da horizontal bem maior que a descida. Aqui: 8 m/s na horizontal e 1,5 m/s na descida (cerca de 5 por 1). |
| Comentários sobre o planador como alternativa à viagem rápida (matérias de jogos) | texto | o voo deve fazer o mundo parecer grande, não encurtá-lo. Por isso o teto fica em 10 m e o voo não é mais rápido que a corrida. |
| Documentação do three.js (`PerspectiveCamera.fov`, `updateProjectionMatrix`, `Points`) | MIT | campo de visão por quadro e as partículas das colunas numa só malha. |

Sem dependência nova. Sem arte ou som de terceiros.

## 3. Regras e números (todos em `FLIGHT`, `src/systems/flight.ts`)

Os números do contrato ficam como estão. Os novos são meus e ficam ao lado, para o dono ajustar depois do teste de jogo.

| Regra | Número | Origem |
| --- | --- | --- |
| Fôlego | 4 s + 0,4 s por ponto de Velocidade, teto 12 s | contrato |
| Gasto no ar / recuperação no chão | 1 s/s / 2 s/s | contrato |
| Segurar para decolar | 0,25 s no ar | contrato |
| Horizontal no ar | 8 m/s (0,8 × 10,2) | contrato |
| Subida | 3 m/s, **limite de toda subida somada** (batida + vento + corrente) | contrato (o limite somado é desta passada) |
| Teto | 10 m acima do terreno; nunca passa, nem com corrente | contrato |
| Planar (botão solto) | desce 1,5 m/s | primeira passada |
| Fôlego zero | desce 4 m/s | contrato |
| Arremate do pouso | abaixo de 1,2 m, a descida cai até 0,8 m/s (com fôlego) ou 2 m/s (sem fôlego) | novo |
| Batida de asa (evento de som) | a cada 0,42 s subindo | novo |
| Corrente de pilar: raio | núcleo 3 m + 1,5 m × escala do pilar (4,2 a 5,4 m); some até 1,5 × o raio | novo |
| Corrente de pilar: força | 3,5 m/s × fator do vento; fator = vento local ÷ 8, entre 0,6 e 1,2 (2,1 a 4,2 m/s) | novo |
| Corrente: perfil na altura | cheia até 8 m; cai em linha até zero no teto (10 m) | novo |
| Corrente: fôlego | não gasta dentro da corrente (força de pelo menos 0,5 m/s) **fora de combate**; em combate, sobe igual mas gasta | novo (equilíbrio) |
| Corrente com fôlego zero | não salva: a descida de 4 m/s do contrato vale | contrato |
| Selvagem de perto | acerta o voador até 3 m de altura | contrato |
| Golpe do jogador no ar | ×0,75 do dano; e só acerta alvo no chão a até 3 m de altura (simétrico ao selvagem) | contrato + novo |
| Magia no ar | ×1,25 da energia | contrato |

Com a corrente parada no ar: planando (−1,5 m/s) dentro de uma corrente de 3,5 m/s, a subida só empata com a descida onde a coluna está a 43% da força, ou seja, a uns 9,1 m. O monstro sobe sozinho até perto do teto e fica ali rodando o pilar, sem gastar, enquanto não houver luta.

**Por que a corrente não vira esconderijo:** em combate (o jogo já sabe quando há ameaça: `threatCount`), a corrente gasta fôlego normalmente. Com fôlego zero, a corrente não segura o monstro. E a magia dos selvagens atiradores (fase 32) acerta em qualquer altura.

## 4. Combinação com o chefe Altaneiro (fase 32)

- Em luta de chefe o voo do jogador é bloqueado (contrato). Vale também para os 4 chefes novos da fase 32: a integração passa `luta: true` quando a luta do `systems/chefes.ts` estiver ativa (seção 8).
- O Altaneiro voa (`m.voo`) e leva dano reduzido no ar (`danoNoAr` dele). O jogador responde do chão: magia e projétil (custo normal, porque não está voando) ou a esquiva perfeita no mergulho, que o crava no chão. Assim o chefe mantém as marcas de chão e o jogador não "segue" o chefe no ar.
- A arena do planalto (`arenaPlanalto`, fase 31) fica num topo de terraço com pilares em volta. Durante a luta, as correntes continuam desenhadas (o vento sopra), mas não dão voo, porque o voo está bloqueado. Fora da luta, a arena é um bom lugar para treinar o voo.

## 5. Câmera de voo (`src/entities/cameraVoo.ts`, pura)

Entrada por quadro: voando ou não, velocidade horizontal, altura, giro (rad/s), "Reduzir movimento". Saída (amaciada, taxa 3/s):

| Ajuste | Normal | Reduzir movimento |
| --- | --- | --- |
| Distância extra | +2,5 m + 1,5 m × (velocidade ÷ 8) | igual (afastar não enjoa) |
| Elevação extra | +0,12 rad (vê mais o chão) | igual |
| Campo de visão extra | até +8° com a velocidade | 0 |
| Inclinação na curva | −giro × 0,04, até ±0,1 rad | 0 |
| Seguir na vertical | taxa 5 (segue a subida com um atraso leve) | taxa 3 (mais calma) |

A câmera nunca entra no terreno (regra atual do `CameraRig`). `CameraRig` ganha três campos com padrão neutro (`distanciaExtra`, `pitchExtra`, `taxaVertical`), então o jogo sem integração fica igual.

## 6. Toque e teclado

- Teclado: Espaço (ou V) segurado no ar decola e sobe; soltar plana. Sem tecla nova.
- Controle: A segurado (igual).
- Toque: `TouchControls.setVoo({ pode, voando, folego, corrente })`:
  - o botão Pular mostra "Voar" quando o monstro pode voar e está no ar, e "Subir" voando;
  - um anel em volta do botão mostra o fôlego (some no chão cheio);
  - um selo "Corrente" aparece dentro de uma corrente;
  - Os rótulos seguem `aria-label`, para leitor de tela.

## 7. Visual e eventos

- Pose: `CreaturePose.voo` (`'bater' | 'planar'`). Batendo, as asas fazem o ciclo de hoje; planando, ficam abertas com um tremor leve. Sem clipe novo (a fase 27 pode trocar por um clipe "no ar" depois).
- `src/render/vooVisual.ts`: `CorrentesVisual` (espirais de poeira e capim subindo em cada pilar perto, uma só `Points` para todas as colunas) e `RastrosDeVoo` (dois rastros finos nas pontas das asas acima de 6 m/s; desligados com "Reduzir movimento").
- Eventos da máquina (`PlayerBody.vooEventos`, a cada passo): `decolou`, `batida`, `planou`, `voltouASubir`, `semFolego`, `entrouNaCorrente`, `saiuDaCorrente`, `pousou`, `bloqueado`.

## 8. API de integração (para quem mexe no `game.ts`)

**Controle do jogador** (em `moveHero`, antes de `p.update`):

```ts
const pode = podeVoarAgora(s.monster.base, s.monster.parts.costas.id, treeBranches(s.monster), {
  luta: !!this.fight || lutaDeChefeNovoAtiva, fenda: !!this.rift, ringue: inRing(p.x, p.z), caido: isDown(h.downState), naAgua: p.inWater,
});
p.flightAllowed = pode.pode;                 // motivo em pode.motivo, para o aviso
p.emCombate = this.threatCount(h) > 0;        // corrente sem custo só fora de combate
const atm = atmosferaEm(this.world, p.x, p.z, s.clock);
p.correnteSubida = correnteEm(this.grid.perto(p.x, p.z, RAIO_BUSCA_CORRENTE), p.x, p.z, p.altitude, atm.vento);
```

Depois de `p.update`, ler `p.vooEventos`:

| Evento | SOM (`this.audio`) | EFEITOS | Jogo |
| --- | --- | --- | --- |
| `decolou` | `flap()` | anel de poeira no chão (`effects.ring`, cor do bioma) | — |
| `batida` | `flap()` com volume 0,5 | — | — |
| `planou` | — | liga `RastrosDeVoo` se a velocidade passar de 6 m/s | — |
| `voltouASubir` | `flap()` | — | — |
| `semFolego` | `denied()` | — | aviso curto "Sem fôlego" |
| `entrouNaCorrente` | `flap()` suave | a espiral do pilar acende | selo "Corrente" no HUD e no toque |
| `saiuDaCorrente` | — | a espiral volta ao normal | some o selo |
| `pousou` (com `suave`) | `step()` se suave, `land()` se não | poeira pequena (suave) ou anel (duro) | — |
| `bloqueado` | `denied()` | — | toast com `pode.motivo` (uma vez por pulo) |

Vento do som: `audio.mundo.atualizar({ vento: Math.max(ventoDoBioma, ventoDoVoo(p.speed, estaVoando(p.flight.estado))) })`.

**Câmera** (depois do passo, antes de `h.rig.update`):

```ts
const aj = h.cameraVoo.passo(dt, { voando: estaVoando(p.flight.estado), velocidade: p.speed, giro: turnRate, reduzir: settings.access.reduceMotion });
h.rig.distanciaExtra = aj.distancia; h.rig.pitchExtra = aj.pitch; h.rig.taxaVertical = aj.taxaVertical;
camera.fov = FOV_BASE + aj.fov; camera.updateProjectionMatrix();   // só quando mudar
// depois do lookAt: camera.rotateZ(aj.rolagem)
```

**Golpe do jogador no ar** (em `melee`): filtrar os alvos com `jogadorAlcancaAlvo(p.flight.estado, p.altitude)`; sem alvo ao alcance, o golpe sai no ar.

**HUD:** `hud.setFolego(visivel, folego, max, p.flight.naCorrente)` (o 4.º parâmetro é novo e opcional).

**Toque:** `this.input.touch.setVoo({ pode: p.flightAllowed, voando: estaVoando(p.flight.estado), folego: p.flight.folego / p.flightCapacity, corrente: !!p.flight.naCorrente })` a cada quadro.

**Modelo:** `h.model.animate(dt, { ...pose, voo: poseDeVoo(p.flight.estado) })`.

## 9. Página de teste `voo.html`

Terreno real do mundo no Planalto dos Ventos (o mesmo `ChunkStreamer`), com os pilares e as correntes desenhadas, e um monstro Bípede com asas (rosto próprio do genoma). Teclado: WASD anda, Espaço pula e, segurado no ar, voa; Shift corre; setas giram a câmera. Toque: os controles do jogo (`TouchControls`). Painel com estado, altura, fôlego, subida, velocidade e FPS. A simulação anda em passos fixos de 1/60 s, então o smoke mede o mesmo em qualquer máquina. API `window.__voo` para o smoke: `estado()`, `entrada({...})`, `ir(x, z)`, `config({...})`, `medidas()`, `zerar()`.

Smoke: `tests/browser/smoke30_voo.py` (padrão do `mer_comum.py`, roda no `run_all.py`). Mede subida, teto, fôlego, recuperação, velocidade horizontal, corrente, bloqueios, pouso suave, câmera e FPS.

## 10. Critérios de aceite

Do contrato:
- [x] Teste: o fôlego só cai no ar, recupera no chão e chega a zero nos tempos da regra.
- [x] Teste: velocidades, subida e teto não passam dos valores, nem com Velocidade no máximo.
- [x] Teste: o voo não começa sem asas, em luta de chefe, na Fenda, no ringue nem desmaiado.
- [x] Teste: selvagem corpo a corpo acerta o voador a até 3 m, e o dano no ar sai ×0,75.
- [x] Teste de regressão: a corrida e o pulo de 1,5 m continuam iguais.
- [ ] Aprovação do dono num teste de jogo com o roteiro de voo no `docs/QA.md` (seção "Voo, fase 30: roteiro completo").

Meus:
- [x] Teste: subida somada (batida + vento + corrente) nunca passa de 3 m/s; teto nunca passa de 10 m, com corrente e vento no máximo.
- [x] Teste: a corrente não gasta fôlego fora de combate, gasta em combate e não segura com fôlego zero.
- [x] Teste: o perfil da corrente (raio, borda suave, some no teto) e a força pelo vento, determinística.
- [x] Teste: pouso suave abaixo de 1,2 m e 4 m/s exatos acima disso sem fôlego.
- [x] Teste: eventos saem uma vez cada (decolou, planou, pousou, bloqueado, corrente).
- [x] Teste: câmera com "Reduzir movimento" sem campo de visão extra e sem inclinação.
- [x] Smoke de `voo.html`: as mesmas medidas no navegador, sem erro de página, e FPS ≥ 55 na Média com GPU.

## 11. Para o orquestrador juntar

- **README**, lista de módulos: `src/systems/correntes.ts` (correntes dos pilares), `src/entities/cameraVoo.ts` (câmera de voo), `src/render/vooVisual.ts` (colunas e rastros), página `voo.html`.
- **CONTRATO**, fase 30: marcar os 5 critérios de teste como cumpridos, com os números da seção 12; o 6.º (aprovação do dono) fica aberto até o teste de jogo.
- Passos de integração da seção 8.

## 12. Resultado (fechamento da fase)

| Critério | Status | Evidência |
| --- | --- | --- |
| Fôlego só cai no ar, recupera no chão e zera nos tempos | ✅ | `tests/voo30.test.ts` (4, 8, 12 e 12 s; recuperação em metade do tempo); navegador: zera em 4,0 s e enche em 2,0 s |
| Velocidades, subida e teto, nem com Velocidade no máximo | ✅ | 5 bases com Velocidade 200, vento 5 m/s e a corrente mais forte: horizontal ≤ 8, subida ≤ 3, altura ≤ 10,01; navegador: 8,0 / 3,0 / 10,0 |
| Sem voo sem asas, em chefe, Fenda, ringue e desmaiado | ✅ | `podeVoarAgora` + corpo nos 5 casos; navegador: os 5 casos, aviso uma vez |
| Selvagem acerta até 3 m e dano no ar ×0,75 | ✅ | `alcancaCorpoACorpo` nas bordas (3 e 3,01 m), `danoCorpoNoAr` com `meleePower` |
| Regressão da corrida e do pulo de 1,5 m | ✅ | corrida 10,2 m/s e pulo entre 1,4 e 1,6 m, com e sem permissão de voo; navegador: 1,44 m e andar × 1,7 |
| Aprovação do dono no roteiro | ⏳ | roteiro em `docs/QA.md` (seção "Voo, fase 30: roteiro completo"); o dono testa no fim |
| Meus: subida somada, corrente, pouso suave, eventos, câmera | ✅ | `tests/voo30.test.ts` (33 testes) |
| Smoke de `voo.html` | ✅ | `smoke30_voo.py` 36/36 com GPU (56 a 60 FPS, 57 chamadas de desenho, Intel Iris Xe) e 35/35 sem GPU (`--software`, o FPS não é cobrado); `smoke26_orcamento` 27/27 depois da correção dos props; `smoke22_controles` 24/24 |

Mudança de regra desta passada (registrar no CONTRATO): a subida do vento de encosta (fase 31) agora entra no limite de 3 m/s, e acima do teto (saindo de um penhasco) o monstro desce planando em vez de pairar. Como o teto é medido do chão logo abaixo, voar rápido sobre um chão que desce (ou sair de um terraço) deixa a altura acima de 10 m por um instante: a regra garante que o monstro **nunca sobe** acima do teto e que ali só desce (medido no navegador: maior altura ainda subindo = 10,0 m; maior altura com o chão caindo embaixo = 10,2 m voando rápido e 24 m saindo do terraço). Os testes `tests/vento.test.ts` e `tests/flight.test.ts` foram ajustados para isso.

**Correção fora da fase, achada pela página de voo:** o `ChunkStreamer` (fase 31) nunca chamava `update` do `PropField` dos blocos, então todo prop fora do miolo de 480 m (pilares do planalto, árvores do pântano, rochas) ficava invisível, mas com colisão (paredes invisíveis no jogo). Agora o streamer atualiza a divisão perto/longe a cada plano (3 linhas). O orçamento de desempenho (`smoke26`) continua dentro do limite: clareira 438 de 555 chamadas, aldeia 576 de 720, oito selvagens 537 de 655, chefe 490 de 605.

Arquivos compartilhados tocados (mudanças pequenas e com padrão neutro):
- `src/entities/player.ts` (campos novos) e `src/entities/cameraRig.ts` (3 campos com padrão igual ao de antes);
- `src/input/touchControls.ts` (`setVoo`; o rótulo do botão Pular virou um `span.tc-rotulo`), `src/ui/hud.ts` (4.º parâmetro opcional) e `src/styles/main.css` (regras novas no fim);
- `src/render/creatureModel.ts` (`CreaturePose.voo` opcional) e `src/render/sculpt/sculptCreature.ts` (pose das asas);
- `src/world/props.ts` (`PropGrid.perto`), `src/render/chunkStreamer.ts` (a correção acima) e `vite.config.ts` (entrada `voo`).

**Smoke 07 (pré-existente, não é do voo):** `smoke07_basico` falha 4 verificações ("wild defeated", recompensa, aviso e remoção do selvagem) também no `v4/integra` puro (conferido numa cópia limpa do ramo, 146/150). Causa: a vida dos selvagens ×5 da fase 32 (o Rasteiro Nv 1 tem 150 de vida e leva 13 por Investida), e o smoke só bate 14 vezes. Fica para a integração do Combate 2.0 (ou para o smoke esperar mais golpes).

## 13. Integração no jogo (onda de integração)

Os passos 1 a 7 da seção 8 estão ligados no jogo de verdade:

1. **Permissão** (`src/jogo/heroi.ts`, `podeVoar`): usa `podeVoarAgora` e guarda o texto do aviso em `Hero.vooMotivo`. A luta de chefe é `lutaDeChefeAtiva()`: a luta clássica (`Game.fight`) **ou** qualquer marca em `Game.bloqueiosDeVoo`.
   **Para o RPG (luta de chefe novo):** ao começar a luta, `this.bloqueiosDeVoo.add('chefe')`; ao terminar (vitória, derrota, fuga ou saída do mundo), `this.bloqueiosDeVoo.delete('chefe')`. Enquanto houver marca, ninguém voa e o aviso é "Sem voo em luta de chefe.".
2. **Corrente e combate** (`arEmVolta`, antes de cada passo): a subida da coluna do pilar de vento mais perto (`correnteEm` sobre `grid.perto`; o vento da região só é lido quando há pilar por perto) e `emCombate` = há selvagem caçando no raio da ameaça (`threatCount`).
3. **Eventos** (`src/jogo/sistemas/voo.ts`, sistema `voo`): decolou → asas e anel de poeira; batida, voltou a subir e entrou na corrente → asas (no máximo uma vez a cada 0,8 s); sem fôlego → som negado e "Sem fôlego" flutuando; pousou suave → passo leve pela superfície (o baque do pouso duro já soa em `playMovementSounds`); bloqueado → som negado e o aviso com o motivo (no máximo a cada 2 s). Os eventos são consumidos uma vez por quadro; pausado, não tocam.
4. **Câmera de voo** (mesmo sistema, que roda depois de `poseHero`): distância, ângulo e taxa vertical no `CameraRig`; campo de visão e rolagem na câmera de cada jogador da tela (J1 e convidados), sem campo extra nem rolagem com "Reduzir movimento". Saindo do mundo, tudo volta ao normal.
5. **Golpe de cima** (`src/jogo/combate.ts`, `melee`, uma linha): a mais de 3 m do chão a Investida não acha alvo e sai no ar.
6. **HUD e toque**: selo da corrente na barra de fôlego (`game.ts`, 4.º argumento de `setFolego`) e `touch.setVoo` a cada quadro.
7. **Pose**: `poseHero` passa `voo: poseDeVoo(...)` ao modelo (asas batendo ou abertas); o sistema inclina o modelo na curva (até 0,35 rad). Com os clipes da fase 27, `clipeDeLocomocao` escolhe dois clipes novos de `src/data/clipes.ts`: "voar" (um ciclo por batida de 0,42 s, os braços acompanham as asas) e "planar" (braços abertos e corpo deitado); o "noAr" fica para o pulo comum e o "cair" continua no desmaio. As molas das asas somam por cima dos clipes.

Com o mapa da fase 31: dentro de um espaço (masmorra, casa, Toca) não se voa e o aviso é "Sem voo em lugar fechado."; lá dentro não há corrente (as coordenadas são locais). E o pouso suave ficou robusto em aparelho lento: se um passo longo já toca o chão, toca na velocidade do arremate (achado pelo smoke no jogo sem GPU, com passos de 0,25 s).

Também no sistema: as colunas de ar dos pilares em volta do J1 (uma chamada de desenho), os rastros nas pontas das asas acima de 6 m/s (desligados com "Reduzir movimento") e `Hero.ventoDoVoo` (0 a 1) para o som. O sistema de áudio (SOM) usa o maior entre o vento da região e altura e o `ventoDoVoo`, a cada quadro; por isso o voo roda antes do áudio na lista de sistemas.

Ganchos de teste (`window.__mer`, só no build de teste): `corpo({base, costas})` troca o corpo pelo caminho da mutação, `voo()` mostra o estado do voo (fôlego, corrente, motivo, câmera, toque, HUD, sistemas) e `pilares(r)` lista os pilares de vento carregados em volta.

Smoke no jogo: `tests/browser/smoke30_voo_jogo.py` (50 verificações): jogo novo, sem asas não voa, ganha asas, decola no planalto, sobe na corrente de um pilar até o teto, em combate a corrente gasta, o golpe não alcança o selvagem lá embaixo, pousa suave, e não voa em luta de chefe, na Toca (lugar fechado) nem na Fenda. O smoke da página virou `smoke30_voo.py` (o 27 é do conteúdo).
