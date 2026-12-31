import { useCrawl, useUpdateCrawl } from "@/api/crawls";
import { router, useLocalSearchParams } from "../../../../router";
import CrawlForm from "../../../../ui/CrawlForm";
import { useCrawlDraft } from "../../../../ui/crawlDraft";
import { Empty, Loading } from "../../../../ui/State";
import { toast } from "../../../../ui/toast";
import { t } from "../../../../ui/i18n";

export default function EditCrawl() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: crawl, isPending } = useCrawl(Number(id));
  const [draft, set, clear] = useCrawlDraft(`crawl-${id}`, crawl);
  const update = useUpdateCrawl();
  if (isPending) return <Loading />;
  if (!crawl) return <div className="page"><Empty page title={t("This coffee crawl no longer exists.")} /></div>;
  return (
    <CrawlForm
      draft={draft}
      set={set}
      submitLabel={t("Save changes")}
      busy={update.isPending}
      onCancel={() => { clear(); router.back(); }}
      onSubmit={async (data) => {
        await update.mutateAsync({ id: Number(id), ...data });
        clear();
        toast(t("Crawl updated"));
        router.back();
      }}
    />
  );
}
