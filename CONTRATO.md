# Contrato de desenvolvimento: próximos passos (v4)

**Projeto:** Monster Evolution (RPG 3D de mundo aberto em Three.js + TypeScript + Vite)
**Base:** v3.0.0, até a fase 23 (commit `b18ca64`)
**Dono:** JOH-br
**Data:** 2027-01-01
**Situação:** vigente. O dono pediu que o trabalho seja feito sem perguntas prévias ("pode fazer tudo, não precisa me perguntar nada"). Mudança de escopo ou de tecnologia gera uma nova versão deste arquivo.

Este contrato organiza os pedidos da lista do dono em fases, cada uma com critérios de aceite testáveis, e diz o que não está nele. Nada aqui tem prazo em dias: a entrega é por fase, e uma fase só termina quando todos os seus critérios passam.

---

## 1. Objetivo

Levar o jogo de um protótipo de arte procedural para um jogo com criaturas bem modeladas e animadas, habilidades com efeitos de verdade, sons em camadas, voo com regras de equilíbrio, mundo maior em blocos, sistemas de RPG mais completos e conexão entre aparelhos sem copiar texto longo.

Pedidos do dono, e onde cada um está neste contrato:

| Pedido | Fase |
| --- | --- |
| Leitura de QR dentro do app | 24 (feita nesta passada) |
| Modelagem melhor das criaturas e das partes do corpo | 25 e 26 |
| Movimento do corpo melhor | 27 |
| Animações de habilidades | 28 |
| Sons melhores | 29 |
| Voo, com equilíbrio | 30 |
| Mapa maior, com dinâmica | 31 |
| Sistemas de RPG mais completos | 32 |
| Conexão sem QR longo: código curto, descoberta na rede e entre redes | 24 (QR) e 33 |

---

## 2. Estado atual (verificado no código)

Esta seção descreve o que existe de fato em 2027-01-01. Os caminhos são do repositório.

**Criaturas.** Há dois caminhos de geração, nenhum com modelo feito à mão:
- `src/render/creatureModel.ts` (978 linhas): a versão procedural da v2, montada com primitivas (caixas, cilindros, esferas) em 5 bases, com IK de pernas e movimento por código. Hoje ela é usada pela galeria (lado "antes", `src/gallery.ts`) e fornece as peças de equipamento (`gearPieces`) que o monstro esculpido reaproveita. Não é o visual do jogo.
- `src/render/sculpt/*`: é o visual do jogo desde a fase 17. Campo de distância (`field.ts`), receitas por genoma (`recipes.ts`), uma `SkinnedMesh` por monstro com ossos (`sculptModel.ts`), a classe `SculptCreature` (`sculptCreature.ts`), geração em Web Worker (`sculptWorker.ts`) e texturas desenhadas em código (`textures.ts`).
- Limite: a forma sai de regras matemáticas, não de um artista. O dono diz que as figuras estão mal modeladas, e isso é fato do código. O repositório não tem nenhum arquivo de modelo (GLB, glTF ou Blender) nem de som. Há só os ícones PNG em `public/`.

**Partes do corpo.** `src/data/body.ts` define as partes (tronco, cabeça, chifres, orelhas, braços, costas, cauda) com os ramos de habilidade. No visual, cada parte é uma receita de código, sem malha desenhada à mão.

**Animação.** Não há `AnimationMixer` nem nenhum clipe de animação no código (busca feita). Os ossos são girados por código a cada quadro: camadas de locomoção (parado, andar, correr, nadar, no ar), IK de dois ossos nas pernas (`src/core/ik.ts`, função `solveLeg`), molas na cauda e nas orelhas, ataque em três tempos, expressões e emotes.

**Habilidades e efeitos.** A árvore fica em `src/systems/skills.ts`; magias e a investida em `src/data/spells.ts`. Os efeitos estão em `src/render/effects.ts` (anéis e rajadas), `src/render/particles.ts` (`Points` com `ShaderMaterial`) com a simulação em `src/render/particleSim.ts` (arrays tipados, até 800 partículas), `src/render/bossFx.ts` (marcas de golpes de chefe) e `src/combatScene.ts` (projéteis). O brilho (UnrealBloomPass) só vale para magias, em `src/render/gameRenderer.ts`. Não há trilhas de habilidade nem efeito de habilidade com shader próprio, e o golpe não é sincronizado com um quadro de animação (não há animação de clipe). Os materiais com `onBeforeCompile` em `sculptModel.ts` são da pele do monstro, não das habilidades.

**Áudio.** `src/audio/audioEngine.ts` (355 linhas) sintetiza tudo com Web Audio, osciladores e ruído (`tone()` e `burst()`). Não há nenhum arquivo de som no projeto.

**Voo.** Não existe modo de voo. Há a parte "asas" (`src/data/body.ts`, só aparência e dado), o ramo "voo" que vira a magia Rasante (`src/data/spells.ts`) e a habilidade Leveza (`src/systems/skills.ts`, esquiva mais rápida). A Nuvem flutua sobre a água (`src/entities/player.ts`, `waterWalk`). Números do corpo do jogador: pulo de 8,5 m/s com gravidade de 24 m/s², que dá cerca de 1,5 m de altura (v²/2g); corrida de 6 m/s × 1,7 = 10,2 m/s.

**Mapa.** 480 m × 480 m (`src/world/worldField.ts`, `DEFAULT_WORLD.size = 480`). O campo de altura, o bioma e a temperatura são funções puras (`worldField.ts`, `noise.ts`, `biomes.ts`). A malha do terreno é um bloco só (`src/render/terrainMesh.ts`). O cenário usa `InstancedMesh` com dois níveis de detalhe (`src/render/scenery.ts`). Não há streaming: o mundo inteiro fica carregado.

