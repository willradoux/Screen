import { DisconnectReason } from 'livekit-client';

/**
 * Por que a conexão de vídeo caiu, e o que a tela faz:
 * - `replaced`: a mesma conta entrou na call por outro aparelho (ou aba) e o servidor derrubou esta
 *   conexão (identidade duplicada). Não reconecta sozinho: senão os dois aparelhos ficariam se
 *   derrubando em loop. A pessoa escolhe "Trazer a call pra cá".
 * - `lost`: queda de verdade; a tela oferece "Reconectar".
 */
export type DropKind = 'replaced' | 'lost';

export function dropKind(reason: DisconnectReason | undefined): DropKind {
  return reason === DisconnectReason.DUPLICATE_IDENTITY ? 'replaced' : 'lost';
}
