import {
  Track,
  type LocalParticipant,
  type LocalAudioTrack,
  type LocalVideoTrack,
  type Room as LiveKitRoom,
} from 'livekit-client';
import { useEffect, useRef, useState } from 'react';
import { MorphIcon } from '../../shared/ui/fluid/MorphIcon';
import { isMorphIcon } from '../../shared/ui/fluid/morphIcons';
import { Icon, type IconName } from '../../shared/ui/Icon';
import { setDeafened, useAudioPrefs } from './lib/audioPrefs';
import { NORMAL_PROFILE, type PublishProfile } from './lib/bigRoom';
import { applyCameraEffects } from './lib/videoEffects';
import { applyMicEffects, micPrefs } from './lib/micEffects';
import { useVideoPrefs } from './lib/videoPrefs';
import {
  isMobileDevice,
  markScreenRefused,
  mediaErrorMessage,
  SCREEN_FALLBACK_TO_CAMERA,
  SCREEN_REFUSED_AT_ONCE,
  screenUnsupportedError,
  shareMode,
} from './lib/media';
import { useCameraBroadcast } from './useCameraBroadcast';
import type { MediaSource } from '../../shared/lib/types';
import { canUseSource } from './publish-rules';
import { EffectsPanel } from './EffectsPanel';
import { DeviceMenu, usePermission, type DeviceKind } from './DeviceMenu';
import { LayoutPicker } from './LayoutPicker';
import type { StageLayout } from './Stage';
import { VideoSettings } from './VideoSettings';
import { ThemeToggle } from '../../shared/ui/ThemeToggle';

interface Props {
  local: LocalParticipant;
  /** Sala do LiveKit: para trocar de microfone, saída de som e câmera. */
  room?: LiveKitRoom;
  /** Qualidade de publicação (sala grande publica mais leve). */
  profile?: PublishProfile;
  allowedSources: MediaSource[] | undefined;
  /** Texto de por que não dá para transmitir (modo palestra, silenciado...). */
  restriction: string | null;
  /** A tela está travada: só o palco (e o admin) compartilha. */
  screenLocked?: boolean;
  /** Painel de pessoas aberto. */
  panelOpen: boolean;
  onTogglePanel: () => void;
  /** Chat da sala: aberto e quantas mensagens novas desde que fechou. */
  chatOpen?: boolean;
  chatUnread?: number;
  onToggleChat?: () => void;
  /** Organização do palco (escolhida numa janela com desenhos). */
  layout?: { value: StageLayout; onChange: (next: StageLayout) => void };
  /** `media`: a pílula de baixo; `rail`: o trilho de opções da esquerda. */
  variant?: 'media' | 'rail';
  onLeave: () => void;
  onError: (message: string) => void;
  /** Pedir a palavra (só reuniões). */
  hand?: { raised: boolean; busy: boolean; onToggle: () => void };
  /** Minimizar a pílula de baixo (vira um botãozinho no canto que a traz de volta). */
  onMinimize?: () => void;
}

/** `id` da pílula de controles: o botão de minimizar e o de restaurar apontam para ela. */
export const CONTROLS_ID = 'call-controls';

/** Duração da saída do menu de aparelhos (0 nos testes: some na hora). */
const MENU_EXIT_MS = import.meta.env.MODE === 'test' ? 0 : 180;

const motionOff = () =>
  document.documentElement.dataset.motion === 'off' ||
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

const SCREEN_UNSUPPORTED_SHORT = 'Compartilhar tela só funciona no computador.';
const SCREEN_LOCKED_SHORT = 'A tela está liberada só para quem está no palco.';

