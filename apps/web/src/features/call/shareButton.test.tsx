import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Track, TrackEvent, createLocalVideoTrack } from 'livekit-client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Controls, ControlsPill } from './Controls';
import { BROADCAST_ENDED, CAMERA_BROADCAST_NAME } from './lib/cameraBroadcast';
import { SCREEN_FALLBACK_TO_CAMERA } from './lib/media';

vi.mock('livekit-client', async (importOriginal) => {
  const real = await importOriginal<typeof import('livekit-client')>();
  return { ...real, createLocalVideoTrack: vi.fn() };
});

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const PIXEL =
  'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const DESKTOP =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function browser(userAgent: string, display: boolean) {
  vi.stubGlobal('navigator', {
    userAgent,
    maxTouchPoints: 0,
    mediaDevices: { getUserMedia: vi.fn(), ...(display && { getDisplayMedia: vi.fn() }) },
  });
}

const named = (name: string) => Object.assign(new Error(name), { name });

/** Faixa de câmera de mentira, com os eventos do LiveKit. */
function fakeTrack() {
  const handlers = new Map<string, () => void>();
  return {
    stop: vi.fn(),
    mediaStreamTrack: { contentHint: '' },
    restartTrack: vi.fn().mockResolvedValue(undefined),
    on: vi.fn((event: string, fn: () => void) => handlers.set(event, fn)),
    off: vi.fn(),
    emit: (event: string) => handlers.get(event)?.(),
  };
}

/** Participante local de mentira: guarda o que foi publicado. */
function fakeLocal() {
  const pubs = new Map<Track.Source, { trackName: string; track: unknown; isMuted: boolean }>();
  return {
    pubs,
    isMicrophoneEnabled: false,
    isCameraEnabled: false,
    get isScreenShareEnabled() {
      return pubs.has(Track.Source.ScreenShare);
    },
    getTrackPublication: (source: Track.Source) => pubs.get(source),
    setScreenShareEnabled: vi.fn(),
    publishTrack: vi.fn(async (track: unknown, opts: { source: Track.Source; name: string }) => {
      pubs.set(opts.source, { trackName: opts.name, track, isMuted: false });
    }),
    unpublishTrack: vi.fn(async () => {
      pubs.delete(Track.Source.ScreenShare);
    }),
  };
}

function renderControls(
  local: ReturnType<typeof fakeLocal>,
  extra: { allowedSources?: ('camera' | 'microphone' | 'screen_share')[] } = {},
) {
  const onError = vi.fn();
  const view = render(
    <Controls
      local={local as never}
      allowedSources={extra.allowedSources}
      restriction={null}
      panelOpen={false}
      onTogglePanel={() => undefined}
      onLeave={() => undefined}
      onError={onError}
    />,
  );
  return { onError, ...view };
}

const broadcastButton = () => screen.getByRole('button', { name: /^Transmissão com a câmera/ });

