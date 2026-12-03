import { Suspense, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthProvider';
import { ROLE_LABEL, isAdmin, isStaff } from '../shared/lib/moderation-rules';
import { Icon, type IconName } from '../shared/ui/Icon';
import { ImmersiveContext } from '../shared/lib/immersive';
import { LobbyContext, useLobby } from '../shared/lib/lobby';
import { Loader } from '../shared/ui/Loader';
import { SetupBanners } from './SetupBanners';
import { ThemeToggle } from '../shared/ui/ThemeToggle';
import { Avatar } from '../shared/ui/ui';
import { LogoMark } from '../shared/ui/Wordmark';
import { HOME } from '../shared/lib/paths';
import { ServerColumn } from './shell/ServerColumn';

interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  end?: boolean;
}

/** Evento do navegador que oferece instalar o app (Chrome e Android). */
interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
}

function useInstallPrompt() {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as InstallPrompt);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);
  return {
    available: prompt !== null,
    install: () => {
      void prompt?.prompt();
      setPrompt(null);
    },
  };
}

/** Mesma regra do NavLink: exato quando `end`, prefixo quando é uma seção. */
function isItemActive(item: NavItem, pathname: string) {
  if (item.end) return pathname === item.to;
  return pathname === item.to || pathname.startsWith(`${item.to}/`);
}

function HubLink({ item, pathname }: { item: NavItem; pathname: string }) {
  const active = isItemActive(item, pathname);
  return (
    <NavLink
      to={item.to}
      end={item.end}
      aria-current={active ? 'page' : undefined}
      data-active={active ? 'true' : 'false'}
      className="hub-link"
    >
      <Icon name={item.icon} size="1.15rem" />
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
      {active && <span aria-hidden="true" className="hub-dot" />}
    </NavLink>
  );
}

/** Ícone da barra da esquerda (como os servidores do Discord), com o nome no balão. */
function RailLink({ item, pathname }: { item: NavItem; pathname: string }) {
  const active = isItemActive(item, pathname);
  return (
    <NavLink
      to={item.to}
      end={item.end}
      aria-label={item.label}
      aria-current={active ? 'page' : undefined}
      data-active={active ? 'true' : 'false'}
      data-tip={item.label}
      className="rail-link"
    >
      <Icon name={item.icon} size="1.3rem" />
    </NavLink>
  );
}

/**
 * Estrutura das páginas antes da chamada, como o Discord e com a cara do Screen:
 * - barra de ícones na esquerda (o Screen e as seções);
 * - a coluna do servidor Acelera DEV: as calls de voz com quem está em cada uma (a onda mexe
 *   quando tem gente), as próximas reuniões, a Administração (para quem tem acesso) e, embaixo,
 *   o cartão da conta;
 * - o conteúdo ocupa o resto da tela.
 * No celular a barra de ícones some e tudo fica na gaveta, aberta pelo botão do topo. Dentro da
 * sala, a chamada assume a tela inteira e o menu some.
 */
