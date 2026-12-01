import { describe, expect, it } from 'vitest';
import { LOBBY_EVERY_MS, nextLobbyDelay } from './lobbySchedule';

describe('nextLobbyDelay (quando buscar a coluna do servidor de novo)', () => {
  it('deu certo: ciclo normal de 20 s', () => {
    expect(nextLobbyDelay(0)).toBe(LOBBY_EVERY_MS);
  });

  it('falhas seguidas: 2 s, 4 s, 8 s e depois volta aos 20 s', () => {
    expect([1, 2, 3, 4, 9].map((n) => nextLobbyDelay(n))).toEqual([2000, 4000, 8000, 20000, 20000]);
  });

  it('429 com Retry-After: espera o que a API pediu, nunca menos que o passo e nunca mais que 20 s', () => {
    expect(nextLobbyDelay(1, 10_000)).toBe(10_000);
    expect(nextLobbyDelay(2, 500)).toBe(4000);
    expect(nextLobbyDelay(1, 55_000)).toBe(LOBBY_EVERY_MS);
  });
});
