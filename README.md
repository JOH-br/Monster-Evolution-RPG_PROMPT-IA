# Monster Evolution

RPG 3D de mundo aberto, single-player, em que o jogador **é** o monstro. A evolução segue linhagens e depende de status, afinidade elemental e sobrevivência. IP original, roda no navegador do PC e do celular.

Stack: Three.js + TypeScript + Vite, testes com Vitest e testes de navegador com Playwright. Os sons e as texturas são gerados em código; os modelos GLB das 5 bases são feitos pelo próprio projeto, num script do Blender (`tools/pipeline/build_modelos.py`). Nenhum arquivo de terceiros.

## Rodar

```bash
npm install
npm run dev        # http://localhost:5173 (e na rede local, para testar no celular)
npm test           # testes da lógica (mundo, monstro, sobrevivência, economia, combate, evolução, save)
npm run build      # checa os tipos e gera dist/
npm run preview    # serve o dist/
npm run build:teste   # build com a API de depuração (window.__mer), em dist-teste/
npm run test:browser  # todos os smokes de navegador (Python + Playwright, sem janela); --software sem GPU, --only 07,22 para alguns
```

O jogo publicado (`dist/`) não tem a API de depuração; o `test:browser` confere isso no fim.

**No celular:** com `npm run dev` aberto no PC, acesse pelo celular o endereço "Network" que o Vite mostra (mesma rede Wi-Fi). Se não abrir, libere o Node no firewall do Windows.

## Instalar (v4.1)

- **Windows:** baixe `Monster-Evolution-4.1.0-portatil.exe` e abra; não precisa instalar. F11 alterna a tela cheia. O save fica no próprio computador.
- **Android:** baixe `Monster-Evolution-4.1.0.apk` e abra no celular (o Android pede para permitir a instalação de apps fora da loja). O APK é assinado com a chave de lançamento do projeto, roda em tela cheia e salva fotos e cartões na galeria (Imagens › Monster Evolution) ou compartilha direto. Quem tinha o APK 2.0.0 (chave de depuração) precisa desinstalar antes; o save do celular fica no app, então exporte o slot antes se quiser guardar.

Para gerar de novo:

```bash
npm run dist:win       # release/Monster-Evolution-<versão>-portatil.exe (Electron)
npm run dist:android   # copia o dist/ para android/; depois, em android/: gradlew assembleRelease (JDK 21 e Android SDK)
```

O .exe usa o Electron e o .apk usa o Capacitor (ambos MIT), só como casca: o jogo é o mesmo `dist/` da versão web e não precisa de internet.

A assinatura do APK lê `android/keystore.properties`, que fica fora do Git e aponta para uma chave guardada fora do projeto; sem esse arquivo o `assembleRelease` gera um APK sem assinatura (o `assembleDebug` continua funcionando). O ícone sai de um monstro esculpido: `npx vite`, abra `/icon.html`, salve o canvas como PNG e rode `python tools/compose_icons.py <png> .` (Pillow) para gerar todos os tamanhos.

## Controles

| | Desktop | Celular |
|---|---|---|
| Mover | WASD / setas | Polegar na metade esquerda (joystick) |
| Câmera | Mouse (clique para capturar) · roda = zoom | Arrastar na metade direita |
| Correr | Shift | Botão Correr (liga/desliga) |
| Pular | Espaço | Botão Pular |
| Voar (com asas; segure o pulo no ar) | Segure Espaço ou V no ar | Segure o botão Pular no ar |
| Golpe leve (combo de até 3) | 1 ou clique esquerdo | Botão 💥 |
| Golpe pesado (segure para carregar) | X | Segure o botão 💥 |
| Aparar (no tempo do golpe) | Z | Botão de defesa |
| Habilidades ativas (4 na barra) | 2, 3, 4 e 5 (clique direito = a do 2) | Botões de magia e ✦ |
| Esquivar (com invulnerabilidade) | C | Botão 💨 |
| Travar alvo | Q | (mira automática) |
| Habilidades | K | Pausa → Habilidades |
| Descansar | R | Botão 💤 |
| Genealogia | T | Pausa → Genealogia |
| Falar / colher / treinar / minerar / forja / quadro / totem | E | Botão que aparece perto do NPC, arbusto, campo de treino, veio, bancada, quadro de avisos ou totem |
| Equipamento | U | Pausa → Equipamento |
| Receitas (cozinha) | O | Pausa → Receitas |
| Diário de lore | L | Pausa → Lore |
| Companheiro | N | Pausa → Companheiro |
| Bestiário | B | Pausa → Bestiário |
| Diário (missões, bestiário, conquistas, aldeias) | J | Pausa → Diário · toque no rastreador |
| Mapa e viagem rápida | M | Pausa → Mapa · totem aceso |
| Bolsa | I ou Tab | Botão 🎒 |
| Comer / beber rápido | F / G | Pela bolsa |
| Opções de diálogo | 1, 2, 3 | Toque na opção |
| Runas do treino de Mente | 1, 2, 3, 4 | Botões de runa |
| Emotes (acenar, dançar, pular, cochilar…) | H, depois 1 a 5 ou clique | Botão 😀 |
| Pausar | Esc ou P | Botão ⏸ |

A tela **Controles** (na tela inicial e na pausa) mostra todos os comandos no teclado, no controle e no toque. Os avisos e a barra de ações mostram sempre a tecla ou o botão do aparelho que você usou por último.

## Como funciona o monstro

