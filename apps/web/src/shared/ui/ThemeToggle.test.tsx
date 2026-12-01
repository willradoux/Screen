import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { saveTheme } from '../lib/theme';
import { ThemeToggle } from './ThemeToggle';

afterEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.theme;
  delete document.documentElement.dataset.mode;
  delete document.documentElement.dataset.vt;
});

describe('ThemeToggle', () => {
  it('ao abrir, relê o tema salvo em vez de mostrar (e reaplicar) o valor velho', () => {
    render(<ThemeToggle />);
    expect(screen.getByRole('button', { name: /^Tema: / })).toBeInTheDocument();
    // O tema muda por outro caminho (outro botão, Preferências) com este ainda montado.
    saveTheme('gelo');
    fireEvent.click(screen.getByRole('button', { name: /^Tema: / }));
    expect(screen.getByRole('button', { name: /^Tema: Gelo/ })).toBeInTheDocument();
    expect(document.documentElement.dataset.theme).toBe('gelo');
  });
});
