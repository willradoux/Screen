import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PersonTile } from './Stage';
import type { Tile } from './useParticipants';

const tile = (identity: string, name: string): Tile => ({
  identity,
  name,
  role: 'MEMBER',
  avatarUrl: null,
  isLocal: false,
  isSpeaking: false,
  canPublish: true,
  micOn: true,
  cameraPub: undefined,
  screenPub: undefined,
  screenPublished: false,
});

function setup() {
  const onOutside = vi.fn();
  render(
    <div>
      <PersonTile tile={tile('ana', 'Ana')} />
      <PersonTile tile={tile('beto', 'Beto')} />
      <button type="button" onClick={onOutside}>
        Embaixo
      </button>
    </div>,
  );
  const [ana, beto] = screen.getAllByTestId('tile') as [HTMLElement, HTMLElement];
  return { ana, beto, onOutside };
}

const menu = (name: string) => screen.queryByRole('dialog', { name: `Opções de ${name}` });

describe('menu da pessoa no quadro', () => {
  it('clicar na foto abre e clicar na mesma foto de novo fecha, sem piscar', async () => {
    const user = userEvent.setup();
    const { ana } = setup();
    await user.click(ana);
    expect(menu('Ana')).toBeInTheDocument();
    await user.click(ana);
    expect(menu('Ana')).not.toBeInTheDocument();
    await user.click(ana);
    expect(menu('Ana')).toBeInTheDocument();
  });

  it('clicar dentro do menu não fecha nem reabre', async () => {
    const user = userEvent.setup();
    const { ana } = setup();
    await user.click(ana);
    await user.click(screen.getByText('Só pra você'));
    expect(menu('Ana')).toBeInTheDocument();
  });

  it('clicar fora só fecha: o clique não chega no que está embaixo', async () => {
    const user = userEvent.setup();
    const { ana, onOutside } = setup();
    await user.click(ana);
    await user.click(screen.getByRole('button', { name: 'Embaixo' }));
    expect(menu('Ana')).not.toBeInTheDocument();
    expect(onOutside).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Embaixo' }));
    expect(onOutside).toHaveBeenCalledTimes(1);
  });

  it('clicar na foto de outra pessoa troca direto para o menu dela', async () => {
    const user = userEvent.setup();
    const { ana, beto } = setup();
    await user.click(ana);
    await user.click(beto);
    expect(menu('Ana')).not.toBeInTheDocument();
    expect(menu('Beto')).toBeInTheDocument();
  });

  it('Esc fecha', async () => {
    const user = userEvent.setup();
    const { ana } = setup();
    await user.click(ana);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(menu('Ana')).not.toBeInTheDocument();
  });
});

describe('nome no quadro', () => {
  it('traz o primeiro nome à parte para o quadro estreito (o CSS escolhe qual mostrar)', () => {
    const { container } = render(
      <PersonTile tile={{ ...tile('ana', 'Ana Souza'), isLocal: true }} size="small" />,
    );
    const caption = container.querySelector('figcaption')!;
    expect(caption.querySelector('.stage-name-full')).toHaveTextContent(/^Ana Souza \(você\)$/);
    expect(caption.querySelector('.stage-name-first')).toHaveTextContent(/^Ana$/);
    // O microfone ligado pode sumir no quadro estreito; o desligado não.
    expect(caption.querySelector('.stage-mic')).toHaveAttribute('data-mic', 'on');
  });

  it('nome de uma palavra só aparece uma vez', () => {
    const { container } = render(<PersonTile tile={tile('beto', 'Beto')} />);
    const caption = container.querySelector('figcaption')!;
    expect(caption.querySelector('.stage-name-first')).toBeNull();
    expect(caption.querySelector('[title="Beto"]')).toHaveTextContent(/^Beto$/);
  });
});