- **Núcleos:** Rubro, Abissal e Celeste. Cada núcleo tem 80% de chance de gerar uma das suas 2 linhagens e 20% de gerar outra qualquer. A espécie e os status são sorteados. O núcleo também dá afinidade elemental oculta: quem nasce do Rubro aguenta mais frio, quem nasce do Abissal aguenta mais calor.
- **6 linhagens e 12 filhotes:**
  - Fera: Fagulho, Garrito.
  - Aurora: Lumito, Aurelo.
  - Maré: Bolhudo, Marolo.
  - Umbra: Sombrito, Nocti.
  - Ventania: Plumi, Brisote.
  - Rochedo: Pedrico, Musgolo.
- **Corpo modular (v2):** o corpo é montado por partes (tronco, cabeça, chifres, orelhas, braços, costas e cauda) sobre uma de 5 bases, escolhida na eclosão junto com a paleta (Natural, Variante ou Rara):
  - **Bípede:** fica de pé ao crescer; vai usar duas armas melhor que as outras bases.
  - **Quadrúpede:** a corrida mais rápida.
  - **Cauda:** desliza como serpente, nada melhor e ataca de mais longe.
  - **Nuvem:** flutua e passa por cima da água, mas é mais lenta.
  - **Lesma:** +15% de defesa e sobe ladeiras bem mais íngremes.
  - As pernas usam IK de dois ossos; a serpente ondula, a nuvem flutua e a lesma se contrai em ondas. A postura fica mais humanoide ou mais quadrúpede a cada estágio. Os selvagens usam o mesmo sistema, com IK só perto da câmera. Saves antigos ganham a base da sua linhagem.
- **Sobrevivência:**
  - A fome e a sede caem com o tempo, mais rápido correndo. A fome cai mais rápido no frio e a sede, no calor.
  - Ficar dentro d'água num lago mata a sede.
  - A temperatura do corpo segue a do ar, conforme a tolerância do monstro.
  - Frio, calor, fome e sede cortam a regeneração. Nos extremos, tiram vida. Com a vida em 0 (pelo clima ou em combate), o monstro desmaia, perde 10% dos Brilhos e acorda na clareira.
  - O tempo passado em cada condição fica registrado e pesa na evolução.
- **Clareira:** mais larga desde a v2, para caber os campos de treino. O monstro nasce perto de uma fogueira que aquece o ar até 28 °C. Ali vivem:
  - **Velho Tomo**, o guia: na primeira conversa dá comida, cantis, uma erva e 40 Brilhos; depois dá dicas.
  - **Dona Fivela**, a mercadora: vende comida, bebida e runas, e compra qualquer item por 40% do valor.
  - **Seu Malho**, o ferreiro (v2): conversa, dá dicas e abre a forja. A bancada ao lado dele também abre a forja.
- **Bolsa:** 24 espaços e 2 encaixes de runa do corpo. Desde a v2 as runas empilham até 10.
  - Consumíveis matam fome e sede, curam ou dão efeitos (Chá quente: Aquecido; Suco gelado: Refrescado; 2 min).
  - Materiais servem para vender.
  - Runas ficam equipadas: dão status, tolerância ao frio/calor e afinidade.
- **Arbustos:** dão Fruta-doce e voltam a frutificar em 90 s.
- **Combate:**
  - Ataque básico: corpo a corpo, vira sozinho para o alvo travado ou para o monstro mais perto.
  - Magias: o monstro conhece de graça (inatas) as magias dos 2 elementos com maior afinidade. Cada uma gasta Energia (máximo = 30 + Mente × 2).
    - Fogo: Bola de Fogo (queima).
    - Água: Jato d'Água (deixa lento).
    - Vento: Lâmina de Vento (rápida e barata).
    - Terra: Tremor (área, empurra).
    - Luz: Lampejo (cura e fere em volta).
    - Sombra: Mordida Sombria (rouba vida).
  - Cada magia lançada aumenta a afinidade com o elemento, então as magias conhecidas podem mudar.
  - Elementos: Fogo > Vento > Terra > Água > Fogo (1,5× e 0,67×). Luz e Sombra são fortes uma contra a outra.
  - Treino no uso: bater treina Força, lançar magias treina Mente, apanhar treina Defesa e correr treina Velocidade. A cada 100 pontos de treino, o status ganha +1.
  - Esquiva (C): um impulso de uns 4 m com 0,36 s de invulnerabilidade e 1,1 s de recarga.
  - Travar alvo (Q): a câmera acompanha o selvagem marcado; Q de novo solta.
- **Efeitos e combos (v2):** Queimando, Encharcado (lento), Congelado, Atordoado, Cego (erra 60% das mordidas) e Envenenado. Congelado e atordoado param o selvagem e cancelam a mordida que ele preparava. Combos elementais:
  - Fogo em alvo encharcado: Vapor (×1,5).
  - Água em alvo encharcado: congela.
  - Terra em alvo congelado: Estilhaçar (×2).
  - Vento em alvo queimando: Redemoinho de Fogo (×1,3, espalha a queimadura em volta).
  - Sombra em alvo cego: Emboscada (×1,6).
  - Luz em alvo envenenado: Purificação (×1,8).
- **Habilidades (K, v2):** a árvore nasce do corpo. Cada elemento da afinidade e das partes abre um grupo, e cada parte com ramo (mordida, garra, soco, chicote, voo, espinho, escudo, aura, veneno etc.) abre outro, então a árvore muda a cada mesclagem.
  - Pontos: 1 por nível, mais bônus de missões e chefes.
  - Em cada grupo: uma ativa, uma melhoria de 3 níveis (+15% de dano e −8% de recarga por nível) e uma passiva.
  - 4 chaves (Fúria, Vidro Arcano, Casca Dura, Sanguessuga) liberam depois de 5 pontos gastos. Cada uma tem um custo, como menos defesa ou menos vida.
  - A barra tem 4 ativas, e qualquer ativa conhecida vai para qualquer espaço. As ativas de ramo podem ser golpe, investida, área, projétil ou buff (Casco reduz o dano pela metade, Aura queima em volta).
  - Redistribuir mostra antes o que vai ser esquecido. É grátis no sandbox e custa 40 + 20 × nível Brilhos no jogo normal.
  - Se uma mesclagem troca uma parte, os pontos do ramo que fechou voltam.