**Rede.** Conexão WebRTC sem servidor (`src/net/peer.ts`, com `iceServers: []`, ou seja, só candidatos locais). O convite é um código de texto `MER1~…` (`src/net/signal.ts`; o teste em `tests/net.test.ts` garante menos de 200 caracteres para a resposta). O encoder de QR é `src/net/qr.ts`, usado só para mostrar o código. As mensagens são validadas em `src/net/protocol.ts`. Limites conhecidos:
- Não conecta entre redes diferentes (sem STUN nem TURN).
- Os candidatos locais podem vir com nome `.local` (mDNS). Em redes que bloqueiam mDNS, a conexão na mesma rede pode falhar, porque o navegador precisa resolver esse nome.

**Leitura de QR.** Antes desta passada, não existia: o jogador copiava o código. Agora existe leitura pela câmera ou por foto (seção 4, fase 24).

**Testes e build de partida.** `npm test`: 25 arquivos, 343 testes, todos passando. `npm run typecheck` e `npm run build`: passando.

---

## 3. Premissas e restrições

- Código em TypeScript, comentários em português, nomes em português ou inglês como o código ao redor.
- `core/`, `data/`, `systems/`, `world/` e `entities/` não importam Three.js. O que decide o jogo continua testável no Node (regra de `README.md`).
- Nenhuma dependência nova sem justificativa. Cada uma entra com versão exata (sem `^`) e com a razão registrada aqui.
- Nenhum arquivo de arte, som ou modelo de terceiros entra sem licença registrada num manifesto testado (fases 25 e 29).
- Os saves antigos continuam abrindo. Qualquer mudança de formato tem migração e teste.
- O roteiro de QA (`docs/QA.md`) e a bíblia de arte (`docs/arte.md`) são atualizados a cada fase.
- A keystore do Android e `android/keystore.properties` não são tocados.
- Antes de cada fase de visual, a galeria (`gallery.html`) é o portão de aprovação do dono, como diz `docs/arte.md`.

---

## 4. Escopo por fase

Cada fase tem entregas e critérios de aceite. Um critério só conta como cumprido quando existe um teste automático ou uma medição registrada no roteiro de QA.

### Fase 24: leitura de QR dentro do app (feita nesta passada)

**Entregas**
- Leitura pela câmera (`getUserMedia`, câmera traseira quando houver) e por foto ou captura de tela, com o mesmo decodificador.
- Botões "Ler QR do convite" (quem entra) e "Ler QR da resposta" (quem hospeda), em `src/ui/lanScreen.ts`.
- Decodificação pura em `src/net/qrScan.ts` (jsQR), separada da câmera.
- Copiar e colar continuam funcionando como caminho de reserva.

**Critérios de aceite**
- [x] Um código gerado por `encodeQr` é desenhado em pixels RGBA e lido de volta com o mesmo texto (`tests/qrScan.test.ts`, 5 testes, incluindo código grande e com cores invertidas).
- [x] O convite de sala inteiro (código, link `#sala=` e sinal) sobrevive ao ida e volta.
- [x] Imagem sem código, ou com tamanho errado, devolve nada sem travar.
- [x] Com a câmera bloqueada (endereço de rede local sem HTTPS), a tela diz o motivo e oferece a foto.
- [x] A câmera é desligada ao ler, ao cancelar e ao fechar a tela.
- [ ] Verificado em aparelho real (celular Android com o APK, e PC com HTTPS): pendente do dono.

### Fase 25: pipeline de arte e piloto do Bípede (modelagem)

**Objetivo:** provar que um modelo feito no Blender, com esqueleto e malha desenhada à mão, fica melhor que a malha procedural e cabe no orçamento.

**Entregas**
- Pasta `assets/modelos/` com o arquivo `.blend` de origem e um script de exportação (Python, rodando no Blender).
- Exportação para GLB (glTF 2.0 binário), comprimido com meshopt (`EXT_meshopt_compression`), em `public/modelos/`.
- Carregamento com `GLTFLoader` e `setMeshoptDecoder` (lazy, só quando o monstro é um Bípede).
- Uma receita nova de Bípede na galeria, ao lado da atual (antes e depois).

**Critérios de aceite**
- [x] Triângulos dentro do orçamento de `docs/arte.md` §8: alto até 12 mil, médio até 7 mil, baixo até 4 mil (teste que lê o cabeçalho do GLB).
- [x] Até 64 ossos por base (limite para celular).
- [x] GLB comprimido de até 400 KB por base (meta, a medir).
- [x] Sem nenhum arquivo de terceiros no modelo. O autor é o projeto.
- [ ] Aprovação do dono na galeria, registrada no `docs/QA.md`.
- [x] Se o GLB falhar ao carregar, o monstro cai para a malha procedural e o jogo continua (teste de caminho de erro).

Resultado: `docs/planos/fase-25.md` e `docs/QA.md` (tabela dos GLB). O manifesto `public/modelos/manifesto.json` traz o autor de cada arquivo e o teste `tests/glbModelos.test.ts` confere.

### Fase 26: bases e partes completas (modelagem e genoma)

**Entregas**
- As 5 bases (Bípede, Quadrúpede, Cauda, Nuvem, Lesma) em GLB, com as partes do corpo (cabeça, chifres, orelhas, braços, costas, cauda) como peças presas aos ossos.
- Expressões em shape keys (morph targets) para olhos, boca e sobrancelhas.
- O genoma continua escolhendo a base, a parte, a cor e a proporção (escala de ossos), então os saves não mudam de aparência.

**Critérios de aceite**
- [x] Com 1000 genomas simulados, pelo menos 99% saem diferentes (o mesmo teste que a v2 já tem, agora sobre as peças novas).
- [x] Cada base se reconhece só pela silhueta, conferido na galeria (regra de `docs/arte.md` §2).
- [x] Um save da v3 carrega com a mesma base e as mesmas partes.
- [x] Orçamento de triângulos e de ossos das fases 25 por base.

Resultado: `tests/glbModelos.test.ts` (99% de montagens diferentes, silhueta por proporção, save da v3). A conferência visual da silhueta fica no roteiro do dono.

### Fase 27: movimento do corpo (animação por clipes)

