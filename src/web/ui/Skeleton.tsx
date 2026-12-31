/**
 * Loading placeholders, one shape per kind of screen (as in LMAB). They use the real screens' classes,
 * so the content replaces them without a jump. What never changes (the logo, the menu, the buttons, a screen's title)
 * is drawn for real; only what has to be fetched is grey. No data, t() or browser needed: the same ones are written into
 * each page's HTML at build time (src/layouts/AppPage.astro) for the first paint, so words go through `Say`.
 */
import Face from "./Face";
import Icon from "./Icon";
import { inEach } from "./i18n";
import { Wordmark } from "./Logo";
import { menuOn } from "./menuOn";
import type { ReactNode } from "react";

type Kind = "today" | "explore" | "calendar" | "me" | "profile" | "menu" | "tallies" | "detail" | "drink" | "form" | "step" | "list";

/** Which shape an address loads as. Add a line here when a new screen isn't a plain list. */
function kindOf(pathname: string): Kind {
  const s = pathname.split("/").filter((x) => x && !x.startsWith("("));
  const last = s.at(-1) ?? "";
  if (!s.length) return "today";
  if (s[0] === "check-in" || s[0] === "invite-out" || s[0] === "welcome") return "step";
  if (last === "new" || last === "edit" || last.startsWith("edit-") || last.startsWith("new-") || last === "password" || pathname === "/settings/profile") return "form";
  if (s[0] === "explore") return "explore";
  if (s[0] === "calendar") return "calendar";
  if (last === "relationships" || last === "beans") return "list";
  if (s[0] === "me") return "me";
  if (s[0] === "invite" || ((s[0] === "users" && s.length === 2) || (s[0].startsWith("@") && s.length === 1))) return "profile";
  if (pathname === "/stats") return "tallies";
  if (s[0] === "settings") return last === "review" || last === "stopped" || last === "editors" ? "list" : "menu";
  if (s[0] === "drinks" && s.length === 2) return "drink";
  if (["places", "crawls"].includes(s[0]) && s.length === 2) return "detail";
  return "list";
}
/** Titles that are always the same, as their layouts give them. Without a line here, a screen's title is grey while it loads. */
const TITLES: Record<string, string> = {
  "/notifications": "Notifications", "/invite": "Invite friends", "/groups": "Friend groups", "/groups/new": "New friend group", "/stats": "Your stats",
  "/me/beans": "Your cafés", "/settings": "Settings", "/settings/profile": "My profile", "/settings/account": "My account", "/settings/password": "Change password",
  "/settings/preferences": "Preferences", "/settings/privacy-policy": "Privacy policy", "/settings/terms-and-conditions": "Terms and conditions",
};
/** The check-in steps, with COILÀ at the top as on Today. */
const LOGO = ["/check-in/place", "/check-in/people", "/check-in/drink", "/invite-out"];

/** Words written in every language at once: app.css shows the reader's, known before the app starts (AppPage.astro). */
function Say({ en, fr, mrs }: { en: string; fr?: string; mrs?: string }) {
  const words = inEach(en);
  return <span className="say" data-en={words.en} data-fr={fr ?? words.fr} data-mrs={mrs ?? fr ?? words.mrs} />;
}
/** A grey word, as tall as the line it stands in for. */
const Word = ({ w }: { w: number }) => <span className="sk sk-word" style={{ width: w }}>{"\u00a0"}</span>;
const Back = ({ dark }: { dark?: boolean }) => <span className={`icon-btn${dark ? " icon-btn--dark" : ""}`}><Icon name="arrow-left" size={dark ? 18 : undefined} /></span>;
const BackBar = () => <div className="hero-bar hero-bar--light"><div className="hero-bar-inner"><Back dark /></div></div>;
const Search = () => <div className="search"><span style={{ flex: 1 }} /><span className="search-go"><Icon name="magnifying-glass" /></span></div>;

/** A grey bar standing in for a line of text; `w` is its width in %. */
const Bar = ({ w, strong }: { w: number; strong?: boolean }) => <span className={`sk sk-bar${strong ? " sk-strong" : ""}`} style={{ width: `${w}%` }} />;
const Box = ({ h, w = "100%", round }: { h: number; w?: number | string; round?: boolean }) => <span className="sk sk-box" style={{ height: h, width: w, borderRadius: round ? "50%" : undefined }} />;
// Widths vary per row so the list reads as text, not as a grid of identical blocks.
const W = [62, 48, 74, 55, 68, 44, 58];
const times = (n: number, draw: (i: number) => ReactNode) => Array.from({ length: n }, (_, i) => draw(i));

