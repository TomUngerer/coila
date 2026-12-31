import { FEATURES } from "./features";

/** The tabs, and the pages to look around in. */
const WITH = ["/", "/explore", "/calendar", "/me", "/me/relationships", "/me/beans", "/stats", "/recap", "/settings/notifications", "/notifications", "/invite", "/groups", "/settings", "/settings/account", "/settings/preferences", "/settings/review", "/settings/stopped", "/settings/editors", "/settings/privacy-policy", "/settings/terms-and-conditions", ...(FEATURES.crawls ? ["/crawls"] : [])];
/** A list of stats; a drink or a place (not their forms); someone, and their buddies ("users/": how their built page is named). */
const LIKE = /^\/(stats\/[^/]+|(drinks|places)\/(?!new|edit)[^/]+|(@|users\/)[^/]+(\/(relationships|beans))?)$/;

/**
 * The screens with the menu at the bottom on phones. Not the forms, the check-in or the pickers: they have their own button there,
 * and a stray tap would leave them half filled. Wider screens always have the menu, on the side.
 */
export const menuOn = (path: string) => WITH.includes(path) || LIKE.test(path);
