import { useEffect, useRef, useState } from 'react';
import { THEMES, type Theme } from '../../shared/lib/theme';

const scenes: Record<Theme, string[]> = {
  screem: ['01-approved-v3', '02-greenhouse', '03-train', '04-rooftop'],
  synthwave: ['01-approved-v3', '02-arcade', '03-coast-road', '04-studio'],
  sunset: ['01-approved-v3', '02-harbor', '03-fields', '04-library'],
  acelera: ['01-approved-v3', '02-launch', '03-hackathon', '04-undersea'],
  gelo: ['01-approved-v3', '02-cabin', '03-bridge', '04-night-lake'],
  classico: ['01-approved-v3', '02-lan-cafe', '03-backpack', '04-bedroom'],
};

function currentTheme(): Theme {
  const value = document.documentElement.dataset.theme;
  return THEMES.find((theme) => theme.value === value)?.value ?? 'screem';
}

export function HeroArtwork() {
  const [theme, setTheme] = useState(currentTheme);
  const [motion, setMotion] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const update = () => {
      setTheme(currentTheme());
      setMotion(root.dataset.motion !== 'off' && !media?.matches);
    };
    update();
    const observer = new MutationObserver(update);
    observer.observe(root, { attributes: true, attributeFilter: ['data-theme', 'data-motion'] });
    media?.addEventListener('change', update);
    return () => {
      observer.disconnect();
      media?.removeEventListener('change', update);
    };
  }, []);

  return <ThemeArtwork key={theme} theme={theme} motion={motion} />;
}

function ThemeArtwork({ theme, motion }: { theme: Theme; motion: boolean }) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  // Uma imagem baixa por vez, na ordem: a cena 0 primeiro e sozinha, e cada próxima só começa
  // quando a anterior termina (ou falha). A VPS é pequena e muita gente está no celular.
  // `settled` = quantas cenas, a partir da 0, já terminaram. Sem movimento (pausa do sistema ou
  // das preferências) não há rotação, então nenhuma cena nova começa a baixar.
  const [settled, setSettled] = useState(0);
  const loaded = useRef(new Set<number>());
  const images = scenes[theme];
  const shown = Math.min(images.length, motion ? settled + 1 : Math.max(1, settled));
  const settle = (index: number) => setSettled((current) => Math.max(current, index + 1));

  useEffect(() => {
    if (!motion || paused) return;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      setActive((current) => {
        // Never fade to a missing or unfinished download.
        for (let step = 1; step < images.length; step++) {
          const next = (current + step) % images.length;
          if (loaded.current.has(next)) return next;
        }
        return current;
      });
    }, 12_000);
    return () => window.clearInterval(timer);
  }, [images, motion, paused]);

  return (
    <>
      <div className="hero-artwork" aria-hidden="true" data-art-theme={theme}>
        {images.map((scene, index) => {
          if (index >= shown) return null;
          const path = `${import.meta.env.BASE_URL}images/home-hero/${theme}/${scene}`;
          return (
            <img
              key={scene}
              className="hero-artwork-image"
              data-active={active === index}
              src={`${path}.jpg`}
              srcSet={`${path}-small.jpg 800w, ${path}.jpg 1600w`}
              sizes="(max-width: 600px) 100vw, (max-width: 1200px) 80vw, 1200px"
              width="1600"
              height="533"
              alt=""
              decoding="async"
              fetchPriority={index === 0 ? 'high' : 'low'}
              onLoad={() => {
                loaded.current.add(index);
                settle(index);
                if (!loaded.current.has(active)) setActive(index);
              }}
              onError={() => settle(index)}
            />
          );
        })}
      </div>
      {motion && (
        <button
          type="button"
          className="hero-artwork-toggle"
          aria-label={paused ? 'Retomar imagens do banner' : 'Pausar imagens do banner'}
          aria-pressed={paused}
          onClick={() => setPaused((value) => !value)}
        >
          <span aria-hidden="true">{paused ? '▶' : 'Ⅱ'}</span>
        </button>
      )}
    </>
  );
}
