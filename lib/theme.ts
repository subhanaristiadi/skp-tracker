export type Theme = "light" | "dark";

// Must match the key used by the inline script in app/layout.tsx.
export const THEME_STORAGE_KEY = "skp-theme";
export const THEME_CHANGE_EVENT = "skp-theme-change";

// A stored choice wins; a first-time visitor follows the operating system.
export function readStoredTheme(): Theme | null {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return stored === "light" || stored === "dark" ? stored : null;
  } catch {
    return null;
  }
}

export function systemTheme(): Theme {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

export function applyTheme(theme: Theme, persist: boolean) {
  document.documentElement.dataset.theme = theme;

  if (persist) {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Private mode can reject writes; the theme still changes for this visit.
    }
  }

  // Lets every mounted toggle keep its icon and label in sync.
  window.dispatchEvent(new CustomEvent(THEME_CHANGE_EVENT, { detail: theme }));
}