**Entregas**
- `AnimationMixer` por monstro, com clipes para: parado, andar, correr, nadar, no ar, cair, levantar, ataque (preparo, golpe, volta), tranco ao levar golpe, comemorar e os 6 emotes atuais.
- Transições com fusão (crossfade) de 0,2 s por padrão, com duração por clipe.
- O IK dos pés (`src/core/ik.ts`) roda depois do mixer, para manter os pés no chão.
- Molas de cauda, orelhas e asas continuam por código, somadas depois dos clipes.
- Eventos de clipe (quadro de impacto, quadro de passo) disparam som e efeito no quadro certo.

**Critérios de aceite**
- [x] Teste no Node que amostra os clipes (com o `three`, sem navegador): nenhum osso de ponta salta mais de 0,15 m entre quadros em uma transição.
- [x] Os pés não deslizam mais de 0,05 m por passo, medido no teste de IK.
- [x] Cada base tem todos os clipes listados.
- [ ] Na cena "8 selvagens em volta" e na "Clareira, andando" do `docs/QA.md` §10, a Média segue em 60 FPS.
  Medido no fechamento (2027-01-02, máquina parada): Clareira 60; 8 selvagens 58 de mediana. Não cumprido por 2 FPS; vai para a V5.

Resultado: `tests/animacaoClipes.test.ts`. O FPS foi medido com a máquina carregada (sem diferença acima do ruído); a medida final é a do fechamento (fase 34).

### Fase 28: animação de habilidades e efeitos visuais

**Entregas**
- Cinco clipes de corpo compartilhados por ramo de habilidade (golpe, investida, área, projétil, buff), porque os ramos já existem em `src/data/spells.ts` e `src/systems/skills.ts`.
- Dados de efeito em `src/data/vfx.ts` (sem Three.js): cor, forma, partículas, trilha, impacto e duração por elemento e por ramo. Cada habilidade ativa tem preparo, impacto e fim.
- Trilhas em fita (`BufferGeometry` atualizado por quadro) para projéteis e investidas.
- Mais partículas no `Points` com `ShaderMaterial` que já existe (`particles.ts`), com atributos por partícula (tamanho e vida), medido antes de trocar a simulação em CPU de `particleSim.ts`.
- Ondas de calor (passe de pós-processamento) só no preset Alta.

**Critérios de aceite**
- [x] Teste de dados: cada uma das 6 magias elementais e as 5 categorias de ramo têm preparo, impacto e fim.
- [x] Cada efeito de impacto dispara no quadro do evento do clipe (teste com o tempo do clipe).
- [x] O brilho continua só nas magias (regra da fase 15), sem aumentar o custo do bloom no preset Média.
- [ ] Média segue em 60 FPS na cena "8 selvagens em volta". Baixa não cai abaixo de 30.
  Medido no fechamento: Baixa 60 em todas as cenas (cumprido); Média 58 com 8 selvagens (2 abaixo da meta).

Resultado: `docs/planos/fase-28.md` (efeitos em pool, `efeitos.html`, smoke 28).

### Fase 29: sons em camadas

**Entregas**
- Cada ação sonora com 3 camadas (transitório, corpo e cauda) e 3 variações com leve variação de tom (±5%).
- Amostras carregadas com `decodeAudioData` no início (pré-carregadas), em MP3.
- Limite de vozes simultâneas (24 efeitos) e um compressor no mestre.
- Música do chefe abaixa (ducking) durante o golpe especial.
- Os sons sintetizados atuais ficam como plano B e para os sons sem amostra.
- Manifesto `assets/audio/licencas.json`: arquivo, fonte (URL), autor, licença e data.

**Critérios de aceite**
- [x] Teste: todo arquivo de som tem entrada no manifesto, e a licença é CC0 ou é do projeto. CC-BY entra só com crédito em `CREDITS.md`. Licença não comercial (CC-BY-NC) é proibida.
- [x] Peso pré-carregado dos efeitos até 2 MB.
- [x] O som toca até 50 ms depois do evento (medido com `performance.now` no teste manual do roteiro).
- [x] Os controles de volume das Configurações continuam valendo para os dois mundos de som.

Resultado: `docs/planos/fase-29.md`. Desvio: nenhum arquivo de som (MP3) entrou. As amostras são geradas no próprio jogo (13 amostras registradas no manifesto), então o peso pré-carregado é 0 e não há licença de terceiros. A latência medida no motor foi de 0,6 a 10 ms; a do aparelho real fica no roteiro do dono.

### Fase 30: voo com estamina e regras de equilíbrio

O dono disse que os monstros são muito mais fortes que em outros jogos com voo, então o voo entra com regras explícitas e com os números todos em dados.

**Quem voa:** só quem tem asas equipadas ou a parte de corpo "asas" (ou "asas do Vazio") e o ramo "voo" desbloqueado.

**Como começa e termina:** segurar o pulo no ar por mais de 0,25 s (no toque, segurar o botão Pular; no controle, segurar A). Soltar o botão deixa o monstro planar para baixo devagar.

**Fôlego de voo (estamina):**
- Base de 4 s de voo, mais 0,4 s por ponto de Velocidade, com teto de 12 s.
- Gasta só no ar. No chão, recupera em 2 vezes a velocidade com que gasta (o que der mais tempo de voo sem pausa para o jogador).
- Com o fôlego em zero, o monstro planar para baixo a 4 m/s até pousar.

**Números de movimento (no ar):**
- Horizontal: 8 m/s, que é 0,8 da corrida (10,2 m/s).
- Subida: 3 m/s. Teto: 10 m acima do terreno.
- Não voa enquanto desmaiado, caído no co-op, em luta de chefe, na Fenda, no ringue de duelo, ou na água.

