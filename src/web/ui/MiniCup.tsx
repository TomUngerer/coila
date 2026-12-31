import { COFFEES } from "@/constants/coffees";
import CoffeeArt from "./CoffeeArt";
import { drinkIcon } from "./drinkIcon";
import Icon from "./Icon";

/** A coffee in a list, as it's drawn on its page (Recipe.tsx). One that members added has its kind's icon. */
export default function MiniCup({ drink, size = 28 }: { drink: any; size?: number }) {
  const coffee = COFFEES[drink?.name];
  return <span className="mini-cup">{coffee ? <CoffeeArt coffee={coffee} width={size} /> : <Icon name={drinkIcon(drink)} size={22} />}</span>;
}
