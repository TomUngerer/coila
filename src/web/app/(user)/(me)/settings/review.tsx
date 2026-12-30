import { useEffect, useRef, useState } from "react";
import { formatDistance } from "date-fns";
import { fr } from "date-fns/locale";
import { useReview, useSetStopped, useToReview, type EditValue, type ToReview } from "@/api/edits";
import { useAttributes } from "@/api/attributes/attributes";
import { useIsAdmin } from "@/api/me";
import useStrings from "@/constants/strings";
import formatOpeningDays from "@/helpers/formatOpeningDays";
import { Link, router, useLocalSearchParams } from "../../../../router";
import { CAPS, COLOURS, type CapColour } from "../../../../../../convex/lib/caps";
import Button from "../../../../ui/Button";
import Cap from "../../../../ui/Cap";
import { TextField } from "../../../../ui/Field";
import Icon from "../../../../ui/Icon";
import Sheet from "../../../../ui/Sheet";
import { Empty, ErrorNotice, SkeletonList } from "../../../../ui/State";
import { friendlyError } from "../../../../ui/errors";
import { mapsUrl } from "../../../../ui/mapsUrl";
import { nf, t } from "../../../../ui/i18n";
import { toast } from "../../../../ui/toast";

/** Admins: what members suggested, and what they added, to approve or not. */
export default function Review() {
  const { data: isAdmin, isPending: asking } = useIsAdmin();
  const { data = [], isPending, isFetchedAfterMount, error, refetch } = useToReview();
  // From a notification: that change, or its page if it's been dealt with since. Once, on a fresh list.
  const { kind, num } = useLocalSearchParams<{ kind?: string; num?: string }>();
  const went = useRef(false);
  useEffect(() => {
    if (went.current || !isAdmin || !isFetchedAfterMount || error || !num || (kind !== "place" && kind !== "drink")) return;
    went.current = true;
    const e = data.find((x) => x.kind === kind && x.num === Number(num));
    if (e) document.getElementById(`review-${e.id}`)?.scrollIntoView({ block: "start" });
    else router.replace(`/${kind}s/${Number(num)}`);
  }, [isAdmin, isFetchedAfterMount, error, data, kind, num]);
  if (asking || isPending) return <div className="page"><SkeletonList /></div>;
  if (error) return <div className="page"><ErrorNotice error={error} retry={refetch} /></div>;
  if (!isAdmin) return <div className="page"><Empty title={t("Only admins can see this.")} /></div>;
  if (!data.length) return <div className="page"><Empty icon={<Icon name="check" size={28} />} title={t("Nothing to review")}>{t("Suggested changes, and places and coffees added by members, show up here.")}</Empty></div>;
  return <div className="page slab reviews">{data.map((e) => <Card key={`${e.id} ${e.at} ${e.had}`} e={e} />)}</div>;
}

