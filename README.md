# Monster Evolution

RPG 3D de mundo aberto, single-player, em que o jogador **é** o monstro. A evolução segue linhagens e depende de status, afinidade elemental e sobrevivência. IP original, roda no navegador do PC e do celular.

Stack: Three.js + TypeScript + Vite, testes com Vitest. Todos os gráficos e sons são gerados em código, sem arquivos de terceiros.

## Rodar

```bash
npm install
npm run dev        # http://localhost:5173 (e na rede local, para testar no celular)
npm test           # testes da lógica (mundo, monstro, sobrevivência, economia, combate, evolução, save)
npm run build      # checa os tipos e gera dist/
npm run preview    # serve o dist/
```

**No celular:** com `npm run dev` aberto no PC, acesse pelo celular o endereço "Network" que o Vite mostra (mesma rede Wi-Fi). Se não abrir, libere o Node no firewall do Windows.

## Controles

| | Desktop | Celular |
|---|---|---|
| Mover | WASD / setas | Polegar na metade esquerda (joystick) |
| Câmera | Mouse (clique para capturar) · roda = zoom | Arrastar na metade direita |
| Correr | Shift | Botão Correr (liga/desliga) |
| Pular | Espaço | Botão Pular |
| Investida (ataque) | 1 ou clique esquerdo | Botão 💥 |
| Magias | 2 e 3 (clique direito = a do 2) | Botões de magia (ícone do elemento) |
| Descansar | R | Botão 💤 |
| Genealogia | T | Pausa → Genealogia |
| Falar / colher | E | Botão que aparece perto do NPC ou arbusto |
| Bolsa | I ou Tab | Botão 🎒 |
| Comer / beber rápido | F / G | Pela bolsa |
| Opções de diálogo | 1, 2, 3 | Toque na opção |
| Pausar | Esc ou P | Botão ⏸ |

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
- **Clareira:** o monstro nasce perto de uma fogueira que aquece o ar até 28 °C. Ali vivem:
  - **Velho Tomo**, o guia: na primeira conversa dá comida, cantis, uma erva e 40 Brilhos; depois dá dicas.
  - **Dona Fivela**, a mercadora: vende comida, bebida e runas, e compra qualquer item por 40% do valor.
- **Bolsa:** 24 espaços e 2 encaixes de runa.
  - Consumíveis matam fome e sede, curam ou dão efeitos (Chá quente: Aquecido; Suco gelado: Refrescado; 2 min).
  - Materiais servem para vender.
  - Runas ficam equipadas: dão status, tolerância ao frio/calor e afinidade.
- **Arbustos:** dão Fruta-doce e voltam a frutificar em 90 s.
- **Combate:**
  - Investida: ataque corpo a corpo que vira sozinho para o monstro mais perto.
  - Magias: o monstro conhece as magias dos 2 elementos com maior afinidade. Cada uma gasta Energia (máximo = 30 + Mente × 2).
    - Fogo: Bola de Fogo (queima).
    - Água: Jato d'Água (deixa lento).
    - Vento: Lâmina de Vento (rápida e barata).
    - Terra: Tremor (área, empurra).
    - Luz: Lampejo (cura e fere em volta).
    - Sombra: Mordida Sombria (rouba vida).
  - Cada magia lançada aumenta a afinidade com o elemento, então as magias conhecidas podem mudar.
  - Elementos: Fogo > Vento > Terra > Água > Fogo (1,5× e 0,67×). Luz e Sombra são fortes uma contra a outra.
  - Treino: bater treina Força, lançar magias treina Mente, apanhar treina Defesa e correr treina Velocidade. A cada 100 pontos de treino, o status ganha +1.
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
- **Loja:** toque vende 1 unidade; segurar o item (ou Shift+Enter) pede confirmação e vende a pilha inteira.
- **Salvar (v2):** 3 slots de save, cada um com um monstro. O jogo salva sozinho a cada 20 s, ao pausar, ao trocar de aba, ao evoluir e ao sair. "Continuar" abre o slot salvo por último; "Novo Jogo" usa o primeiro slot livre e, com os três ocupados, pergunta qual substituir. Cada slot pode ser exportado para um arquivo `.json` e importado de volta. O save da versão 1 vai sozinho para o slot 1 (fica uma cópia de segurança). Um save corrompido ou adulterado é corrigido ou ignorado, nunca trava o jogo.
- **Sandbox:** botão na tela inicial, com save separado que nunca mexe nos slots. O painel (F1 ou Pausa › Painel do sandbox) muda nível, status, afinidades, cuidado, desmaios e Brilhos, dá qualquer item, dá essências, cria qualquer selvagem no nível escolhido, teleporta, liga modo deus, congela a sobrevivência, mostra a área de acerto dos selvagens, muda a velocidade do tempo e força a evolução.
- **Configurações (v2):** todas as teclas podem ser trocadas (uma tecla já usada troca de lugar com a outra ação). Também dá para escolher a dificuldade (Fácil, Normal ou Difícil, a qualquer hora), o modo assistido (metade do dano, mira mais ampla), o tamanho do texto, reduzir movimento, tremor de câmera, correr com um toque e brilho nas magias.
- **Controle (gamepad):** analógico esquerdo move, direito gira a câmera, A pula, X ataca, LB/RB magias, B esquiva, Y interage, L3 corre, Start pausa. Nos menus, o direcional navega, A confirma e B volta.
- **XP:** cada bioma novo descoberto dá 20 XP, e cada 100 m andados dão 2 XP. Ao subir de nível, os status crescem conforme a linhagem e a vida enche.

## Estrutura

```
src/
  core/      laço, RNG com seed, IK de duas juntas, configurações, presets de qualidade, persistência
  data/      elementos, linhagens, núcleos, espécies e formas evoluídas, itens, NPCs, magias e selvagens (só dados)
  systems/   regras do jogo: criação do monstro, sobrevivência, XP/nível, bolsa, partida, combate, IA dos selvagens, evolução, save
  world/     campo do mundo (altura, bioma, temperatura), cenário e decoração
  entities/  corpo do jogador (movimento/física) e câmera em 3ª pessoa: lógica pura
  input/     teclado/mouse, controles de toque e o mesclador
  render/    renderer, céu/névoa, terreno, cenário instanciado, criatura modular (partes + IK + toon), NPCs e fogueira
  audio/     áudio procedural (Web Audio)
  ui/        título, configurações, pausa, HUD, barra de ações, diálogo, bolsa, loja, evolução, árvore, textos presos ao 3D
  combatScene.ts  monstros selvagens, projéteis e efeitos (a regra fica em systems/combat e systems/wild)
tests/       Vitest, só a lógica (nada importa Three.js)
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
