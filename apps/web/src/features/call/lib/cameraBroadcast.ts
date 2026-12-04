import {
  Track,
  VideoPresets,
  createLocalVideoTrack,
  type LocalParticipant,
  type LocalVideoTrack,
  type TrackPublication,
  type TrackPublishOptions,
  type VideoCaptureOptions,
} from 'livekit-client';
import type { PublishProfile } from './bigRoom';

/**
 * "Transmitir com a câmera": no celular que não compartilha tela, a câmera (a traseira, de
 * começo) sai no lugar da tela. Ela é publicada como tela (`ScreenShare`) para seguir as mesmas
 * regras de quem pode compartilhar (palco, tela travada) e aparecer em destaque para quem assiste;
 * o nome da faixa é o que diferencia de uma tela de verdade.
 */
export const CAMERA_BROADCAST_NAME = 'camera-broadcast';

/** `environment`: câmera traseira; `user`: frontal (selfie). */
export type Facing = 'environment' | 'user';

/** A faixa de tela de alguém é, na verdade, a câmera do celular? */
export const isCameraBroadcast = (pub: TrackPublication | undefined): boolean =>
  pub?.trackName === CAMERA_BROADCAST_NAME;

/** Teto para o celular: 720p a 30 quadros e até 2 Mbps (bateria, calor e rede móvel). */
const MAX_BITRATE = 2_000_000;
const MAX_FRAMERATE = 30;

/** Captura: 720p (o celular escala para baixo se não tiver) com a câmera pedida. */
export function broadcastCapture(facing: Facing): VideoCaptureOptions {
  return { facingMode: facing, resolution: VideoPresets.h720.resolution };
}

/**
 * Publicação: segue a qualidade da tela da sala (sala grande manda mais leve), mas nunca passa do
 * teto do celular e não cai abaixo de 15 quadros (é vídeo de câmera, não slide). Com camadas, para
 * quem tem conexão fraca receber a menor.
 */
export function broadcastPublish(profile: PublishProfile): TrackPublishOptions {
  const screen = profile.screen.publish.screenShareEncoding;
  return {
    source: Track.Source.ScreenShare,
    name: CAMERA_BROADCAST_NAME,
    simulcast: true,
    screenShareEncoding: {
      maxBitrate: Math.min(screen?.maxBitrate ?? MAX_BITRATE, MAX_BITRATE),
      maxFramerate: Math.max(Math.min(screen?.maxFramerate ?? MAX_FRAMERATE, MAX_FRAMERATE), 15),
    },
    screenShareSimulcastLayers: [VideoPresets.h360],
    // Câmera mexe: melhor perder resolução que travar.
    degradationPreference: 'maintain-framerate',
  };
}

/** Liga a câmera e publica no lugar da tela. Devolve a faixa (para virar a câmera e parar). */
export async function startCameraBroadcast(
  local: LocalParticipant,
  facing: Facing,
  profile: PublishProfile,
): Promise<LocalVideoTrack> {
  const track = await createLocalVideoTrack(broadcastCapture(facing));
  track.mediaStreamTrack.contentHint = 'motion';
  try {
    await local.publishTrack(track, broadcastPublish(profile));
  } catch (err) {
    track.stop();
    throw err;
  }
  return track;
}

/** A transmissão com a câmera que está no ar (se houver). */
export function currentCameraBroadcast(local: LocalParticipant): LocalVideoTrack | undefined {
  const pub = local.getTrackPublication(Track.Source.ScreenShare);
  return isCameraBroadcast(pub) ? (pub?.track as LocalVideoTrack | undefined) : undefined;
}

/** Para a transmissão: tira do ar e desliga a câmera. */
export async function stopCameraBroadcast(local: LocalParticipant): Promise<void> {
  const track = currentCameraBroadcast(local);
  if (track) await local.unpublishTrack(track, true);
}

/** Troca entre a câmera frontal e a traseira sem sair do ar. */
export async function switchCameraFacing(track: LocalVideoTrack, facing: Facing): Promise<void> {
  await track.restartTrack(broadcastCapture(facing));
  track.mediaStreamTrack.contentHint = 'motion';
}

/** Quando a câmera cai no meio da transmissão (outro app pegou, o sistema desligou). */
export const BROADCAST_ENDED =
  'A transmissão com a câmera parou: outro app pode ter pegado a câmera. Toque para transmitir de novo.';

/** Erro do celular ao transmitir com a câmera, em texto de gente. */
export function broadcastErrorMessage(err: unknown): string {
  const name = err instanceof Error ? err.name : '';
  const status = (err as { status?: number } | null)?.status;
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'O navegador bloqueou a câmera. Libere a câmera para este site nas configurações do navegador e tente de novo.';
    case 'NotFoundError':
    case 'OverconstrainedError':
    case 'DevicesNotFoundError':
      return 'Não encontrei nenhuma câmera neste aparelho.';
    case 'NotReadableError':
    case 'TrackStartError':
    case 'AbortError':
      return 'A câmera está ocupada: feche o app que está usando a câmera (outra chamada de vídeo, a câmera do celular) e tente de novo.';
    case 'PublishTrackError':
      if (status === 403) return 'Você não tem permissão para transmitir agora.';
      return 'Não consegui pôr a transmissão no ar. Confira a internet e tente de novo.';
    default:
      return 'Não foi possível transmitir com a câmera.';
  }
}
