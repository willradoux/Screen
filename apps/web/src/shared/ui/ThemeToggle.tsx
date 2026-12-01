import { useEffect, useRef, useState } from 'react';
import {
  MODES,
  THEMES,
  applyMode,
  applyTheme,
  readMode,
  readMotion,
  readTheme,
  saveMode,
  saveMotion,
  saveTheme,
  themeInfo,
  type Mode,
  type Motion,
  type Theme,
} from '../lib/theme';
import { Popover } from './Popover';

/**
 * Botão de tema: mostra a amostra do fundo atual e abre um mini painel (que sai do próprio botão) para escolher o fundo, o
 * modo (escuro/claro) e se as animações ficam ligadas. Vale na hora e fica salvo.
 */
export function ThemeToggle({
  withLabel = false,
  variant = 'icon',
}: {
  withLabel?: boolean;
  /** `ctl`: botão redondo dos controles da chamada. */
  variant?: 'icon' | 'ctl' | 'menu';
}) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const [theme, setTheme] = useState<Theme>(() => readTheme());
  const [mode, setMode] = useState<Mode>(() => readMode());
  const [motion, setMotion] = useState<Motion>(() => readMotion());
  useEffect(() => applyTheme(theme), [theme]);
  useEffect(() => applyMode(mode), [mode]);

  // Se tema, modo ou animações mudaram por outro caminho (outro botão de tema, Preferências), este
  // botão não pode mostrar nem reaplicar o valor velho: relê o que está salvo ao abrir.
  const toggle = () => {
    if (!open) {
      setTheme(readTheme());
      setMode(readMode());
      setMotion(readMotion());
    }
    setOpen(!open);
  };

  const info = themeInfo(theme);
  const swatch = (t: { swatch: [string, string]; photo?: string }) =>
    t.photo
      ? `url(${t.photo}) center / cover`
      : `linear-gradient(135deg, ${t.swatch[0]}, ${t.swatch[1]})`;

  return (
    <>
      {variant === 'menu' ? (
        <button
          type="button"
          ref={button}
          onClick={toggle}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={`Tema: ${info.label}. Trocar tema`}
          className="hub-link"
        >
          <span
            aria-hidden="true"
            className="h-[18px] w-[18px] flex-none rounded-full"
            style={{ background: swatch(info) }}
          />
          <span>Tema</span>
        </button>
      ) : variant === 'ctl' ? (
        <button
          type="button"
          ref={button}
          onClick={toggle}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={`Tema: ${info.label}. Trocar tema`}
          data-tip="Tema"
          className="ctl-button"
        >
          <span className="ctl">
            <span
              aria-hidden="true"
              className="h-5 w-5 rounded-full"
              style={{ background: swatch(info) }}
            />
          </span>
        </button>
      ) : (
        <button
          type="button"
          ref={button}
          onClick={toggle}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={`Tema: ${info.label}. Trocar tema`}
          className={withLabel ? 'btn btn-ghost btn-sm' : 'icon-button'}
        >
          <span
            aria-hidden="true"
            className="h-4 w-4 rounded-full"
            style={{ background: swatch(info) }}
          />
          {withLabel && <span aria-hidden="true">{info.label}</span>}
        </button>
      )}

      {open && (
        <Popover anchor={button} title="Tema" onClose={() => setOpen(false)}>
          <div className="theme-row">
            <p className="theme-row-label">Modo</p>
            <div role="radiogroup" aria-label="Modo" className="pref-segment">
              {MODES.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  role="radio"
                  aria-checked={m.value === mode}
                  onClick={() => {
                    saveMode(m.value);
                    setMode(m.value);
                  }}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="theme-row theme-row-stack">
            <p className="theme-row-label">Cor dos detalhes</p>
            <div role="radiogroup" aria-label="Cor dos detalhes" className="theme-dots">
              {THEMES.map((t) => {
                const on = t.value === theme;
                return (
                  <button
                    key={t.value}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => {
                      saveTheme(t.value);
                      setTheme(t.value);
                    }}
                    className="theme-dot"
                  >
                    <span aria-hidden="true" style={{ background: swatch(t) }} />
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={motion === 'on'}
            onClick={() => {
              const next: Motion = motion === 'on' ? 'off' : 'on';
              saveMotion(next);
              setMotion(next);
            }}
            className="flex w-full items-center justify-between gap-3 rounded-2xl px-1 text-left"
          >
            <span>
              <span className="block text-sm font-semibold text-zinc-50">Animações</span>
              <span className="block text-xs text-zinc-500">
                {motion === 'on' ? 'Ligadas' : 'Desligadas: tudo fica parado'}
              </span>
            </span>
            <span aria-hidden="true" className="switch" data-on={motion === 'on' || undefined}>
              <span className="switch-knob" />
            </span>
          </button>
        </Popover>
      )}
    </>
  );
}