export const SkRows = ({ rows }: { rows: number }) => (
  <ul className="list list--cards list--panel">
    {times(rows, (i) => (
      <li key={i}><div className="item"><Box h={44} w={44} /><span className="item-body sk-lines"><Bar w={W[i % W.length]} strong /><Bar w={W[(i + 3) % W.length] - 15} /></span></div></li>
    ))}
  </ul>
);
/** Explore's places, where they open as a map. In `Skeleton` the list follows, and app.css shows one or the other (see AppPage.astro). */
export const SkMap = ({ only }: { only?: boolean }) => <div className={`sk-map${only ? " sk-map--only" : ""}`} />;
const Lines = ({ n = 3 }: { n?: number }) => <div className="card sk-lines">{times(n, (i) => <Bar key={i} w={W[i % W.length] + (i ? 10 : -20)} strong={!i} />)}</div>;

/** A place's two buttons, empty and pressed in: the real ones pop up in their place. */
export const SkButtons = () => <div className="place-top" aria-hidden="true"><span className="big place-go" data-down /><span className="link-tile" data-down /></div>;
/** What's under a place's or a drink's name, while it loads. */
export const SkBelow = ({ rows }: { rows?: boolean }) => <div className="sk-below" aria-hidden="true">{rows ? <><h2 className="section-title"><Word w={90} /></h2><SkRows rows={5} /></> : <><Lines /><Lines n={4} /></>}</div>;

const BODY: Record<Kind, () => ReactNode> = {
  today: () => (
    <div className="page today">
      <div className="today-glass"><Box h={22} w={80} /><div className="today-where"><Box h={42} w={160} /></div><Box h={122} w={122} round /><div style={{ height: 31 }}><Box h={18} w={110} /></div></div>
      <div className="today-go"><span className="big" data-down /></div>
    </div>
  ),
  step: () => (
    <div className="page flow step step--list picker">
      <div className="step-title"><Box h={26} w={180} /></div>
      <div className="steps"><Box h={100} w={100} round /><Box h={70} w={70} round /><Box h={60} w={60} round /></div>
      <div className="step-body"><div className="sk-lines sk-mid" style={{ paddingBottom: 20 }}><Box h={24} w={220} /></div><Search /><SkRows rows={4} /></div>
    </div>
  ),
  explore: () => (
    <div className="page page--wide explore picker slab">
      <div className="explore-search"><Search /></div>
      <div className="explore-bar">
        {times(3, (on) => ( // which tab is open is in the address: app.css shows that one
          <div key={on} className="segmented sk-tab" data-on={on}>
            {[<Say key="0" en="Places" fr="Lieux" mrs="Coins" />, <Say key="1" en="Coffees" fr="Cafés" />, <Say key="2" en="People" fr="Gens" />].map((name, i) => <button key={i} type="button" tabIndex={-1} aria-pressed={i === on}>{name}</button>)}
          </div>
        ))}
      </div>
      <SkMap />
      <SkRows rows={7} />
    </div>
  ),
  calendar: () => (
    <>
      <div className="cal-head">
        <div className="cal-bar"><div className="cal-nav page page--wide sk-mid"><Bar w={35} strong /></div></div>
        <div className="page page--wide"><div className="sk-week">{times(7, (i) => <Box key={i} h={56} />)}</div></div>
      </div>
      <div className="page page--wide cal"><div className="split"><div className="stack"><Lines /><Lines /></div><aside className="stack"><div className="grid grid--2 cal-totals"><Box h={90} /><Box h={90} /></div></aside></div></div>
    </>
  ),
  me: () => (
    <div className="page page--wide page--me">
      <div className="split split--profile">
        <aside className="stack"><div className="me-corners"><span className="me-round"><Icon name="chart-simple" size={20} /><small><Say en="Stats" /></small></span><span className="me-round"><Icon name="gear" size={22} /><small><Say en="Settings" /></small></span></div><div className="me-head"><div className="me-top" /><div className="me-photo"><Box h={136} w={136} round /></div><h1 className="me-name"><Word w={150} /></h1><p className="me-user"><Word w={100} /></p></div><Box h={52} /></aside>
        <div className="stack"><Box h={320} /><Lines /></div>
      </div>
    </div>
  ),
  // Laid out as Me is, without the two round buttons.
  profile: () => (
    <div className="page page--wide page--me page--them">
      <div className="split split--profile">
        <aside className="stack"><div className="me-head"><div className="me-top"><Back /></div><div className="me-photo"><Box h={136} w={136} round /></div><h1 className="me-name"><Word w={150} /></h1><p className="me-user"><Word w={100} /></p></div><Box h={52} /></aside>
        <div className="stack"><Lines n={2} /></div>
      </div>
    </div>
  ),
  menu: () => (
    <div className="page stack menu-page">
      {times(3, (g) => (
        <section key={g} className="menu-group">
          <h2 className="menu-group-title sk-lines sk-mid"><Bar w={18} /></h2>
          <ul className="menu">{times(3 - (g % 2), (i) => <li key={i}><div className="menu-row"><Box h={32} w={32} /><span className="menu-text"><Bar w={W[(i + g) % W.length]} /></span></div></li>)}</ul>
        </section>
      ))}
    </div>
  ),
  tallies: () => (
    <div className="page page--wide">
      <div className="grid grid--2 tallies">
        {times(2, (g) => <section key={g}><h2><Bar w={24} /></h2><div className="tally tally--wide"><Bar w={48} /><Bar w={62} strong /><Box h={10} /></div>{times(2, (i) => <div key={i} className="tally"><Bar w={80} /><Bar w={36} strong /></div>)}</section>)}
      </div>
    </div>
  ),
  detail: () => (
    <>
      <BackBar />
      <div className="dt-hero"><div className="dt-media" /></div>
      <div className="page page--wide place picker slab">
        <header className="place-head"><h1 className="me-name"><Word w={190} /></h1><p className="place-kind"><span><Word w={50} /></span></p><p className="me-user"><Word w={220} /></p><p className="me-facts place-hours" /></header>
        <SkButtons />
        <SkBelow />
      </div>
    </>
  ),
  drink: () => (
    <>
      <BackBar />
      <div className="dt-bare" />
      <div className="page page--wide place picker slab">
        <header className="place-head"><h1 className="me-name"><Word w={150} /></h1><p className="me-facts"><Word w={90} /></p></header>
        <SkBelow rows />
      </div>
    </>
  ),
  form: () => (
    <div className="page stack">
      {times(4, (i) => <div key={i} className="sk-lines"><Bar w={22} /><Box h={52} /></div>)}
      <Box h={52} />
    </div>
  ),
  list: () => <div className="page page--wide"><SkRows rows={6} /></div>,
};

