import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../shared/lib/api';
import type { AsyncState } from '../../shared/lib/useAsync';
import { useRetryOnError } from './useRetryOnError';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const err = (retryAfterMs?: number): AsyncState<unknown> => ({
  status: 'error',
  error: new ApiError(
    429,
    'RATE_LIMITED',
    'Muitas tentativas',
    {},
    undefined,
    undefined,
    retryAfterMs,
  ),
});

describe('useRetryOnError', () => {
  it('tenta de novo em 2 s, depois 4 s, como a coluna do servidor', () => {
    const reload = vi.fn();
    const { rerender } = renderHook(({ s }) => useRetryOnError(s, reload), {
      initialProps: { s: err() },
    });
    act(() => void vi.advanceTimersByTime(1_999));
    expect(reload).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(1));
    expect(reload).toHaveBeenCalledWith({ silent: true });
    rerender({ s: err() }); // falhou de novo
    act(() => void vi.advanceTimersByTime(3_999));
    expect(reload).toHaveBeenCalledTimes(1);
    act(() => void vi.advanceTimersByTime(1));
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('respeita o Retry-After do 429 (sem passar de um ciclo)', () => {
    const reload = vi.fn();
    renderHook(() => useRetryOnError(err(10_000), reload));
    act(() => void vi.advanceTimersByTime(9_999));
    expect(reload).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(1));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('não faz nada se deu certo ou está carregando', () => {
    const reload = vi.fn();
    renderHook(() => useRetryOnError({ status: 'ready', data: 1 }, reload));
    renderHook(() => useRetryOnError({ status: 'loading' }, reload));
    act(() => void vi.advanceTimersByTime(60_000));
    expect(reload).not.toHaveBeenCalled();
  });
});