- **Campos de treino (v2):** 6 campos em volta da clareira, cada um com placa e anel no chão. Chegue perto e aperte E:
  - Pedreira (Força): quebrar rochas com ataques.
  - Cachoeira (Defesa): ficar no círculo enquanto as ondas empurram.
  - Argolas (Velocidade): passar pelas argolas antes do tempo.
  - Runas (Mente): repetir a sequência que acende.
  - Alvos elementais (Mente): acertar alvos de elementos com a magia forte contra eles. Também dá afinidade com o elemento usado.
  - Bonecos (Força e Velocidade): seguir a sequência de golpes, magias e esquivas.
  - Cada campo dá medalha de bronze, prata ou ouro, com status e XP. O mesmo campo rende menos a cada vez no mesmo dia do jogo (20 min) e volta ao normal no dia seguinte. Afastar-se ou apertar E de novo cancela.
  - Descansar (R) cura 3× mais rápido e gasta menos fome e sede. Não funciona com um monstro atrás de você.
- **Monstros selvagens:** um por bioma. Ficam mais fortes longe da clareira, que é segura (eles não entram).
  - Rasteiro (Campos, Terra): passivo, só revida.
  - Geadinho (Ermos Gélidos, Água): agressivo.
  - Escaldante (Dunas de Brasa, Fogo): agressivo.
  - Os agressivos avisam antes de morder: dá para sair do alcance.
  - Derrotados dão XP, Brilhos e materiais para vender.
- **Evolução por mesclagem (v2):** o nível máximo é 30, com 4 mesclagens: níveis 5, 9, 15 e 22.
  - Em cada mesclagem o jogo oferece 3 mutações de partes do corpo. As "Sugeridas" vêm uma de cada parte; os botões de parte (Cabeça, Chifres, Orelhas, Braços, Costas, Cauda) mostram até 3 opções só daquela parte. O jogador escolhe a parte e a mutação.
  - As ofertas dependem da afinidade (partes do elemento forte), dos status (partes que combinam com o status em destaque), do cuidado (Nobre puxa coroa, asas, carapaça; Bravio puxa espinhos, lâminas, ferrão), da linhagem e das essências guardadas. Uma afinidade forte ou uma essência pode tingir a parte com outro elemento.
  - Cada mutação dá um bônus pequeno de status e abre um ramo de habilidade (usado pela árvore de habilidades). A parte escolhida entra no nível da mesclagem; as outras crescem um nível.
  - As 30 formas antigas viraram arquétipos: as mesclagens 1 e 2 ainda mudam o arquétipo pelas mesmas regras (Sombrio, Elemental, Natural, troca de linhagem; depois Nobre ou Bravio). As mesclagens 3 e 4 dão os títulos Desperto e Ancestral.
  - A seed do monstro muda um pouco as proporções (cabeça, membros, cauda). Num teste com 1000 monstros simulados, pelo menos 99% saem diferentes.
  - Saves antigos ganham as partes com que já eram desenhados e uma mesclagem por estágio.
- **Genealogia (T):** a linha da eclosão às 4 mesclagens, o corpo parte por parte (nível, elemento, ramo), os radares de afinidade e status, as ofertas prováveis da próxima mesclagem com a chance de cada uma e o medidor de cuidado. Embaixo, os arquétipos já descobertos e dicas dos que faltam. A bolsa mostra o radar de status.
- **Equipamento (U, v2):** 6 lugares: Cabeça, Arma 1, Arma 2, Tronco, Pernas e Pés. Qualquer arma vai em qualquer mão. A mochila de equipamentos guarda 30 peças. Não há durabilidade.
  - Raridades: Comum, Incomum, Raro, Épico e Lendário. Cada uma aumenta os status da peça, os afixos sorteados (0 a 3: Força, Defesa, vida, crítico, roubo de vida, dano de um elemento, frio, calor, energia, esquiva) e os encaixes de runa (0 a 3).
  - Peças de elemento dão afinidade e dano desse elemento. Algumas dão tolerância ao frio ou ao calor.
  - Ao escolher uma peça, a tela mostra o que muda: ▲ verde ou ▼ vermelho em cada status, e um radar com o status de agora (linha cheia) e com a peça (tracejado).
  - O corpo Bípede rende +15% nas armas com uma arma em cada mão.
  - As peças aparecem no monstro: elmo, tiara ou chifreira na cabeça, garra, cajado, lâmina ou escudo nas mãos (na boca e nas costas do quadrúpede), colete, couraça ou manto no tronco (sela nas outras bases), grevas ou faixas nas pernas e botas ou sandálias em cada pé (anel nas bases sem pernas). Peças raras ou melhores têm uma gema da cor da raridade.
- **Forja (v2):** 18 peças. As 6 básicas já vêm sabidas; os outros moldes caem dos monstros de cada bioma.
  - Cada peça pede materiais, Brilhos e um nível mínimo. A raridade é sorteada, com chances um pouco melhores em níveis altos.
  - Materiais: fibra e couro dos monstros, e veios de pedra em cada bioma (pedra-ferro nos campos, cristal de gelo no norte, âmbar de brasa no sul). Os veios brilham quando estão prontos e voltam em 150 s. Um deles fica ao lado da forja.
  - Desmontar devolve metade dos materiais e as runas encaixadas.
  - Monstros às vezes deixam uma peça pronta.