/** Botão redondo de controle: ícone, rótulo curto e nome completo para leitores de tela. */
function RoundButton({
  icon,
  short,
  fullLabel,
  active = false,
  danger = false,
  off = false,
  disabled = false,
  busy = false,
  title,
  onClick,
}: {
  icon: IconName;
  short: string;
  fullLabel: string;
  active?: boolean;
  danger?: boolean;
  /** Microfone/câmera desligados: vermelho suave, para ninguém achar que está no ar. */
  off?: boolean;
  disabled?: boolean;
  busy?: boolean;
  title?: string | undefined;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || busy}
      aria-label={fullLabel}
      aria-pressed={danger ? undefined : active}
      aria-busy={busy || undefined}
      data-tip={title ?? short}
      className="ctl-button disabled:cursor-not-allowed"
    >
      <span
        className="ctl"
        data-on={active || undefined}
        data-off={off || undefined}
        data-danger={danger || undefined}
      >
        {/* Microfone, câmera, tela e som da sala mudam de desenho com mola (Fluid). */}
        {!busy && isMorphIcon(icon) ? (
          <MorphIcon name={icon} />
        ) : (
          <Icon
            name={busy ? 'progress_activity' : icon}
            size="1.35rem"
            className={busy ? 'animate-spin' : ''}
          />
        )}
      </span>
    </button>
  );
}

/**
 * Barra de controles. Microfone, câmera e tela são independentes: dá para transmitir só a
 * câmera, só a tela, ou as duas ao mesmo tempo. Tudo começa desligado.
 */
