/**
 * Barramento dos sons tocados (fase 39). O motor de som publica aqui cada som com sentido para o jogador
 * (aviso de golpe, marcador de vitória e descoberta, fase e entrada de chefe, chamado de criatura) e as
 * legendas e a vibração escutam. Publica mesmo com o volume no zero: quem joga sem som é quem mais
 * precisa da legenda. Puro: sem Web Audio, sem DOM.
 */
import type { Combate2Som } from './soundProfiles';
import type { StingerKind } from './composer';
import type { CreatureCall } from './creatureVoice';

export type SomTocado =
  | { tipo: 'combate2'; som: Combate2Som }
  | { tipo: 'marcador'; kind: StingerKind }
  | { tipo: 'chefe'; fase: number }
  | { tipo: 'criatura'; id: string; call: CreatureCall; pan?: number; distancia?: number; x?: number; z?: number };

type Ouvinte = (s: SomTocado) => void;
const ouvintes = new Set<Ouvinte>();

export function ouvirSons(f: Ouvinte): () => void {
  ouvintes.add(f);
  return () => ouvintes.delete(f);
}

export function emitirSom(s: SomTocado): void {
  for (const f of [...ouvintes]) {
    try {
      f(s);
    } catch (err) {
      console.error(err);
    }
  }
}
