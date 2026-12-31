/** Pieces shared by the drink, place and profile pages. */
import { Fragment, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { ago } from "./ago";
import { fr } from "date-fns/locale";
import { useAttributeByIds, type Attribute } from "@/api/attributes/attributes";
import useStrings from "@/constants/strings";
import { Link, router } from "../router";
import PressButton from "./PressButton";
import Avatar from "./Avatar";
import Button from "./Button";
import Icon from "./Icon";
import PlaceLink from "./PlaceLink";
import { notAPlace } from "./placePage";
import Sheet from "./Sheet";
import { useSlant } from "./slant";
import { t } from "./i18n";

/** Moves the hero's picture at 40% of the scroll speed, so it drifts behind the page. */
function useParallax() {
  const layer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const el = layer.current;
      if (!el) return;
      const top = el.parentElement!.getBoundingClientRect().top;
      el.style.transform = top < 0 ? `translate3d(0, ${-top * 0.4}px, 0)` : "";
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    addEventListener("scroll", onScroll, { passive: true });
    update();
    return () => { removeEventListener("scroll", onScroll); cancelAnimationFrame(frame); };
  }, []);
  return layer;
}

/** The picture at the top of a drink or place page; `media` replaces the image (the place map). */
export function Hero({ src, media, actions, children }: { src?: string; media?: ReactNode; actions?: ReactNode; children?: ReactNode }) {
  const layer = useParallax();
  return (
    <>
      {/* Sticky and zero-height: the buttons ride over the hero, then stay at the top as the page scrolls. */}
      <div className="hero-bar">
        <div className="hero-bar-inner">
          <button type="button" className="icon-btn icon-btn--dark" aria-label={t("Back")} onClick={router.back}><Icon name="arrow-left" /></button>
          <div className="row" style={{ gap: 8 }}>{actions}</div>
        </div>
      </div>
      <div className="hero">
        <div className="hero-layer" ref={layer}>{media ?? <img className="hero-img" src={src} alt="" />}</div>
        {children}
      </div>
    </>
  );
}

/**
 * A round button for the hero bar (been here, edit). With `text`, a pill with its word ("Like"), folded to the icon once chosen
 * or scrolled. Choosing it plays its move (the heart bursts, the face shakes its head); `gone`, it slides shut.
 */
export function HeroAction({ icon, label, text, onClick, pressed, tone, disabled, gone }: { icon: string; label: string; text?: string; onClick: () => void; pressed?: boolean; tone?: "red" | "tint" | "tick"; disabled?: boolean; gone?: boolean }) {
  const [tapped, setTapped] = useState(false); // not for one already chosen when the page opens
  const tap = () => { setTapped(true); onClick(); };
  return (
    <button type="button" className={`icon-btn icon-btn--dark ${text ? "hero-pill" : ""}`} data-tone={pressed ? tone : undefined} aria-label={label} aria-pressed={pressed} title={label} onClick={tap} disabled={disabled} data-pop={(pressed && tapped) || undefined} data-gone={gone || undefined} inert={gone}>
      <Icon name={icon} size={18} />{text ? <span aria-hidden="true">{text}</span> : null}
    </button>
  );
}

/** True once the page has scrolled past `px`. */
function useScrolled(px: number) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const update = () => setScrolled(scrollY > px);
    addEventListener("scroll", update, { passive: true });
    update();
    return () => removeEventListener("scroll", update);
  }, [px]);
  return scrolled;
}

/**
 * The top of a drink or place page: Back and `actions`, which stay in the corners. With `picture`, a slanted one under them
 * (a place's map, `media`), drifting behind the page as it scrolls, while its slant turns like Me's.
 */
export function DetailTop({ picture, media, actions }: { picture?: boolean; media?: ReactNode; actions?: ReactNode }) {
  const layer = useParallax();
  const { head } = useSlant();
  const scrolled = useScrolled(24);
  return (
    <>
      <div className="hero-bar hero-bar--light" data-scrolled={scrolled || undefined}>
        <div className="hero-bar-inner">
          <button type="button" className="icon-btn icon-btn--dark" aria-label={t("Back")} onClick={router.back}><Icon name="arrow-left" size={18} /></button>
          <div className="row" style={{ gap: 8 }}>{actions}</div>
        </div>
      </div>
      {picture ? <div className="dt-hero" ref={head as RefObject<HTMLDivElement | null>}><div className="dt-media"><div className="hero-layer" ref={layer}>{media}</div></div></div> : <div className="dt-bare" />}
    </>
  );
}

