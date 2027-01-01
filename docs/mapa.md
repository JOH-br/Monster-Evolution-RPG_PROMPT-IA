# Mapa: dinâmicas do terreno (fase 31)

Este documento descreve as regras de dinâmica do mapa em blocos de 64 m (ver `CONTRATO.md`, fase 31, e `docs/QA.md`, seção 16). Todas as regras são funções puras em `src/world/` e `src/systems/`, com testes em `tests/terreno.test.ts`, `tests/vento.test.ts`, `tests/fogo.test.ts` e `tests/luz.test.ts`.

## Estado de cada dinâmica

| Dinâmica | Regra (arquivo) | Estado |
|---|---|---|
| Terreno (erosão) | `erosaoTermica` em `src/world/terreno.ts`, aplicada por bloco via `buildChunkTerrain(..., dinamica)` | Implementado. A malha usa a altura erodida, só nas paredes; a colisão e os props continuam com a altura do campo (ver limites). Custo medido em Node: cerca de 3 ms por bloco no nível de 32 segmentos, com a poça. |
| Água (escoamento e poças) | `escoamento`, `enchePoca`, `volumeAposChuva`, `aguaBloqueia` em `terreno.ts` | Implementado como regra pura. No mapa, a poça aparece pintada no terreno (cor de água), sem superfície em 3D. |
| Vento | `ventoEm` em `src/world/vento.ts`; subida no voo via `passoVoo(..., subidaVento)` | Implementado e ligado ao voo: o jogador recebe a subida do vento da encosta a cada quadro. Arrasto de posição e balanço de props não foram feitos. |
| Fogo | `passoFogo`, `acendeFogo` em `src/world/fogo.ts` | Regra pura com testes. Sem fonte de ignição no jogo ainda (ver pendências). |
| Neve | `passoNeve` em `src/world/neve.ts` | Regra pura com testes. Não desenhada: a neve dos picos continua a cor fixa por altura. |
| Escuridão e luz | `luzEm`, `sombraDaCopa`, `fontesDoFogo` em `src/world/luz.ts` | Regra pura com testes. Não ligada ao render ainda (o céu segue `skyLook`). |
| Floresta | `densidadeBase`, `densidadeAgora` em `src/world/fogo.ts` | Densidade por bioma e semente, com rebrota em três dias depois do fogo. Sem efeito visual ainda. |

Parcial: erosão, água, fogo, neve, luz e floresta estão prontos como regra e testados, mas só a erosão, a água pintada e a subida do vento aparecem no jogo.

## Regras em resumo

- **Erosão térmica.** Em cada passo, o vértice mais alto que passa do talude (1,6 de altura por metro, ou seja, só paredes mais íngremes que cerca de 58°) manda parte do excesso para o vizinho mais baixo. As bordas do bloco ficam fixas, então os blocos vizinhos continuam iguais na divisa. A soma das alturas do interior não muda (teste de conservação).
- **Escoamento e poças.** A água desce para o vizinho mais baixo (8 vizinhos). A poça enche a parte mais funda do bloco como uma banheira, com superfície plana, e não passa do nível da borda mais baixa. O volume que não cabe transborda e sai; o volume total nunca cresce do nada.
- **Chuva e evaporação.** O volume muda só pela chuva que cai (mm/s sobre a área) e pela evaporação; nunca fica negativo.
- **Vento.** Cada setor de 256 m tem direção e força da semente. A força sobe de madrugada para a tarde, com rajadas que mudam a cada 60 s. Entre setores a interpolação é bilinear, sem costura.
- **Fogo.** Autômato de células (verde, em chamas, cinza). Uma célula em chamas passa o fogo para um vizinho verde com chance `0,45 × combustível × (0,15 + 0,85 × secura)`, com ajuste de vento a favor. Cada célula queima quatro passos e vira cinza. Água apaga e chuva impede a entrada do fogo. O sorteio vem de `hashCell`, então é determinístico.
- **Neve.** Acumula acima de 16 m quando está frio (≤ 0 °C) e neva; derrete a 0,01 m/s por grau acima de zero. Limite de 0,6 m.
- **Luz.** Dia e piso de noite (0,12), sombra da copa só de dia (até 60% menos), tocha (raio 9 m) e brasa de fogo (raio 6 m), com queda quadrática.
- **Floresta.** Densidade = bioma (campo 0,55, gélido 0,4, dunas 0,03) vezes uma mancha de ruído; zero na clareira do início. Depois do fogo, volta ao valor base em três dias de jogo.

## Referências

Pesquisa feita no GitHub (`gh search`) e em páginas oficiais (WebFetch). Uma parte não abriu (HTTP 403) e está marcada.

1. **Barnes, R. (2016).** "Parallel Priority-Flood Depression Filling For Trillion Cell Digital Elevation Models On Desktops Or Clusters", *Computers & Geosciences*, DOI 10.1016/j.cageo.2016.07.001. Código: https://github.com/r-barnes/Barnes2016-ParallelPriorityFlood (página lida). Usado: a ideia de encher depressões até o nível de transbordo. Nossa versão é uma banheira simplificada por bloco, não o Priority-Flood completo.
2. **Drossel, B. & Schwabl, F. (1992).** "Self-organized critical forest-fire model", *Physical Review Letters* 69, 1629. Página da revista: HTTP 403, não lida. Citado pela descrição do repositório https://github.com/atomicaditya/DrosselSchwabl1992Replication. Usado: o modelo de crescimento, ignição e queima em autômato de células, base da regra de fogo.
3. **IgorBLQ/forest-fire-cellular-automaton.** https://github.com/IgorBLQ/forest-fire-cellular-automaton (descrição lida). Usado: o fogo como autômato probabilístico com vento e umidade, origem do peso do vento e da secura na chance de propagação.
4. **SebLague/Hydraulic-Erosion** (licença MIT). https://github.com/SebLague/Hydraulic-Erosion (README lido). Referência da ideia de erosão em terreno procedural. Não usamos o método de partículas: optamos por uma regra térmica em grade, mais barata e determinística.
5. **Rothermel, R. C. (1972).** "A mathematical model for predicting fire spread in wildland fuels", USDA Forest Service, Research Paper INT-115. https://www.fs.usda.gov/rm/pubs_int/int_rp115.html: HTTP 403, não lida. Consultada só pelo nome dos fatores (vento, inclinação, umidade e carga de combustível). Nenhuma fórmula foi copiada.

Não encontramos, na pesquisa, repositórios úteis para vento procedural, acúmulo de neve por altura e temperatura, propagação de luz e densidade de floresta por bioma. Essas regras são próprias deste projeto e seguem a lógica do `worldtime.ts` e do `ecologia.ts`.

## Limites conhecidos

- A erosão muda só a malha. A colisão e os props usam `heightAt` do campo. Medido em Node, em todos os 256 blocos no nível de 32 segmentos, o pior desvio entre a malha erodida e o campo é de 0,84 m, e só em paredes. Um prop de rocha ou o pé do jogador pode ficar essa distância fora do chão nessas paredes. Quem ajustar o talude deve rodar de novo essa medida.
- A poça é pintada no terreno, sem superfície de água em 3D. Só a bacia mais funda de cada bloco enche, e a chuva ainda não alimenta o volume do bloco no jogo.
- O fogo não tem fonte de ignição no jogo (a magia de fogo não acende o mapa). O estado do fogo, da água e da neve não é salvo: tudo é regra pura e ainda não há dado persistido novo.
- A luz e a neve não têm efeito visual além do que já existe. Nada disso foi olhado no navegador: não houve servidor nem captura de tela nesta passada.
