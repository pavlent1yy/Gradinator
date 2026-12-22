export const THEMES = [
  { id: 'light', label: 'Светлая' },
  { id: 'dark', label: 'Тёмная' },
  { id: 'classic', label: 'Classic' },
  { id: 'system', label: 'Как в системе' },
] as const;

export type Theme = (typeof THEMES)[number]['id'];

export const THEME_STORAGE_KEY = 'gradinator-theme';
export const DEFAULT_THEME: Theme = 'classic';

export const themeInitScript = `(function(){try{var t=localStorage.getItem('${THEME_STORAGE_KEY}');if(t==='light'||t==='dark'||t==='classic'||t==='system'){document.documentElement.setAttribute('data-theme-mode',t);document.documentElement.setAttribute('data-theme',t==='system'?(window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):t);}}catch(e){}})();`;

export function readTheme(): Theme {
  const attr = document.documentElement.getAttribute('data-theme-mode')
    ?? document.documentElement.getAttribute('data-theme');
  return THEMES.some((t) => t.id === attr) ? (attr as Theme) : DEFAULT_THEME;
}

export function restoreTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    const stored = THEMES.find(({ id }) => id === saved);
    if (stored) setTheme(stored.id);
  } catch {}
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const update = () => {
    if (readTheme() === 'system') setTheme('system');
  };
  media.addEventListener('change', update);
  return () => media.removeEventListener('change', update);
}

function setTheme(theme: Theme) {
  const resolved = theme === 'system'
    ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
    : theme;
  document.documentElement.setAttribute('data-theme-mode', theme);
  document.documentElement.setAttribute('data-theme', resolved);
}

export function applyTheme(theme: Theme) {
  setTheme(theme);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {}
}
