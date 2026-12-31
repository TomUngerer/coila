/**
 * Loading placeholders, one shape per kind of screen (as in LMAB). They use the real screens' classes,
 * so the content replaces them without a jump. What never changes (the logo, the menu, the buttons, a screen's title)
 * is drawn for real; only what has to be fetched is grey. No data, t() or browser needed: the same ones are written into
 * each page's HTML at build time (src/layouts/AppPage.astro) for the first paint, so words go through `Say`.
 */
import { VERSION } from "./appVersion";
import Face from "./Face";
import Icon from "./Icon";
import { inEach } from "./i18n";
import { Wordmark } from "./Logo";
import { menuOn } from "./menuOn";
import type { ReactNode } from "react";

type Kind = "joined" | "today" | "explore" | "calendar" | "me" | "profile" | "settings" | "preferences" | "account" | "legal" | "tallies" | "detail" | "drink" | "form" | "visit-drink" | "step" | "invite" | "invite-out" | "friends" | "their-friends" | "list";

/** Which shape an address loads as. Add a line here when a new screen isn't a plain list. */
function kindOf(pathname: string): Kind {
  const s = pathname.split("/").filter((x) => x && !x.startsWith("("));
  const last = s.at(-1) ?? "";
  if (!s.length) return "today";
  if (s[0] === "check-in" || s[0] === "welcome") return "step";
  if (s[0] === "joined") return "joined";
  if (s[0] === "invite" || s[0] === "invite-out") return s[0];
  if (pathname === "/visits/drink") return "visit-drink";
  if (last === "new" || last === "edit" || last.startsWith("edit-") || last.startsWith("new-") || last === "password" || pathname === "/settings/profile") return "form";
  if (s[0] === "explore") return "explore";
  if (s[0] === "calendar") return "calendar";
  if (last === "relationships") return s[0] === "me" ? "friends" : "their-friends";
  if (last === "beans") return "list";
  if (s[0] === "me") return "me";
  if ((s[0] === "users" && s.length === 2) || (s[0].startsWith("@") && s.length === 1)) return "profile";
  if (pathname === "/stats") return "tallies";
  if (s[0] === "settings") return last === "review" || last === "stopped" || last === "editors" ? "list" : last === "settings" || last === "preferences" || last === "account" ? last : "legal";
  if (s[0] === "drinks" && s.length === 2) return "drink";
  if (["places", "crawls"].includes(s[0]) && s.length === 2) return "detail";
  return "list";
}
/** Titles that are always the same, as their layouts give them. Without a line here, a screen's title is grey while it loads. */
const TITLES: Record<string, string> = {
  "/notifications": "Notifications", "/invite": "Invite friends", "/groups": "Friend groups", "/groups/new": "New friend group", "/stats": "Your stats",
  "/me/beans": "Your cafés", "/me/relationships": "Friends", "/settings": "Settings", "/settings/profile": "My profile", "/settings/account": "My account", "/settings/password": "Change password",
  "/settings/preferences": "Preferences", "/settings/privacy-policy": "Privacy policy", "/settings/terms-and-conditions": "Terms and conditions",
};
/** The check-in steps, with COILÀ at the top as on Today. */
const LOGO = ["/check-in/place", "/check-in/people", "/check-in/drink", "/invite-out"];

