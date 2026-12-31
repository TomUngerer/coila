/**
 * Theme preference, per device: "light" until another is chosen. "system" follows the phone or
 * computer, "light" and "dark" force one. Saved in localStorage and applied as <html data-theme>, which the
 * dark styles key on (see postcss.config.mjs). The page head applies it before the
 * first paint (src/layouts/AppPage.astro), so there's no flash of the other theme.
 */
export type Theme = "system" | "light" | "dark";

const KEY = "coila-theme";
const BAR = { light: "#ffffff", dark: "#1d1e21" }; // the browser / status bar colour

export function getTheme(): Theme {
  try {
    const v = localStorage.getItem(KEY);
    return v === "system" || v === "dark" ? v : "light";
  } catch {
    return "light";
  }
}

export function setTheme(theme: Theme) {
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // Private mode: it still applies for this visit.
  }
  applyTheme(theme);
}

export function applyTheme(theme: Theme) {
  const root = document.documentElement;
  if (theme === "system") delete root.dataset.theme;
  else root.dataset.theme = theme;
  // The two theme-color metas answer the system setting; a forced theme sets both.
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    const own = meta.media.includes("dark") ? BAR.dark : BAR.light;
    meta.content = theme === "system" ? own : BAR[theme];
  }
}
