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

## 11. V3: acabamento da malha (fase V3)

Problema da v2 da escultura: os corpos pareciam amontoados de esferas e cápsulas. Na
galeria, dava para ver o chanfro do surface nets, as juntas com bolhas e as pontas das
antenas quadradas (tubos de 6 lados).

**Fontes usadas** (pesquisa curta, sem nada baixado para o jogo):

- Inigo Quilez, *smooth minimum*: https://iquilezles.org/articles/smin/
  - Usado: o smin polinomial já é a união suave do campo. O artigo confirma que `k` é a
    espessura do pescoço da união e a folga da caixa de limites.
- Mikola Lysenko / 0fps, *Smooth voxel terrain* (parte 2): https://0fps.net/2012/07/12/smooth-voxel-terrain-part-2/
  - Usado: o surface nets com a média das arestas deixa um chanfro. Assentar os vértices na
    superfície e relaxar a malha (elástico) tira esse efeito. Foi o que se implementou.
- three.js, *MeshToonMaterial* (gradientMap com NearestFilter): https://threejs.org/docs/pages/MeshToonMaterial.html
  - Já era o sombreado toon. Mantido.
- gkjohnson/three-mesh-bvh: https://github.com/gkjohnson/three-mesh-bvh
  - Avaliado e não usado: serve para raycast e consultas espaciais, e aqui não há nenhum.
- Busca de skills e repositórios no GitHub (`gh search`): não achou skill de modelagem 3D
  útil. Os resultados de Blender + Claude eram servidores MCP de 0 a 1 estrela, sem nada para
  modelar criaturas procedurais.

**Blender**: não foi instalado. A criatura é gerada por código, e a regra deste documento
é não baixar modelo pronto. Um pipeline glTF traria arquivos binários de fora e uma etapa
manual a cada ajuste. O ganho visual veio do mesmo campo SDF, sem Blender.

**O que mudou**:

- **Projeção na superfície** (`relaxVerts` em `field.ts`): duas rodadas de suavização
  Laplace (peso 0,5) seguidas de um passo de Newton no campo. A topologia fica igual; o
  desvio médio da pele cai uns 20 vezes (medido: de ~0,002 m para ~0,0001 m por vértice).
- **Uniões mais macias** (`recipes.ts`): `k` maior nas juntas do tronco, pescoço, joelho,
  cotovelo, panturrilha e nas bochechas, para as peças se fundirem em vez de empilhar.
- **Tubos com mais lados**: 8 no alto, 6 no médio, 5 no baixo (`SIDES` em `sculptService.ts`,
  usado pelo worker, pelo cache e pelos testes).
- **Boca no rosto** (`frontSkin` em `recipes.ts`): a profundidade da boca vem do próprio
  campo, por bisseção. Antes ela era fixa e, com as uniões mais macias, ficava enterrada.
- **Escamas da cauda**: contraste e relevo menores (`textures.ts`, `sculptCreature.ts`).

**Orçamento** (medido neste PC, estágios 1, 3 e 5, semente 5): alto de 7,6 mil a 11,6 mil
triângulos (limite de 12 mil), médio de 4,7 mil a 7,2 mil (limite de 7,2 mil; a nuvem no estágio 5
chega perto), baixo de 2,6 mil a 3,8 mil. A malha leva de 0,2 s a 0,4 s por monstro no alto, com
a projeção incluída. A geração continua no worker.

**Imagens** (`docs/img/corpo-v3/`, estágio 3, vista de corpo inteiro): `antes-*.png` e
`depois-*.png` para as cinco bases.

**Limites que sobraram**: a nuvem ainda é uma massa macia, sem os tufos de nuvem (as
esferas se fundem com a união mais alta). As escamas da cauda ainda leem como um mosaico de
círculos, mesmo com menos contraste. Os aldeões (`npcRecipes.ts`) usam a mesma malha, mas
não foram revistos de perto.
