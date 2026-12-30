/** One glyph per kind of coffee, by its number: the names change with the language, the seed always makes them in this order. */
const ICONS: Record<number, string> = { 3: "filter", 4: "snowflake", 5: "cookie-bite" };
export const drinkIcon = (drink: any) => ICONS[Number(drink?.type?.id)] ?? "coffee-cup";