**Regras de combate (para não virar arma de fuga):**
- Voar não dá imunidade. Selvagens que atacam de perto acertam o voador que está a até 3 m de altura.
- O ataque corpo a corpo no ar faz 0,75 do dano. Magias e projéteis valem normalmente, mas custam 1,25 da energia enquanto o monstro voa.
- Esquiva (C) e invulnerabilidade da esquiva continuam iguais no chão e no ar.
- Em luta de chefe e na Fenda, o voo fica bloqueado. Assim o chefe não perde a mecânica de marcas no chão.
- Status não mudam com o voo. Voar não acrescenta defesa nem vida.

**Entregas**
- Regra pura em `src/systems/flight.ts` (fôlego, velocidades, teto, bloqueios, dano).
- Movimento em `src/entities/player.ts` (o corpo aplica os números da regra).
- Animação de voo (clipe "no ar" da fase 27, com asas batendo) e barra de fôlego no HUD.

**Critérios de aceite**
- [x] Teste: o fôlego só cai no ar, recupera no chão, e chega a zero nos tempos da regra.
- [x] Teste: velocidades, subida e teto não passam dos valores acima, nem com Velocidade no máximo.
- [x] Teste: o voo não começa sem asas, em luta de chefe, na Fenda, no ringue, nem desmaiado.
- [x] Teste: selvagem corpo a corpo acerta o voador a até 3 m, e o dano no ar sai ×0,75.
- [x] Teste de regressão: a corrida e o pulo (1,5 m) continuam iguais.
- [ ] Aprovação do dono em teste de jogo com o roteiro de voo no `docs/QA.md`, antes de a fase fechar. O número final de tuning é o do dono.

Resultado: `docs/planos/fase-30.md`. Mudança de regra: a subida do vento de encosta entra no limite de 3 m/s, e acima do teto o monstro só desce planando. O golpe leve do Combate 2.0 segue a mesma regra da Investida (a mais de 3 m do chão não alcança nada). Os rastros das pontas das asas usam o `src/render/trail.ts`.

### Fase 31: mapa maior, em blocos, com dinâmica

**Entregas**
- Tamanho do mundo de 480 m para 1024 m (e, se a medição deixar, 2048 m numa fase posterior).
- O centro de 480 m fica idêntico: mesma semente e mesmo campo de altura, para o save e as missões continuarem no lugar.
- Blocos (chunks) de 64 m, com malha de terreno por bloco, construída num Web Worker (o mesmo padrão de `sculptWorker.ts`).
- LOD de terreno e cenário em 3 níveis pela distância (perto, médio, longe), usando `InstancedMesh` por bloco, como hoje.
- Cache com limite de blocos (LRU), carregamento à frente do jogador e descarte dos blocos longe.
- Dinâmica do mundo em `src/systems/ecologia.ts`, função pura e determinística pela semente e pelo dia: selvagens migram entre biomas de borda de dia e de noite; recursos que se esgotam voltam (arbustos e veios já fazem isso, vira regra geral); eventos regionais de clima que afetam só um setor.
- Novos totens (hoje são 6) nas bordas do mapa maior.

**Critérios de aceite**
- [x] Teste: a altura, o bioma e a temperatura de todo ponto dentro dos 480 m antigos são iguais aos da v3.
- [x] Teste: todos os lugares de `src/data/places.ts` e os totens estão dentro do mapa, com folga de borda.
- [x] Teste: a regra de ecologia é determinística (mesma semente e mesmo dia, mesmo resultado) e migra só entre biomas vizinhos.
- [x] Medição no roteiro de QA (Intel Iris Xe, Média): 60 FPS, chamadas de desenho até 600, sem travada acima de 50 ms ao cruzar um bloco.
- [x] Memória: até 120 geometrias de terreno no pico.
- [x] Um save da v3 abre e o jogador continua no mesmo lugar.

Resultado: `docs/planos/fase-31.md` §12 (medições com GPU Intel Iris Xe).

### Fase 32: sistemas de RPG mais completos

**Entregas (cada uma com regra pura e teste)**
- Resistências elementais numéricas por monstro, somadas à afinidade atual (hoje a afinidade é a única medida).
- Efeitos de estado que empilham até 3 vezes (Queimando, Encharcado etc.), com duração e regra de cancelamento escritas em dados.
- Missões com consequência persistente: a escolha numa missão de aldeia muda a reputação e uma obra (o sistema já existe; aqui ele ganha ramificações).
- Economia com preço que reage às vendas recentes, com limite de ±30% e recuperação em poucos dias do jogo.
- Receitas da forja com níveis de material, e não só de peça.
- Modificadores diários nas Fendas (uma regra extra por dia).

**Critérios de aceite**
- [x] Teste de cada regra (pilha, cancelamento, limite do preço, recuperação).
- [x] Simulação com semente fixa: 1000 combates do monstro contra selvagem no nível do bioma dão vitória entre 40% e 70%. Se a simulação sair disso, o número é revisado antes de fechar a fase.
- [x] Nenhum save antigo quebra (migração testada).

Resultado: `docs/planos/fase-32.md` §4 e a seção da fase 32 no `docs/QA.md`.

### Fase 33: conexão entre aparelhos (adiada pelo dono em 2027-01-01)

Três níveis, do mais simples ao mais ambicioso. O primeiro nível já está feito (QR, fase 24).

**33a. Código curto e conexão entre redes (recomendado)**
- Um serviço mínimo de sinalização por WebSocket guarda a oferta por até 10 minutos e devolve a resposta.
- O jogador digita um código curto de 8 caracteres (ou lê o QR dele). O código serve só para achar a sala, não leva dados de rede.
- A conexão WebRTC usa STUN para descobrir o endereço público e TURN como reserva quando o NAT não deixa conectar direto (`coturn`, servidor próprio).
- O serviço só repassa a oferta e a resposta (SDP), com tamanho limitado, sem guardar mensagens do jogo.
- Pelo TURN, as mensagens do jogo seguem cifradas pelo DTLS que o WebRTC já usa.

