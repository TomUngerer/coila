import { useCallback, useState } from "react";
import { useCaps, useGolden, useIsEditor } from "@/api/caps";
import { useSetEditor } from "@/api/edits";
import { useLocationCount } from "@/api/locations";
import { useIsAdmin } from "@/api/me";
import { router } from "../router";
import { COLOURS, EDITOR_CHANGES, GOLD_INVITES, ROASTS, type CapColour } from "../../../convex/lib/caps";
import { beanName, beanNext, visitsOf } from "./beans";
import CoilaCap from "./CoilaCap";
import Button from "./Button";
import Cap from "./Cap";
import PressButton from "./PressButton";
import Sheet from "./Sheet";
import { friendlyError } from "./errors";
import { nf, t } from "./i18n";
import { toast } from "./toast";

/** In a row: how wide one is, and how far the next one lies from it. */
const SIZE = 46, STEP = 34;
/** How many of one colour its stack shows; the number under it says them all. */
const TALL = 10;

/** In a row, the most roasted first, as long as there's room for them all; then in stacks, one for each roast. */
function Pile({ caps }: { caps: { colour: CapColour }[] }) {
  const [room, setRoom] = useState(0);
  const watch = useCallback((el: HTMLSpanElement | null) => {
    if (!el) return;
    setRoom(el.clientWidth); // before it's drawn
    const o = new ResizeObserver(() => setRoom(el.clientWidth));
    o.observe(el);
    return () => o.disconnect();
  }, []);
  const stacks = COLOURS.map((colour) => ({ colour, held: caps.filter((c) => c.colour === colour) })).filter((x) => x.held.length);
  return (
    <span ref={watch} className="cap-room" aria-hidden="true">
      {!room ? null : SIZE + STEP * (caps.length - 1) <= room ? (
        <span className="cap-row">{caps.map((c, i) => <span key={i} style={{ width: STEP, marginTop: (i * 7) % 10 }}><Cap colour={c.colour} size={SIZE} turn={((i * 37) % 50) - 25} /></span>)}</span>
      ) : (
        <span className="cap-stacks">
          {stacks.map(({ colour, held }) => (
            <span key={colour} className="cap-stack">
              <span>{held.slice(0, TALL).reverse().map((c, i) => <span key={i} style={{ translate: `${((i * 5 + colour.length) % 4) - 1.5}px 0` }}><Cap colour={colour} size={SIZE} turn={36} /></span>)}</span>
              <b>{nf(held.length)}</b>
            </span>
          ))}
        </span>
      )}
    </span>
  );
}

/** Admins, on someone's profile: give them the Coilà bean, or take it back. */
function GiveCap({ userId, editor }: { userId: string; editor: boolean }) {
  const set = useSetEditor();
  const run = async () => {
    try {
      await set.mutateAsync({ user: userId, editor: !editor });
      toast(t(editor ? "Taken back. They haven't been told." : "Given. They'll be told."));
    } catch (e) {
      toast(friendlyError(e, t("Couldn't save. Try again.")), "error");
    }
  };
  return <Button variant="light" loading={set.isPending} onClick={run}>{t(editor ? "Take the Coilà bean back" : "Give the Coilà bean")}</Button>;
}

/** On a café's page: your bean for it. Nothing before the first visit. */
export function PlaceBean({ num, userId }: { num: number; userId: string }) {
  const { data = [] } = useCaps(userId);
  const bean = data.find((b) => b.num === num);
  if (!bean) return null;
  return <p className="card place-bean"><Cap colour={bean.colour} size={46} /><span className="cap-start"><b>{beanName(bean.colour)}</b><span className="muted">{beanNext(bean)}</span></span></p>;
}

