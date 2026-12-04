/**
 * Traduz o erro do navegador ao ligar câmera, microfone ou tela em um texto útil.
 * Devolve `null` quando não vale mostrar nada (ex.: a pessoa só fechou a janela de
 * escolha da tela).
 */
export function mediaErrorMessage(
  err: unknown,
  kind: 'microphone' | 'camera' | 'screen',
): string | null {
  const name = err instanceof Error ? err.name : '';
  const label = { microphone: 'o microfone', camera: 'a câmera', screen: 'a tela' }[kind];

  if (kind === 'screen' && (name === 'NotAllowedError' || name === 'AbortError')) {
    // Fechar o seletor de tela não é erro.
    return null;
  }
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return `O navegador bloqueou ${label}. Libere a permissão no cadeado da barra de endereço e tente de novo.`;
    case 'NotFoundError':
    case 'OverconstrainedError':
      return `Não encontrei ${label} neste dispositivo.`;
    case 'NotReadableError':
      return `Não consegui usar ${label}: outro programa pode estar usando.`;
    default:
      return `Não foi possível ligar ${label}.`;
  }
}

/**
 * Celular ou tablet? Nesses aparelhos compartilhar tela quase nunca funciona: o Chrome para Android
 * não tem a função (do 72 ao 88 ela existia mas sempre recusava), e o Safari só passou a ter no
 * iOS 27. Por isso o celular tenta a tela quando o navegador oferece e, se ela não existir ou for
 * recusada na hora, oferece transmitir com a câmera.
 */
export function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & { userAgentData?: { mobile?: boolean } };
  if (nav.userAgentData?.mobile) return true;
  if (/Android|iPhone|iPad|iPod/i.test(nav.userAgent)) return true;
  // iPad que se apresenta como Mac.
  return /Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1;
}

const REFUSED_KEY = 'screen:refused';

/** Este navegador de celular já recusou a tela na hora (ex.: Chrome antigo do Android). */
export function screenRefusedHere(): boolean {
  try {
    return sessionStorage.getItem(REFUSED_KEY) === '1';
  } catch {
    return false;
  }
}

/** Lembra (até fechar a aba) que a tela não funciona aqui, para oferecer a câmera. */
export function markScreenRefused(): void {
  try {
    sessionStorage.setItem(REFUSED_KEY, '1');
  } catch {
    // Sem armazenamento (aba privada antiga): vale só até recarregar.
  }
}

/** Compartilhar tela: no computador sempre que existe; no celular, se não recusou antes. */
export function canShareScreen(): boolean {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getDisplayMedia) return false;
  return !(isMobileDevice() && screenRefusedHere());
}

/**
 * O que o botão de compartilhar faz neste navegador:
 * - `screen`: compartilha a tela (computador, ou celular cujo navegador tem a função);
 * - `camera`: celular sem tela, transmite com a câmera no lugar da tela;
 * - `none`: nada disso (o botão fica desligado, com o motivo).
 */
export type ShareMode = 'screen' | 'camera' | 'none';

export function shareMode(): ShareMode {
  if (canShareScreen()) return 'screen';
  if (isMobileDevice() && Boolean(navigator.mediaDevices?.getUserMedia)) return 'camera';
  return 'none';
}

/**
 * No celular, a tela recusada sem a pessoa ver janela nenhuma (ou função que não existe) quer
 * dizer que o navegador não compartilha tela: daí em diante o botão vira "Transmitir com a câmera".
 */
export function screenUnsupportedError(err: unknown, elapsedMs: number): boolean {
  const name = err instanceof Error ? err.name : '';
  if (name === 'NotSupportedError' || name === 'DeviceUnsupportedError' || name === 'TypeError')
    return true;
  return name === 'NotAllowedError' && elapsedMs < 500;
}

/** Aviso de quando o celular recusou a tela e o botão passou a transmitir com a câmera. */
export const SCREEN_FALLBACK_TO_CAMERA =
  'Este navegador do celular não compartilha a tela. Use "Transmitir com a câmera" no lugar.';

/** Texto para quando a recusa da tela é imediata (sem a pessoa ter visto a janela de escolha). */
export const SCREEN_REFUSED_AT_ONCE =
  'O navegador recusou o compartilhamento de tela na hora. Em celular e tablet isso não é possível; no computador, confira se a permissão de tela do site não está bloqueada no cadeado da barra de endereço.';