function Body({ path }: { path: string }) {
  const kind = kindOf(path);
  return BODY[kind]();
}

/** The screen's own top bar, for the ones that have one. */
function Top({ path }: { path: string }) {
  if (["explore", "calendar", "me", "profile", "detail", "drink"].includes(kindOf(path))) return null;
  const at = path.replace(/(.)\/$/, "$1");
  return (
    <header className="topbar" data-align="center" data-shadow="false" style={{ background: "var(--bg)" }}>
      <div className="topbar-side">{at === "/" ? <span className="icon-btn"><Icon name="gear" /></span> : at === "/welcome" ? null : <Back />}</div>
      {at === "/" || LOGO.includes(at) ? <div className="topbar-title"><Wordmark height={26} /></div>
        : TITLES[at] ? <div className="topbar-title"><Say en={TITLES[at]} /></div>
        : <div className="topbar-title sk-mid"><Bar w={45} strong /></div>}
      <div className="topbar-side topbar-side--right">{at === "/" ? <span className="icon-btn bell"><Icon name="bell" /></span> : null}</div>
    </header>
  );
}

const Tab = ({ on, en, children }: { on: boolean; en: string; children: ReactNode }) => <li><span className="nav-item" aria-current={on ? "page" : undefined}><span className="nav-icon">{children}</span><span className="nav-label"><Say en={en} /></span></span></li>;

/**
 * `part`: "body" under a header already drawn, "screen" with its header, "app" with the menu too.
 */
export default function Skeleton({ path, part = "body", label = "Loading" }: { path: string; part?: "body" | "screen" | "app"; label?: string }) {
  const inner = (
    <div className="skel" aria-busy="true">
      <span className="sr-only" role="status">{label}</span>
      <div aria-hidden="true">{part === "body" ? null : <Top path={path} />}<Body path={path} /></div>
    </div>
  );
  if (part !== "app") return inner;
  const withMenu = menuOn(path);
  return (
    <div className="shell">
      <div className="nav" data-hidden={!withMenu} aria-hidden="true">
        <span className="nav-brand"><Wordmark height={26} /></span>
        <ul className="nav-list">
          <Tab on={path === "/"} en="Today"><span className="nav-glass"><Icon name="coffee-empty" size={20} /><Icon name="coffee-cup" size={20} /></span></Tab>
          <Tab on={/^\/(explore|drinks|places|@|users)/.test(path)} en="Explore"><Icon name="person-walking" size={20} /></Tab>
          <Tab on={path.startsWith("/calendar")} en="Calendar"><span className="nav-date"><span className="sk-day" /></span></Tab>
          <li><span className="nav-item nav-item--me" aria-current={/^\/(me|stats|settings|groups|invite)(\/|$)/.test(path) ? "page" : undefined}><span className="nav-icon"><span className="avatar skeleton" style={{ width: 44, height: 44 }} /></span><span className="nav-label"><Say en="Me" /></span></span></li>
        </ul>
        <div className="nav-extra">
          {([["bell", "Notifications", "/notifications"], ["chart-simple", "Stats", "/stats"], ["gear", "Settings", "/settings"]] as const).map(([icon, en, to]) => (
            <span key={to} className="nav-item" aria-current={path === to || path.startsWith(`${to}/`) ? "page" : undefined}><span className="nav-icon"><Icon name={icon} size={20} /></span><span className="nav-label"><Say en={en} /></span></span>
          ))}
        </div>
      </div>
      <div className={`shell-main ${withMenu ? "has-bottombar" : ""}`}>{inner}</div>
      <aside className="shell-rest" aria-hidden="true"><Face id={3} size={112} /><p><Say en="This app is meant for phones really..." /></p></aside>
    </div>
  );
}
