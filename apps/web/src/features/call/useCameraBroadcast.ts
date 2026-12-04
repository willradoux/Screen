import { TrackEvent, type LocalParticipant } from 'livekit-client';
import { useEffect, useRef, useState } from 'react';
import type { PublishProfile } from './lib/bigRoom';
import {
  BROADCAST_ENDED,
  broadcastErrorMessage,
  currentCameraBroadcast,
  startCameraBroadcast,
  stopCameraBroadcast,
  switchCameraFacing,
  type Facing,
} from './lib/cameraBroadcast';

/**
 * "Transmitir com a câmera" (celular sem compartilhar tela): liga, para e vira a câmera. Se a
 * câmera cair no meio (outro app pegou), tira do ar e avisa.
 */
export function useCameraBroadcast(
  local: LocalParticipant,
  profile: PublishProfile,
  onError: (message: string) => void,
  /** Só a pílula de baixo cuida da câmera (o trilho de opções usa o mesmo componente). */
  active = true,
) {
  const [busy, setBusy] = useState<'toggle' | 'flip' | null>(null);
  // Começa pela traseira: a ideia é mostrar o que está na frente da pessoa.
  const [facing, setFacing] = useState<Facing>('environment');
  const track = currentCameraBroadcast(local);
  const errorRef = useRef(onError);
  useEffect(() => {
    errorRef.current = onError;
  });

  useEffect(() => {
    if (!track || !active) return;
    const ended = () => {
      void stopCameraBroadcast(local);
      errorRef.current(BROADCAST_ENDED);
    };
    track.on(TrackEvent.Ended, ended);
    return () => {
      track.off(TrackEvent.Ended, ended);
    };
  }, [local, track, active]);

  async function toggle() {
    setBusy('toggle');
    try {
      if (track) await stopCameraBroadcast(local);
      else await startCameraBroadcast(local, facing, profile);
    } catch (err) {
      onError(broadcastErrorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function flip() {
    if (!track) return;
    const next: Facing = facing === 'environment' ? 'user' : 'environment';
    setBusy('flip');
    try {
      await switchCameraFacing(track, next);
      setFacing(next);
    } catch (err) {
      // A câmera antiga já foi solta: sem a nova, a transmissão sai do ar.
      await stopCameraBroadcast(local).catch(() => undefined);
      onError(broadcastErrorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  return { on: Boolean(track), busy, facing, toggle, flip };
}