export function Controls({
  local,
  allowedSources,
  restriction,
  screenLocked = false,
  panelOpen,
  onTogglePanel,
  chatOpen = false,
  chatUnread = 0,
  onToggleChat,
  onLeave,
  onError,
  hand,
  layout,
  variant = 'media',
  room,
  profile = NORMAL_PROFILE,
  onMinimize,
}: Props) {
  const [menu, setMenuState] = useState<DeviceKind | null>(null);
  // O menu que está saindo fica na tela o tempo da animação de fechar (indo e voltando).
  const [leaving, setLeaving] = useState<DeviceKind | null>(null);
  const leaveTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(leaveTimer.current), []);
  const setMenu = (next: DeviceKind | null | ((m: DeviceKind | null) => DeviceKind | null)) => {
    const value = typeof next === 'function' ? next(menu) : next;
    window.clearTimeout(leaveTimer.current);
    if (value === null && menu && MENU_EXIT_MS > 0 && !motionOff()) {
      setLeaving(menu);
      leaveTimer.current = window.setTimeout(() => setLeaving(null), MENU_EXIT_MS);
    } else {
      setLeaving(null);
    }
    setMenuState(value);
  };
  const shownMenu = menu ?? leaving;
  const audio = useAudioPrefs();
  const micPermission = usePermission('microphone');
  const camPermission = usePermission('camera');
  const [busy, setBusy] = useState<'microphone' | 'camera' | 'screen' | null>(null);
  // Celular sem tela: o botão de tela vira "Transmitir com a câmera" (muda se a tela for recusada).
  const [mode, setMode] = useState(shareMode);
  const screenSupported = mode === 'screen';
  const broadcast = useCameraBroadcast(local, profile, onError, variant === 'media');

  async function toggle(kind: 'microphone' | 'camera' | 'screen') {
    setBusy(kind);
    const startedAt = Date.now();
    try {
      if (kind === 'microphone')
        await local.setMicrophoneEnabled(
          !local.isMicrophoneEnabled,
          // Redução de ruído desligada nos Efeitos: o microfone já abre sem ela.
          micPrefs().suppression
            ? profile.microphone.capture
            : ({
                ...profile.microphone.capture,
                noiseSuppression: false,
                voiceIsolation: false,
              } as typeof profile.microphone.capture),
          profile.microphone.publish,
        );
      else if (kind === 'camera') {
        await local.setCameraEnabled(
          !local.isCameraEnabled,
          profile.camera.capture,
          profile.camera.publish,
        );
      } else {
        await local.setScreenShareEnabled(
          !local.isScreenShareEnabled,
          profile.screen.capture,
          profile.screen.publish,
        );
      }
    } catch (err) {
      let message = mediaErrorMessage(err, kind);
      if (
        kind === 'screen' &&
        isMobileDevice() &&
        screenUnsupportedError(err, Date.now() - startedAt)
      ) {
        markScreenRefused();
        setMode(shareMode());
        message = SCREEN_FALLBACK_TO_CAMERA;
      }
      // Fechar a janela de escolha da tela não é erro; recusar na hora (sem janela) é.
      if (
        !message &&
        kind === 'screen' &&
        err instanceof Error &&
        err.name === 'NotAllowedError' &&
        Date.now() - startedAt < 500
      ) {
        message = SCREEN_REFUSED_AT_ONCE;
      }
      if (message) onError(message);
    } finally {
      setBusy(null);
    }
  }

  const blocked = restriction !== null;
  const disabled = (source: MediaSource) => blocked || !canUseSource(allowedSources, source);
  const mic = local.isMicrophoneEnabled;
  const cam = local.isCameraEnabled;
  const screen = local.isScreenShareEnabled;

  // Filtro de barulho escolhido nos Efeitos: volta sozinho quando o microfone é religado.
  const micTrack = local.getTrackPublication(Track.Source.Microphone)?.track as
    LocalAudioTrack | undefined;
  useEffect(() => {
    if (variant === 'rail' || !micTrack || micPrefs().gate === 'off') return;
    void applyMicEffects(micTrack).catch(() =>
      onError('Não consegui ligar o filtro de barulho neste navegador.'),
    );
  }, [variant, micTrack]);

  // "Minha câmera: espelhada" sai para todo mundo: aplica no vídeo que é enviado (junto com o
  // fundo, se houver). Reaplica quando a câmera é religada (faixa nova). Só uma vez (pílula).
  const videoPrefs = useVideoPrefs();
  const camTrack = local.getTrackPublication(Track.Source.Camera)?.track as
    LocalVideoTrack | undefined;
  useEffect(() => {
    if (variant === 'rail' || !camTrack) return;
    void applyCameraEffects(camTrack, { mirror: videoPrefs.selfie === 'mirror' }).catch(() =>
      onError('Não consegui espelhar a câmera neste navegador.'),
    );
  }, [variant, camTrack, videoPrefs.selfie]);

  // Trilho da esquerda ("Mais opções"): conversa, pessoas e ajustes, um embaixo do outro.
  if (variant === 'rail') {
    return (
      <div role="group" aria-label="Opções da sala" className="rail-tools">
        <RoundButton
          icon="group"
          short="Pessoas"
          fullLabel="Pessoas"
          active={panelOpen}
          onClick={onTogglePanel}
        />
        {onToggleChat && (
          <span className="relative">
            <RoundButton
              icon="chat"
              short="Chat"
              fullLabel={chatUnread > 0 ? `Chat (${chatUnread} novas)` : 'Chat'}
              active={chatOpen}
              onClick={onToggleChat}
            />
            {chatUnread > 0 && !chatOpen && (
              <span aria-hidden="true" className="chat-badge tabular">
                {chatUnread > 99 ? '99+' : chatUnread}
              </span>
            )}
          </span>
        )}
        {hand && (
          <RoundButton
            icon="front_hand"
            short={hand.raised ? 'Abaixar a mão' : 'Pedir a palavra'}
            fullLabel={hand.raised ? 'Abaixar a mão' : 'Pedir a palavra'}
            active={hand.raised}
            busy={hand.busy}
            onClick={hand.onToggle}
          />
        )}
        {layout && <LayoutPicker value={layout.value} onChange={layout.onChange} />}
        <VideoSettings />
        <ThemeToggle variant="ctl" />
      </div>
    );
  }

  // Pílula de baixo: só a voz, a imagem e a tela, "Mais opções" e sair.
  return (
    <div
      role="toolbar"
      aria-label="Controles da sala"
      className="relative flex flex-col items-center"
    >
      {/* O menu de aparelhos sai de dentro da própria pílula: ela cresce para cima (mola) e as
          opções sobem uma a uma, como a navbar do portfólio. */}
      {shownMenu && room && (
        <div className="dock-unfold" data-closing={!menu || undefined}>
          <div className="dock-unfold-inner">
            <DeviceMenu
              key={shownMenu}
              room={room}
              kind={shownMenu}
              closing={!menu}
              onClose={() => setMenu(null)}
              onError={onError}
            />
          </div>
        </div>
      )}
      <div className="ctl-row">
        <div className="ctl-group" role="group" aria-label="Mídia">
          <span className="ctl-split">
            <span className="relative">
              <RoundButton
                icon={mic ? 'mic' : 'mic_off'}
                short={
                  micPermission === 'denied'
                    ? 'Permissão necessária'
                    : mic
                      ? 'Desligar microfone'
                      : 'Ligar microfone'
                }
                fullLabel={`Microfone: ${mic ? 'ligado' : 'desligado'}${
                  micPermission === 'denied' ? ' (permissão necessária no navegador)' : ''
                }`}
                active={mic}
                off={!mic}
                disabled={disabled('microphone')}
                title={restriction ?? undefined}
                busy={busy === 'microphone'}
                onClick={() => void toggle('microphone')}
              />
              {micPermission === 'denied' && <PermissionBadge />}
            </span>
            {room && (
              <DeviceToggle
                label="Trocar aparelho de áudio"
                open={menu === 'audio'}
                onClick={() => setMenu((m) => (m === 'audio' ? null : 'audio'))}
              />
            )}
          </span>
          {/* Som da sala (como o fone do Discord): para de ouvir todo mundo, só para você; a
              setinha escolhe por onde o som sai. */}
          <span className="ctl-split">
            <RoundButton
              icon={audio.deafened ? 'headset_off' : 'headphones'}
              short={audio.deafened ? 'Ligar o som da sala' : 'Desligar o som da sala'}
              fullLabel={`Som da sala: ${audio.deafened ? 'desligado' : 'ligado'}`}
              active={false}
              off={audio.deafened}
              onClick={() => setDeafened(!audio.deafened)}
            />
            {room && (
              <DeviceToggle
                label="Trocar saída de som"
                open={menu === 'output'}
                onClick={() => setMenu((m) => (m === 'output' ? null : 'output'))}
              />
            )}
          </span>
          <span className="ctl-split">
            <span className="relative">
              <RoundButton
                icon={cam ? 'videocam' : 'videocam_off'}
                short={
                  camPermission === 'denied'
                    ? 'Permissão necessária'
                    : cam
                      ? 'Desligar câmera'
                      : 'Ligar câmera'
                }
                fullLabel={`Câmera: ${cam ? 'ligada' : 'desligada'}${
                  camPermission === 'denied' ? ' (permissão necessária no navegador)' : ''
                }`}
                active={cam}
                off={!cam}
                disabled={disabled('camera')}
                title={restriction ?? undefined}
                busy={busy === 'camera'}
                onClick={() => void toggle('camera')}
              />
              {camPermission === 'denied' && <PermissionBadge />}
            </span>
            {room && (
              <DeviceToggle
                label="Trocar aparelho de vídeo"
                open={menu === 'video'}
                onClick={() => setMenu((m) => (m === 'video' ? null : 'video'))}
              />
            )}
          </span>
          {/* Efeitos (fundo da câmera e voz): logo depois da câmera. */}
          <EffectsPanel local={local} onError={onError} />
          {mode === 'camera' ? (
            <span className="ctl-split">
              <RoundButton
                icon={broadcast.on ? 'stop_circle' : 'mobile_camera_rear'}
                short={broadcast.on ? 'Parar a transmissão' : 'Transmitir com a câmera'}
                fullLabel={`Transmissão com a câmera: ${broadcast.on ? 'no ar' : 'parada'}`}
                active={broadcast.on}
                disabled={!broadcast.on && disabled('screen_share')}
                title={restriction ?? undefined}
                busy={broadcast.busy === 'toggle'}
                onClick={() => void broadcast.toggle()}
              />
              {broadcast.on && (
                <RoundButton
                  icon="cameraswitch"
                  short={broadcast.facing === 'environment' ? 'Usar a frontal' : 'Usar a traseira'}
                  fullLabel={`Virar a câmera (agora: ${
                    broadcast.facing === 'environment' ? 'traseira' : 'frontal'
                  })`}
                  busy={broadcast.busy === 'flip'}
                  onClick={() => void broadcast.flip()}
                />
              )}
            </span>
          ) : (
            <RoundButton
              icon={screen ? 'stop_screen_share' : 'screen_share'}
              short={screen ? 'Parar de compartilhar' : 'Compartilhar tela'}
              fullLabel={`Tela: ${screen ? 'compartilhando' : 'parada'}`}
              active={screen}
              disabled={!screenSupported || disabled('screen_share')}
              title={
                !screenSupported
                  ? SCREEN_UNSUPPORTED_SHORT
                  : (restriction ??
                    (screenLocked && !canUseSource(allowedSources, 'screen_share')
                      ? SCREEN_LOCKED_SHORT
                      : undefined))
              }
              busy={busy === 'screen'}
              onClick={() => void toggle('screen')}
            />
          )}
        </div>
        {/* Celular: o chat também fica na barra de baixo (no computador, na faixa da esquerda). */}
        {onToggleChat && (
          <span className="ctl-mobile-only relative">
            <RoundButton
              icon="chat"
              short="Chat"
              fullLabel={chatUnread > 0 ? `Chat (${chatUnread} novas)` : 'Abrir o chat'}
              active={chatOpen}
              onClick={onToggleChat}
            />
            {chatUnread > 0 && !chatOpen && (
              <span aria-hidden="true" className="chat-badge tabular">
                {chatUnread > 99 ? '99+' : chatUnread}
              </span>
            )}
          </span>
        )}
        <RoundButton
          icon="call_end"
          short="Sair da sala"
          fullLabel="Sair da sala"
          danger
          onClick={onLeave}
        />
        {/* Minimizar: no computador fica no fim da fileira; no celular vira uma alça em cima da
            pílula (não cabe mais um botão de 44 px na fileira). */}
        {onMinimize && (
          <button
            type="button"
            aria-label="Minimizar os controles"
            aria-expanded={true}
            aria-controls={CONTROLS_ID}
            data-tip="Minimizar"
            data-bar-minimize=""
            onClick={onMinimize}
            className="ctl-button ctl-minimize"
          >
            <span className="ctl">
              <Icon name="keyboard_arrow_down" size="1.35rem" />
            </span>
          </button>
        )}
      </div>

      {restriction && (
        <p className="mt-1.5 px-3 text-center text-[11px] text-amber-300" role="status">
          {restriction}
        </p>
      )}
    </div>
  );
}

