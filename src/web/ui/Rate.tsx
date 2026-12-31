import { useState } from "react";
import { useRate } from "@/api/tastes";
import { friendlyError } from "./errors";
import { haptic } from "./haptics";
import Icon from "./Icon";
import { t } from "./i18n";
import { toast } from "./toast";

/** "How was it?" under a coffee you haven't said anything about, with a heart or a no. The answer stays up, to change your mind. */
export default function Rate({ drink, place, name }: { drink: number; place: number; name: string }) {
  const rate = useRate();
  const [said, setSaid] = useState<boolean | null>(null);
  const say = async (liked: boolean) => {
    const before = said, next = said === liked ? null : liked;
    haptic("tick");
    setSaid(next);
    try { await rate.mutateAsync({ drink, place, liked: next }); }
    catch (e) { setSaid(before); toast(friendlyError(e, t("Couldn't save. Try again.")), "error"); }
  };
  return (
    <div className="rate" role="group" aria-label={`${t("How was it?")} ${name}`}>
      <span aria-hidden="true">{t("How was it?")}</span>
      <button type="button" className="icon-btn" data-tone="red" aria-pressed={said === true} aria-label={t("Like %{drink}", { drink: name })} onClick={() => say(true)}><Icon name="heart" size={17} /></button>
      <button type="button" className="icon-btn" aria-pressed={said === false} aria-label={t("Not for me: %{drink}", { drink: name })} onClick={() => say(false)}><Icon name="face-meh" size={18} /></button>
    </div>
  );
}