- **Runas (v2):** 6 famílias em 3 níveis (I, II, III). Três runas iguais viram uma do nível seguinte na forja (custa Brilhos). Encaixar é grátis; tirar custa Brilhos, e a runa volta inteira.
  - Palavras rúnicas: runas na ordem certa dão um bônus extra. Fornalha (Brasa + Força), Brasa Viva (Brasa + Vento), Maré Mansa (Maré + Mente + Maré), Rajada (Vento + Vento + Mente), Muralha (Casca + Casca + Força) e Clarividência (Mente × 3).
- **Missões (v2):** cada missão passa por disponível → ativa → pronta → entregue. Quem tem missão mostra "Missões (n)" no diálogo; ao chegar com uma pronta, a entrega é feita na hora (a recompensa nunca se perde fechando o diálogo).
  - Tipos: caçar, coletar, entregar, escoltar, explorar, acender totem, treinar (medalha), forjar, minerar, falar e chefe.
  - Campanha original em 3 atos: o Vale e o Guardião do bosque, a Geada e o Oásis com os seus guardiões, e a Fenda do Vazio. Cada passo abre o próximo; alguns pedem nível. Os guardiões são lutas de chefe (veja Chefes).
  - 9 missões laterais com os NPCs e 3 pedidos por dia no quadro de avisos da clareira (caça, minério ou entrega, treino). Os pedidos do quadro valem mais em níveis altos e somem no dia seguinte.
  - Recompensas: XP, Brilhos, itens, moldes, reputação e pontos de habilidade.
  - O rastreador (à direita) mostra a missão acompanhada, o progresso e a distância. A bússola no topo mostra N/L/S/O, o alvo da missão (◆), os totens acesos e as aldeias.
  - Escolta: o mascate Pipo segue o monstro e espera se ficar para trás; não usa totens.
- **Aldeias e reputação (v2):** Aldeia do Vale (oeste), Vila Geada (norte) e Oásis Rubro (sul), cada uma com casas, um chefe e um totem. Os selvagens não entram nelas. Missões dão reputação: Desconhecido, Conhecido, Amigo (30, ganha um molde da aldeia), Honrado e Herói (90, ganha um ponto de habilidade).
- **Dia, noite e clima (v2):** um dia dura 20 minutos e começa às 7h. À noite fica escuro, faz até 5 °C a menos e os selvagens agressivos notam o monstro de mais longe. O clima muda a cada 4 minutos por bioma: chuva nos campos (mata a sede devagar, Água +20%, Fogo −20%), nevasca no norte, tempestade de areia no sul, e céu nublado. Cada clima muda a temperatura, a névoa e a luz.
- **Mapa e viagem rápida (M, v2):** o mapa mostra só o que já foi explorado (névoa de guerra). Chegar perto de um totem o acende; no mapa, tocar num totem aceso viaja até ele, menos com um selvagem bravo por perto ou durante uma escolta. Há 6 totens: clareira, as 3 aldeias e 2 ruínas.
- **Diário (J, v2):** missões por ato com detalhes e recompensas, missões laterais e do dia, bestiário (cada selvagem visto, fraquezas e o que deixa), resumo das conquistas e a reputação de cada aldeia.
- **Conquistas (v3, Pausa → Conquistas):** 87 conquistas do perfil do aparelho (valem para todos os saves) em 7 categorias, com nível Bronze, Prata ou Ouro e pontos, barra de progresso nas que contam (esquivas, fotos, missões, dias…) e algumas secretas (❓ até sair). As recompensas mudam só a aparência: títulos no cartão do monstro, 6 molduras para fotos e cartão, 5 paletas de cor do monstro e os emotes Rugir e Girar. A aba Linha do tempo mostra quando e com qual monstro cada uma saiu. As conquistas dos saves da v2 entram sozinhas no perfil.
- **Vida nas aldeias (v3):** cada aldeia tem dois moradores novos com nome, rosto e rotina (trabalho de dia, praça no fim da tarde, casa à noite, quando dormem): Grão, o moleiro, e Tita Colmeia, a apicultora, no Vale; Bruma, a pescadora, e Vovó Lã, a tecelã, na Geada; Duna, a guia de caravanas, e Ferrolho, o consertador, no Oásis.
  - Uma linha de 6 missões por aldeia (abre depois do ato da aldeia na campanha), com uma defesa (ondas de selvagens bravos entram na aldeia; sair dela ou desmaiar adia), duas obras e uma festa. Algumas entregas fazem uma pergunta: a resposta muda a recompensa e fica lembrada.
  - As obras aparecem na aldeia e ajudam: celeiro (uma cesta de frutas por dia com o Grão), moinho, forno comunal (a Vila Geada fica quente), casas novas, cisterna (a sede volta devagar no Oásis), toldos (menos calor no Oásis) e a festa, com bandeirolas e lanternas.
  - Cada aldeia tem um quadro de pedidos com uma caça e uma encomenda por dia, pagas em reputação daquela aldeia.
  - ❗ em cima de quem tem missão para dar e ❔ em quem espera uma entrega.
