import { useInfiniteCrawlListByUserId } from "@/api/crawls";
import { useAuth } from "@/providers/AuthProvider";
import { Link } from "../../../router";
import { CrawlPages } from "../../../ui/crawl";
import { Empty } from "../../../ui/State";
import { t } from "../../../ui/i18n";

export default function CreatedCrawls() {
  const { userId } = useAuth();
  return <CrawlPages query={useInfiniteCrawlListByUserId(userId)} empty={<Empty title={t("You haven't planned a coffee crawl yet.")} action={<Link href="/crawls/new" className="btn btn--small">{t("Plan a coffee crawl")}</Link>} />} />;
}
