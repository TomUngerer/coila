import { useEffect, useId, useState, type ReactNode } from "react";
import { PIN } from "./pin";
import { CUP, FULL } from "./drink/glasses";

/*
 * The drawings of the check-in steps, from the designer's SVGs (their shapes, in one colour that follows the theme).
 * One drawing per step, for a circle of 100: the stylesheet makes it smaller and grey while its step isn't the current one,
 * so it grows and darkens as you get there.
 */
const DANCER_LEFT = ["M35.46,65.29c.21,1.64.38,3.27.64,4.89.58,3.6,1.17,7.2,1.82,10.79.33,1.88,1.98,3.24,3.89,3.2,1.88-.02,3.47-1.42,3.71-3.29.06-.46.04-.92-.05-1.37-1.27-5.98-1.82-12.05-2.54-18.11-.68-5.72-.71-11.5-.11-17.22.05-.44.3-.51.6-.62,3.22-1.11,6.13-2.96,8.5-5.4.74-.76,1.38-1.61,2.07-2.41q.91-1.04,1.85-2.05c1.43-1.55,1.36-3.96-.16-5.43-1.45-1.48-3.82-1.5-5.3-.05t-.05.05c-.98,1-1.89,2.07-2.8,3.13-3,3.66-7.32,5.98-12.02,6.46-3.68.4-6.72-1.12-9.36-3.56-1.69-1.67-2.97-3.71-3.74-5.96-.39-1.01-.82-2-1.27-2.99-.75-1.72-2.62-2.67-4.45-2.24-1.75.39-2.99,1.96-2.95,3.76-.01.33.04.67.15,1,.95,2.63,2.09,5.2,3.41,7.68,1.92,3.17,4.64,5.78,7.89,7.58.35.13.56.51.47.88-.53,4-.7,8.04-.51,12.07.11,1.72.2,3.44.37,5.15.3,3.39-.06,6.8-1.06,10.05-.76,2.68-1.7,5.3-2.61,7.93-.68,1.75-.04,3.73,1.53,4.75,1.87,1.08,4.25.44,5.33-1.42q.14-.24.24-.49c1.3-2.94,2.31-5.99,3.04-9.12.54-2.34.93-4.72,1.36-7.08.08-.4.19-.61.64-.57.47.04.95,0,1.48,0", "M40.33,28.31c0-3.2-2.6-5.79-5.79-5.79s-5.79,2.6-5.78,5.8,2.59,5.78,5.79,5.78t.02,0c3.18,0,5.76-2.59,5.76-5.78T40.33,28.31"];
const DANCER_RIGHT = ["M66.27,64.78c-.21,1.64-.37,3.27-.63,4.89-.58,3.6-1.17,7.2-1.82,10.79-.33,1.88-1.98,3.24-3.89,3.21-1.89-.02-3.48-1.42-3.72-3.3-.06-.45-.04-.92.05-1.37,1.27-5.97,1.82-12.05,2.54-18.1.68-5.72.72-11.5.11-17.23-.04-.44-.3-.51-.6-.62-3.22-1.11-6.13-2.96-8.5-5.4-.74-.75-1.37-1.61-2.07-2.4q-.91-1.04-1.85-2.06c-1.43-1.55-1.36-3.96.16-5.42,1.45-1.48,3.82-1.5,5.3-.06t.05.06c.98,1,1.89,2.06,2.8,3.13,3,3.66,7.32,5.98,12.02,6.46,3.68.4,6.72-1.13,9.36-3.57,1.69-1.67,2.97-3.71,3.74-5.95.4-1.01.82-2.01,1.27-2.99.75-1.73,2.62-2.67,4.45-2.25,1.76.4,2.99,1.97,2.95,3.76.02.34-.04.68-.15,1-.95,2.64-2.09,5.21-3.41,7.68-1.92,3.17-4.64,5.79-7.89,7.58-.35.14-.56.51-.47.88.53,4,.7,8.04.51,12.07-.11,1.72-.2,3.44-.37,5.16-.3,3.39.06,6.8,1.06,10.05.76,2.67,1.7,5.3,2.61,7.93.68,1.74.04,3.73-1.53,4.74-1.87,1.08-4.25.45-5.33-1.42q-.14-.23-.24-.49c-1.3-2.94-2.31-5.99-3.04-9.12-.54-2.34-.93-4.71-1.36-7.08-.07-.4-.19-.61-.64-.57-.47.04-.95,0-1.47,0", "M61.41,27.8c0-3.2,2.59-5.78,5.79-5.78s5.78,2.59,5.78,5.79-2.6,5.78-5.79,5.78t-.03,0c-3.18,0-5.76-2.59-5.75-5.77T61.41,27.8"];
const WALKING = "M52.11,26.34c0-3.25,2.63-5.89,5.88-5.9,3.26,0,5.9,2.63,5.9,5.89,0,3.25-2.63,5.89-5.88,5.89t0,0c-3.26,0-5.9-2.63-5.9-5.88h0ZM47.99,44.9l-.35.14-.98.43c-2.01.9-3.56,2.6-4.26,4.68l-.31.96c-.71,2.05-2.95,3.14-5,2.43-2.02-.69-3.12-2.88-2.46-4.92l.32-.95c1.4-4.19,4.49-7.59,8.52-9.38l.98-.43c2.56-1.13,5.32-1.72,8.12-1.72,5.47,0,10.4,3.28,12.51,8.33l1.89,4.52,2.63,1.32c1.93.97,2.72,3.33,1.75,5.26-.97,1.94-3.33,2.72-5.27,1.75l-3.28-1.63c-1.27-.63-2.26-1.7-2.8-3l-1.19-2.81-2.37,8.02,6.08,6.63c.66.72,1.13,1.6,1.37,2.55l2.82,11.29c.49,2.11-.82,4.23-2.94,4.72-2.07.48-4.14-.77-4.69-2.82l-2.7-10.81-8.68-9.45c-1.81-1.97-2.49-4.73-1.8-7.32l2.08-7.78h.01ZM40.9,69.25l3.07-7.64q.39.55.86,1.05l5,5.44-1.78,4.44c-.3.74-.74,1.41-1.3,1.98l-7.57,7.56c-1.56,1.52-4.04,1.48-5.56-.07-1.48-1.52-1.48-3.95,0-5.48l7.29-7.27h0Z";
/** The logo's cup, on a square of 100. */
const CUP_ART = <g transform="translate(20.5 22.4) scale(.9)">{CUP.shape.map((d) => <path key={d.slice(0, 20)} d={d} />)}</g>;
/** Its coffee, `level` (0 to 1) of the way up. */
const Coffee = ({ level, className }: { level: number; className: string }) => {
  const id = useId();
  return <><clipPath id={id}><path d={CUP.inside} transform="translate(20.5 22.4) scale(.9)" /></clipPath><g clipPath={`url(#${id})`}><rect className={className} data-empty={!level || undefined} x="30" y="38" width="52" height="35" style={{ transform: `scaleY(${level})` }} /></g></>;
};