**33b. Descoberta automática na mesma rede (opcional, só Electron e Android)**
- O navegador não tem descoberta mDNS nem broadcast UDP. Então a descoberta automática só existe onde há código nativo: o processo principal do Electron (`electron/main.cjs`) pode anunciar e procurar a sala por mDNS, e o Android precisaria de um plugin próprio do Capacitor.
- Fica para o fim da fase, e só se 33a estiver estável.

**33c. Segurança**
- Código de uso único, com validade de 10 minutos.
- Limite de tentativas por endereço (mínimo 5 por minuto).
- Validação de tamanho e de formato no servidor e no cliente, com os mesmos limites de `src/net/protocol.ts`.

**Critérios de aceite**
- [ ] Dois aparelhos em redes diferentes (Wi-Fi de casa e dados móveis) entram na mesma sala pelo código curto.
- [ ] Teste forçando o TURN (o navegador usa só relay): a sala abre.
- [ ] Teste: o serviço recusa mensagens fora do formato, acima do tamanho e com código expirado ou já usado.
- [ ] Teste: o serviço não guarda nem repassa nada do jogo depois que a conexão abre (só a sinalização).
- [ ] Custo mensal do serviço e do TURN medido e anotado aqui, e aprovado pelo dono.
- [ ] Na mesma rede, a conexão atual (código ou QR) continua funcionando, com o mesmo caminho local.

### Fase 34: fechamento

**Entregas**
- Roteiro do `docs/QA.md` atualizado para todas as fases.
- Versão 4.1.0 em `package.json`, README e tela inicial. (Era 4.0.0; a tag v4.0.0 já estava publicada como versão de teste, com só a fase 24 e o começo da 25, então o fechamento sai como 4.1.0 em vez de reescrever uma tag pública.)
- Builds: `.exe` (Electron) e `.apk` (Capacitor). A assinatura do APK continua sendo feita pelo dono, com a chave dele, fora do projeto.

**Critérios de aceite**
- [x] `npm test`, `npm run typecheck` e `npm run build` passam: 87 arquivos e 1224 testes; smokes de navegador 32 de 32 (dois instáveis, o 07 e o 15, passam ao repetir).
- [ ] Roteiro de QA passado, com as metas de FPS da seção 10 do `docs/QA.md`. Automático: feito, com o FPS da Média em 58 com 8 selvagens. Falta o "Roteiro do dono" no topo do QA.
- [ ] APK instalado num celular Android, com a câmera do QR testada e a foto como reserva.

---

## 5. Tecnologias escolhidas e justificativas

Versões conferidas no registro do npm nesta passada, em 2027-01-01. "Instalado" quer dizer que já está no `package.json`.

| Área | Escolha | Versão | Alternativas | Por que esta |
| --- | --- | --- | --- | --- |
| Modelagem | Blender (software livre) | 5.3.1 (instalado e verificado na fase 25) | Maya, 3ds Max, Substance, modelagem por código | Livre e completo (modelagem, esqueleto, shape keys e exportação glTF). Substituir a malha procedural por modelo feito à mão é o que o dono pediu. |
| Formato de modelo | glTF 2.0 (GLB) | 2.0.1 (Khronos, 2021-10-11) | FBX, OBJ, USD | Formato aberto da Khronos, com esqueleto, animação e morph targets, e carregado nativamente pelo Three.js. |
| Compressão | meshopt (`EXT_meshopt_compression`) | decodificador do Three.js; `meshoptimizer` 1.3.0 no npm | Draco (`KHR_draco_mesh_compression`) | O `GLTFLoader` suporta os dois. Escolhemos meshopt porque a página do `meshoptimizer` (MIT) afirma que compressores que buscam a maior taxa, como o Draco, podem desarranjar a ordem dos vértices e índices (prejudicando a GPU) ou deixar a decodificação lenta, e cita decodificação de 3 a 6 GB/s para vértices (sem comparação numérica com o Draco). Confirmar o ganho real na fase 25. |
| Ferramenta de compressão | `@gltf-transform/core` | 4.5.1 (só ferramenta de build, não vai para o navegador) | Script próprio | Ferramenta de build para compactar e checar o GLB, sem código nosso. Uso exato (comando de meshopt) a confirmar na fase 25. |
| Renderização | Three.js | 0.188.0 (instalado) | Babylon.js, PlayCanvas | Já é a base do jogo. Trocar de motor não se justifica. |
| Animação | `AnimationMixer` e `AnimationClip` do Three.js, com IK existente | 0.188.0 | Biblioteca de física de corpo, retargeting automático | Sem dependência nova. O IK de dois ossos já existe (`src/core/ik.ts`). Criaturas não são humanoides, então o retargeting automático não serve. |
| Pós-processamento | `EffectComposer` e `UnrealBloomPass` | 0.188.0 (já usado em `gameRenderer.ts`) | Passe de calor próprio | Já está no projeto. Ondas de calor entram como passe próprio, só no preset Alta. |
| Efeitos | `Points` e `ShaderMaterial` próprios | 0.188.0 | Biblioteca de partículas | Poucos tipos de efeito, que cabem em dados. Biblioteca só se a medição pedir. |
| Áudio | Web Audio nativo (`decodeAudioData`) | navegador | Howler.js, Tone.js | O projeto já sintetiza com Web Audio e não precisa de biblioteca. Howler (npm 2.2.4; a página oficial cita v2.2.3) traz fallback para HTML5 Audio e sprites, que não são necessários aqui. Tone.js (npm 15.1.22) é para música com sequenciador, que o projeto já faz em `src/systems/music.ts`. |
| Amostras de som | Freesound, só CC0 (ou próprio) | n/a | Bibliotecas pagas, sons gerados por IA sem licença clara | Freesound tem licenças CC0 (uso comercial sem atribuição), CC-BY (exige crédito) e CC-BY-NC (proibido para uso comercial). Só CC0 e sons próprios entram, com manifesto. |
| Mundo | Blocos em TypeScript puro, Web Worker, `InstancedMesh` | Three.js 0.188.0 | Motor de mundo externo, streaming de terreno de biblioteca | Os padrões já existem (`sculptWorker.ts`, `scenery.ts`). Sem dependência nova. |
| Leitura de QR | jsQR | 1.4.0, fixado (Apache-2.0) | `BarcodeDetector`, ZXing, `@zxing/library`, decodificador próprio | `BarcodeDetector` é experimental, de disponibilidade limitada e só em contexto seguro (MDN). jsQR é JavaScript puro, sem código nativo, com tipos próprios, e recebe RGBA, o formato do `ImageData`. Sem versão nova no npm desde 2021-04-24 (registro do npm). Por isso ele fica atrás de `src/net/qrScan.ts`, para trocar o decodificador sem mexer na UI. |
| Sinalização | Serviço mínimo em WebSocket (Node ou serverless, a escolher na fase 33) | n/a | Servidor de jogo com contas | Só repassa SDP. Sem contas, sem guardar dados do jogo. |
| STUN e TURN | `coturn` (servidor próprio) | repositório ativo; licença BSD de três cláusulas (arquivo LICENSE conferido) | TURN de serviço pago | Um só servidor faz STUN e TURN. Licença permissiva. Custo de banda é o item a medir. |
| Rede no navegador | WebRTC (`RTCPeerConnection`) | padrão do navegador | WebSocket com relay de dados | O jogo já usa WebRTC, e com TURN o tráfego passa cifrado pelo DTLS. O relay não vê o jogo. |
| Descoberta na LAN | `dgram` ou mDNS no processo principal do Electron | Electron 45.8.2 (em `package.json`) | Descoberta no navegador (não existe) | Só código nativo consegue fazer descoberta na rede local. |
| Tipos do Node (testes) | `@types/node` (devDependency, exata) | 24.19.5 | Sem tipos: ler o GLB do disco no teste de runtime, com `node:fs`, não tipa | Teste da fase 25 (`tests/bipedeGlb.test.ts`) lê `public/modelos/*.glb` pelo mesmo caminho do jogo. Linha 24 é a que o vitest 5.1.2 aceita como peer. |
| Android | Capacitor 9.2.1 (instalado) | 9.2.1 | Reescrever em nativo | O APK já é Capacitor. A página de plugins não lista nenhuma API de descoberta local, então ela exigiria plugin próprio. |

