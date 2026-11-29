import { Link } from 'react-router-dom';
import { formatDateTime } from '../../shared/lib/format';
import { roomPath } from '../../shared/lib/paths';
import type { CallInfo, Meeting } from '../../shared/lib/types';
import { AceleraMark } from '../../shared/ui/AceleraMark';
import { Icon } from '../../shared/ui/Icon';
import { Avatar } from '../../shared/ui/ui';
import { Wave } from '../../shared/ui/Wave';

/** Quantos avatares aparecem embaixo de cada call antes do "+N". */
const SHOWN = 5;

/** Uma call do servidor: o nome com a onda, e quem está nela embaixo (como no Discord). */
function Channel({ call }: { call: CallInfo }) {
  const people = call.members.length;
  const live = Boolean(call.roomId);
  const row = (
    <>
      <Wave active={people > 0} />
      <span className="ch-name">{call.name}</span>
      {live && <span className="ch-live">ao vivo</span>}
      {people > 0 && <span className="ch-count tabular">{people}</span>}
    </>
  );
  return (
    <li className="ch" data-people={people > 0 || undefined}>
      {live && call.roomId ? (
        <Link
          to={roomPath(call.roomId)}
          className="ch-row"
          aria-label={`${call.name}: ao vivo, ${people} ${people === 1 ? 'pessoa' : 'pessoas'}. Entrar`}
        >
          {row}
        </Link>
      ) : (
        <span
          className="ch-row"
          title={
            people > 0
              ? 'Gente na call do Discord'
              : 'Entre nesta call no Discord para abrir a sala'
          }
        >
          {row}
        </span>
      )}
      {people > 0 && (
        <ul className="ch-members" aria-label={`Na ${call.name}`}>
          {call.members.slice(0, SHOWN).map((m) => (
            <li key={m.userId}>
              <Avatar name={m.displayName ?? 'Alguém'} url={m.avatarUrl} size="sm" />
              <span className="truncate">{m.displayName ?? 'Alguém'}</span>
            </li>
          ))}
          {people > SHOWN && <li className="ch-more">+{people - SHOWN}</li>}
        </ul>
      )}
    </li>
  );
}

/**
 * A coluna do servidor (como a lista de canais do Discord), sempre ligada ao Acelera DEV: as
 * calls de voz com quem está em cada uma (a onda mexe quando tem gente) e as próximas reuniões.
 */
export function ServerColumn({
  calls,
  meetings,
}: {
  calls: CallInfo[] | null;
  meetings: Meeting[];
}) {
  const inCall = calls?.reduce((n, c) => n + c.members.length, 0) ?? 0;
  const sorted = calls ? [...calls].sort((a, b) => b.members.length - a.members.length) : null;
  return (
    <section className="srv" aria-label="Acelera DEV">
      <header className="srv-head">
        <AceleraMark className="srv-mark" />
        <p className="srv-status">
          <span className="srv-dot" data-on={inCall > 0 || undefined} aria-hidden="true" />
          {calls === null
            ? 'Carregando…'
            : inCall > 0
              ? `${inCall} ${inCall === 1 ? 'pessoa' : 'pessoas'} em call agora`
              : 'Ninguém em call agora'}
        </p>
      </header>

      {sorted && sorted.length > 0 && (
        <div className="srv-group">
          <p className="hub-group">Calls de voz</p>
          <ul className="srv-list">
            {sorted.map((c) => (
              <Channel key={c.id} call={c} />
            ))}
          </ul>
        </div>
      )}

      {meetings.length > 0 && (
        <div className="srv-group">
          <p className="hub-group">Próximas reuniões</p>
          <ul className="srv-list">
            {meetings.map((m) => (
              <li key={m.id}>
                <Link to="/reunioes" className="ch-row ch-meeting">
                  <Icon name="calendar_month" size="1rem" />
                  <span className="min-w-0 flex-1">
                    <span className="ch-name block">{m.title}</span>
                    <span className="ch-when block">{formatDateTime(m.startsAt)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
