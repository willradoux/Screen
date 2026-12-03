import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HeroArtwork } from './HeroArtwork';

afterEach(() => {
  vi.useRealTimers();
  delete document.documentElement.dataset.theme;
  delete document.documentElement.dataset.motion;
});

describe('HeroArtwork', () => {
  it('follows theme changes and resets the gallery', async () => {
    document.documentElement.dataset.theme = 'synthwave';
    const { container } = render(<HeroArtwork />);
    expect(container.querySelector('img')?.src).toContain('/synthwave/');
    await act(async () => {
      document.documentElement.dataset.theme = 'gelo';
    });
    // Só a cena 0 do tema novo; a próxima só entra depois que ela carrega.
    expect(container.querySelectorAll('img')).toHaveLength(1);
    fireEvent.load(container.querySelector('img')!);
    const images = container.querySelectorAll('img');
    expect(images).toHaveLength(2);
    expect([...images].every((image) => image.src.includes('/gelo/'))).toBe(true);
    expect(images[0]).toHaveAttribute('data-active', 'true');
  });

  it('baixa uma cena por vez: a próxima só começa quando a anterior termina (ou falha)', () => {
    const { container } = render(<HeroArtwork />);
    const imgs = () => container.querySelectorAll('img');
    expect(imgs()).toHaveLength(1);
    expect(imgs()[0]).toHaveAttribute('data-active', 'true');
    fireEvent.error(imgs()[0]!);
    expect(imgs()).toHaveLength(2);
    fireEvent.load(imgs()[1]!);
    expect(imgs()).toHaveLength(3);
    fireEvent.load(imgs()[2]!);
    expect(imgs()).toHaveLength(4);
    fireEvent.load(imgs()[3]!);
    expect(imgs()).toHaveLength(4);
  });

  it('sem movimento as outras cenas nem começam a baixar', async () => {
    document.documentElement.dataset.motion = 'off';
    const { container } = render(<HeroArtwork />);
    fireEvent.load(container.querySelector('img')!);
    expect(container.querySelectorAll('img')).toHaveLength(1);
    // Ligou o movimento de novo: a fila continua de onde parou.
    await act(async () => {
      delete document.documentElement.dataset.motion;
    });
    expect(container.querySelectorAll('img')).toHaveLength(2);
  });

  it('rotates loaded images, supports pause, and respects motion preferences', async () => {
    vi.useFakeTimers();
    const { container } = render(<HeroArtwork />);
    fireEvent.load(container.querySelector('img')!);
    const images = container.querySelectorAll('img');
    act(() => vi.advanceTimersByTime(12_000));
    expect(images[0]).toHaveAttribute('data-active', 'true');
    fireEvent.load(images[1]!);
    act(() => vi.advanceTimersByTime(12_000));
    expect(images[1]).toHaveAttribute('data-active', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Pausar imagens do banner' }));
    act(() => vi.advanceTimersByTime(24_000));
    expect(images[1]).toHaveAttribute('data-active', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Retomar imagens do banner' }));
    await act(async () => {
      document.documentElement.dataset.motion = 'off';
    });
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    act(() => vi.advanceTimersByTime(24_000));
    expect(images[1]).toHaveAttribute('data-active', 'true');
  });
});