- **Elites (v2):** a partir do nível 3, cerca de 1 selvagem em 14 nasce elite: maior, com aura dourada, ★ no nome e 1 a 3 traços (Blindado, Veloz, Furioso, Vampírico, Regenerador, Espinhoso). Tem 3 a 5 vezes a vida e dá o triplo de XP e Brilhos, sempre uma peça Rara ou Épica (ou uma runa de nível II) e uma essência do seu elemento para a próxima mesclagem. Espinhoso devolve parte do dano corpo a corpo; Regenerador se cura quando fica em paz.
- **Chefes (v2):** quatro arenas: o Guardião do Vale (Bosque do Guardião, a oeste, nível 9), o Guardião do Gelo (Lago Congelado, norte, 15), o Guardião da Brasa (Cratera de Brasa, sul, 15) e o Vazio (A Fenda, nordeste, 24, abre na última missão da campanha). O guardião dorme até o monstro ter o nível mínimo; entrar na arena o acorda.
  - Cada chefe tem 2 ou 3 fases pela vida (marcas na barra do topo). Na troca de fase ele ruge (fica imune), fica mais rápido e pode chamar ajuda. Cada fase abre com o seu golpe típico.
  - Os golpes especiais aparecem antes no chão em vermelho e vão se enchendo até cair: pisão em volta dele, investida em linha, chuva de círculos e chamado de ajuda. A chuva deixa gelo, lava, pedra ou sombra no chão por alguns segundos. Esquivar ou sair da marca evita o golpe.
  - Desmaiar na luta é um ponto de controle: o monstro acorda na beira da arena e o chefe volta à vida do começo da fase. Sair para longe da arena encerra a luta, e o chefe se recupera.
  - Cada chefe tem música própria (feita na hora pelo Web Audio, sem arquivos), mais rápida a cada fase.
  - A primeira vitória dá XP, Brilhos, pontos de habilidade, essências, uma peça lendária do guardião e uma mutação exclusiva (Galhada Ancestral, Manto de Gelo, Cauda Vulcânica, Asas do Vazio) que nunca sai em mesclagens. A mutação pode ser aceita na hora ou depois, no altar da arena.
  - O altar de um guardião vencido oferece a revanche: cada vitória sobe o chefe 5 níveis (até 30), com mais vida e golpes mais frequentes. A revanche paga menos, mas pode dar outra peça lendária ou épica.
- **Loja:** toque vende 1 unidade; segurar o item (ou Shift+Enter) pede confirmação e vende a pilha inteira.
- **Salvar (v2):** 3 slots de save, cada um com um monstro. O jogo salva sozinho a cada 20 s, ao pausar, ao trocar de aba, ao evoluir e ao sair. "Continuar" abre o slot salvo por último; "Novo Jogo" usa o primeiro slot livre e, com os três ocupados, pergunta qual substituir. Cada slot pode ser exportado para um arquivo `.json` e importado de volta. O save da versão 1 vai sozinho para o slot 1 (fica uma cópia de segurança). Um save corrompido ou adulterado é corrigido ou ignorado, nunca trava o jogo.
- **Sandbox:** botão na tela inicial, com save separado que nunca mexe nos slots. O painel (F1 ou Pausa › Painel do sandbox) muda nível, status, afinidades, cuidado, desmaios e Brilhos, dá qualquer item, dá essências, cria qualquer selvagem no nível escolhido, teleporta, liga modo deus, congela a sobrevivência, mostra a área de acerto dos selvagens, muda a velocidade do tempo e força a evolução. Na v2 também dá qualquer peça em qualquer raridade, ensina todos os moldes, dá materiais e leva até a forja; ali forjar, fundir e tirar runas são de graça. A seção "Mundo vivo" muda a hora e o clima, a reputação de cada aldeia, completa as missões ativas, revela o mapa, acende todos os totens e leva às aldeias e ao quadro. A seção "Elites e chefes" cria uma elite de qualquer espécie, começa a luta de qualquer chefe (sem pedir nível), leva até cada arena, encerra a luta e zera as vitórias.
- **Configurações (v2):** todas as teclas podem ser trocadas (uma tecla já usada troca de lugar com a outra ação). Também dá para escolher a dificuldade (Fácil, Normal ou Difícil, a qualquer hora), o modo assistido (metade do dano, mira mais ampla), o tamanho do texto, reduzir movimento, tremor de câmera, correr com um toque e brilho nas magias. Na v3: HUD completo, compacto (só ícones) ou mínimo (só vida e energia; a barra de ações some fora de combate), e dicas na primeira vez (que podem ser revistas).
- **Controle (gamepad):** analógico esquerdo move, direito gira a câmera, A pula, X ataca, LB/RB/LT/RT as 4 ativas, B esquiva, R3 trava o alvo, Y interage, L3 corre, Start pausa; emotes, equipamento, habilidades, diário e foto ficam no menu do Start. Nos menus, o direcional ou o analógico leva ao botão mais perto naquela direção, A confirma, B volta, LB/RB trocam de aba, o analógico direito rola a lista e esquerda/direita mudam controles deslizantes. O botão em foco ganha um contorno amarelo.
- **Co-op local (v2):** Pausa › Co-op local põe mais um jogador no mesmo computador, com tela dividida. O J1 joga no teclado e mouse (ou num controle); cada parceiro precisa de um controle. 2 jogadores é o modo oficial; 3 e 4 são experimentais (tela em 4 partes, HUD mais enxuto).
  - Cada parceiro traz o próprio monstro de um slot de save (um slot vazio choca um monstro novo) e o save dele é gravado ao sair. O mundo e a hora são do J1; cada um avança as missões do próprio save. No sandbox entram só monstros de teste, que não salvam.
  - A tela se divide lado a lado numa janela larga e em cima/embaixo numa janela alta. Cada parceiro tem o seu cartão de vida e energia; os menus ficam com o J1.
  - Os selvagens vão atrás do jogador mais perto. Cada um ganha o próprio saque de um selvagem derrotado perto dele (até 45 m), e o abate conta nas missões dos dois.
  - Com vida zero, o jogador cai em vez de desmaiar: um parceiro parado perto dele por 3 s o levanta com 40% da vida. Depois de 30 s caído, ou quando todos caem, desmaia.
  - Um chefe tem 60% a mais de vida com 2 jogadores. Um efeito aplicado por um jogador e completado pelo outro faz um combo em dupla, mais forte.
  - Ringue de duelo perto da aldeia: com os dois dentro, E começa um duelo com contagem. O dano vai para uma barra só do duelo (não para a vida de verdade) e sair do ringue é desistir.
  - No celular não há tela dividida.
