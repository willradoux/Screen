/** De quanto em quanto tempo a coluna do servidor se atualiza (com a aba à vista). */
export const LOBBY_EVERY_MS = 20_000;

/** Esperas curtas depois de uma falha: 2 s, 4 s, 8 s. Da quarta falha em diante volta ao ciclo normal. */
const RETRY_STEPS_MS = [2_000, 4_000, 8_000];

/**
 * Quanto esperar até a próxima busca. `failures` é quantas buscas seguidas falharam (0 = a última
 * deu certo). Se a API mandou `Retry-After` (429), respeita, sem passar de um ciclo normal.
 */
export function nextLobbyDelay(failures: number, retryAfterMs?: number): number {
  const step = failures > 0 ? (RETRY_STEPS_MS[failures - 1] ?? LOBBY_EVERY_MS) : LOBBY_EVERY_MS;
  if (retryAfterMs === undefined || failures === 0) return step;
  return Math.min(Math.max(step, retryAfterMs), LOBBY_EVERY_MS);
}
