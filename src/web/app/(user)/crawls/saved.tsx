import { useInfiniteCrawlListByIds } from "@/api/crawls";
import { useMeFavouriteCrawlsIds } from "@/api/favourites/crawls";
import { CrawlPages } from "../../../ui/crawl";
import { Empty } from "../../../ui/State";
import { t } from "../../../ui/i18n";

export default function SavedCrawls() {
  const { data: ids } = useMeFavouriteCrawlsIds(999);
  return <CrawlPages query={useInfiniteCrawlListByIds((ids as number[]) ?? [])} empty={<Empty title={t("Nothing saved yet.")}>{t("Tap the bookmark on a coffee crawl to save it here.")}</Empty>} />;
}
