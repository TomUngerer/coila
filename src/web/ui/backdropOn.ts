/** The coffee behind Today, only on phones: it's made to be tilted. On from the start, in the installed app
 * and in a browser. A switch in Preferences turns it on or off, on this phone, and so do seven quick taps on the cup. */
const KEY = "coila-backdrop-on";
const TAPS = 7;
/** Longer than this between two taps and the count starts again. */
const GAP = 700;
let taps = 0, last = 0;

export const isPhone = () => typeof matchMedia !== "undefined" && matchMedia("(hover: none) and (pointer: coarse) and (max-width: 699px)").matches;

export const backdropOn = () => { try { return isPhone() && (localStorage.getItem(KEY) ?? "1") === "1"; } catch { return false; } };

/** One tap on the cup. On the seventh, whether the coffee is now on; before that, null. */
export function tapGlass(): boolean | null {
  if (!isPhone()) return null;
  const now = Date.now();
  taps = now - last < GAP ? taps + 1 : 1;
  last = now;
  if (taps < TAPS) return null;
  taps = 0;
  const on = !backdropOn();
  saveBackdrop(on);
  return on;
}

/** From Settings, under Preferences. */
export function saveBackdrop(on: boolean) { try { localStorage.setItem(KEY, on ? "1" : "0"); } catch { /* blocked storage: it can't stay */ } }