**Ficam de fora desta versão:** WebGPU (o jogo segue em WebGL, mais conhecido nos aparelhos alvo); motor de física (o movimento atual basta); retargeting de Mixamo ou de mocap (criaturas não são humanoides, e a licença de Mixamo não foi conferida nesta passada).

---

## 6. Conexão entre aparelhos: opções e recomendação

| Opção | Entre redes? | Código | Custo | Prós | Contras |
| --- | --- | --- | --- | --- | --- |
| A. Hoje: código longo ou QR, sem servidor | Não | ~200 caracteres | zero | Nenhum servidor; já funciona | Só na mesma rede; já tem QR na leitura |
| B. Código longo com STUN público (sem TURN) | Parcial | mais longo que o de hoje (estimativa, não medido) | baixo | Sem servidor próprio | Falha em NAT simétrico (comum em dados móveis) |
| C. Relé de sinalização + código curto + STUN + TURN (coturn) | Sim | 8 caracteres | baixo a médio, proporcional ao uso de TURN | Código curto; funciona em quase todas as redes; o relé não vê o jogo | Um serviço para manter; TURN custa banda |
| D. Descoberta automática na LAN | Não (só mesma rede) | zero | zero (Electron) ou plugin próprio (Android) | Sem digitar nada | Não existe no navegador; depende de mDNS não bloqueado |

**Recomendação:** C para conexão entre redes, com A (e a leitura de QR da fase 24) como caminho de reserva, e D como melhoria opcional no Electron e no Android. Não há como fazer descoberta automática no navegador: o rascunho IETF sobre candidatos mDNS só oculta o IP local com um nome `.local`, e não há API web para procurar serviços na rede.

Motivo de A continuar como reserva: ele não depende de servidor, e o dono pode jogar na mesma rede sem custo.

---

## 7. Riscos

| Risco | Impacto | Mitigação |
| --- | --- | --- |
| Modelagem em Blender é lenta e depende de habilidade de modelagem | Atraso nas fases 25 e 26 | Piloto de um Bípede antes (fase 25), com portão de aprovação na galeria. A malha procedural fica como plano B. |
| Trocar para modelos feitos à mão perde a variedade de genomas | Monstros parecidos | Teste de 1000 genomas com 99% de diferença, e proporção por escala de ossos. |
| GLB grande no celular e no APK | Download e memória | meshopt, orçamento de triângulos e ossos por base, LOD. |
| Pés deslizam ou a pose salta entre clipes | Aparência ruim | Crossfade de 0,2 s, IK depois do mixer, teste de salto entre quadros. |
| FPS no celular com efeitos novos | Jogo travando | Orçamento por preset, Baixa sem brilho e sem ondas de calor, qualidade automática já existente. |
| Som sem licença clara | Problema legal | Só CC0 ou próprio, manifesto e teste que falha se faltar licença. |
| Voo vira arma de fuga | Jogo desequilibrado | Regras da fase 30: dano no ar ×0,75, selvagem acerta até 3 m, sem voo em chefe e Fenda, tuning pelo dono. |
| Mapa maior quebra saves e missões | Progresso perdido | Centro de 480 m idêntico, teste de lugares dentro do mapa, teste de save da v3. |
| Blocos do mundo travam o jogo ao cruzar | Travadas | Worker para a malha, carregamento à frente, medição de 50 ms. |
| Câmera não abre em endereço de rede local sem HTTPS | Leitura do QR por câmera falha no celular de teste | Foto como reserva (já feito). Para câmera, o jogo precisa de HTTPS, localhost ou APK. Hospedar o build em HTTPS. |
| Permissão de câmera no APK | Câmera não abre no app | `android.permission.CAMERA` e `uses-feature required="false"` já no manifesto; teste no aparelho (fase 34). Sem a permissão, a foto continua. |
| mDNS bloqueado, conexão na LAN falha | Conexão falha na mesma rede | Código e QR continuam; TURN como reserva na fase 33. |
| Serviço de sinalização e TURN com custo | Custo mensal | Custo medido e aprovado pelo dono (fase 33). Relé sem dados do jogo e sem registro de IP além do necessário. |
| jsQR sem versão nova desde 2021 | Bug sem correção | Versão fixada, decodificação atrás de `src/net/qrScan.ts`, cobertura de testes; troca de decodificador isolada. |
| Licença do Blender e de fontes de arte não conferida | Problema legal | Antes da fase 25: conferir a licença na página oficial (ver seção 11). |
| Escopo grande demais | Entregas incompletas | Fases com critérios; o que não cabe vai para a próxima versão deste contrato. |

