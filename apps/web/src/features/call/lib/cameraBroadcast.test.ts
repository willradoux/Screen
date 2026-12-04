import { Track } from 'livekit-client';
import { describe, expect, it, vi } from 'vitest';
import { BIG_ROOM_PROFILE, HD_PROFILE, NORMAL_PROFILE } from './bigRoom';
import {
  broadcastCapture,
  broadcastErrorMessage,
  broadcastPublish,
  CAMERA_BROADCAST_NAME,
  isCameraBroadcast,
} from './cameraBroadcast';

const named = (name: string, extra: object = {}) => Object.assign(new Error(name), { name }, extra);

describe('transmitir com a câmera: qualidade', () => {
  it('captura em 720p com a câmera pedida', () => {
    expect(broadcastCapture('environment')).toMatchObject({
      facingMode: 'environment',
      resolution: { width: 1280, height: 720 },
    });
    expect(broadcastCapture('user').facingMode).toBe('user');
  });

  it('sai no lugar da tela, com o nome que diferencia da tela de verdade', () => {
    const opts = broadcastPublish(NORMAL_PROFILE);
    expect(opts.source).toBe(Track.Source.ScreenShare);
    expect(opts.name).toBe(CAMERA_BROADCAST_NAME);
    expect(opts.simulcast).toBe(true);
    expect(opts.degradationPreference).toBe('maintain-framerate');
  });

  it('nunca passa do teto do celular (2 Mbps, 30 quadros), nem na qualidade alta', () => {
    expect(broadcastPublish(HD_PROFILE).screenShareEncoding).toEqual({
      maxBitrate: 2_000_000,
      maxFramerate: 30,
    });
    expect(broadcastPublish(NORMAL_PROFILE).screenShareEncoding).toEqual({
      maxBitrate: 2_000_000,
      maxFramerate: 30,
    });
  });

  it('sala grande manda leve, mas com pelo menos 15 quadros (é câmera, não slide)', () => {
    expect(broadcastPublish(BIG_ROOM_PROFILE).screenShareEncoding).toEqual({
      maxBitrate: 800_000,
      maxFramerate: 15,
    });
  });

  it('reconhece a transmissão pelo nome da faixa', () => {
    expect(isCameraBroadcast({ trackName: CAMERA_BROADCAST_NAME } as never)).toBe(true);
    expect(isCameraBroadcast({ trackName: 'screen' } as never)).toBe(false);
    expect(isCameraBroadcast(undefined)).toBe(false);
  });
});

describe('transmitir com a câmera: erros claros', () => {
  it('permissão negada', () => {
    expect(broadcastErrorMessage(named('NotAllowedError'))).toContain('bloqueou a câmera');
    expect(broadcastErrorMessage(named('SecurityError'))).toContain('bloqueou a câmera');
  });

  it('sem câmera', () => {
    expect(broadcastErrorMessage(named('NotFoundError'))).toContain('Não encontrei nenhuma câmera');
    expect(broadcastErrorMessage(named('OverconstrainedError'))).toContain('Não encontrei');
  });

  it('outro app usando a câmera', () => {
    expect(broadcastErrorMessage(named('NotReadableError'))).toContain('A câmera está ocupada');
    expect(broadcastErrorMessage(named('AbortError'))).toContain('A câmera está ocupada');
  });

  it('o servidor não deixou publicar (palco, tela travada)', () => {
    expect(broadcastErrorMessage(named('PublishTrackError', { status: 403 }))).toBe(
      'Você não tem permissão para transmitir agora.',
    );
    expect(broadcastErrorMessage(named('PublishTrackError', { status: 408 }))).toContain(
      'internet',
    );
  });

  it('qualquer outro erro', () => {
    expect(broadcastErrorMessage('texto')).toBe('Não foi possível transmitir com a câmera.');
  });
});

vi.mock('livekit-client', async (importOriginal) => {
  const real = await importOriginal<typeof import('livekit-client')>();
  return { ...real, createLocalVideoTrack: vi.fn() };
});

describe('transmitir com a câmera: ligar', () => {
  it('se o servidor recusar a publicação, solta a câmera', async () => {
    const lk = await import('livekit-client');
    const track = { stop: vi.fn(), mediaStreamTrack: { contentHint: '' } };
    vi.mocked(lk.createLocalVideoTrack).mockResolvedValue(track as never);
    const local = {
      publishTrack: vi.fn().mockRejectedValue(named('PublishTrackError', { status: 403 })),
    };
    const { startCameraBroadcast } = await import('./cameraBroadcast');
    await expect(
      startCameraBroadcast(local as never, 'environment', NORMAL_PROFILE),
    ).rejects.toThrow();
    expect(track.stop).toHaveBeenCalled();
  });

  it('publica a câmera traseira como tela, com dica de movimento', async () => {
    const lk = await import('livekit-client');
    const track = { stop: vi.fn(), mediaStreamTrack: { contentHint: '' } };
    vi.mocked(lk.createLocalVideoTrack).mockResolvedValue(track as never);
    const local = { publishTrack: vi.fn().mockResolvedValue({}) };
    const { startCameraBroadcast } = await import('./cameraBroadcast');
    await startCameraBroadcast(local as never, 'environment', NORMAL_PROFILE);
    expect(lk.createLocalVideoTrack).toHaveBeenCalledWith(
      expect.objectContaining({ facingMode: 'environment' }),
    );
    expect(local.publishTrack).toHaveBeenCalledWith(
      track,
      expect.objectContaining({ source: Track.Source.ScreenShare, name: CAMERA_BROADCAST_NAME }),
    );
    expect(track.mediaStreamTrack.contentHint).toBe('motion');
  });
});
