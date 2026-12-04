import { useSyncExternalStore } from 'react';

export type Theme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'infra-builder-theme';

const listeners = new Set<() => void>();
let current: Theme = 'dark';
let initialized = false;

function systemTheme(): Theme {
  // Keep the product's dark identity as the default. The explicit toggle
  // (and persisted preference) is the way to opt into light mode.
  return 'dark';
}

function apply(theme: Theme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.toggle('dark', theme === 'dark');
  root.classList.toggle('light', theme === 'light');
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
}

export function initTheme(): Theme {
  if (typeof window === 'undefined') return current;
  if (initialized) return current;

  const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
  current = stored === 'light' || stored === 'dark' ? stored : systemTheme();
  apply(current);
  initialized = true;

  // Keep tabs and windows in sync without a full reload.
  window.addEventListener('storage', (event) => {
    if (event.key !== THEME_STORAGE_KEY || !event.newValue) return;
    if (event.newValue !== 'light' && event.newValue !== 'dark') return;
    current = event.newValue;
    apply(current);
    listeners.forEach((listener) => listener());
  });

  return current;
}

export function setTheme(theme: Theme): void {
  current = theme;
  initialized = true;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Storage can be unavailable in private contexts; the class still applies.
    }
  }
  apply(theme);
  listeners.forEach((listener) => listener());
}

export function getTheme(): Theme {
  return initialized ? current : initTheme();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useTheme(): {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggle: () => void;
} {
  const theme = useSyncExternalStore(subscribe, getTheme, (): Theme => 'dark');
  return {
    theme,
    setTheme,
    toggle: () => setTheme(theme === 'dark' ? 'light' : 'dark'),
  };
}