/** Words written in every language at once: app.css shows the reader's, known before the app starts (AppPage.astro). */
function Say({ en, fr, mrs }: { en: string; fr?: string; mrs?: string }) {
  const words = inEach(en);
  return <span className="say" data-en={words.en} data-fr={fr ?? words.fr} data-mrs={mrs ?? fr ?? words.mrs} />;
}
/** The words for something new, or for something being changed. */
const AddOrEdit = ({ add, edit }: { add: ReactNode; edit: ReactNode }) => <><span className="sk-add">{add}</span><span className="sk-edit">{edit}</span></>;
/** A grey word, as tall as the line it stands in for. */
const Word = ({ w }: { w: number }) => <span className="sk sk-word" style={{ width: w }}>{"\u00a0"}</span>;
const Back = ({ dark }: { dark?: boolean }) => <span className={`icon-btn${dark ? " icon-btn--dark" : ""}`}><Icon name="arrow-left" size={dark ? 18 : undefined} /></span>;
const BackBar = () => <div className="hero-bar hero-bar--light"><div className="hero-bar-inner"><Back dark /></div></div>;
const Search = ({ children }: { children?: ReactNode }) => <div className="search"><span className="sk-hint">{children}</span><span className="search-go"><Icon name="magnifying-glass" /></span></div>;

/** A grey bar standing in for a line of text; `w` is its width in %. */
const Bar = ({ w, strong }: { w: number; strong?: boolean }) => <span className={`sk sk-bar${strong ? " sk-strong" : ""}`} style={{ width: `${w}%` }} />;
const Box = ({ h, w = "100%", round }: { h: number; w?: number | string; round?: boolean }) => <span className="sk sk-box" style={{ height: h, width: w, borderRadius: round ? "50%" : undefined }} />;
// Widths vary per row so the list reads as text, not as a grid of identical blocks.
const W = [62, 48, 74, 55, 68, 44, 58];
const times = (n: number, draw: (i: number) => ReactNode) => Array.from({ length: n }, (_, i) => draw(i));

export const SkRows = ({ rows, icon }: { rows: number; icon?: "face" | "tile" }) => (
  <ul className="list list--cards list--panel">
    {times(rows, (i) => (
      <li key={i}><div className="item">{icon === "face" ? <Box h={36} w={36} round /> : icon === "tile" ? <span className="item-media item-media--tile"><Box h={24} w={28} /></span> : <Box h={44} w={44} />}<span className="item-body sk-lines"><Bar w={W[i % W.length]} strong /><Bar w={W[(i + 3) % W.length] - 15} /></span></div></li>
    ))}
  </ul>
);
/** People, with their photo. */
export const SkPeople = () => <ul className="list list--cards">{times(4, (i) => <li key={i}><div className="item"><Box h={48} w={48} round /><span className="item-body sk-lines"><Bar w={W[i]} strong /><Bar w={W[i + 3] - 15} /></span></div></li>)}</ul>;
/** Explore's filters: the switch and Filter are always there, the rest is counted from the list. */
const SkChips = ({ to }: { to?: "list" | "map" }) => (
  <div className={`map-chips${to === "list" ? "" : " map-chips--static"}`}>
    {to ? <span className="map-chip map-chip--switch"><Icon name={to} size={14} /> <Say en={to === "list" ? "List" : "Map"} /></span> : null}
    <span className="map-chip"><Icon name="sliders" size={14} /> <Say en="Filter" /></span>
    {[52, 44, 56].map((w) => <span key={w} className="map-chip"><Word w={w} /></span>)}
  </div>
);
/** Explore's places, where they open as a map. In `Skeleton` the list follows, and app.css shows one or the other (see AppPage.astro). */
export const SkMap = ({ only }: { only?: boolean }) => (
  <div className={`sk-map${only ? " sk-map--only" : ""}`} aria-hidden="true">
    <SkChips to="list" />
    <div className="map-cards">{times(2, (i) => <span key={i} className="map-card-li"><span className="map-card"><span className="map-card-icon" /><span className="map-card-body sk-lines"><Bar w={W[i]} strong /><Bar w={W[i + 2]} /></span></span></span>)}</div>
  </div>
);
/** Under Explore's tabs while a list loads: its filters, a heading, its rows. */
export const SkPane = ({ tab }: { tab: "places" | "drinks" | "people" }) => (
  <div className="sk-pane" data-tab={tab} aria-hidden="true">
    {tab === "people" ? null : <SkChips to={tab === "places" ? "map" : undefined} />}
    <section className="section"><div className="section-head"><h2 className="section-title"><Word w={80} /></h2></div><SkRows rows={8} icon={tab === "people" ? "face" : "tile"} /></section>
  </div>
);
const Lines = ({ n = 3 }: { n?: number }) => <div className="card sk-lines">{times(n, (i) => <Bar key={i} w={W[i % W.length] + (i ? 10 : -20)} strong={!i} />)}</div>;

