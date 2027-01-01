# Fase 38: fim de jogo

Agente: CONTEÚDO (branch `v4/conteudo`). Desafio da semana, corrida de chefes, Fenda sem fim, bestiário com recompensas e placar local.

## 1. Referências pesquisadas (só ideias de gênero)

| Fonte | Licença | O que aproveitei |
| --- | --- | --- |
| Wiki de um roguelike de magia (página "Daily Run") | só leitura | A semente vem da data, troca à meia-noite UTC, e existe um modo de treino que repete a semente sem contar no placar. |
| PC Gamer e PCGamesN sobre o desafio diário de um roguelike de cartas | só leitura | Mesma semente e mesmo conjunto de modificadores para todos; os modificadores vêm de uma lista fixa. |
| Kotaku, "More games need daily challenge modes" | só leitura | A graça é todo mundo enfrentar o mesmo azar; o placar compara quem se adaptou melhor. |
| DEV Community, "5 lines of code that made my roguelike worth playing every day" | só leitura | Toda aleatoriedade do modo precisa nascer da semente, antes da partida começar. |

## 2. Desafio da semana

- Semana: `semanaDe(msUTC)` conta semanas desde a segunda-feira de 05/01/1970 (UTC). Não usa fuso nem idioma do aparelho, então é a mesma em qualquer lugar.
- `desafioDaSemana(semana)`: só inteiros e o hash do projeto (`hashCell`), sem `Math.random`. Sai: a semente, 2 modificadores da Fenda (da lista da fase 32), 1 regra especial, o nível dos selvagens (22 mais o que os modificadores somam, igual para todos) e 5 ondas. As espécies saem de uma lista fixa (`ESPECIES_DESAFIO`: rasteiro, geadinho, escaldante), para que espécies novas de outras fases não mudem os desafios de semanas passadas.
- Regras especiais (8): Sem cura, Só magia, Vida dividida, Relógio curto, Elite sempre, Selvagens velozes, Energia escassa e Um a mais.
- Pontuação: 1000 por onda vencida + 5 por segundo que sobrou + 300 sem desmaio − 2 por ponto de vida perdido (mínimo 0).
- Treino: dá para repetir, mas só a primeira tentativa da semana vai para o placar.

## 3. Corrida de chefes

- Os chefes em sequência (a lista sai de `BOSS_IDS`, então os chefes novos da fase 32 entram sozinhos), no nível 24 + 2 por chefe.
- A vida não volta entre os chefes; volta só 25%.
- Pontuação: o tempo total (menos é melhor). Desistir ou desmaiar termina a corrida sem tempo.
- Liberada depois de vencer todos os chefes uma vez.

## 4. Fenda sem fim

- Andares sem teto. A cada 5 andares entra mais um modificador (sorteado pela semente da corrida), e os efeitos se somam.
- Nível dos selvagens: nível do monstro + andar.
- Recorde: o andar mais alto vencido. Liberada depois da Fenda 10.

## 5. Bestiário completo

- Cada criatura (selvagens e chefes, de `CREATURES`) tem 3 marcos: selvagens, visto, 10 e 25 derrotados; chefes, 1, 2 e 4 vitórias.
- Cada marco dá uma recompensa (Brilhos e itens; o formato aceita receita), resgatada na tela, uma vez só.
- Bestiário inteiro no último marco: conquista "Bestiário completo" (ouro), que libera o acessório Monóculo.

## 6. Placar local

- Fica no aparelho, na chave `mer.placar.v1`, fora dos saves. Até 10 entradas por modo (`semana:<n>`, `chefes`, `semFim`, `fenda`).
- Ordem: a pontuação (ou o menor tempo na corrida de chefes). Empate: quem fez primeiro fica na frente; empate no mesmo instante: o nome, em ordem alfabética.
- Sobrevive a um save importado: importar não apaga o placar, e os recordes que o save traz (`session.extras.fim.recordes`) entram no placar sem duplicar (a chave da entrada é modo + nome + pontos + data).
- O placar online depende da fase 33 e fica de fora (decisão do dono).

## 7. Critérios de aceite

Do contrato:
- [x] Teste: a mesma semana gera o mesmo desafio em qualquer aparelho (`tests/fimDeJogo.test.ts`, com o desafio de uma semana gravado no teste).
- [x] Teste: o placar local ordena, empata e sobrevive a um save importado (`tests/placar.test.ts`).

Meus:
- [x] Semanas diferentes dão desafios diferentes (em 52 semanas, ao menos 40 combinações distintas).
- [x] A corrida de chefes soma o tempo e termina certo ao desmaiar.
- [x] A Fenda sem fim soma modificadores a cada 5 andares e nunca passa dos limites (8 selvagens por onda, 240 s).
- [x] Cada recompensa do bestiário só é resgatada uma vez.
- [x] Telas de desafios e placar no smoke `tools/smokes/smoke_conteudo.py` (segunda tentativa é treino, corrida travada até vencer todos os chefes, resgate do bestiário paga, cabe no celular).
- [ ] Integração no jogo (próxima onda): abrir os modos a partir do totem da Fenda.

## 8. API de integração

| Quando | Chamada |
| --- | --- |
| Totem da Fenda | `FimDeJogoScreen({ get → { s, agora, placar }, iniciarDesafio(d, valeParaPlacar), iniciarCorrida(), iniciarSemFim(), resgatar(id), fechar })`, com as abas Desafio da semana, Corrida de chefes, Fenda sem fim, Bestiário e Placar. Menu: `PlacarScreen({ get → { placar, semanaAtual }, fechar })`. |
| Início do desafio | `desafioDaSemana(semanaDe(Date.now()))` → `planoDoDesafio(d)` (ondas como o `riftPlan`). As regras especiais: `regrasDoDesafio(d)` dá os multiplicadores (cura, dano, energia, velocidade). |
| Fim do desafio | `pontuarDesafio({ ondasVencidas, segundosSobrando, desmaiou, vidaPerdida })`; `const r = registrarTentativa(s, semana, pontos, nome, Date.now())`; se `r.recorde`, `registrarNoPlacar(placar, r.recorde)`; `salvarPlacar(browserStore(), placar)`. |
| Corrida de chefes | `corridaLiberada(s)`; `const c = iniciarCorrida()`; `proximoChefe(c)` e `nivelNaCorrida(c.indice)`; `vitoriaNaCorrida(c, segundos)` (a vida: `vidaEntreChefes`); `derrotaNaCorrida(c)`; no fim `fecharCorrida(s, c, nome, Date.now())` → recorde para o placar. |
| Fenda sem fim | `semFimLiberada(s)`; `planoSemFim(andar, semente, nivel)`; no fim `recordeSemFim(s, andarVencido, nome, Date.now())` → recorde para o placar. |
| Bestiário | `marcosDoBestiario(s)`, `resgatarMarco(s, criatura)` (o próximo marco ainda não resgatado). |
| Importar save | depois do `importSave`, `mesclarRecordesDoSave(placar, data.session)`. |

## 9. Para o README e o CONTRATO

- README: modos de fim de jogo e placar local (chave `mer.placar.v1`).
- CONTRATO §14, fase 38: critérios marcados.