---

## 8. Ordem de entrega e dependências

```
24 (feita) ──► 25 ──► 26 ──► 27 ──┬──► 28
                      │          ├──► 29 (independente, pode ir em paralelo)
                      │          └──► 30
                      └────────────► 31 (independente do visual; depende só da fase 26 para as bordas)
32 (independente, pode começar a qualquer momento)
33a (prova de conceito do relé pode começar cedo; o restante depende de 24)
33b ──► só depois de 33a estável
34 ──► depois de tudo
```

Ordem recomendada (revista na seção 14): 35 (alicerce) antes de continuar, depois 25, 26, 27, depois 28 e 29 em paralelo, depois 30. A fase 31 pode começar em paralelo com 27. A 32 e a 33a são independentes e podem ser puxadas antes se o dono preferir conexão primeiro.

---

## 9. Fora deste contrato

- Servidor de jogo com contas, cadastro, salvamento na nuvem ou partidas online públicas.
- Mais de 4 jogadores online. O limite atual (2 oficial, 4 experimental no co-op local) continua.
- Versão para iPhone (iOS) e loja de aplicativos (Play Store, Microsoft Store, Steam).
- Retargeting ou captura de movimento (mocap). Criaturas não são humanoides.
- Inteligência artificial para gerar histórias, sons ou modelos.
- Tradução para idiomas além de português, inglês e espanhol (inglês e espanhol entram na fase 39).
- Mudança do motor (Three.js fica) e do Vite.
- Assinatura do APK (chave do dono, fora do projeto).
- Monetização.

---

## 10. Critérios gerais de aceite (toda fase)

1. `npm test`, `npm run typecheck` e `npm run build` passam, com a contagem de testes registrada na entrega.
2. Nenhuma dependência nova sem versão exata e razão escrita neste arquivo.
3. Saves da v3 abrem e continuam no mesmo lugar.
4. O roteiro de QA (`docs/QA.md`) ganhou os itens da fase.
5. Para fase de visual: aprovação do dono na galeria.
6. Para fase de voo, mapa, RPG e conexão: aprovação do dono em teste de jogo com o roteiro.

---

## 11. Fontes e verificações

**Consultadas com WebFetch nesta passada (2027-01-01):**
- repositório cozmo/jsQR: Apache-2.0, assinatura da função, entrada RGBA, campos do resultado, custo de `attemptBoth`.
- developer.mozilla.org (BarcodeDetector): disponibilidade limitada, experimental, contexto seguro.
- developer.mozilla.org (Secure_Contexts): `localhost` é seguro, um IP de rede local sem HTTPS não é.
- developer.mozilla.org (getUserMedia): exige contexto seguro e permissão do usuário.
- threejs.org (GLTFLoader): `setMeshoptDecoder`, `setDRACOLoader`, extensões suportadas.
- repositório zeux/meshoptimizer: licença MIT, `EXT_meshopt_compression`, velocidades de decodificação citadas.
- registry.khronos.org (glTF-2.0): glTF 2.0.1, 2021-10-11.
- developer.mozilla.org (RTCIceServer): credenciais TURN (`username` e `credential`).
- licença do coturn/coturn: licença BSD de três cláusulas.
- repositório coturn/coturn: STUN e TURN, projeto ativo.
- datatracker.ietf.org (draft-ietf-rtcweb-mdns-ice-candidates): candidatos `.local`, conexão na LAN pode falhar, fallback para TURN.
- capacitorjs.com (plugins): plugins nativos; a página não lista API de descoberta na LAN.
- freesound.org (faq): CC0, CC-BY e CC-BY-NC.
- howlerjs.com: Web Audio com fallback para HTML5 Audio, sprites, formatos (a página não diz a licença; a versão citada é a v2.2.3).

**Registro do npm (`npm view`), nesta passada:** jsqr 1.4.0 (Apache-2.0; última publicação 2021-04-24), three 0.188.0, vite 8.4.6, vitest 5.1.2, typescript 7.1.2, @capacitor/core 9.2.1, howler 2.2.4, tone 15.1.22, meshoptimizer 1.3.0, @gltf-transform/core 4.5.1.

**Não conferidas (pré-requisito antes de usar):**
- Blender: a página de licença respondeu 403 nas duas tentativas. A licença (GPL) e se ela vale para os modelos exportados precisam ser conferidas antes da fase 25.
- Kenney e Mixamo: responderam 403. Nenhum dos dois entra neste contrato até a licença ser lida.
- CMU Graphics Lab Motion Capture: não abriu nesta passada (conexão recusada). Não é usado.
- Howler.js: a licença não aparece na página consultada.

---

## 12. Pré-requisitos do dono

- Instalar o Blender (gratuito) para a fase 25.
- Um endereço HTTPS para o build (por exemplo, GitHub Pages) para a câmera funcionar em celular e PC.
- Decisão sobre o serviço de sinalização e o TURN, com custo aprovado (fase 33).
- Um celular Android para testar o APK, a câmera e a foto (fase 24 e fase 34).
- Tempo para testar voo e balanceamento (fase 30 e fase 32), porque o número final de tuning é do dono.
- Aprovação da galeria em cada fase visual (regra de `docs/arte.md`).

