import { useCrawlList, useCrawlListByIds, useCrawlListByUserId, useFeaturedCrawls } from "@/api/crawls";
import { useMeFavouriteCrawlsIds } from "@/api/favourites/crawls";
import { useAuth } from "@/providers/AuthProvider";
import { Link } from "../../../router";
import Icon from "../../../ui/Icon";
import { CrawlCard, Shelf } from "../../../ui/crawl";
import { t } from "../../../ui/i18n";

const Skeleton = ({ large }: { large?: boolean }) => <div className="shelf-track" aria-busy="true"><div className={`skeleton crawl-card crawl-card--${large ? "large" : "small"}`} /><div className={`skeleton crawl-card crawl-card--${large ? "large" : "small"}`} /></div>;

/** Crawls: featured routes, your own, saved ones and the community's. */
export default function Crawls() {
  const { userId } = useAuth();
  const featured = useFeaturedCrawls(5);
  const mine = useCrawlListByUserId(userId || null, 4);
  const savedIds = useMeFavouriteCrawlsIds(4);
  const saved = useCrawlListByIds((savedIds.data as number[]) ?? []);
  const all = useCrawlList(5, false);
  const list = (q: any, size: "large" | "small" = "small") => (q.data?.length ? q.data.map((c: any) => <CrawlCard key={c.id} crawl={c} size={size} />) : null);

  return (
    <div className="page page--wide stack-lg">
      <Shelf title={t("Featured")} href="/crawls/featured" empty={featured.isPending ? <Skeleton large /> : <p className="muted">{t("No featured coffee crawls yet.")}</p>}>{list(featured, "large")}</Shelf>
      <Shelf title={t("Created by you")} href="/crawls/created" empty={mine.isPending ? <Skeleton /> : (
        <Link href="/crawls/new" className="slot slot--card"><Icon name="plus" size={24} /> {t("Plan your first crawl")}</Link>
      )}>{list(mine)}</Shelf>
      <Shelf title={t("Saved")} href="/crawls/saved" empty={saved.isPending && savedIds.data?.length ? <Skeleton /> : <p className="muted">{t("Tap the bookmark on a coffee crawl to save it here.")}</p>}>{list(saved)}</Shelf>
      <Shelf title={t("From the community")} href="/crawls/all" empty={all.isPending ? <Skeleton /> : null}>{list(all)}</Shelf>
    </div>
  );
}
