import { useInfiniteCrawlList } from "@/api/crawls";
import { CrawlPages } from "../../../ui/crawl";
import { Empty } from "../../../ui/State";
import { t } from "../../../ui/i18n";

export default function AllCrawls() {
  return <CrawlPages query={useInfiniteCrawlList(8)} empty={<Empty title={t("No coffee crawls yet.")} />} />;
}