- **Rede local (v2, experimental):** dois aparelhos na mesma rede (Wi-Fi ou cabo) jogam juntos, cada um na sua tela, sem servidor nenhum.
  - Quem hospeda: Pausa › Co-op local › Convidar pela rede › Gerar convite. Mande o código (ou mostre o QR, que abre o jogo direto na tela de entrar).
  - Quem entra: na tela inicial, Entrar numa sala › escolha o monstro de um slot › Ler QR do convite (a câmera lê o QR da tela de quem hospeda; sem câmera, escolha uma foto) ou cole o código › Gerar resposta. Quem hospeda lê o QR da resposta (ou cola) e toca em Conectar.
  - Quem hospeda decide tudo: selvagens, dano, saque, chefes e a hora. Quem entra só move o próprio monstro; um salto impossível é recusado e o monstro volta para onde estava.
  - O save de quem entra continua no aparelho dele e é regravado a cada 2 s com o que quem hospeda manda. Antes de entrar, o jogo guarda uma cópia do save como estava.
  - Na sala, os menus do monstro (habilidades, equipamento, árvore) e as mesclagens ficam para quando cada um jogar o próprio save.
  - O código leva o endereço do aparelho na rede: entre só em salas de quem você conhece. Os dados não saem da rede local.
- **Fim de jogo (v2):**
  - **Fendas:** um portal no campo a oeste da aldeia abre no nível 10 (ou depois do primeiro chefe). E entra: 3 ondas de selvagens contra o relógio, com elites a partir da Fenda 3. Vencer paga Brilhos e XP e libera a próxima; sair do círculo, cair ou deixar o tempo acabar fecha a Fenda.
  - **Novo Jogo+:** depois dos 4 chefes, a Pausa mostra Novo Jogo+. Missões, reputação e chefes recomeçam, com selvagens mais fortes a cada ciclo; o monstro, o equipamento, a bolsa, os Brilhos, o mapa, os totens, o bestiário, as conquistas, o recorde das Fendas e as obras das aldeias ficam.
  - **Modo foto (F2):** sem HUD, câmera livre, filtros, foto em PNG e cartão do monstro em PNG.
- **XP:** cada bioma novo descoberto dá 20 XP, e cada 100 m andados dão 2 XP. Ao subir de nível, os status crescem conforme a linhagem e a vida enche.

## Estrutura

```
src/
  jogo/      as partes do jogo (mundo, combate, combate 2.0, aldeias, menus, rede, mapa, conteúdo, depuração) e jogo/sistemas/ (voo, som, efeitos, mundo, qualidade), ligadas ao Game
  core/      laço, RNG com seed, IK de duas juntas, configurações, presets de qualidade, persistência
  data/      elementos, linhagens, núcleos, espécies e formas evoluídas, itens, NPCs, magias, selvagens, chefes e elites, lugares, missões e conquistas (só dados)
  systems/   regras do jogo: criação do monstro, sobrevivência, XP/nível, bolsa, partida, combate, IA dos selvagens, evolução, missões, dia/noite e clima, lutas de chefe, co-op (tela dividida, caídos, saque, duelo), conquistas, save
  world/     campo do mundo (altura, bioma, temperatura), cenário, decoração, arbustos e veios
  entities/  corpo do jogador (movimento/física) e câmera em 3ª pessoa: lógica pura
  input/     teclado/mouse, controles de toque e o mesclador
  render/    renderer, céu/névoa/luz do dia, terreno, cenário instanciado, criatura modular (partes + IK + toon + equipamento), NPCs, aldeias, totens, quadro, clima, marcas de ataque dos chefes e altares, forja, veios e fogueira
  render/glb/     modelos GLB das 5 bases (carregamento, montagem por peças, queda para o esculpido)
  render/fx/      efeitos visuais em pool (preparo, impacto, trilhas, reações)
  render/sculpt/  arte v3 e rostos únicos (faceGenome, faceRig): receitas (genoma → esqueleto + formas), escultura por campo de distância, texturas desenhadas em código e o monstro com pele e ossos
  gallery.ts  galeria de modelos (gallery.html): antes e depois
  audio/     som em camadas gerado em código (Web Audio): música por perigo, hora e lugar, ambiente por bioma, passos por superfície, vozes e balbucio
  net/       rede local: código de sala, QR, mensagens validadas e a conexão WebRTC (sem servidor)
  ui/        título, configurações, pausa, co-op local, rede local e cartões dos parceiros, HUD, bússola e rastreador, barra do chefe, diário, mapa, barra de ações, diálogo, bolsa, loja, evolução, árvore, habilidades, textos presos ao 3D
  trainingField.ts  campos de treino (a regra fica em systems/training)
  combatScene.ts  monstros selvagens, projéteis e efeitos (a regra fica em systems/combat e systems/wild)
electron/    casca do .exe (Electron)
android/     projeto do .apk (Capacitor)
docs/arte.md bíblia de arte da v3 (estilo, cores, estampas, orçamento)
tests/       Vitest, quase só a lógica (o teste das aldeias monta as casas para checar o espaço livre)
tests/browser/  smokes de navegador (Playwright, sem janela), orçamento de desempenho e medição de FPS
tools/pipeline/ script do Blender que gera os GLB e o validador
docs/planos/ plano e resultado de cada fase do contrato 4
```