function Card({ e }: { e: ToReview }) {
  const { language } = useStrings();
  const review = useReview();
  const stop = useSetStopped();
  const [asking, setAsking] = useState<"refuse" | "remove" | "ban" | null>(null);
  const [reason, setReason] = useState("");
  // They already have one for it that day: only a better one counts, so nothing else can be picked.
  const least = e.had ? CAPS[e.had] : 0;
  const [cap, setCap] = useState<CapColour | null>(e.cap && CAPS[e.cap] > least ? e.cap : null);
  const page = `/${e.kind === "place" ? "places" : "drinks"}/${e.num}`;
  const run = async (x: Parameters<typeof review.mutateAsync>[0], done: string) => {
    try {
      await review.mutateAsync(x);
      toast(done);
    } catch (err) {
      toast(friendlyError(err, t("Couldn't save. Try again.")), "error");
    }
    setAsking(null);
  };
  /** Stopped first: what they added may have to stay (someone has been there since), but they add no more. */
  const stopToo = async (x: Parameters<typeof review.mutateAsync>[0]) => {
    try {
      await stop.mutateAsync({ user: e.user_id, stopped: true });
    } catch (err) {
      return toast(friendlyError(err, t("Couldn't save. Try again.")), "error");
    }
    await run(x, t("Done. @%{name} can't edit any more", { name: e.username ?? "" }));
  };
  const busy = review.isPending || stop.isPending;
  // Shown as one line: where the address now puts it on the map.
  const to = Object.fromEntries(e.changes.map((c) => [c.field, c.to]));
  const moved = typeof to.latitude === "number" || typeof to.longitude === "number";
  const changes = e.changes.filter((c) => c.field !== "latitude" && c.field !== "longitude");
  return (
    <article className="review" id={`review-${e.id}`}>
      <header>
        <h2>{e.name ? <Link href={page}>{e.name}</Link> : t("This was deleted")}</h2>
        <p className="muted">
          {t(e.menu ? "What they serve" : e.added ? (e.kind === "place" ? "New place" : "New coffee") : e.kind === "place" ? "Place" : "Coffee")}
          {e.username ? <> · <Link href={`/@${e.username}`}>@{e.username}</Link></> : null}
          {" · "}{e.live ? <>{t("already live")} · </> : null}{formatDistance(new Date(e.created_at), new Date(), { addSuffix: true, locale: language === "fr" ? fr : undefined })}
        </p>
      </header>
      {e.menu?.length ? (
        <dl>
          {[false, true].map((gone) => {
            const drinks = e.menu!.filter((d) => d.gone === gone);
            return drinks.length ? <div key={String(gone)}><dt>{t(gone ? "Taken off" : "Added")}</dt><dd>{drinks.map((d, i) => <span key={d.num}>{i ? ", " : ""}<Link href={`/drinks/${d.num}`}>{d.name}</Link></span>)}</dd></div> : null;
          })}
        </dl>
      ) : null}
      {changes.length || moved ? (
        <dl>
          {changes.map((c) => (
            <div key={c.field}>
              <dt>{t(c.field === "attributes" && e.kind === "place" ? "Amenities" : LABEL[c.field] ?? c.field)}</dt>
              <dd>
                <del><Shown field={c.field} x={c.from} /></del>
                <ins><Shown field={c.field} x={c.to} /></ins>
                {c.now ? <p className="review-now">{t("Changed since. Now:")} <Shown field={c.field} x={c.now.value} /></p> : null}
              </dd>
            </div>
          ))}
          {moved ? <div><dt>{t("Position")}</dt><dd>{typeof to.latitude === "number" && typeof to.longitude === "number" ? <a className="link" href={mapsUrl(e.name ?? "", to.latitude, to.longitude)} target="_blank" rel="noreferrer">{t("Open in a map")}</a> : t("Moved on the map")}</dd></div> : null}
        </dl>
      ) : null}
      {e.name ? (
        <div className="cap-pick" role="group" aria-label={t("Coffee bean")}>
          {COLOURS.map((c) => (
            <button key={c} type="button" aria-pressed={cap === c} disabled={CAPS[c] <= least} aria-label={t(CAPS[c] === 1 ? "%{p} point" : "%{p} points", { p: CAPS[c] })} onClick={() => setCap(cap === c ? null : c)}>
              <Cap colour={c} print={CAPS[c]} size={46} />
            </button>
          ))}
          <p className="muted small">{e.had ? t("They already have a %{p}-point bean for this. A better one replaces it.", { p: least }) : cap ? t("Tap to change it, tap again for none.") : t("No bean")}</p>
        </div>
      ) : null}
      <div className="review-acts">
        {e.canStop ? <Button variant="danger" disabled={busy} onClick={() => setAsking("ban")}>{t("Ban")}</Button> : null}
        <Button variant="light" disabled={busy} onClick={() => setAsking(e.added ? "remove" : "refuse")}>{t(e.live ? "Undo" : "Refuse")}</Button>
        <Button loading={review.isPending && !asking} disabled={busy} onClick={() => run({ id: e.id, act: "approve", at: e.at, cap }, t("Approved"))}>{t("Approve")}</Button>
      </div>
      <Sheet open={asking === "refuse"} onClose={() => setAsking(null)} title={t(e.live ? "Undo these changes?" : "Reject this change?")}>
        <TextField label={t("Why?")} hint={t("Optional")} value={reason} maxLength={200} onChange={(x) => setReason(x.target.value)} autoComplete="off" />
        <p className="muted small">{t("They'll get a notification with your reason.")}</p>
        <div className="btn-row">
          <Button variant="light" press={() => setAsking(null)}>{t("Cancel")}</Button>
          <Button loading={review.isPending} onClick={() => run({ id: e.id, act: "refuse", reason }, t(e.live ? "Undone" : "Change rejected"))}>{t(e.live ? "Undo" : "Refuse")}</Button>
        </div>
      </Sheet>
      <Sheet open={asking === "remove"} onClose={() => setAsking(null)} title={e.menu ? t("Undo these changes?") : t("Remove %{name}?", { name: e.name ?? "" })}>
        <p>{t(e.menu ? "The list goes back to what it was. The place stays." : "It disappears for everyone. This can't be undone.")}</p>
        <div className="btn-row">
          <Button variant="light" press={() => setAsking(null)}>{t("Cancel")}</Button>
          <Button loading={review.isPending} onClick={() => run({ id: e.id, act: "remove" }, t(e.menu ? "Undone" : "Removed"))}>{t(e.menu ? "Undo" : "Remove")}</Button>
        </div>
      </Sheet>
      <Sheet open={asking === "ban"} onClose={() => setAsking(null)} title={t("Ban @%{name}?", { name: e.username ?? "" })}>
        <p>{t("They can't add or correct places and coffees any more, and this one is refused. They can still log coffees, and they aren't told.")}</p>
        <p className="muted small">{t("You can undo it in Settings, under Stopped edits.")}</p>
        <div className="btn-row">
          <Button variant="light" press={() => setAsking(null)}>{t("Cancel")}</Button>
          <Button variant="danger" loading={busy} onClick={() => stopToo({ id: e.id, act: e.added ? "remove" : "refuse" })}>{t("Ban")}</Button>
        </div>
      </Sheet>
    </article>
  );
}

const LABEL: Record<string, string> = {
  name: "Name", type: "Type", address: "Street address", postcode: "Postcode", city: "City", wifi: "Wifi password", website: "Website", instagram: "Instagram",
  attributes: "Good to know", opening: "Opening hours", 
};

function Amenities({ ids }: { ids: number[] }) {
  const { data = [] } = useAttributes();
  return <>{data.filter((a) => ids.includes(a.id)).map((a) => t(a.name)).join(", ")}</>;
}

function Shown({ field, x }: { field: string; x: EditValue }) {
  const { getString } = useStrings();
  if (x === null || (Array.isArray(x) && !x.length)) return <span className="muted">{t("empty")}</span>;
  if (field === "attributes") return <Amenities ids={x as number[]} />;
  if (Array.isArray(x)) return <>{(x as Exclude<typeof x, number[]>).map((h, i) => <span key={i} className="review-hours">{formatOpeningDays(h.days, getString)} {h.open_time.slice(0, 5)} – {h.close_time.slice(0, 5)}</span>)}</>;
  return <>{x}</>;
}
