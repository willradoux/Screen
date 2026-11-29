import { useEffect, useState } from 'react';
import { api } from '../../shared/lib/api';
import type { CallInfo, Meeting } from '../../shared/lib/types';

/** De quanto em quanto tempo a coluna do servidor se atualiza (com a aba à vista). */
const EVERY_MS = 20_000;

export interface Lobby {
  /** Calls do servidor (com quem está em cada uma); `null` enquanto carrega. */
  calls: CallInfo[] | null;
  /** Próximas reuniões agendadas (até 3). */
  meetings: Meeting[];
}

/**
 * O que acontece no servidor do Acelera agora, para a coluna do servidor: as calls (quem está
 * em cada uma) e as próximas reuniões. Atualiza sozinho a cada 20 s, só com a aba à vista (aba
 * escondida não gasta nada da VPS); volta a buscar na hora quando a aba aparece de novo.
 */
export function useLobby(enabled = true): Lobby {
  const [calls, setCalls] = useState<CallInfo[] | null>(null);
  const [meetings, setMeetings] = useState<Meeting[]>([]);

  useEffect(() => {
    if (!enabled || import.meta.env.MODE === 'test') return;
    let alive = true;
    let timer = 0;
    const load = async () => {
      window.clearTimeout(timer);
      if (document.hidden) return;
      const [c, m] = await Promise.allSettled([
        api.calls.list(),
        api.meetings.list({ status: 'SCHEDULED', limit: 3 }),
      ]);
      if (!alive) return;
      if (c.status === 'fulfilled') setCalls(c.value);
      if (m.status === 'fulfilled') setMeetings(m.value.slice(0, 3));
      timer = window.setTimeout(() => void load(), EVERY_MS);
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

  return { calls, meetings };
}
