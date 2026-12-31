/** What a notification opens, from the list and from the phone. Used by the app too: nothing from the server in here. */
type Note = { kind?: string | null; actor?: string | null; place?: number | null; drink?: number | null };

/** `on`: for an invitation or someone on their way, is it still on? Then Today has it, with its buttons; after, only the bar is left. */
export function opensAt({ kind, actor, place, drink }: Note, on: boolean): string | null {
  const page = drink ? `/drinks/${drink}` : place ? `/places/${place}` : null;
  const person = actor ? `/@${actor}` : null;
  switch (kind) {
    case "invite": case "moved": case "join": case "there": return on ? "/" : page ?? person;
    // The list, at that change; it goes on to the place or drink once it's been dealt with.
    case "review": case "live_edit": case "live_add": return drink ? `/settings/review?kind=drink&num=${drink}` : place ? `/settings/review?kind=place&num=${place}` : "/settings/review";
    // Their page has the button to answer with.
    case "follow": case "buddies": case "invited": case "cheers": case "cheers_back": return person;
    // It's over: nothing to open but the café.
    case "off": case "dropped": return page ?? person;
    case "editor": case "gold": return "/me";
    case "editor_ask": return "/settings/editors";
    default: return page ?? person;
  }
}