/** A place's two buttons, empty and pressed in: the real ones pop up in their place. */
export const SkButtons = () => <div className="place-top" aria-hidden="true"><span className="big place-go" data-down /><span className="link-tile" data-down /></div>;
/** What's under a place's or a drink's name, while it loads. */
export const SkBelow = ({ rows }: { rows?: boolean }) => <div className="sk-below" aria-hidden="true">{rows ? <><h2 className="section-title"><Word w={90} /></h2><SkRows rows={5} /></> : <><Lines /><Lines n={4} /></>}</div>;

/** A number on its way, on a page already drawn. */
export const SkNumber = () => <Word w={22} />;
/** The Calendar's totals: only the numbers are to come. */
const Total = ({ type, children }: { type: "day" | "week"; children: ReactNode }) => (
  <section className={`total total--${type}`}><h2>{children}</h2><dl>{["coffees", "places"].map((en) => <div key={en}><dt><Say en={en} /></dt><dd><Word w={22} /></dd></div>)}</dl></section>
);

/** Words around a number still to come ("of … places in Coilà"). */
export const SayN = ({ en, w: wide = 26 }: { en: string; w?: number }) => {
  const w = inEach(en), part = (i: number) => ({ en: w.en.split("%{n}")[i], fr: w.fr.split("%{n}")[i], mrs: w.mrs.split("%{n}")[i] });
  return <><Say {...part(0)} /><Word w={wide} /><Say {...part(1)} /></>;
};
/** One of Stats' boxes: only its number, and how far its bar goes, are to come. */
const SkTally = ({ icon, en, bar, children }: { icon: string; en: string; bar?: boolean; children?: ReactNode }) => (
  <div className={`tally${children ? " tally--wide" : ""}`}><span className="tally-label"><Say en={en} /></span><span className="tally-n"><Icon name={icon} size={children ? 20 : 18} /> <SkNumber />{children}</span>{bar ? <span className="tally-bar" /> : null}</div>
);

/** Settings' groups and rows, as Menu.tsx draws them; only the values are to come. */
const Group = ({ title, note, children }: { title?: string; note?: string; children: ReactNode }) => (
  <section className="menu-group">{title ? <h2 className="section-title menu-group-title"><Say en={title} /></h2> : null}<ul className="menu">{children}</ul>{note ? <p className="menu-note"><Say en={note} /></p> : null}</section>
);
const Line = ({ icon, en, fr, sub, value, end, go, danger }: { icon: string; en: string; fr?: string; sub?: string; value?: ReactNode; end?: ReactNode; go?: boolean; danger?: boolean }) => (
  <li><div className={`menu-row${danger ? " menu-row--danger" : ""}`}>
    <span className="menu-icon"><Icon name={icon} size={16} /></span>
    <span className="menu-text"><span className="menu-label"><Say en={en} fr={fr} /></span>{sub ? <span className="menu-sub"><Say en={sub} /></span> : null}</span>
    {value ? <span className="menu-value">{value}</span> : null}{end}{go ? <Icon name="angle-right" className="menu-chevron" /> : null}
  </div></li>
);
const Switch = ({ on }: { on?: boolean }) => <input type="checkbox" className="switch" tabIndex={-1} checked={!!on} readOnly />;

const Friends = ({ tabs }: { tabs: string[] }) => (
  <div className="page picker slab people"><div className="segmented">{tabs.map((en, i) => <button key={en} type="button" tabIndex={-1} aria-pressed={!i}><SayN en={en} w={12} /></button>)}</div><SkPeople /></div>
);