export function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [immersive, setImmersive] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const footerRef = useRef<HTMLDivElement>(null);
  const accountButtonRef = useRef<HTMLButtonElement>(null);
  // Menu da conta: fecha com Esc (e o foco volta para o cartão) ou clicando fora.
  useEffect(() => {
    if (!accountOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setAccountOpen(false);
      accountButtonRef.current?.focus();
    };
    const onDown = (e: PointerEvent) => {
      // Um mini painel aberto a partir do menu (o de Tema) conta como dentro.
      if ((e.target as Element).closest?.('[data-popover]')) return;
      if (!footerRef.current?.contains(e.target as Node)) setAccountOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [accountOpen]);
  const { available: canInstall, install } = useInstallPrompt();
  // Uma busca só das calls para a coluna e para as telas (o início usa a mesma, pelo contexto).
  // Nos testes não roda sozinho (sem servidor nem relógio de verdade).
  const lobby = useLobby(!immersive && import.meta.env.MODE !== 'test');
  const location = useLocation();
  useEffect(() => {
    setDrawer(false);
    setAccountOpen(false);
  }, [location.pathname]);
  // Na chamada o fundo do tema volta a aparecer; fora dela o fundo é liso.
  useEffect(() => {
    document.documentElement.toggleAttribute('data-call', immersive);
    return () => document.documentElement.removeAttribute('data-call');
  }, [immersive]);

  const items: NavItem[] = [
    { to: HOME, label: 'Salas', icon: 'smart_display', end: true },
    { to: '/reunioes', label: 'Reuniões', icon: 'calendar_month' },
    { to: '/guia', label: 'Guia', icon: 'help' },
  ];

  const admin: NavItem[] = [];
  if (user && isStaff(user.role)) {
    admin.push({ to: '/admin', label: 'Painel', icon: 'dashboard', end: true });
  }
  if (user && isAdmin(user.role)) {
    admin.push(
      { to: '/admin/reunioes', label: 'Gerenciar reuniões', icon: 'edit_calendar' },
      { to: '/admin/pessoas', label: 'Pessoas com acesso', icon: 'group' },
      { to: '/admin/estatisticas', label: 'Estatísticas', icon: 'bar_chart' },
      { to: '/admin/config', label: 'Configurações', icon: 'settings' },
      { to: '/admin/auditoria', label: 'Auditoria', icon: 'history' },
    );
  }

  return (
    <ImmersiveContext.Provider value={setImmersive}>
      <LobbyContext.Provider value={lobby}>
        <div className={immersive ? '' : 'hub'}>
          {!immersive && (
            <>
              <a href="#conteudo" className="skip-link">
                Pular para o conteúdo
              </a>

              {/* Celular: topo enxuto com o botão que abre o menu. */}
              <header className="hub-mobilebar surface">
                <NavLink to={HOME} aria-label="Screen — início" className="hub-brand">
                  <LogoMark className="h-7" />
                  <span>screen</span>
                </NavLink>
                {/* Com a gaveta aberta a barra também escurece (como o resto da página); só o X fica
                  por cima, visível e no toque. Tocar no escuro fecha, como no fundo da página. */}
                {drawer && (
                  <div
                    aria-hidden="true"
                    className="hub-mobilebar-scrim"
                    onClick={() => setDrawer(false)}
                  />
                )}
                <button
                  type="button"
                  aria-label={drawer ? 'Fechar menu' : 'Abrir menu'}
                  aria-expanded={drawer}
                  aria-controls="hub-menu"
                  onClick={() => setDrawer((v) => !v)}
                  className="icon-button hub-mobilebar-toggle"
                >
                  <Icon name={drawer ? 'close' : 'menu_open'} size="1.3rem" />
                </button>
              </header>
              {drawer && (
                <div aria-hidden="true" className="hub-scrim" onClick={() => setDrawer(false)} />
              )}

              {/* Computador: barra de ícones (o Screen, o servidor e as seções). */}
              <nav aria-label="Seções" className="hub-rail">
                <NavLink
                  to={HOME}
                  aria-label="Screen — início"
                  data-tip="Screen"
                  className="rail-home"
                >
                  <LogoMark className="h-8" />
                </NavLink>
                <span className="rail-sep" aria-hidden="true" />
                {items.map((item) => (
                  <RailLink key={item.to} item={item} pathname={location.pathname} />
                ))}
                {admin[0] && (
                  <>
                    <span className="rail-sep" aria-hidden="true" />
                    <RailLink item={admin[0]} pathname={location.pathname} />
                  </>
                )}
              </nav>

              <aside id="hub-menu" className="hub-sidebar surface" data-open={drawer || undefined}>
                <NavLink to={HOME} aria-label="Screen — início" className="hub-brand hub-brand-top">
                  <LogoMark className="h-8" />
                  <span>screen</span>
                </NavLink>

                <nav aria-label="Navegação principal" className="hub-nav">
                  {/* No celular (sem a barra de ícones) as seções ficam aqui em cima. */}
                  <div className="hub-nav-mobile">
                    <p className="hub-group hub-group-first">Navegar</p>
                    {items.map((item) => (
                      <HubLink key={item.to} item={item} pathname={location.pathname} />
                    ))}
                  </div>

                  <ServerColumn
                    calls={lobby.calls}
                    meetings={lobby.meetings}
                    failed={lobby.failed}
                  />

                  {admin.length > 0 && (
                    <>
                      <p className="hub-group">Administração</p>
                      {admin.map((item) => (
                        <HubLink key={item.to} item={item} pathname={location.pathname} />
                      ))}
                    </>
                  )}
                </nav>

                <div className="hub-footer" ref={footerRef}>
                  {/* Cartão da conta (como a navbar do portfólio): o próprio cartão cresce para cima
                    com mola e o menu sai de dentro dele, os itens subindo um a um. Quem abre é o
                    "..."; fechado, o menu fica fora do teclado e do leitor de tela. */}
                  <div className="hub-account-card" data-open={accountOpen || undefined}>
                    <div
                      id="hub-account-menu"
                      className="unfold"
                      data-open={accountOpen || undefined}
                      inert={!accountOpen}
                      aria-hidden={!accountOpen || undefined}
                    >
                      <div className="unfold-inner">
                        <div className="hub-account-menu" role="group" aria-label="Sua conta">
                          <NavLink to="/preferencias" className="hub-link">
                            <Icon name="tune" size="1.15rem" />
                            <span>Preferências</span>
                          </NavLink>
                          {canInstall && (
                            <button type="button" onClick={install} className="hub-link">
                              <Icon name="download" size="1.15rem" />
                              <span>Instalar app</span>
                            </button>
                          )}
                          <ThemeToggle variant="menu" />
                          <button
                            type="button"
                            onClick={() => {
                              // Quem sai vai para o login (não para a apresentação do endereço principal).
                              navigate(location.pathname, {
                                replace: true,
                                state: { loggedOut: true },
                              });
                              void logout();
                            }}
                            className="hub-link hub-logout"
                          >
                            <Icon name="logout" size="1.15rem" />
                            <span>Sair</span>
                          </button>
                        </div>
                      </div>
                    </div>
                    <div className="hub-account-row">
                      <span className="hub-account">
                        {user ? (
                          <Avatar name={user.displayName} url={user.avatarUrl} size="sm" />
                        ) : (
                          <Icon name="person" size="1.2rem" />
                        )}
                        {user && (
                          <span className="min-w-0 text-left leading-tight">
                            <span className="block truncate text-[13px] font-medium text-white">
                              {user.displayName}
                            </span>
                            <span className="hub-account-role block text-[11px]">
                              {user.owner ? 'Admin geral' : ROLE_LABEL[user.role]}
                            </span>
                          </span>
                        )}
                      </span>
                      <button
                        type="button"
                        aria-label="Sua conta"
                        ref={accountButtonRef}
                        aria-expanded={accountOpen}
                        aria-controls="hub-account-menu"
                        onClick={() => setAccountOpen((v) => !v)}
                        className="hub-account-more"
                      >
                        <Icon name="more_horiz" size="1.25rem" />
                      </button>
                    </div>
                  </div>
                </div>
              </aside>
            </>
          )}

          <main id="conteudo" tabIndex={-1} className={immersive ? '' : 'hub-main surface'}>
            {!immersive && <SetupBanners />}
            <Suspense fallback={<Loader />}>
              {/* Cada tela entra com movimento (a chave troca a cada rota). */}
              <div key={location.pathname} className={immersive ? '' : 'page-enter'}>
                <Outlet />
              </div>
            </Suspense>
          </main>
        </div>
      </LobbyContext.Provider>
    </ImmersiveContext.Provider>
  );
}
