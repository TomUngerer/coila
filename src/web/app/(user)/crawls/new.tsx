import { useInsertCrawl } from "@/api/crawls";
import { router } from "../../../router";
import CrawlForm from "../../../ui/CrawlForm";
import { useCrawlDraft } from "../../../ui/crawlDraft";
import { toast } from "../../../ui/toast";
import { t } from "../../../ui/i18n";

export default function NewCrawl() {
  const [draft, set, clear] = useCrawlDraft("crawl-new");
  const insert = useInsertCrawl();
  return (
    <CrawlForm
      draft={draft}
      set={set}
      submitLabel={t("Create coffee crawl")}
      busy={insert.isPending}
      onCancel={() => { clear(); router.back(); }}
      onSubmit={async (data) => {
        const res: any = await insert.mutateAsync(data);
        clear();
        toast(t("Coffee crawl created"));
        const id = res?.id ?? res;
        typeof id === "number" ? router.replace(`/crawls/${id}`) : router.back();
      }}
    />
  );
}
