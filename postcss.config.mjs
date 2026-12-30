/**
 * Theme preference (Settings → Theme: System / Light / Dark, saved per device as
 * <html data-theme="light|dark">, absent for System).
 *
 * app.css writes its dark styles as plain `@media (prefers-color-scheme: dark)` blocks.
 * At build time each block becomes two:
 *   - forced:  the same rules under :root[data-theme="dark"], outside the media query
 *              (any other condition, like a max-width, is kept);
 *   - system:  the original block, its rules under :root:not([data-theme="light"]),
 *              so choosing Light switches the system's dark mode off.
 */
const DARK = /\(\s*prefers-color-scheme\s*:\s*dark\s*\)/i;
const FORCED = ':root[data-theme="dark"]';
const SYSTEM = ':root:not([data-theme="light"])';

/** ".a, :root" → ".x .a, .x" (a :root or html selector takes the condition itself). */
function scope(selector, root) {
  return selector
    .split(",")
    .map((s) => s.trim())
    .map((s) => {
      if (s.startsWith(":root")) return root + s.slice(":root".length);
      if (/^html\b/.test(s)) return root + s.slice("html".length);
      return `${root} ${s}`;
    })
    .join(", ");
}

function scopeRules(container, root) {
  container.walkRules((rule) => {
    if (rule.parent?.type === "atrule" && /keyframes$/i.test(rule.parent.name)) return;
    rule.selector = scope(rule.selector, root);
  });
}

const themePreference = () => ({
  postcssPlugin: "coila-theme-preference",
  Once(root) {
    root.walkAtRules("media", (media) => {
      if (!DARK.test(media.params) || media.raws.coilaTheme) return;
      const rest = media.params.replace(DARK, "").replace(/^\s*and\s+|\s+and\s*$/gi, "").replace(/\s+and\s+and\s+/gi, " and ").trim();
      const forced = media.clone();
      forced.raws.coilaTheme = true;
      scopeRules(forced, FORCED);
      if (rest) {
        forced.params = rest;
        media.after(forced);
      } else {
        media.after(forced.nodes);
      }
      scopeRules(media, SYSTEM);
      media.raws.coilaTheme = true;
    });
  },
});
themePreference.postcss = true;

export default { plugins: [themePreference()] };
