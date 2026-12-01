import { useEffect, useRef } from 'react';
import { ApiError } from '../../shared/lib/api';
import { nextLobbyDelay } from '../../shared/lib/lobbySchedule';
import type { AsyncState } from '../../shared/lib/useAsync';

/**
 * Quando a busca falha, tenta de novo sozinha com o mesmo ritmo da coluna do servidor (2 s, 4 s,
 * 8 s e depois a cada ciclo normal, respeitando o `Retry-After` do 429). Sem isso o início
 * ficava parado no erro até clicar em "Atualizar". Só roda com a aba à vista.
 */
export function useRetryOnError(
  state: AsyncState<unknown>,
  reload: (opts: { silent: boolean }) => unknown,
) {
  const failures = useRef(0);
  const reloadRef = useRef(reload);
  reloadRef.current = reload;

  useEffect(() => {
    if (state.status === 'ready') {
      failures.current = 0;
      return;
    }
    if (state.status !== 'error') return;
    failures.current += 1;
    const retryAfter = state.error instanceof ApiError ? state.error.retryAfterMs : undefined;
    let timer = 0;
    const schedule = () => {
      timer = window.setTimeout(
        () => {
          if (document.hidden) schedule();
          else void reloadRef.current({ silent: true });
        },
        nextLobbyDelay(failures.current, retryAfter),
      );
    };
    schedule();
    return () => window.clearTimeout(timer);
  }, [state]);
}