/** The pile on a profile, one for each café. Someone with none has no pile; on your own, it says how to start one. */
export default function CapPile({ userId, username, own }: { userId: string; username?: string; own?: boolean }) {
  const { data: caps } = useCaps(userId);
  const { data: editor = false } = useIsEditor(userId);
  const { data: golden } = useGolden(userId);
  const gold = !!golden?.has;
  const { data: isAdmin } = useIsAdmin();
  const { data: cafes } = useLocationCount();
  const [open, setOpen] = useState(false);
  if (!caps || (!caps.length && !gold && !editor && !own && !isAdmin)) return null;
  const named = caps.filter((b) => b.num !== null).length;
  return (
    <>
      <PressButton className="card cap-pile" onClick={() => setOpen(true)}>
        {caps.length ? (
          <>
            <Pile caps={caps} />
            {gold ? <Cap colour="gold" size={SIZE} /> : null}
            {editor ? <CoilaCap size={SIZE} /> : null}
            <span className="cap-points"><b>{nf(caps.length)}</b> {own && cafes ? t("of %{n}", { n: nf(cafes) }) : t(caps.length === 1 ? "café" : "cafés")}</span>
            <span className="sr-only">{t(caps.length === 1 ? "%{n} coffee bean" : "%{n} coffee beans", { n: caps.length })}{gold ? `, ${beanName("gold")}` : ""}{editor ? `, ${t("The Coilà bean")}` : ""}</span>
          </>
        ) : editor && !own ? (
          <>
            <CoilaCap size={46} />
            <span className="cap-start"><b>{t("The Coilà bean")}</b><span className="muted">{t("Their corrections go live straight away")}</span></span>
          </>
        ) : gold ? (
          <>
            <Cap colour="gold" size={46} />
            <span className="cap-start"><b>{beanName("gold")}</b><span className="muted">{t(own ? "%{n} friends joined thanks to you" : "%{n} friends joined thanks to them", { n: GOLD_INVITES })}</span></span>
          </>
        ) : (
          <>
            <Cap colour="green" size={46} />
            <span className="cap-start"><b>{t(own ? "Collect coffee beans" : "No coffee beans yet")}</b><span className="muted">{t(own ? "One for each café you go to" : "Give the Coilà bean")}</span></span>
          </>
        )}
      </PressButton>
      <Sheet open={open} onClose={() => setOpen(false)} title={t("Coffee beans")}>
        <p>{t("One for each café you go to. It roasts as you go back: a visit a day counts, however many coffees you have.")}</p>
        <ul className="cap-list">
          {COLOURS.map((c) => c === "gold" ? null : <li key={c}><Cap colour={c} size={48} /><b>{beanName(c)}</b><span>{visitsOf(ROASTS[c])}</span></li>)}
        </ul>
        {named ? (
          <Button variant="light" className="cap-all" press={() => { setOpen(false); router.push(own ? "/me/beans" : `/@${username}/beans`); }}>
            {named === 1 ? t(own ? "See your café" : "See their café") : t(own ? "See your %{n} cafés" : "See their %{n} cafés", { n: nf(named) })}
          </Button>
        ) : null}
        {/* These two aren't for visits: friends brought in, and pages improved. */}
        <p className="cap-coila">
          <Cap colour="gold" size={52} />
          <span className="cap-start"><b>{beanName("gold")}</b><span className="muted">{gold ? t(own ? "%{n} friends joined thanks to you" : "%{n} friends joined thanks to them", { n: GOLD_INVITES }) : t("Once %{n} people you invited have joined and are your friends", { n: GOLD_INVITES })}{own && golden?.n ? <> <b>{t("%{n} so far", { n: golden.n })}</b></> : null}</span></span>
        </p>
        <p className="cap-coila">
          <CoilaCap size={52} />
          <span className="cap-start"><b>{t("The Coilà bean")}</b><span className="muted">{editor ? t(own ? "Your corrections go live straight away" : "Their corrections go live straight away") : t("After %{n} approved changes, we may give you this one: your corrections then go live straight away", { n: EDITOR_CHANGES })}</span></span>
        </p>
        {isAdmin && !own ? <GiveCap userId={userId} editor={editor} /> : null}
      </Sheet>
    </>
  );
}
