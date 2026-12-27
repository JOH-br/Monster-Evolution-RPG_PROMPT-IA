# Monster Evolution

RPG 3D de mundo aberto, single-player, em que o jogador **é** o monstro. A evolução segue linhagens e depende de status, afinidade elemental e sobrevivência. IP original, roda no navegador do PC e do celular.

Stack: Three.js + TypeScript + Vite, testes com Vitest. Todos os gráficos e sons são gerados em código, sem arquivos de terceiros.

## Rodar

```bash
npm install
npm run dev        # http://localhost:5173 (e na rede local, para testar no celular)
npm test           # testes da lógica (mundo, jogador, câmera, configurações)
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
| Pausar | Esc ou P | Botão ⏸ |

## Estrutura

```
src/
  core/      laço, RNG com seed, configurações, presets de qualidade, persistência
  world/     campo do mundo (altura, bioma, temperatura), cenário e decoração
  entities/  corpo do jogador (movimento/física) e câmera em 3ª pessoa: lógica pura
  input/     teclado/mouse, controles de toque e o mesclador
  render/    renderer, céu/névoa, terreno, cenário instanciado, modelo do monstro
  audio/     áudio procedural (Web Audio)
  ui/        título, configurações, pausa, HUD
tests/       Vitest, só a lógica (nada importa Three.js)
```

Regra da arquitetura: `core/`, `world/` e `entities/` não importam Three.js, então tudo que decide o jogo é testável sem navegador.

## Fases

1. **Feita:** cena 3D com 3 biomas, movimento no desktop e no celular, menu e configurações.
2. Escolha das 3 opções (RNG + linhagem), nome e HUD de sobrevivência.
3. Inventário, dinheiro e NPCs.
4. Combate, magias elementais e monstros selvagens.
5. Árvore de evolução e Save/Load.
