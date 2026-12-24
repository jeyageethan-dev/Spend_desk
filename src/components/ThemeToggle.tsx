import React, { useEffect, useState } from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { applyThemePreference, installSystemThemeListener, readThemePreference } from '../design-system/theme';
import type { ThemePreference } from '../design-system/tokens';

/** Shared, persisted appearance control for shell headers and workspace pages. */
export const ThemeToggle: React.FC<{ compact?: boolean }> = ({ compact = true }) => {
  const [theme, setTheme] = useState<ThemePreference>(readThemePreference);

  useEffect(() => {
    const sync = () => setTheme(readThemePreference());
    window.addEventListener('storage', sync);
    const removeSystemListener = installSystemThemeListener();
    return () => { window.removeEventListener('storage', sync); removeSystemListener(); };
  }, []);

  const nextTheme: ThemePreference = theme === 'light' ? 'dark' : theme === 'dark' ? 'system' : 'light';
  const label = theme === 'system' ? 'System' : theme === 'dark' ? 'Dark' : 'Light';
  return (
    <button
      type="button"
      onClick={() => {
        applyThemePreference(nextTheme);
        setTheme(nextTheme);
      }}
      className={`sd-icon-button ${compact ? '' : 'w-full justify-start gap-3 px-3'}`}
      aria-label={`Appearance: ${label}. Switch to ${nextTheme}.`}
      title={`Appearance: ${label}. Switch to ${nextTheme}.`}
    >
      {theme === 'system' ? <Monitor className="w-4 h-4" /> : theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
      {!compact && <span>Appearance: {label}</span>}
    </button>
  );
};