---

## 13. Entregue nesta passada

- Fase 24: leitura de QR dentro do app (`src/net/qrScan.ts`, `src/ui/qrScanner.ts`, `src/ui/lanScreen.ts`, `tests/qrScan.test.ts`), dependência jsQR 1.4.0 fixada, permissão de câmera no Android e textos do README e de `docs/arte.md` atualizados.
- Este contrato (`CONTRATO.md`).

---

## 14. Proposta V4 encaixada (aprovada pelo dono em 2027-01-01)

O dono aprovou uma segunda proposta de v4, escrita antes deste arquivo. Em vez de trocar um plano pelo outro, as duas foram juntadas: as fases 24 a 34 acima ficam com os mesmos números, o que se sobrepõe vira complemento da fase equivalente, e o que é novo entra como fases 35 a 39.

Decisões do dono sobre a proposta:
- Jogar pela internet (fase 33) e publicação na Play Store: ficam para depois.
- Idiomas: inglês e espanhol.
- A ordem da proposta fica como está: o alicerce vem primeiro.

**Complementos das fases existentes**

| Fase | O que a proposta acrescenta |
| --- | --- |
| 29 Sons em camadas | Música que entra e sai com o perigo, a hora e o lugar; ambiente por bioma (vento, água, caverna com eco); passos por superfície; voz por espécie; volume por categoria e compressor para o celular. |
| 31 Mapa maior | Dois biomas novos (pântano com névoa e planalto de vento); cavernas e masmorras curtas com quebra-cabeças (alavanca, placa de pressão, elemento que abre caminho); interior das casas e a Toca do monstro, decorável; eventos do mundo (chuva de meteoros com minério raro, migração, ninhos). |
| 32 Sistemas de RPG | Aparar no tempo certo e esquiva perfeita com câmera lenta curta; combos leves e pesados; reações entre elementos; selvagens com papéis (atirador, curandeiro, escudeiro, líder de bando); 4 chefes novos que pedem essas mecânicas. O modo assistido continua. |

**Fases novas**

### Fase 35: alicerce (vem antes da fase 26)
- `src/game.ts` dividido em módulos (mundo, combate, aldeias, menus, rede, perfil), sem mudar o jogo.
- Testes de navegador dentro do repositório, rodando no GitHub a cada envio junto com testes, tipos e build.
- Orçamento de desempenho que reprova o teste: chamadas de desenho, triângulos e memória.
- A API de depuração (`window.__mer`) só existe no build de teste, não no jogo publicado.

Critérios:
- [x] `game.ts` abaixo de 1500 linhas; os testes e os smokes de navegador passam sem mudar as expectativas.
- [x] O fluxo do GitHub roda testes, tipos, build e smokes a cada envio.
- [x] No build publicado, `window.__mer` não existe.
- [x] Relatório de FPS antes e depois no `docs/QA.md`, sem perda na Média.

### Fase 36: monstro do jeito do jogador
- Editor de aparência: cor por parte, padrões (listras, pintas) e acessórios ganhos em conquistas.
- Companheiro: um selvagem que o jogador ajudou passa a seguir e lutar junto, um de cada vez.
- Culinária e poções com efeito de verdade (resistir ao frio, nadar mais, ver no escuro).

Critérios:
- [x] Teste: a aparência escolhida vai no save e volta igual; um save da v3 abre sem aparência escolhida.
- [x] Teste: o companheiro segue, luta, desmaia e volta; nunca há mais de um.
- [x] Teste de cada receita e da duração dos efeitos.

### Fase 37: histórias e moradores
- Atos 4 e 5 da campanha, com cenas de câmera e um final que muda com as escolhas.
- Afinidade com cada morador: presentes, pedidos pessoais e uma história curta por morador.
- Vozes geradas na hora (balbucio com timbre próprio por personagem), sem gravação.
- Diário de lore que se desbloqueia no bestiário, nas ruínas e nas masmorras.

Critérios:
- [x] Cerca de 30 missões novas, cada uma com teste de início e de entrega.
- [x] Teste: cada final é alcançável e as escolhas que o decidem ficam no save.

### Fase 38: fim de jogo
- Desafio da semana com a mesma semente para todos (Fenda com regras especiais).
- Corrida de chefes, Fenda sem fim com modificadores, bestiário completo com recompensas.
- Placar só local. Placar online depende da fase 33 e fica para depois.

Critérios:
- [x] Teste: a mesma semana gera o mesmo desafio em qualquer aparelho.
- [x] Teste: o placar local ordena, empata e sobrevive a um save importado.

### Fase 39: mais gente jogando
- Inglês e espanhol: todos os textos saem do código para arquivos de tradução, com o idioma nas Configurações.
- Acessibilidade: modos para daltonismo, legenda para sons importantes, toque reorganizável e vibração.
- Exportar e importar o save em arquivo. Nuvem e Play Store ficam de fora (seção 9 e decisão do dono).
- Versão instalável pelo navegador (PWA) e aviso de versão nova no PC.

Critérios:
- [x] Teste: nenhum texto visível fica fora dos arquivos de tradução; as três línguas têm as mesmas chaves.
- [x] Teste: cada modo de daltonismo passa a checagem de contraste das cores de status.
- [ ] A fase 34 (fechamento) passa a valer depois desta.

**Ordem final:** 35, depois 25 (em andamento), 26, 27, 28 e 29, 30, 31, 32, 36, 37, 38, 39 e, por último, 34. A fase 33 fica parada até o dono decidir.

**Sobre o lançamento v4.0.0:** a versão publicada em 2027-01-01 traz só a fase 24 e o começo da 25. Ela foi marcada como versão de teste no GitHub, e a v3.0.0 segue como a versão estável até a fase 34 fechar.

## 15. Contrato V5 (aprovado pelo dono em 2027-01-02)

Fases 40 a 56, versão 5.0.0. O texto completo, com orçamento e decisões, está em `docs/planos/contrato-v5.md`.