const draw = (paths: string[]) => paths.map((d) => <path key={d.slice(0, 20)} d={d} />);
const Art = ({ children }: { children: ReactNode }) => (
  <svg className="step-art" width="100" height="100" fill="currentColor" aria-hidden="true" viewBox="0 0 100 100"><ellipse className="step-shadow" cx="50" cy="82.99" rx="20.12" ry="2.01" fill="#222222" opacity=".1" />{children}</svg>
);

/** The pin has a real hole: the circle shows through. */
const HOLE = "M39.19,45.59a10.8,10.8 0 1 0 21.6,0a10.8,10.8 0 1 0 -21.6,0Z";
export const PinArt = () => (
  <Art><path className="step-pin" d={PIN + HOLE} fillRule="evenodd" /></Art>
);

/** Walking alone; with friends, two of them dancing. */
export const PeopleArt = ({ friends }: { friends: boolean }) => (
  <Art>{friends ? draw([...DANCER_LEFT, ...DANCER_RIGHT]) : draw([WALKING])}</Art>
);

/** The same cup as a small icon. It fills from empty when it appears, then rises and drains with `n`, how many coffees. */
export const Glass = ({ n }: { n: number }) => {
  const [level, setLevel] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => setLevel(Math.min(n / FULL, 1)));
    return () => cancelAnimationFrame(id);
  }, [n]);
  return <svg height="17" width={(17 * 62.5) / 48} fill="currentColor" aria-hidden="true" viewBox="20.5 34.4 62.5 48"><Coffee level={level} className="step-liquid stat-liquid" />{CUP_ART}</svg>;
};

/** The same dancers as a small icon: one, or two when there are several people. */
export const Dancers = ({ n }: { n: number }) => {
  const box = n > 1 ? [13.5, 74.5] : [13.5, 43.5]; // left edge and width of what's drawn
  return (
    <svg height="20" width={(20 * box[1]) / 62.5} fill="currentColor" aria-hidden="true" viewBox={`${box[0]} 22 ${box[1]} 62.5`}>
      {draw(n > 1 ? [...DANCER_LEFT, ...DANCER_RIGHT] : DANCER_LEFT)}
    </svg>
  );
};

/** Two cups clinking, as a small icon. */
export const Cheers = () => (
  <svg height="20" width={(20 * 128) / 72} fill="currentColor" aria-hidden="true" viewBox="0 0 128 72">
    {["translate(-1 5) rotate(10 35 40) scale(.86)", "translate(129 5) scale(-1 1) rotate(10 35 40) scale(.86)"].map((at) => <g key={at} transform={at}>{CUP.shape.map((d) => <path key={d.slice(0, 20)} d={d} />)}</g>)}
  </svg>
);

/** The cup, full while its step is the current one. */
export const DrinkArt = ({ full }: { full: boolean }) => <Art><Coffee level={full ? 1 : 0} className="step-liquid" />{CUP_ART}</Art>;
