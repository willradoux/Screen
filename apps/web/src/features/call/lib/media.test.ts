import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  canShareScreen,
  isMobileDevice,
  markScreenRefused,
  screenUnsupportedError,
  shareMode,
} from './media';

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const PIXEL =
  'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const DESKTOP =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const IPAD_AS_MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';

/** Navegador de mentira: o aparelho (pelo user agent) e o que ele sabe fazer. */
function browser(
  userAgent: string,
  {
    display = false,
    camera = true,
    touch = 0,
  }: { display?: boolean; camera?: boolean; touch?: number } = {},
) {
  vi.stubGlobal('navigator', {
    userAgent,
    maxTouchPoints: touch,
    mediaDevices: {
      ...(display && { getDisplayMedia: vi.fn() }),
      ...(camera && { getUserMedia: vi.fn() }),
    },
  });
}

const named = (name: string) => Object.assign(new Error(name), { name });

describe('o que o botão de compartilhar faz em cada navegador', () => {
  beforeEach(() => sessionStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('computador com getDisplayMedia: compartilha a tela', () => {
    browser(DESKTOP, { display: true });
    expect(isMobileDevice()).toBe(false);
    expect(canShareScreen()).toBe(true);
    expect(shareMode()).toBe('screen');
  });

  it('computador sem getDisplayMedia: nada (não vira câmera no computador)', () => {
    browser(DESKTOP);
    expect(shareMode()).toBe('none');
  });

  it('iPhone sem getDisplayMedia (Safari até o 26): transmite com a câmera', () => {
    browser(IPHONE);
    expect(isMobileDevice()).toBe(true);
    expect(canShareScreen()).toBe(false);
    expect(shareMode()).toBe('camera');
  });

  it('Android com getDisplayMedia: tenta a tela de verdade', () => {
    browser(PIXEL, { display: true });
    expect(shareMode()).toBe('screen');
  });

  it('Android que já recusou a tela nesta aba: passa para a câmera', () => {
    browser(PIXEL, { display: true });
    markScreenRefused();
    expect(canShareScreen()).toBe(false);
    expect(shareMode()).toBe('camera');
  });

  it('a recusa só vale no celular: o computador continua com a tela', () => {
    browser(DESKTOP, { display: true });
    markScreenRefused();
    expect(shareMode()).toBe('screen');
  });

  it('iPad que se diz Mac conta como celular/tablet', () => {
    browser(IPAD_AS_MAC, { touch: 5 });
    expect(shareMode()).toBe('camera');
  });

  it('celular sem câmera nenhuma (sem getUserMedia): nada', () => {
    browser(PIXEL, { camera: false });
    expect(shareMode()).toBe('none');
  });
});

describe('quando a recusa da tela quer dizer "este navegador não compartilha"', () => {
  it('recusa na hora, sem janela de escolha', () => {
    expect(screenUnsupportedError(named('NotAllowedError'), 80)).toBe(true);
  });

  it('a pessoa fechou a janela de escolha depois de ver: não é falta de suporte', () => {
    expect(screenUnsupportedError(named('NotAllowedError'), 3000)).toBe(false);
  });

  it('função ausente ou não suportada', () => {
    expect(screenUnsupportedError(named('NotSupportedError'), 3000)).toBe(true);
    expect(screenUnsupportedError(named('DeviceUnsupportedError'), 3000)).toBe(true);
    expect(screenUnsupportedError(new TypeError('x'), 3000)).toBe(true);
  });

  it('outros erros não mudam o botão', () => {
    expect(screenUnsupportedError(named('NotReadableError'), 10)).toBe(false);
  });
});