const BODY: Record<Kind, () => ReactNode> = {
  today: () => (
    <div className="page today">
      <div className="today-glass"><Box h={22} w={80} /><div className="today-where"><Box h={42} w={160} /></div><Box h={122} w={122} round /><div style={{ height: 31 }}><Box h={18} w={110} /></div></div>
      <div className="today-go"><span className="big" data-down /></div>
    </div>
  ),
  // Who it is, and whether they're friends yet, is to come.
  joined: () => (
    <div className="page flow step joined">
      <div className="joined-faces"><Box h={104} w={104} round /></div>
      <div className="step-title"><Box h={26} w={220} /></div>
      <div className="step-body"><div className="sk-lines sk-mid"><Box h={20} w={250} /><Box h={20} w={180} /></div></div>
    </div>
  ),
  step: () => (
    <div className="page flow step step--list picker">
      <div className="step-title"><Box h={26} w={180} /></div>
      <div className="steps"><Box h={100} w={100} round /><Box h={70} w={70} round /><Box h={60} w={60} round /></div>
      <div className="step-body"><div className="sk-lines sk-mid" style={{ paddingBottom: 20 }}><Box h={24} w={220} /></div><Search /><SkRows rows={4} /></div>
    </div>
  ),
  // The code and the name are to come; the words and the buttons are always the same.
  invite: () => (
    <div className="page invite">
      <div className="qr-card"><Box h={292} w={292} /><p className="invite-name"><Word w={150} /></p></div>
      <p className="muted"><Say en="People you know can open this link to become your friend. They'll be able to see where you're out, so only share it with people you trust." /></p>
      <p className="invite-bean"><Box h={44} w={44} round /> <span className="sk-lines" style={{ width: 230 }}><Bar w={90} /><Bar w={70} /></span></p>
      <div className="invite-more">
        <span className="big" data-tone="grey"><span><Icon name="link" size={15} /> <Say en="Copy link" /></span></span>
        <span className="big" data-tone="grey"><span><Icon name="download" size={15} /> <Say en="Download" /></span></span>
      </div>
      <button type="button" className="step-cancel" tabIndex={-1}><Say en="make a new link" /></button>
      <div className="flow-foot step-foot invite-foot"><span className="big"><span><Icon name="share-nodes" size={17} /> <Say en="Share" /></span></span></div>
    </div>
  ),
  // The café, then your friends. Its title depends on whether there's a café yet.
  "invite-out": () => (
    <div className="page flow step step--list picker">
      <div className="step-title"><Word w={150} /></div>
      <div className="step-body">
        <div className="invite-where"><span className="big invite-place" data-down /></div>
        <section className="section"><h2 className="section-title"><Word w={80} /></h2>
          <SkPeople />
        </section>
      </div>
      <div className="flow-foot step-foot"><button type="button" className="big" disabled><span><Say en="Invite" /></span><small><Say en="choose a friend" /></small></button><button type="button" className="step-cancel" tabIndex={-1}><Say en="back" /></button></div>
    </div>
  ),
  explore: () => (
    <div className="page page--wide explore picker slab">
      <div className="explore-search"><Search>
        {["Café, address, type…", "Flat white, iced, decaf…", "Name or username"].map((en, i) => <span key={en} className="sk-tab" data-on={i}><Say en={en} /></span>)}
      </Search></div>
      <div className="explore-bar">
        {times(3, (on) => ( // which tab is open is in the address: app.css shows that one
          <div key={on} className="segmented sk-tab" data-on={on}>
            {[<Say key="0" en="Places" fr="Lieux" mrs="Coins" />, <Say key="1" en="Coffees" fr="Cafés" />, <Say key="2" en="People" fr="Gens" />].map((name, i) => <button key={i} type="button" tabIndex={-1} aria-pressed={i === on}>{name}</button>)}
          </div>
        ))}
      </div>
      <SkMap />
      {(["places", "drinks", "people"] as const).map((tab, i) => <div key={tab} className="sk-tab sk-tab--pane" data-on={i}><SkPane tab={tab} /></div>)}
    </div>
  ),
  calendar: () => (
    <>
      <div className="cal-head">
        <div className="cal-bar"><div className="cal-nav page page--wide">
          <span className="icon-btn"><Icon name="angles-left" /></span><span className="icon-btn"><Icon name="angle-left" /></span>
          <span className="cal-month"><Word w={96} /></span>
          <span className="icon-btn" data-off><Icon name="angle-right" /></span><span className="icon-btn" data-off><Icon name="angles-right" /></span>
        </div></div>
        <div className="page page--wide"><div className="sk-week">{times(7, (i) => <span key={i}><Word w={26} /><Word w={20} /></span>)}</div></div>
      </div>
      <div className="page page--wide cal"><div className="split"><div className="stack"><Lines /><Lines /></div><aside className="stack"><div className="grid grid--2 cal-totals"><Total type="day"><Say en="Today" /></Total><Total type="week"><Say en="This week" fr="Cette semaine" /></Total></div></aside></div></div>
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
  // The rows everyone has. Admins', and installing the app, come in with the page.
  settings: () => (
    <div className="page stack menu-page slab">
      <Group title="Account"><Line icon="user" en="My profile" value={<Word w={70} />} go /><Line icon="gear" en="My account" go /><Line icon="key" en="Change password" go /></Group>
      <Group title="Privacy" note="Go invisible. Your visits are hidden from everyone, including past ones. Your name is also removed from your friends' visits. Your likes stay visible."><Line icon="ninja" en="Ninja mode" end={<Switch />} /></Group>
      <Group title="App"><Line icon="sliders" en="Preferences" value={<Word w={90} />} go /><Line icon="bell" en="Notifications" go /><Line icon="users" en="Friend groups" go /></Group>
      <Group title="About"><Line icon="circle-question" en="How Coilà works" go /><Line icon="shield-halved" en="Privacy policy" go /><Line icon="file-lines" en="Terms and conditions" go /></Group>
      <Group><Line icon="arrow-right-from-bracket" en="Sign out" danger /></Group>
      <p className="center small muted">Coilà · Marseille · v{VERSION}<br /><Say en="Maps © OpenStreetMap contributors" /><br /><Say en="an app by" /> Tom Ungerer</p>
    </div>
  ),
  preferences: () => (
    <div className="page stack menu-page slab">
      <Group title="Appearance"><Line icon="circle-half-stroke" en="Theme" end={<div className="segmented">{["Light", "Dark", "System"].map((en) => <button key={en} type="button" tabIndex={-1}><Say en={en} /></button>)}</div>} /></Group>
      <Group title="Language"><Line icon="language" en="Preferred language" value={<Word w={70} />} end={<Icon name="chevron-down" className="menu-chevron" />} /></Group>
      <Group title="On this phone"><Line icon="bell" en="Phone notifications" end={<Switch />} /></Group>
      <Group title="Notifications" note="Get a notification when a friend logs a coffee within 1.5 km. Your location is used while the app is open."><Line icon="location-dot" en="Friends having a coffee near me" end={<Switch on />} /></Group>
    </div>
  ),
  account: () => (
    <div className="page stack menu-page slab">
      <Group title="Account" note="Usernames can't be changed."><Line icon="at" en="Username" fr="Pseudo" value={<Word w={80} />} /><Line icon="envelope" en="Email" value={<Word w={130} />} /><Line icon="cake-candles" en="Date of birth" value={<Word w={90} />} /></Group>
      <Group><Line icon="sliders" en="Preferences" sub="Theme and language" go /></Group>
      <Group><Line icon="trash" en="Delete my account" danger /></Group>
    </div>
  ),
  legal: () => <div className="page prose">{times(3, (g) => <section key={g} className="prose-block sk-lines"><Bar w={36} strong />{times(6, (i) => <Bar key={i} w={W[(i + g) % W.length] + 24} />)}</section>)}</div>,
  // Yours: friends and requests. Someone else's: the ones you share, and the rest.
  friends: () => <Friends tabs={["%{n} friends", "%{n} requests"]} />,
  "their-friends": () => <Friends tabs={["%{n} mutual", "%{n} friends"]} />,
  // Everything but the numbers, the bar and your usuals is always the same.
  tallies: () => (
    <div className="page page--wide">
      <section className="habits picker stat-list"><h2><Say en="Your usuals" /></h2>
        <ul className="list list--stack">{times(3, (i) => <li key={i}><div className="item"><span className="item-media item-media--tile"><Box h={24} w={28} /></span><span className="item-body sk-lines"><Bar w={W[i]} strong /><Bar w={W[i + 3] - 15} /></span></div></li>)}</ul>
      </section>
      <div className="grid grid--2 tallies">
        <section><h2><Say en="Coffees" /></h2>
          <SkTally icon="coffee-cup" en="Coffees you've had"><small><Say en="different ones" /></small></SkTally>
          <SkTally icon="heart" en="Favourite coffees" /><SkTally icon="face-meh" en="Coffees you don't like" />
        </section>
        <section><h2><Say en="Places" /></h2>
          <SkTally icon="location-dot" en="Places you've been" bar><small><SayN en="of %{n} places in Coilà" /></small></SkTally>
          <SkTally icon="heart" en="Favourite places" /><SkTally icon="face-meh" en="Disliked places" />
        </section>
      </div>
    </div>
  ),
  detail: () => (
    <>
      <BackBar />
      <div className="dt-hero"><div className="dt-media" /></div>
      <div className="page page--wide place picker slab">
        <header className="place-head"><h1 className="me-name"><Word w={190} /></h1><p className="place-kind"><span><Word w={50} /></span></p><p className="me-user"><Word w={220} /></p><p className="me-facts place-hours" /></header>
        <SkBelow />
        <div className="flow-foot step-foot invite-foot"><SkButtons /></div>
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
        <div className="flow-foot step-foot invite-foot"><span className="big" data-down /></div>
      </div>
    </>
  ),
  // One drink of a visit. Being added or changed is only known from the address (AppPage.astro): both are written, app.css shows one.
  "visit-drink": () => (
    <div className="page visit-form">
      <div className="vf-row vf-place-row"><span className="vf-place"><span><Word w={110} /></span><Icon name="caret-down" /></span></div>
      <div className="vf-row vf-when">
        <span className="vf-pick" aria-disabled="true"><span><Word w={96} /></span><Icon name="chevron-down" size={14} /></span>
        <span className="vf-pick"><span><Word w={46} /></span><Icon name="chevron-down" size={14} /></span>
      </div>
      <div className="slab sit-go"><div className="segmented">
        <button type="button" tabIndex={-1}><Icon name="coffee-cup" size={17} /> <Say en="Sitting in" /></button><button type="button" tabIndex={-1}><Icon name="takeaway" size={19} /> <Say en="To go" /></button>
      </div></div>
      <div className="flow-foot step-foot vf-foot">
        <span className="big"><span><AddOrEdit add={<Say en="Add a coffee" fr="Ajouter un café" />} edit={<Say en="Update coffee" fr="Mettre à jour" />} /></span></span>
        <button type="button" className="step-cancel" tabIndex={-1}><Say en="cancel" fr="annuler" /></button>
      </div>
    </div>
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
        : kindOf(at) === "visit-drink" ? <div className="topbar-title"><AddOrEdit add={<Say en="Add a coffee" fr="Ajouter un café" />} edit={<Say en="Edit coffee" />} /></div>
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
