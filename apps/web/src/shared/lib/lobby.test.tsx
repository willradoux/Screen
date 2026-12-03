import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError } from './api';
import type { CallInfo } from './types';
import { useLobby } from './lobby';

const call: CallInfo = {
  id: 'c1',
  name: 'call-geral',
  members: [],
  roomId: null,
  mediaState: null,
  roomParticipants: null,
};

const limited = (retryAfterMs?: number) =>
  new ApiError(429, 'RATE_LIMITED', 'Muitas tentativas', {}, undefined, undefined, retryAfterMs);

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(api.meetings, 'list').mockResolvedValue([]);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** Deixa as promessas resolvidas andarem (sem avançar o relógio). */
const flush = () => act(() => vi.advanceTimersByTimeAsync(0));

describe('useLobby (uma busca só para a coluna e o início)', () => {
  it('busca na hora e de novo a cada 20 s', async () => {
    const list = vi.spyOn(api.calls, 'list').mockResolvedValue([call]);
    const { result } = renderHook(() => useLobby());
    await flush();
    expect(result.current.calls).toEqual([call]);
    expect(result.current.failed).toBe(false);
    expect(list).toHaveBeenCalledTimes(1);
    await act(() => vi.advanceTimersByTimeAsync(19_999));
    expect(list).toHaveBeenCalledTimes(1);
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(list).toHaveBeenCalledTimes(2);
  });

  it('falhou: marca `failed` e tenta de novo em 2 s, 4 s, 8 s e depois a cada 20 s', async () => {
    const list = vi.spyOn(api.calls, 'list').mockRejectedValue(limited());
    const { result } = renderHook(() => useLobby());
    await flush();
    expect(result.current.failed).toBe(true);
    expect(result.current.calls).toBeNull();
    for (const [wait, calls] of [
      [2_000, 2],
      [4_000, 3],
      [8_000, 4],
      [20_000, 5],
    ] as const) {
      await act(() => vi.advanceTimersByTimeAsync(wait - 1));
      expect(list).toHaveBeenCalledTimes(calls - 1);
      await act(() => vi.advanceTimersByTimeAsync(1));
      expect(list).toHaveBeenCalledTimes(calls);
    }
    list.mockResolvedValue([call]);
    await act(() => vi.advanceTimersByTimeAsync(20_000));
    expect(result.current.failed).toBe(false);
    expect(result.current.calls).toEqual([call]);
  });

  it('respeita o Retry-After do 429', async () => {
    const list = vi.spyOn(api.calls, 'list').mockRejectedValue(limited(6_000));
    renderHook(() => useLobby());
    await flush();
    await act(() => vi.advanceTimersByTimeAsync(5_999));
    expect(list).toHaveBeenCalledTimes(1);
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(list).toHaveBeenCalledTimes(2);
  });

  it('`reload` busca na hora e não deixa dois ciclos rodando', async () => {
    const list = vi.spyOn(api.calls, 'list').mockResolvedValue([call]);
    const { result } = renderHook(() => useLobby());
    await flush();
    await act(() => vi.advanceTimersByTimeAsync(5_000));
    act(() => result.current.reload());
    await flush();
    expect(list).toHaveBeenCalledTimes(2);
    // O ciclo recomeça do "Atualizar": a próxima é 20 s depois dele, uma só.
    await act(() => vi.advanceTimersByTimeAsync(19_999));
    expect(list).toHaveBeenCalledTimes(2);
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(list).toHaveBeenCalledTimes(3);
  });

  it('desligado não busca nada', async () => {
    const list = vi.spyOn(api.calls, 'list').mockResolvedValue([call]);
    const { result } = renderHook(() => useLobby(false));
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(list).not.toHaveBeenCalled();
    act(() => result.current.reload());
    expect(list).not.toHaveBeenCalled();
  });
});