Regra da arquitetura: `core/`, `data/`, `systems/`, `world/` e `entities/` não importam Three.js, então tudo que decide o jogo é testável sem navegador.

## Fases

1. **Feita:** cena 3D com 3 biomas, movimento no desktop e no celular, menu e configurações.
2. **Feita:** escolha entre 3 núcleos (sorteio + tendência de linhagem + afinidade oculta), nome e HUD de sobrevivência.
3. **Feita:** bolsa, Brilhos com compra e venda, guia e mercadora, fogueira e arbustos.
4. **Feita:** combate, magias elementais, monstros selvagens, treino de status e descanso.
5. **Feita:** árvore de evolução por linhagens (30 formas evoluídas) e Save/Load com validação.

### Contrato 2 (v2)

6. **Feita:** sandbox, entrada unificada (teclado, toque e gamepad, teclas remapeáveis), save v2 com 3 slots, migração e exportar/importar, dificuldade e acessibilidade.
7. **Feita:** corpo modular com 5 bases (Bípede, Quadrúpede, Cauda, Nuvem, Lesma), animação procedural com IK, toon shading em 3 faixas, contorno só no jogador, escolha de base e paleta na eclosão e traços de cada base no jogo.
8. **Feita:** evolução por mesclagem (nível 30, mesclagens nos níveis 5, 9, 15 e 22, 3 ofertas por mesclagem) e genealogia com radares e ofertas prováveis.
9. **Feita:** árvore de habilidades pelo corpo e pela afinidade (ativas, melhorias, passivas e chaves), redistribuição com prévia, barra com 4 ativas, esquiva com invulnerabilidade, travar alvo, 6 efeitos com combos elementais e 6 campos de treino com medalhas e rendimento que cai no mesmo dia.
10. **Feita:** equipamento em 6 lugares com raridades e afixos, comparação verde/vermelho com radar, peças visíveis no monstro (todas as bases), ferreiro Seu Malho com forja de 18 peças, moldes que caem dos monstros, veios de minério por bioma, runas em 3 níveis com fusão, encaixes e palavras rúnicas, e desmontar.
11. **Feita:** missões (campanha em 3 atos, laterais e quadro diário) com diário, rastreador e bússola, 3 aldeias com chefes e reputação, dia e noite, clima por bioma, mapa com névoa de guerra e viagem rápida por totens, bestiário e 22 conquistas.
12. **Feita:** elites com 6 traços e saque garantido, 4 chefes com 2 a 3 fases, golpes marcados no chão, perigos que ficam, ponto de controle ao desmaiar, barra no topo, música própria, peça lendária, mutações exclusivas, altar com revanche mais difícil e 4 conquistas novas.
13. **Feita:** co-op local em tela dividida (2 jogadores oficiais, até 4 experimental), cada um com o seu save e controle, selvagens que escolhem o mais perto, saque por jogador, cair e levantar o parceiro, chefe mais forte em dupla, combo em dupla e ringue de duelo.
14. **Feita (experimental):** rede local por WebRTC sem servidor, com código ou QR, quem hospeda decidindo o jogo, cada um na sua tela, save de quem entra gravado no aparelho dele e mensagens validadas.
15. **Feita:** brilho (bloom) só nas magias, partículas, explosão de luz na mesclagem e espiral ao subir de nível, tremor de câmera (desligável), música que muda entre exploração (por bioma, de dia e de noite), combate e chefe, cenário com nível de detalhe (perto completo e com sombra, longe simplificado), qualidade automática, modo foto (F2) com filtros, foto e cartão do monstro em PNG, alto contraste, texto até 175%, travar alvo segurando, segurar para repetir golpes e modo assistido com metade da fome e sede, Fendas (ondas contra o relógio, um nível a cada vitória) e Novo Jogo+.

### Contrato 3 (v3: polimento visual)

