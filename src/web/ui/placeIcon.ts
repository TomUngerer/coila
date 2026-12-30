/** One glyph per type of place (English or French names). */
export function placeIcon(type: string | undefined) {
  const s = String(type ?? "").toLowerCase();
  if (/roast|torr/.test(s)) return "fire";
  if (/tea|thé/.test(s)) return "leaf";
  if (/coffee shop/.test(s)) return "takeaway";
  return "coffee-cup";
}
