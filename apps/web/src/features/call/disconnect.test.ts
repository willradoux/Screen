import { DisconnectReason } from 'livekit-client';
import { describe, expect, it } from 'vitest';
import { dropKind } from './disconnect';

describe('dropKind (por que caiu -> o que mostrar)', () => {
  it('identidade duplicada: entrou em outro aparelho', () => {
    expect(dropKind(DisconnectReason.DUPLICATE_IDENTITY)).toBe('replaced');
  });

  it('qualquer outro motivo (ou nenhum) é queda de conexão', () => {
    expect(dropKind(undefined)).toBe('lost');
    expect(dropKind(DisconnectReason.UNKNOWN_REASON)).toBe('lost');
    expect(dropKind(DisconnectReason.SERVER_SHUTDOWN)).toBe('lost');
    expect(dropKind(DisconnectReason.CLIENT_INITIATED)).toBe('lost');
  });
});
