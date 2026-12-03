import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { api, ApiError } from './api';
import type { CallInfo, Meeting } from './types';
import { nextLobbyDelay } from './lobbySchedule';

export interface Lobby {
  /** Calls do servidor (com quem está em cada uma); `null` enquanto carrega. */
  calls: CallInfo[] | null;
  /** Próximas reuniões agendadas (até 3). */
  meetings: Meeting[];
  /** A última busca das calls falhou (a coluna avisa e tenta de novo sozinha). */
  failed: boolean;
  /** Busca de novo agora (o "Atualizar" do início), sem esperar o próximo ciclo. */
  reload: () => void;
}

/**
 * O que acontece no servidor do Acelera agora: as calls (quem está em cada uma) e as próximas
 * reuniões. Uma busca só serve a coluna do servidor e o início (banner e cards), então os dois
 * mostram sempre o mesmo e a VPS não recebe pedido em dobro.
 *
 * Atualiza sozinho a cada 20 s, só com a aba à vista (aba escondida não gasta nada da VPS); volta
 * a buscar na hora quando a aba aparece de novo. Se a busca falhar, tenta de novo em 2 s, 4 s e
 * 8 s (respeitando o `Retry-After` do 429) antes de voltar ao ciclo normal; os dados que já
 * estavam na tela ficam até uma busca dar certo.
 */
export function useLobby(enabled = true): Lobby {
  const [calls, setCalls] = useState<CallInfo[] | null>(null);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [failed, setFailed] = useState(false);
  const loadNow = useRef<() => void>(() => {});

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    let timer = 0;
    let failures = 0;
    let latest = 0;
    const load = async () => {
      window.clearTimeout(timer);
      if (document.hidden) return;
      // Duas buscas ao mesmo tempo ("Atualizar" ou a aba voltando no meio de uma): só a última
      // vale e agenda a próxima (senão sobravam dois relógios e o pedido dobrava).
      const id = ++latest;
      const [c, m] = await Promise.allSettled([
        api.calls.list(),
        api.meetings.list({ status: 'SCHEDULED', limit: 3 }),
      ]);
      if (!alive || id !== latest) return;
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
    loadNow.current = () => void load();
    void load();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      loadNow.current = () => {};
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [enabled]);

  const reload = useCallback(() => loadNow.current(), []);
  return useMemo(() => ({ calls, meetings, failed, reload }), [calls, meetings, failed, reload]);
}

/**
 * O lobby da casca (o `Layout` fornece). Fora dela (uma tela testada sozinha) fica vazio: calls
 * carregando e nada para atualizar.
 */
export const LobbyContext = createContext<Lobby>({
  calls: null,
  meetings: [],
  failed: false,
  reload: () => {},
});

export function useLobbyContext(): Lobby {
  return useContext(LobbyContext);
}
