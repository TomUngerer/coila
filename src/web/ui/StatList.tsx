/** The six "Your stats" lists: drinks or places you had, favourited or disliked. */
import { useInfiniteQuery } from "@tanstack/react-query";
import { useDrinkCount } from "@/api/drinks";
import { useLocationCount } from "@/api/locations";
import { useTastes } from "@/api/tastes";
import { useUserFavouriteLocationsList } from "@/api/favourites/locations";
import { useUserDislikedLocationsList } from "@/api/dislikes/locations";
import { useUserVisitStats } from "@/api/visits/visit_stats";
import { api, q } from "@/lib/convex";
import { useAuth } from "@/providers/AuthProvider";
import useStrings from "@/constants/strings";
import BigButton from "./BigButton";
import { DrinkRow, LocationRow } from "./rows";
import { Empty, SkeletonList } from "./State";
import { Tally, TallyOf } from "./Tally";
import { t, nf } from "./i18n";
import { hasPage, placeName } from "./placePage";

type Kind = "drinks" | "locations";
const PAGE = 10;

export function ConsumedList({ kind }: { kind: Kind }) {
  const { userId } = useAuth();
  const { language } = useStrings();
  const { data: stats, isPending } = useUserVisitStats(userId);
  const ids: number[] = ((kind === "drinks" ? stats?.consumedDrinkIds : stats?.visitedLocationIds) ?? []).map(Number);
  const pages = useInfiniteQuery({
    queryKey: ["stats", kind, userId, language, ids.join(",")],
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const slice = ids.slice(pageParam * PAGE, pageParam * PAGE + PAGE);
      const data = await (kind === "drinks" ? q(api.catalog.drinksByIds, { ids: slice, language }) : q(api.places.locationListByIds, { ids: slice, language }));
      return { data: (data as any[]) ?? [], next: (pageParam + 1) * PAGE < ids.length ? pageParam + 1 : undefined };
    },
    getNextPageParam: (p) => p.next,
    enabled: !!stats,
  });
  const drinkCount = useDrinkCount().data, placeCount = useLocationCount().data;
  const total = kind === "drinks" ? drinkCount : placeCount;
  const had = kind === "drinks" ? stats?.totalUniqueDrinks ?? 0 : stats?.totalUniqueLocations ?? 0;
  const items = pages.data?.pages.flatMap((p) => p.data) ?? [];
  return (
    <List
      loading={isPending || pages.isPending}
summary={total ? <TallyOf icon={kind === "drinks" ? "coffee-cup" : "location-dot"} n={had} total={total} percent of={kind === "drinks" ? t("of %{n} coffees in Coilà", { n: nf(total) }) : t("of %{n} places in Coilà", { n: nf(total) })} /> : null}
      items={items}
      kind={kind}
      empty={kind === "drinks" ? t("You haven't logged a coffee yet.") : t("You haven't checked in anywhere yet.")}
      more={pages.hasNextPage ? <BigButton tone="grey" loading={pages.isFetchingNextPage} onClick={() => pages.fetchNextPage()}>{t("Load more")}</BigButton> : null}
    />
  );
}

/** Coffees you rated, each at its café. */
export function TasteList({ liked }: { liked: boolean }) {
  const { userId } = useAuth();
  const { data = [], isPending } = useTastes(userId, 999);
  const rows = data.filter((x) => x.liked === liked);
  if (isPending) return <div className="page page--wide picker stat-list"><SkeletonList rows={5} /></div>;
  return (
    <div className="page page--wide picker stat-list">
      {rows.length ? (
        <>
          <Tally icon={liked ? "heart" : "face-meh"} n={rows.length} />
          <ul className="list list--cards">{rows.map((x) => <li key={x.id}><DrinkRow drink={x.drink} note={placeName(x.location)} href={`/drinks/${x.drink.id}`} /></li>)}</ul>
        </>
      ) : <Empty title={t(liked ? "No favourite coffees yet. Open a coffee you've had and tap the heart next to the café." : "Nothing here yet. Open a coffee you've had and tap “Not for me” next to the café.")} />}
    </div>
  );
}

export function LikedList({ mode }: { mode: "favourite" | "disliked" }) {
  const { userId } = useAuth();
  // Both hooks, always (rules of hooks): the one this page shows is used.
  const all = { favourite: useUserFavouriteLocationsList(userId, 999), disliked: useUserDislikedLocationsList(userId, 999) };
  const { data = [], isPending } = all[mode] as { data?: any[]; isPending: boolean };
  const total = useLocationCount().data;
  const items = data.map((x: any) => x.location).filter(Boolean);
  return (
    <List
      loading={isPending}
      summary={items.length && total ? <Tally icon={mode === "favourite" ? "heart" : "face-meh"} n={items.length} of={t("of %{total} %{noun}", { total: nf(total), noun: t("places") })} /> : null}
      items={items}
      kind="locations"
      empty={t(mode === "favourite" ? "No favourite places yet. Tap the heart on a place to add it." : "No disliked places. Use “Not for me” on a place to hide it from suggestions.")}
    />
  );
}

function List({ loading, summary, items, kind, empty, more }: { loading: boolean; summary: React.ReactNode; items: any[]; kind: Kind; empty: string; more?: React.ReactNode }) {
  if (loading) return <div className="page page--wide picker stat-list"><SkeletonList rows={5} /></div>;
  return (
    <div className="page page--wide picker stat-list">
      {summary}
      {items.length ? (
        <ul className="list list--cards">
          {items.map((it) => <li key={it.id}>{kind === "drinks" ? <DrinkRow drink={it} href={`/drinks/${it.id}`} /> : <LocationRow location={it} href={hasPage(it.id) ? `/places/${it.id}` : undefined} />}</li>)}
        </ul>
      ) : <Empty title={empty} />}
      {more}
    </div>
  );
}
