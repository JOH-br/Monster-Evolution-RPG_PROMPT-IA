# Bíblia de arte — Monster Evolution (v3)

Regras que todo modelo novo segue. Tudo é gerado por código: nenhum arquivo de
imagem ou modelo pronto, nada baixado. A biblioteca de desenho é o three (MIT); o
leitor de QR da conexão é o jsQR (Apache-2.0), que não mexe na arte.

## 1. Estilo em uma frase

Criaturas **macias e esculpidas**, com silhueta clara, olhos grandes e
expressivos, sombreado de desenho (3 faixas de luz) com contorno escuro e uma
luz de borda na cor do núcleo.

## 2. Silhueta primeiro

- Cada base se reconhece só pela sombra:
  - **Bípede**: tronco em forma de pera.
  - **Quadrúpede**: corpo horizontal com o peito mais alto.
  - **Cauda**: um S no chão que sobe até o tronco.
  - **Nuvem**: tufos ao redor de um núcleo, flutuando.
  - **Lesma**: um pé longo com o tronco erguido na frente.
- As juntas têm vinco. As fusões suaves são curtas: a cabeça se separa do corpo e as coxas não se colam.
- Cabeça grande nos estágios 1–2, que vai ficando proporcional até o 5. A postura sobe com o estágio (`postureOf`).
- As partes crescem com o nível (tier). As de chefe são um tamanho acima.

## 3. Rosto

- **Olhos** (fase 16): esfera com textura pintada, que traz íris com fibras, aro escuro, pupila e dois brilhos.
  - A íris tem a cor do núcleo, misturada com o detalhe.
  - Os olhos são grandes no início e mais estreitos quando o monstro cresce.
- **Boca** (fase 16): sorriso fino e duas presas pequenas, que crescem com o estágio. O bico não tem presas.
- Fase 17 completa o rosto: pálpebras, sobrancelhas, língua, dentes e expressões.

## 4. Cores (papéis da paleta)

| Papel | Onde |
|---|---|
| corpo | pele principal, recebe a estampa |
| barriga | barriga, focinho, interior das orelhas, com placas suaves |
| detalhe | chifres, cristas, carapaça, nadadeiras, garras quando a parte tem elemento |
| escuro | pontas de garras e chifres, unhas, nariz (detalhe misturado com quase preto) |
| núcleo | brilho: antenas, coroa, chamas, tocha, luz de borda |
| claro | dentes e presas |

Partes com elemento são tingidas 55% na cor do elemento.

## 5. Estampas por base

| Base | Estampa | Projeção |
|---|---|---|
| Bípede | pintas (com anel) | triplanar |
| Quadrúpede | listras | lateral, dando a volta no corpo |
| Cauda | escamas, com relevo | triplanar |
| Nuvem | nuvem suave, quase invisível | triplanar |
| Lesma | manchas grandes | triplanar |

- A estampa escurece a pele na direção da cor de detalhe e nunca cobre a barriga, os chifres ou as garras.
- As texturas são desenhadas em canvas (`src/render/sculpt/textures.ts`), repetem sem emenda e têm mipmaps.

## 6. Sombreado

- **Toon** de 3 faixas, com a faixa de sombra macia.
- **Oclusão** calculada na malha: dobras, axilas e juntas ficam mais escuras.
- **Luz de borda** na cor do núcleo (clareada).
- **Relevo** só nas escamas.
- **Contorno** só no jogador, como uma casca invertida que acompanha o esqueleto.
- **Brilho** nos pontos de núcleo (vai para o bloom do jogo).

## 7. Construção

1. **Receita** (`recipes.ts`): o genoma vira três coisas:
   - um esqueleto (ossos com papel e lado);
   - primitivas macias (esferas, elipsoides, cápsulas afinadas);
   - tubos (garras, chifres, dedos, espinhos, presas).
2. **Escultura** (`field.ts`): um campo de distância com união suave e entalhe.
   - Vira malha por *surface nets* (uma faixa estreita perto da pele, então é rápido).
   - As normais vêm do gradiente do campo.
   - Cada vértice recebe cor da região, oclusão, força da estampa e pesos de até 4 ossos.
3. **Montagem** (`sculptModel.ts`): uma única `SkinnedMesh` por monstro, com:
   - o material de pele;
   - o contorno opcional;
   - os olhos presos ao osso da cabeça.
   - Fica em cache por genoma e nível de detalhe.

## 8. Orçamento

| Nível | Resolução | Triângulos (média) | Uso |
|---|---|---|---|
| alto | 56 | 6–12 mil | jogador e PC no Alto |
| médio | 44 | 4–7 mil | selvagens perto |
| baixo | 32 | 2–4 mil | celular |
| longe | 20 | 0,8–1,5 mil | selvagens distantes |

- A geração leva cerca de 0,2 s por monstro no Alto (com cache depois).
- Na fase 17 ela vai para um *worker*, para não travar o jogo.

## 9. Galeria (portão de aprovação)

- Abra `gallery.html` pelo botão **Galeria de modelos** da tela inicial. Ela tem duas vistas:
  - antes (v2) e depois (v3) lado a lado;
  - todas as bases.
- Dá para escolher o estágio, a paleta, o núcleo, cada parte e o nível de detalhe, além de ver a malha e os números de cada nível.
- Cada fase visual (16–19) só segue depois do "ok" na galeria.

## 10. Partes e juntas (fases 25–26)

- **Juntas**: joelho e cotovelo ganham uma esfera própria no osso de cima, e a panturrilha tem volume no meio da canela. O pescoço é mais grosso e tem uma junta no ombro, para a cabeça não parecer presa por um pino.
- **Pé**: sola achatada (elipsoide) sob o tornozelo, com os dedos por cima. Os pés ficam maiores que antes.
- **Órbitas**: um corte raso atrás de cada olho, para o olho sentar no rosto. O corte é pequeno, para não virar cratera.
- **Asas** (`asas`): um osso de ombro por lado, quatro dedos em leque e uma placa de membrana por vão (achatada no eixo z). Os dedos são escuros, a membrana usa a cor de detalhe.
- **Barbatana-vela** (`nadadeira`): cinco discos finos (achatados no eixo x) em fileira pelas costas, mais altos no meio e mais baixos nas pontas.
- **Orçamento**: as peças de chefe são um tamanho acima e saem no nível alto. Asas custam triângulos, então cada vão tem uma placa só.
- **Topologia**: a malha da forma fecha sem bordas abertas. Algumas arestas são compartilhadas por três faces onde duas placas se encostam (até 4 por malha, medido); isso é limite do surface nets e não aparece a olho.
- Os testes de geometria ficam em `tests/creatureGeometry.test.ts`. A aprovação do dono é na galeria, como nas fases de visual.
