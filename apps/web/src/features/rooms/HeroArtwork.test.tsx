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
    // Só a cena 0 do tema novo; as outras só entram depois que ela carrega.
    expect(container.querySelectorAll('img')).toHaveLength(1);
    fireEvent.load(container.querySelector('img')!);
    const images = container.querySelectorAll('img');
    expect(images).toHaveLength(4);
    expect([...images].every((image) => image.src.includes('/gelo/'))).toBe(true);
    expect(images[0]).toHaveAttribute('data-active', 'true');
  });

  it('starts on the first scene and only loads the others after it (or if it fails)', () => {
    const { container } = render(<HeroArtwork />);
    expect(container.querySelectorAll('img')).toHaveLength(1);
    expect(container.querySelector('img')).toHaveAttribute('data-active', 'true');
    fireEvent.error(container.querySelector('img')!);
    expect(container.querySelectorAll('img')).toHaveLength(4);
  });

  it('rotates loaded images, supports pause, and respects motion preferences', async () => {
    vi.useFakeTimers();
    const { container } = render(<HeroArtwork />);
    fireEvent.load(container.querySelector('img')!);
    const images = container.querySelectorAll('img');
    fireEvent.load(images[0]!);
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
