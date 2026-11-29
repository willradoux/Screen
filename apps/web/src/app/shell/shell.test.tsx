import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import type { CallInfo, Meeting, Room } from '../../shared/lib/types';
import { HomeHero, HomeTips } from '../../features/rooms/HomeHero';
import { ServerColumn } from './ServerColumn';

const call = (over: Partial<CallInfo>): CallInfo => ({
  id: 'c1',
  name: 'call-geral',
  members: [],
  roomId: null,
  mediaState: null,
  ...over,
});

const person = (id: string, name: string) => ({ userId: id, displayName: name, avatarUrl: null });

describe('ServerColumn (coluna do servidor Acelera DEV)', () => {
  it('mostra as calls com quem está nelas; a call ao vivo é link para a sala', () => {
    render(
      <MemoryRouter>
        <ServerColumn
          calls={[
            call({ id: 'a', name: 'estudos' }),
            call({
              id: 'b',
              name: 'call-geral',
              roomId: 'ROOM1',
              members: [person('1', 'Will'), person('2', 'Beto')],
            }),
          ]}
          meetings={[]}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText('2 pessoas em call agora')).toBeInTheDocument();
    const live = screen.getByRole('link', { name: /call-geral: ao vivo, 2 pessoas/ });
    expect(live).toHaveAttribute('href', '/call/ROOM1');
    const list = screen.getByRole('list', { name: 'Na call-geral' });
    expect(within(list).getByText('Will')).toBeInTheDocument();
    expect(within(list).getByText('Beto')).toBeInTheDocument();
    // Call vazia aparece (é um canal do servidor), mas não é link e vem depois da que tem gente.
    expect(screen.getByText('estudos')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /estudos/ })).not.toBeInTheDocument();
  });

  it('mais de 5 pessoas: mostra 5 e o "+N"', () => {
    const many = Array.from({ length: 8 }, (_, i) => person(String(i), `P${i}`));
    render(
      <MemoryRouter>
        <ServerColumn calls={[call({ members: many })]} meetings={[]} />
      </MemoryRouter>,
    );
    expect(screen.getByText('+3')).toBeInTheDocument();
    expect(screen.queryByText('P6')).not.toBeInTheDocument();
  });

  it('lista as próximas reuniões e avisa quando ninguém está em call', () => {
    render(
      <MemoryRouter>
        <ServerColumn
          calls={[]}
          meetings={[{ id: 'm', title: 'Workshop', startsAt: '2026-12-04T23:22:00Z' } as Meeting]}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText('Ninguém em call agora')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Workshop/ })).toHaveAttribute('href', '/reunioes');
  });
});

describe('HomeHero (cabeçalho do início)', () => {
  it('mostra quantos estão em call, as salas ao vivo e o atalho para entrar', () => {
    const rooms = [
      { id: 'R1', status: 'OPEN', title: 'Live - call-geral' },
      {
        id: 'R2',
        status: 'SCHEDULED',
        title: 'Workshop',
        startsAt: new Date(Date.now() + 3 * 3600_000).toISOString(),
      },
    ] as Room[];
    render(
      <MemoryRouter>
        <HomeHero rooms={rooms} calls={[call({ members: [person('1', 'Will')] })]} />
      </MemoryRouter>,
    );
    expect(screen.getByText(/pessoa em call/)).toBeInTheDocument();
    expect(screen.getByText(/sala ao vivo/)).toBeInTheDocument();
    expect(screen.getByText('em 3 h')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Entrar em call-geral/ })).toHaveAttribute(
      'href',
      '/call/R1',
    );
  });

  it('sem live: o atalho leva às reuniões', () => {
    render(
      <MemoryRouter>
        <HomeHero rooms={[]} calls={[]} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: /Ver reuniões/ })).toHaveAttribute('href', '/reunioes');
  });

  it('dicas rápidas levam ao Guia', () => {
    render(
      <MemoryRouter>
        <HomeTips />
      </MemoryRouter>,
    );
    for (const link of screen.getAllByRole('link')) expect(link).toHaveAttribute('href', '/guia');
  });
});
