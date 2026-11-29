import { Link } from 'react-router-dom';
import { useOptionalAuth } from '../auth/AuthProvider';
import { timeUntil } from '../../shared/lib/format';
import { roomPath } from '../../shared/lib/paths';
import type { CallInfo, Room } from '../../shared/lib/types';
import { Icon, type IconName } from '../../shared/ui/Icon';
import { Wave } from '../../shared/ui/Wave';

/** "Bom dia", "Boa tarde" ou "Boa noite", pela hora de quem abre. */
function greeting(now = new Date()) {
  const h = now.getHours();
  if (h >= 5 && h < 12) return 'Bom dia';
  if (h >= 12 && h < 18) return 'Boa tarde';
  return 'Boa noite';
}

/** "em 3 h", "em 25 min", "em 2 dias". */
function inTime(ms: number) {
  const min = Math.max(1, Math.round(ms / 60_000));
  if (min < 60) return `em ${min} min`;
  const h = Math.round(min / 60);
  if (h < 48) return `em ${h} h`;
  return `em ${Math.round(h / 24)} dias`;
}

function Stat({ icon, value, label }: { icon: IconName; value: string; label: string }) {
  return (
    <li className="hero-stat">
      <Icon name={icon} size="1.05rem" />
      <span>
        <strong className="tabular">{value}</strong> {label}
      </span>
    </li>
  );
}

/** Ondas do fundo do cabeçalho (o desenho do Screen), em movimento lento. */
function HeroWaves() {
  const wave = (y: number, amp: number) => {
    let d = `M0 ${y}`;
    for (let x = 0; x <= 1600; x += 200)
      d += ` Q${x + 50} ${y - amp} ${x + 100} ${y} T${x + 200} ${y}`;
    return `${d} V200 H0 Z`;
  };
  return (
    <svg className="hero-waves" viewBox="0 0 800 200" preserveAspectRatio="none" aria-hidden="true">
      <path className="hero-wave hero-wave-1" d={wave(120, 26)} />
      <path className="hero-wave hero-wave-2" d={wave(140, 18)} />
      <path className="hero-wave hero-wave-3" d={wave(160, 12)} />
    </svg>
  );
}

/**
 * Cabeçalho do início: a saudação, o que está acontecendo no Acelera agora (gente em call,
 * salas ao vivo, a próxima reunião) e atalhos, sobre as ondas do Screen.
 */
export function HomeHero({ rooms, calls }: { rooms: Room[]; calls: CallInfo[] | null }) {
  const user = useOptionalAuth()?.user;
  const first = user?.displayName.split(/\s+/)[0];
  const inCall = calls?.reduce((n, c) => n + c.members.length, 0) ?? 0;
  const live = rooms.filter((r) => r.status === 'OPEN');
  const next = rooms
    .filter((r) => r.status === 'SCHEDULED' && r.startsAt)
    .sort((a, b) => (a.startsAt! < b.startsAt! ? -1 : 1))[0];
  const nextIn = next ? timeUntil(next.startsAt) : null;
  const liveFirst = live[0];

  return (
    <section className="home-hero" aria-label="Agora no Acelera">
      <HeroWaves />
      <div className="hero-body">
        <p className="hero-kicker">
          <Wave active={inCall > 0} /> Acelera DEV agora
        </p>
        <h2 className="hero-title">
          {greeting()}
          {first ? `, ${first}` : ''}.
        </h2>
        <ul className="hero-stats">
          <Stat
            icon="group"
            value={String(inCall)}
            label={inCall === 1 ? 'pessoa em call' : 'pessoas em call'}
          />
          <Stat
            icon="smart_display"
            value={String(live.length)}
            label={live.length === 1 ? 'sala ao vivo' : 'salas ao vivo'}
          />
          {next && nextIn !== null && nextIn > 0 && (
            <Stat icon="calendar_month" value={inTime(nextIn)} label={`· ${next.title}`} />
          )}
        </ul>
        <div className="hero-actions">
          {liveFirst ? (
            <Link to={roomPath(liveFirst.id)} className="btn btn-primary">
              Entrar em {liveFirst.title.replace(/^Live - /, '')}
              <Icon name="arrow_forward" size="1rem" />
            </Link>
          ) : (
            <Link to="/reunioes" className="btn btn-primary">
              Ver reuniões
              <Icon name="arrow_forward" size="1rem" />
            </Link>
          )}
          <Link to="/guia" className="btn btn-ghost">
            Como usar
          </Link>
        </div>
      </div>
    </section>
  );
}

const TIPS: { icon: IconName; title: string; text: string }[] = [
  {
    icon: 'keep',
    title: 'Fixe quem importa',
    text: 'Clique na pessoa no palco: volume só pra você, fixar em destaque, maximizar.',
  },
  {
    icon: 'screen_share',
    title: 'Tela com som',
    text: 'Ao compartilhar, a janela já abre em "Tela inteira", com o som do computador.',
  },
  {
    icon: 'wand_stars',
    title: 'Efeitos',
    text: 'Desfoque o fundo, troque a imagem atrás de você ou mude a voz, na varinha.',
  },
];

/** Dicas rápidas do que dá para fazer na chamada (com link para o Guia). */
export function HomeTips() {
  return (
    <section className="home-tips" aria-label="Dicas rápidas">
      {TIPS.map((t, i) => (
        <Link
          key={t.title}
          to="/guia"
          className="tip-card"
          style={{ animationDelay: `${i * 70}ms` }}
        >
          <span className="tip-icon">
            <Icon name={t.icon} size="1.15rem" />
          </span>
          <span className="tip-title">{t.title}</span>
          <span className="tip-text">{t.text}</span>
        </Link>
      ))}
    </section>
  );
}
