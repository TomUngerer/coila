import { useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { fr } from "date-fns/locale";
import { useCrawl, useDeleteCrawl } from "@/api/crawls";
import { useIsCrawlFavourited, useToggleUserFavouriteCrawl } from "@/api/favourites/crawls";
import { useLocationListByIds } from "@/api/locations";
import { useLocationIsOpen } from "@/api/locations/location_status";
import { haversineDistance, walkingTimeInMinutes } from "@/helpers/distance";
import { useAuth } from "@/providers/AuthProvider";
import useStrings from "@/constants/strings";
import { Link, router, Screen, useLocalSearchParams } from "../../../../router";
import Avatar from "../../../../ui/Avatar";
import Button from "../../../../ui/Button";
import PlaceLink from "../../../../ui/PlaceLink";
import Icon from "../../../../ui/Icon";
import Sheet from "../../../../ui/Sheet";
import { Hero, HeroAction } from "../../../../ui/detail";
import { Empty, Loading } from "../../../../ui/State";
import { toast } from "../../../../ui/toast";
import { t } from "../../../../ui/i18n";

/** One crawl: its route, stop by stop, with the walk between. */
export default function CrawlPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const num = Number(id);
  const { userId } = useAuth();
  const { language } = useStrings();
  const { data: crawl, isPending } = useCrawl(num);
  const { data: stops = [] } = useLocationListByIds(crawl?.location_ids ?? []);
  const { isFavourited, isLoading: favBusy } = useIsCrawlFavourited(num);
  const fav = useToggleUserFavouriteCrawl();
  const del = useDeleteCrawl();
  const [confirm, setConfirm] = useState(false);

  if (!isPending && !crawl) return <><Screen options={{ title: "Coffee crawl" }} /><div className="page"><Empty page title={t("This coffee crawl no longer exists.")} action={<Link href="/crawls" className="btn btn--small">{t("All coffee crawls")}</Link>} /></div></>;
  const mine = crawl?.creator_id === userId;
  const destroy = () => del.mutate(num, { onSuccess: () => { toast(t("Crawl deleted")); router.replace("/crawls"); } });

  return (
    <>
      <Screen options={{ headerShown: false, title: crawl?.title ?? t("Coffee crawl") }} />
      <Hero
        src={crawl?.image || "/assets/images/crawls_hero_default.jpg"}
        actions={crawl ? (mine ? (
          <>
            <HeroAction icon="pen" label={t("Edit crawl")} onClick={() => router.push(`/crawls/${id}/edit`)} />
            <HeroAction icon="trash" label={t("Delete crawl")} onClick={() => setConfirm(true)} />
          </>
        ) : (
          <HeroAction icon="bookmark" label={t(isFavourited ? "Remove from saved" : "Save crawl")} pressed={isFavourited} tone="tint" disabled={favBusy || fav.isPending} onClick={() => fav.mutate({ crawlId: num, isFavourite: isFavourited })} />
        )) : null}
      />
      {isPending || !crawl ? <Loading /> : (
        <div className="page detail">
          <header className="detail-head">
            <h1 className="detail-title">{crawl.title}</h1>
            {crawl.description ? <p className="detail-sub">{crawl.description}</p> : null}
          </header>
          <ol className="route" aria-label={t("Stops")}>
            {(stops as any[]).map((loc, i) => <Stop key={loc.id} loc={loc} i={i} next={(stops as any[])[i + 1]} />)}
          </ol>
          <footer className="row crawl-by">
            {crawl.user ? (mine ? <span className="bold">{t("Created by you")}</span> : <><span>{t("Created by")}</span><Avatar userId={crawl.user.user_id} size={36} /><Link href={`/@${crawl.user.username}`} className="bold">@{crawl.user.username}</Link></>) : null}
            {crawl.created_at ? <span className="muted">{formatDistanceToNow(new Date(crawl.created_at), { addSuffix: true, locale: language === "fr" ? fr : undefined })}</span> : null}
          </footer>
        </div>
      )}
      <Sheet open={confirm} onClose={() => setConfirm(false)} title={t("Delete this crawl?")}>
        <p>{t("It will disappear for everyone who saved it too.")}</p>
        <div className="btn-row">
          <Button variant="light" press={() => setConfirm(false)}>{t("Cancel")}</Button>
          <Button variant="danger" loading={del.isPending} onClick={destroy}>{t("Delete")}</Button>
        </div>
      </Sheet>
    </>
  );
}

function Stop({ loc, i, next }: { loc: any; i: number; next?: any }) {
  const s: any = useLocationIsOpen(loc.id);
  const minutes = next ? walkingTimeInMinutes(haversineDistance({ latitude: loc.latitude, longitude: loc.longitude }, { latitude: next.latitude, longitude: next.longitude })) : 0;
  return (
    <li className="stop">
      <span className="stop-num" aria-hidden="true">{i + 1}</span>
      <div className="stop-body">
        <PlaceLink id={loc.id} className="stop-name">{loc.name}</PlaceLink>
        {!s.isLoading ? (
          <p className="small">
            <span className={s.isOpen ? "open" : "muted"}>{s.isOpen ? `Open${s.closingSoon ? " · closing soon" : ""}` : `Closed${s.openingSoon ? " · opening soon" : ""}`}</span>
          </p>
        ) : null}
      </div>
      {next ? <p className="walk"><Icon name="person-walking" /> {Math.max(1, Math.round(minutes))} min walk</p> : null}
    </li>
  );
}
