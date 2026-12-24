import type { ThemePreference } from './tokens';

export const THEME_STORAGE_KEY = 'spenddesk_theme';

export const readThemePreference = (): ThemePreference => {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    return stored === 'dark' || stored === 'system' ? stored : 'light';
  } catch {
    return 'light';
  }
};

export const resolveTheme = (preference: ThemePreference): 'light' | 'dark' => {
  if (preference === 'system') {
    return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  }
  return preference;
};

/** Applies the persisted appearance before React's first paint. */
export const applyThemePreference = (preference: ThemePreference, persist = true) => {
  const resolved = resolveTheme(preference);
  const root = document.documentElement;
  root.classList.toggle('dark', resolved === 'dark');
  // This marker is also read by the tiny inline MPA pre-paint bootstrap. It
  // prevents an immutable source page from flashing its built-in light fixture
  // before its native runtime has restored the persisted appearance.
  root.classList.toggle('sd-theme-prepaint-dark', resolved === 'dark');
  root.style.colorScheme = resolved;
  root.dataset.themePreference = preference;
  if (persist) {
    try { localStorage.setItem(THEME_STORAGE_KEY, preference); } catch {}
  }
  return resolved;
};

export const installSystemThemeListener = (onChange?: (resolved: 'light' | 'dark') => void) => {
  const media = window.matchMedia?.('(prefers-color-scheme: dark)');
  if (!media) return () => {};
  const sync = () => {
    if (readThemePreference() === 'system') {
      const resolved = applyThemePreference('system', false);
      onChange?.(resolved);
    }
  };
  media.addEventListener?.('change', sync);
  return () => media.removeEventListener?.('change', sync);
};
