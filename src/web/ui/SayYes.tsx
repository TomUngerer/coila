import { useState } from "react";
import { useJoin, useOutings } from "@/api/outings";
import Button from "./Button";
import Sheet from "./Sheet";
import { friendlyError } from "./errors";
import { at, t } from "./i18n";
import { toast } from "./toast";

/**
 * "I'm coming". Expected somewhere else already: it asks first, since whoever's there hears you aren't coming.
 * Put `sheet` anywhere next to the button.
 */
export function useSayYes(onDone?: () => void) {
  const { data } = useOutings();
  const join = useJoin();
  const [host, setHost] = useState<string | null>(null);
  const other = data?.plans.find((p) => p.going && p.host_id !== host);
  const go = async (id: string) => {
    try { await join.mutateAsync(id); onDone?.(); } catch (e) { toast(friendlyError(e, t("Couldn't send. Try again.")), "error"); }
    setHost(null);
  };
  const say = (id: string) => (data?.plans.some((p) => p.going && p.host_id !== id) ? setHost(id) : void go(id));
  const sheet = (
    <Sheet open={!!host && (!!other || join.isPending)} onClose={() => setHost(null)} title={t("Change of plan?")}>
      <p>{t("%{who} is expecting you %{at}, and will be told you're not coming.", { who: other?.host_name ?? `@${other?.host}`, at: at(other?.place.name ?? "") })}</p>
      <div className="btn-row">
        <Button variant="light" press={() => setHost(null)}>{t("No, I'm still going")}</Button>
        <Button loading={join.isPending} onClick={() => { if (host) void go(host); }}>{t("Yes, change")}</Button>
      </div>
    </Sheet>
  );
  return { say, busy: join.isPending, sheet };
}
