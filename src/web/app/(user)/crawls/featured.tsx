import { useInfiniteFeaturedCrawls } from "@/api/crawls";
import { CrawlPages } from "../../../ui/crawl";
import { Empty } from "../../../ui/State";
import { t } from "../../../ui/i18n";

export default function FeaturedCrawls() {
  return <CrawlPages query={useInfiniteFeaturedCrawls()} empty={<Empty title={t("No featured coffee crawls yet.")} />} />;
}
