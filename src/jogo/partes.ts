/**
 * Partes da classe Game (fase 35).
 *
 * O jogo é uma classe só, mas o código dela mora em vários arquivos: cada parte é uma classe
 * sem estado cujos métodos declaram `this: Game`. `instalarPartes` copia esses métodos para o
 * protótipo de Game, e a interface `Game` (em game.ts) herda os tipos de cada parte.
 * Um nome repetido entre duas partes é erro na hora de carregar, nunca uma troca silenciosa.
 */
type ComProtótipo = { prototype: object };

export function instalarPartes(alvo: ComProtótipo, partes: readonly ComProtótipo[]): void {
  for (const parte of partes) {
    for (const nome of Object.getOwnPropertyNames(parte.prototype)) {
      if (nome === 'constructor') continue;
      if (Object.prototype.hasOwnProperty.call(alvo.prototype, nome)) throw new Error(`Método repetido em Game: ${nome}`);
      Object.defineProperty(alvo.prototype, nome, Object.getOwnPropertyDescriptor(parte.prototype, nome)!);
    }
  }
}
