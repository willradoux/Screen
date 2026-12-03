import { useEffect, useState } from 'react';
import { api, ApiError } from '../../shared/lib/api';
import type { CallInfo, Meeting } from '../../shared/lib/types';
import { nextLobbyDelay } from '../../shared/lib/lobbySchedule';

export interface Lobby {
  /** Calls do servidor (com quem está em cada uma); `null` enquanto carrega. */
  calls: CallInfo[] | null;
  /** Próximas reuniões agendadas (até 3). */
  meetings: Meeting[];
  /** A última busca das calls falhou (a coluna avisa e tenta de novo sozinha). */
  failed: boolean;
}

/**
 * O que acontece no servidor do Acelera agora, para a coluna do servidor: as calls (quem está
 * em cada uma) e as próximas reuniões. Atualiza sozinho a cada 20 s, só com a aba à vista (aba
 * escondida não gasta nada da VPS); volta a buscar na hora quando a aba aparece de novo. Se a
 * busca falhar, tenta de novo em 2 s, 4 s e 8 s (respeitando o `Retry-After` do 429) antes de
 * voltar ao ciclo normal; os dados que já estavam na tela ficam até uma busca dar certo.
 */
export function useLobby(enabled = true): Lobby {
  const [calls, setCalls] = useState<CallInfo[] | null>(null);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!enabled || import.meta.env.MODE === 'test') return;
    let alive = true;
    let timer = 0;
    let failures = 0;
    const load = async () => {
      window.clearTimeout(timer);
      if (document.hidden) return;
      const [c, m] = await Promise.allSettled([
        api.calls.list(),
        api.meetings.list({ status: 'SCHEDULED', limit: 3 }),
      ]);
      if (!alive) return;
      if (c.status === 'fulfilled') setCalls(c.value);
      setFailed(c.status === 'rejected');
      if (m.status === 'fulfilled') setMeetings(m.value.slice(0, 3));
      // Só as calls decidem o retry rápido: sem elas a coluna fica em "Carregando…".
      failures = c.status === 'fulfilled' ? 0 : failures + 1;
      const retryAfter = [c, m].flatMap((r) =>
        r.status === 'rejected' && r.reason instanceof ApiError && r.reason.retryAfterMs
          ? [r.reason.retryAfterMs]
          : [],
      );
      timer = window.setTimeout(
        () => void load(),
        nextLobbyDelay(failures, retryAfter.length > 0 ? Math.max(...retryAfter) : undefined),
      );
    };
    const onVisible = () => {
      if (!document.hidden) void load();
    };
    void load();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [enabled]);

  return { calls, meetings, failed };
}