export function Card({ title, icon, children, className = "" }: { title?: ReactNode; icon?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card stack-sm ${className}`}>
      {title ? <h2 className="card-title">{icon}{title}</h2> : null}
      {children}
    </section>
  );
}

/** Big numbers in a row: "Total logs 12 · Unique 5 · Yours 2". */
/** `press`: a figure that opens its details, and what the button is called. */
export function Stats({ items, tight }: { items: { label: ReactNode; value: ReactNode; icon?: ReactNode; press?: { name: string; run: () => void; off?: boolean } }[]; tight?: boolean }) {
  return (
    <dl className={tight ? "stats stats--tight" : "stats"}>
      {items.map((s, i) => (
        <div key={i} className="stat">
          {s.icon ? <span className="stat-icon" aria-hidden="true">{s.icon}</span> : null}
          <dt>{s.label}</dt>
          <dd>{s.value}{s.press ? <PressButton className="stat-press" aria-label={s.press.name} disabled={s.press.off} onClick={s.press.run} /> : null}</dd>
        </div>
      ))}
    </dl>
  );
}

/** What it offers; tapping one says what it means, in a sheet over the page. `children`: a chip of your own, first. */
export function Amenities({ ids, links = [], children }: { ids: number[]; links?: ReactNode[]; children?: ReactNode }) {
  const { data } = useAttributeByIds(ids ?? []);
  const [open, setOpen] = useState<Attribute | null>(null);
  const first = links.filter(Boolean); // a place's website, phone…: two or more get their own line, one alone goes beside the tags
  if (!data?.length && !children && !first.length) return null;
  return (
    <>
    {first.length > 1 ? <div className="amenities amenities-links">{first.map((x, i) => <Fragment key={i}>{x}</Fragment>)}</div> : null}
    {data?.length || children || first.length === 1 ? <ul className="row-wrap amenities" aria-label={t("Amenities")}>
      {first.length === 1 ? <li>{first[0]}</li> : null}
      {children ? <li>{children}</li> : null}
      {(data ?? []).map((a) => (
        <li key={a.id}>
          <button type="button" className="chip" aria-haspopup="dialog" aria-expanded={open?.id === a.id} onClick={() => setOpen(a)}>
            <Icon name={a.icon || "question"} /> {t(a.name)}
          </button>
        </li>
      ))}
    </ul> : null}
    <Sheet open={!!open} onClose={() => setOpen(null)}>
      {open ? (
        <div className="amenity">
          <button type="button" className="icon-btn" aria-label={t("Close")} onClick={() => setOpen(null)}><Icon name="xmark" /></button>
          <Icon name={open.icon || "question"} />
          <h2 className="detail-title" id="sheet-title">{t(open.name)}</h2>
          {open.description ? <p className="muted">{t(open.description)}</p> : null}
          <Button variant="light" press={() => setOpen(null)}>{t("OK")}</Button>
        </div>
      ) : null}
    </Sheet>
    </>
  );
}

/** "@sam had one at Café du Port · 2 hours ago". */
export function Activity({ log }: { log: any }) {
  const { getString, language } = useStrings();
  const u = log.visit?.user;
  const loc = log.visit?.location;
  return (
    <li className="activity">
      <Avatar userId={u?.user_id} size={40} />
      <p>
        {u ? <Link href={`/@${u.username}`} className="bold">{u.username}</Link> : t("Someone")} {getString("drink.recent_activities.drank")}
        {loc ? notAPlace(loc.id) ? <> {notAPlace(loc.id)}</> : <> {getString("drink.recent_activities.at")} <PlaceLink id={loc.id} className="bold">{loc.name}</PlaceLink></> : null}
        {" "}<span className="activity-time">· {ago(log.timestamp)}</span>
      </p>
    </li>
  );
}