16. **Feita:** bíblia de arte ([docs/arte.md](docs/arte.md)), monstros esculpidos (formas macias unidas sem emenda, viradas malha na hora), uma malha com esqueleto por monstro, dedos, garras, presas e chifres em tubos, olhos pintados com íris e brilho, estampas por base desenhadas em código (pintas, listras, escamas com relevo, manchas), placas na barriga, oclusão nas dobras, luz de borda, 4 níveis de detalhe e a galeria de antes e depois (botão Galeria de modelos na tela inicial).
17. **Feita:** o monstro do jogo e os selvagens passam a ser esculpidos: uma malha com esqueleto por monstro, gerada em segundo plano (Web Worker, com plano B sem travar) e compartilhada entre monstros iguais, detalhe pela qualidade gráfica, rosto completo (olhos com pálpebras de cima e de baixo, sobrancelhas, boca com dentes, presas e língua) e equipamento preso aos ossos. Saves antigos abrem sem conversão: o visual vem do genoma.
18. **Feita:** animação em camadas que se misturam (parado, andando, correndo, nadando, no ar), pés presos ao chão por IK, cabeça e olhos seguindo o alvo travado ou o selvagem mais perto (e olhadas para os lados), piscadas, molas na cauda, orelhas e asas, inclinação nas curvas, achatar ao cair, ataque em 3 tempos (preparo, golpe, volta), tranco ao levar golpe com piscar vermelho, cair desmaiado e levantar, comemorar, 8 expressões ligadas ao estado (dor com pouca vida, triste com fome ou sede, bravo em combate, sono à noite) e 6 emotes (4 desde o início, 2 por conquistas).
19. **Feita:** selvagens esculpidos por espécie, com elites (peças um nível acima e aura dourada) e chefes (aura violeta pulsante e cara de bravo); os 6 moradores e o Pipo viram personagens esculpidos com roupa e ferramenta próprias (casco e cajado do guia, chapéu e mochila da mercadora, avental, óculos e martelo do ferreiro, vestido e enxada, cachecol e chifres, túnica e turbante), que olham para você e sorriem de perto; árvores, pinheiros, cactos e pedras ganham formas irregulares, copas em cachos, raízes, musgo e neve no topo, e sombra na base.
20. **Feita:** avisos que seguem o aparelho em uso (tecla, botão colorido do controle ou dica de toque) na barra de ações, no aviso de interação, nos emotes e nas mensagens; tela Controles com os três aparelhos; 12 dicas na primeira vez, cada uma no seu momento; HUD redesenhado com ícones e modos completo, compacto e mínimo; navegação completa dos menus pelo controle (direção espacial, abas com LB/RB, rolagem e ajustes no analógico); botão 😀 de emotes no toque.
21. **Feita:** ícone próprio (um monstro esculpido) no .exe, no Android (normal, redondo e adaptativo) e na aba do navegador; APK de lançamento assinado com chave própria (guardada fora do projeto); Android em tela cheia imersiva; foto e cartão salvos na galeria ou compartilhados pelo próprio celular (e pelo navegador, onde ele permite); moradores longe deixam de ser desenhados; versão 3.0.0.
22. **Feita:** 87 conquistas por perfil (Bronze, Prata e Ouro, pontos, secretas e barras de progresso) com tela nova, filtros por categoria e linha do tempo; recompensas de aparência (títulos no cartão, molduras, paletas e os emotes Rugir e Girar); 6 moradores novos com rotina diária; 18 missões em linhas de 6 por aldeia com defesas em ondas, obras que aparecem na aldeia e dão vantagens, festas e escolhas nas conversas; quadro de pedidos em cada aldeia; marcas ❗ e ❔ sobre quem dá ou recebe missões.
23. **Feita:** passada de QA com roteiro completo ([docs/QA.md](docs/QA.md)): sons próprios para subir de nível, conquistas (por nível), missões, obras, ataques à aldeia, comer e beber e menus; metas de FPS medidas por cena e qualidade (60 FPS na Média numa placa integrada); o Novo Jogo+ mantém as obras das aldeias; dicas não cobrem menus; bandeirolas da festa em uma chamada de desenho.

### Contrato 4 (v4)

24. **Feita:** leitura do QR do convite pela câmera ou por foto, dentro do app.
25 e 26. **Feitas:** as 5 bases e todas as peças do corpo em GLB, feitas por um script do Blender, com esqueleto, peças por encaixe e expressões; cada monstro tem um rosto próprio (olhos, pálpebras, nariz, boca, dentes, marcas) tirado do genoma, e os moradores e chefes têm rosto feito à mão. Sem o GLB, o monstro volta para a malha esculpida.
27. **Feita:** corpo animado por clipes (parado, andar, correr, nadar, voar, golpes, aparo, esquiva e emotes) com fusão, pés presos ao chão e eventos de quadro para som e efeito.
28. **Feita:** efeitos de habilidade com preparo, impacto e fim por elemento e por ramo, trilhas, reações entre elementos e avisos de golpe, tudo em pool (sem criar nada por quadro).
29. **Feita:** som em camadas: música que sobe com o perigo, muda com a hora e o lugar, ambiente por bioma (caverna com eco), passos por superfície, voz por espécie, balbucio dos moradores e volumes por categoria.
30. **Feita:** voo com fôlego (4 a 12 s), teto de 10 m, correntes de vento nos pilares do planalto, câmera de voo e regras de equilíbrio (sem voo em luta de chefe, na Fenda, no ringue e em lugar fechado; golpe corpo a corpo não alcança do alto).
31. **Feita:** mapa de 1024 m em blocos carregados em segundo plano, pântano e planalto, 6 masmorras com quebra-cabeças, interior das casas, a Toca decorável, eventos do mundo e 12 totens.
32. **Feita:** Combate 2.0: golpes leves e pesados em combo, aparar e esquiva perfeita com câmera lenta curta, postura, 15 reações entre elementos, selvagens com papéis (atirador, curandeiro, escudeiro, líder de bando) e 4 chefes novos (Brumagoa, Altaneiro, Grilhão e Lumiara).
35. **Feita:** alicerce: `game.ts` dividido em partes e sistemas, smokes de navegador no repositório e no GitHub, orçamento de desempenho e API de depuração só no build de teste.
36. **Feita:** editor de aparência (cor por parte, padrões, acessórios de conquista), companheiro que segue e luta junto, culinária e poções com efeito.
37. **Feita:** atos 4 e 5 com final que muda com as escolhas, afinidade com os moradores (presentes, pedidos e histórias), cerca de 30 missões novas e diário de lore.
38. **Feita:** desafio da semana, corrida de chefes, Fenda sem fim com modificadores, recompensas do bestiário e placar local.
39. **Feita:** inglês e espanhol (todos os textos em arquivos de tradução, idioma nas Configurações, troca na hora e a língua do sistema na primeira vez), modos para daltonismo, legendas dos sons importantes, botões de toque arrastáveis, vibração, save exportado e importado em arquivo com motivo claro quando falha, e versão instalável pelo navegador que abre sem internet, com aviso de versão nova.