describe('botão de compartilhar: tela ou câmera', () => {
  beforeEach(() => sessionStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('no computador continua o compartilhamento de tela de sempre', async () => {
    browser(DESKTOP, true);
    const local = fakeLocal();
    renderControls(local);
    const button = screen.getByRole('button', { name: 'Tela: parada' });
    expect(button).toBeEnabled();
    expect(screen.queryByRole('button', { name: /Transmissão com a câmera/ })).toBeNull();
    fireEvent.click(button);
    await waitFor(() => expect(local.setScreenShareEnabled).toHaveBeenCalled());
  });

  it('no iPhone sem tela: transmite com a câmera traseira, vira e para', async () => {
    browser(IPHONE, false);
    const track = fakeTrack();
    vi.mocked(createLocalVideoTrack).mockResolvedValue(track as never);
    const local = fakeLocal();
    const { rerender } = renderControls(local);
    expect(screen.queryByRole('button', { name: /^Tela:/ })).toBeNull();

    fireEvent.click(broadcastButton());
    await waitFor(() => expect(local.publishTrack).toHaveBeenCalled());
    expect(createLocalVideoTrack).toHaveBeenCalledWith(
      expect.objectContaining({ facingMode: 'environment' }),
    );
    expect(local.publishTrack.mock.calls[0]![1]).toMatchObject({
      source: Track.Source.ScreenShare,
      name: CAMERA_BROADCAST_NAME,
    });
    await waitFor(() =>
      expect(broadcastButton()).toHaveAccessibleName('Transmissão com a câmera: no ar'),
    );

    fireEvent.click(screen.getByRole('button', { name: /Virar a câmera \(agora: traseira\)/ }));
    await waitFor(() =>
      expect(track.restartTrack).toHaveBeenCalledWith(
        expect.objectContaining({ facingMode: 'user' }),
      ),
    );
    await screen.findByRole('button', { name: /Virar a câmera \(agora: frontal\)/ });

    fireEvent.click(broadcastButton());
    await waitFor(() => expect(local.unpublishTrack).toHaveBeenCalledWith(track, true));
    rerender(
      <Controls
        local={local as never}
        allowedSources={undefined}
        restriction={null}
        panelOpen={false}
        onTogglePanel={() => undefined}
        onLeave={() => undefined}
        onError={() => undefined}
      />,
    );
    await waitFor(() =>
      expect(broadcastButton()).toHaveAccessibleName('Transmissão com a câmera: parada'),
    );
    expect(screen.queryByRole('button', { name: /Virar a câmera/ })).toBeNull();
  });

  it.each([
    ['NotAllowedError', 'O navegador bloqueou a câmera'],
    ['NotFoundError', 'Não encontrei nenhuma câmera'],
    ['NotReadableError', 'A câmera está ocupada'],
  ])('%s ao ligar a câmera vira um aviso claro', async (error, text) => {
    browser(IPHONE, false);
    vi.mocked(createLocalVideoTrack).mockRejectedValue(named(error));
    const local = fakeLocal();
    const { onError } = renderControls(local);
    fireEvent.click(broadcastButton());
    await waitFor(() => expect(onError).toHaveBeenCalledWith(expect.stringContaining(text)));
    expect(local.publishTrack).not.toHaveBeenCalled();
  });

  it('virar a câmera e falhar tira do ar e avisa', async () => {
    browser(IPHONE, false);
    const track = fakeTrack();
    track.restartTrack.mockRejectedValue(named('NotReadableError'));
    vi.mocked(createLocalVideoTrack).mockResolvedValue(track as never);
    const local = fakeLocal();
    const { onError } = renderControls(local);
    fireEvent.click(broadcastButton());
    const flip = await screen.findByRole('button', { name: /Virar a câmera/ });
    fireEvent.click(flip);
    await waitFor(() => expect(local.unpublishTrack).toHaveBeenCalled());
    expect(onError).toHaveBeenCalledWith(expect.stringContaining('A câmera está ocupada'));
  });

  it('outro app pegou a câmera no meio: sai do ar e avisa', async () => {
    browser(IPHONE, false);
    const track = fakeTrack();
    vi.mocked(createLocalVideoTrack).mockResolvedValue(track as never);
    const local = fakeLocal();
    const { onError } = renderControls(local);
    fireEvent.click(broadcastButton());
    await screen.findByRole('button', { name: /Virar a câmera/ });
    act(() => track.emit(TrackEvent.Ended));
    await waitFor(() => expect(local.unpublishTrack).toHaveBeenCalled());
    expect(onError).toHaveBeenCalledWith(BROADCAST_ENDED);
  });

  it('segue as permissões de tela da sala (tela travada: desligado)', () => {
    browser(IPHONE, false);
    renderControls(fakeLocal(), { allowedSources: ['camera', 'microphone'] });
    expect(broadcastButton()).toBeDisabled();
  });

  it('Android que oferece a tela e recusa na hora: passa a transmitir com a câmera', async () => {
    browser(PIXEL, true);
    const local = fakeLocal();
    local.setScreenShareEnabled.mockRejectedValue(named('NotAllowedError'));
    const { onError } = renderControls(local);
    fireEvent.click(screen.getByRole('button', { name: 'Tela: parada' }));
    await waitFor(() => expect(onError).toHaveBeenCalledWith(SCREEN_FALLBACK_TO_CAMERA));
    expect(broadcastButton()).toBeEnabled();
    expect(screen.queryByRole('button', { name: /^Tela:/ })).toBeNull();
  });
});

describe('controles minimizados', () => {
  it('transmitindo com a câmera, o botãozinho fala da câmera e não da tela', () => {
    render(<ControlsPill mic={false} screen broadcast onRestore={() => {}} />);
    expect(
      screen.getByRole('button', {
        name: 'Mostrar os controles (microfone desligado, transmitindo com a câmera)',
      }),
    ).toBeInTheDocument();
  });

  it('compartilhando a tela de verdade, continua falando da tela', () => {
    render(<ControlsPill mic={false} screen onRestore={() => {}} />);
    expect(
      screen.getByRole('button', {
        name: 'Mostrar os controles (microfone desligado, compartilhando a tela)',
      }),
    ).toBeInTheDocument();
  });
});
