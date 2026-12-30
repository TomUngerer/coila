/** Icons: Font Awesome 6 (its CSS is on the page), the app's own IcoMoon glyphs, and a few drawings. */
import type { CSSProperties } from "react";
import { CUP, TAKEAWAY } from "./drink/glasses";

const ICOMOON: Record<string, number> = {
  "person-crawling": 59648, "person-dancing": 59649, "person-dead": 59650, "person-walking": 59651,
  tombstone: 59652, "beer-glass-full": 59653, "beer-glass": 59654, "bottle-full": 59655, bottle: 59656,
  "glass-full": 59658, glass: 59659, keg: 59660, "wine-glass-full": 59661, "wine-glass": 59662,
};

/** The app's own drawings that aren't in the font: width, height, shape, and any room above it (a wide one, to sit level with the others). */
const DRAWN: Record<string, [number, number, string, number?]> = {
  // The last part is the liquid, drawn the same way round as the glass so they add up.
  cocktail: [73.16, 86.49, "M43.77,40.23L72.69,4.19c1.22-1.77-.05-4.19-2.21-4.19H2.69C.53,0-.74,2.42.48,4.19l28.92,36.04c1.55,1.94,2.47,4.3,2.65,6.77.57,7.85.27,20.75-2.23,25.41-4.51,8.39-14.46,4.72-16.65,8.18-.9,1.43-.76,2.99.06,4.13.44.6,1.07,1.09,1.84,1.38h.02c.11.05.32.12.55.18.47.14.96.21,1.45.21h38.99c.49,0,.98-.07,1.45-.21.23-.06.44-.13.55-.18h.02c.77-.28,1.4-.78,1.84-1.38.82-1.14.96-2.7.06-4.13-2.18-3.46-12.13.21-16.65-8.18-2.5-4.66-2.8-17.56-2.23-25.41C41.3,44.53,42.22,42.17,43.77,40.23ZM31.79,33.12L11.03,7.54c-.49-.6-.07-1.52.7-1.52h49.71c.77,0,1.19.92.7,1.52l-20.76,25.58C38.91,36.16,34.26,36.16,31.79,33.12ZM58 15H15L36.6 42Z"],
  ninja: [115.86, 87.2, "M84.9,27.67c-2.22-.08-3.58,3.11-3.73,6.88s1.51,7.09,3.73,7.09,4.65-3.66,4.54-6.98S87.78,27.79,84.9,27.67ZM59.82,27.23c2.22-.08,3.58,3.1,3.73,6.87.15,3.77-1.51,7.1-3.73,7.1s-4.65-3.66-4.54-6.99S56.94,27.34,59.82,27.23ZM115.8,40.94C114.69,19,96.86,1.17,74.93.06c-17.76-.89-33.32,8.94-40.76,23.59-1.21,2.36-2.2,4.85-2.95,7.44-.31,1.04-.57,2.1-.79,3.17-.33,1.55-.57,3.12-.73,4.73-.2,2.1-.25,4.26-.14,6.44,1.12,21.93,18.94,39.75,40.87,40.87C96.05,87.6,117.09,66.56,115.8,40.94ZM111.61,39.15c-5.24,5.02-17.81,7.99-38.76,7.99-19.2,0-32.79-4.96-37.7-7.07-.78-.33-1.25-1.15-1.12-1.98.05-.3.1-.6.16-.9.16-.79.34-1.58.56-2.36.01-.05.02-.09.04-.14h0c.31-1.13.68-2.23,1.1-3.31.2-.51.48-.98.83-1.38.41-.47.91-.86,1.48-1.13,5.02-2.4,17.75-7.57,34.17-7.57,20.28,0,33.45,6.97,36.08,8.49.32.18.6.42.83.7.28.33.5.7.65,1.1C110.77,33.84,112.07,38.7,111.61,39.15Z|M36.72,30c-.35.4-.63.87-.83,1.38-.42,1.08-.79,2.18-1.1,3.3h0c-.02.06-.03.1-.04.15-1.54-.09-2.97-.29-4.32-.57-8.44-1.78-13.4-7.08-16.3-12.38-2.43-4.41-3.42-8.83-3.8-11.21-.17-1.01.53-1.96,1.54-2.08,11.67-1.44,18.54,7.28,22.3,15.06C35.28,25.94,36.12,28.16,36.72,30Z|M34.79,34.68H34.79c-.02.06-.03.1-.04.15-.22.78-.4,1.57-.56,2.36-.07.05-.14.08-.21.12-1.46.7-2.89,1.26-4.28,1.68C14.13,43.74,3.57,31.84.36,27.53c-.61-.81-.43-1.97.41-2.55,4.48-3.08,9.05-3.76,13.36-3.1,6.86,1.06,13.04,5.54,17.09,9.21,1.38,1.25,2.51,2.4,3.34,3.29C34.65,34.48,34.72,34.58,34.79,34.68Z"],
  // The logo's cup, with room above and below. The full one's second part is the coffee, its edges hidden behind the cup's.
  "coffee-cup": [69.4, 68, CUP.shape[0] + "|M15,32H65L63.5,43L54.5,58H25L15,44Z", -5.98],
  "coffee-empty": [69.4, 68, CUP.shape[0], -5.98],
  takeaway: [TAKEAWAY.box[2], TAKEAWAY.box[3], TAKEAWAY.shape.join("|")],
};

type Props = { name: string; size?: number; color?: string; style?: CSSProperties; className?: string; label?: string; regular?: boolean; brand?: boolean };

/** <Icon name="search" /> for Font Awesome; IcoMoon names (coffee-cup…) use the app font. */
export default function Icon({ name, size, color, style, className = "", label, regular, brand }: Props) {
  const a11y = label ? { role: "img", "aria-label": label } : { "aria-hidden": true as const };
  const css: CSSProperties = { fontSize: size, color, ...style };
  const drawn = DRAWN[name];
  if (drawn) return <svg className={className} viewBox={`0 ${-(drawn[3] ?? 0)} ${drawn[0]} ${drawn[1]}`} height="1em" width={`${drawn[0] / drawn[1]}em`} fill="currentColor" style={css} {...a11y}>{drawn[2].split("|").map((d) => <path key={d} d={d} />) /* apart where they overlap, or they'd cut holes in each other */}</svg>;
  // ¯\_(ツ)_/¯ as a person: elbows in, palms up.
  if (name === "shrug") return <svg className={className} viewBox="0 0 76 64" height="1.1em" width="1.31em" fill="none" stroke="currentColor" strokeWidth={7.5} strokeLinecap="round" strokeLinejoin="round" style={css} {...a11y}><circle cx="38" cy="11" r="10.5" fill="currentColor" stroke="none" /><path d="M29 30.5h18v29.5H29Z" fill="currentColor" strokeWidth={6} /><path d="M29 31 18 47 11 33M47 31 58 47 65 33" /><path d="M11 31.5 3.5 29.5M65 31.5 72.5 29.5" strokeWidth={6.5} /></svg>;
  const code = ICOMOON[name];
  if (code) return <i className={`ico ${className}`} style={css} {...a11y}>{String.fromCharCode(code)}</i>;
  const weight = brand ? "brands" : regular ? "regular" : "solid";
  return <i className={`fa-${weight} fa-${name} ${className}`} style={css} {...a11y} />;
}