/**
 * A pílula minimizada: um botão pequeno no canto da tela que mostra o essencial (microfone, som
 * da sala e tela) e traz os controles de volta com um clique ou toque.
 */
export function ControlsPill({
  mic,
  screen,
  broadcast = false,
  onRestore,
  buttonRef,
}: {
  mic: boolean;
  screen: boolean;
  /** A "tela" é a câmera do celular (Transmitir com a câmera). */
  broadcast?: boolean;
  onRestore: () => void;
  buttonRef?: React.Ref<HTMLButtonElement>;
}) {
  const { deafened } = useAudioPrefs();
  const state = [
    `microfone ${mic ? 'ligado' : 'desligado'}`,
    deafened && 'som da sala desligado',
    screen && (broadcast ? 'transmitindo com a câmera' : 'compartilhando a tela'),
  ].filter(Boolean);
  return (
    <button
      ref={buttonRef}
      type="button"
      aria-label={`Mostrar os controles (${state.join(', ')})`}
      aria-expanded={false}
      aria-controls={CONTROLS_ID}
      title="Mostrar os controles"
      onClick={onRestore}
      className="bar-pill"
    >
      <span className="bar-pill-state" data-off={!mic || undefined}>
        <Icon name={mic ? 'mic' : 'mic_off'} size="1.15rem" />
      </span>
      {deafened && (
        <span className="bar-pill-state" data-off="">
          <Icon name="headset_off" size="1.15rem" />
        </span>
      )}
      {screen && (
        <span className="bar-pill-state" data-live="">
          <Icon name={broadcast ? 'mobile_camera_rear' : 'screen_share'} size="1.15rem" />
        </span>
      )}
      <Icon name="keyboard_arrow_up" size="1.2rem" className="bar-pill-open" />
    </button>
  );
}

/** Setinha colada no botão: abre a escolha de aparelho (como no Meet). */
function DeviceToggle({
  label,
  open,
  onClick,
}: {
  label: string;
  open: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-haspopup="dialog"
      aria-expanded={open}
      data-tip={label}
      data-device-toggle=""
      onClick={onClick}
      className="ctl-button ctl-chevron"
      data-open={open || undefined}
    >
      {/* Uma seta só, que gira: para baixo fechado (como no Discord), para cima aberto. */}
      <span className="ctl-chevron-icon">
        <Icon name="keyboard_arrow_down" size="1.05rem" />
      </span>
    </button>
  );
}

/** "!" amarelo: o navegador bloqueou o acesso. */
function PermissionBadge() {
  return (
    <span aria-hidden="true" className="perm-badge" title="Permissão necessária">
      !
    </span>
  );
}
