import { useId } from "react";
import { COFFEES, PART } from "@/constants/coffees";
import { CUP } from "./drink/glasses";
import { drinkIcon } from "./drinkIcon";
import Icon from "./Icon";

/** A coffee in a list: the logo's cup with what's in it, in layers, as on its page (Recipe.tsx). One that members added has its kind's icon. */
export default function MiniCup({ drink, size = 28 }: { drink: any; size?: number }) {
  const id = useId();
  const coffee = COFFEES[drink?.name];
  if (!coffee) return <Icon name={drinkIcon(drink)} size={22} />;
  const [x, , w, h] = CUP.box, deep = CUP.empty - CUP.full;
  let below = 0;
  return (
    <svg viewBox={CUP.box.join(" ")} width={size} height={(size * h) / w} aria-hidden="true">
      <clipPath id={id}><path d={CUP.inside} /></clipPath>
      <g clipPath={`url(#${id})`}>
        {coffee.parts.map(([part, n], i) => { const y = CUP.empty - (deep * (below += n)) / 100; return <rect key={part} x={x} width={w} y={y} height={i ? (deep * n) / 100 + 0.3 : w} fill={PART[part].colour} />; })}
      </g>
      {CUP.shape.map((d) => <path key={d} d={d} fill="currentColor" />)}
    </svg>
  );
}
