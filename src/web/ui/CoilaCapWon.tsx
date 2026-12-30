import { useNotifications, useReadNotification } from "@/api/notifications";
import { inFlow } from "../carry";
import { router } from "../router";
import CoilaCap from "./CoilaCap";
import Button from "./Button";
import Sheet from "./Sheet";
import { t } from "./i18n";

/** The Coilà bean has just been won: said in the middle of the screen, wherever they are, until it's closed. Never in the middle of a form. */
export default function CoilaCapWon() {
  const { data = [] } = useNotifications();
  const read = useReadNotification();
  const won = data.find((n) => n.kind === "editor" && !n.read);
  const close = () => { if (won) read.mutate(won.id); };
  return (
    <Sheet open={!!won && !inFlow()} onClose={close} middle>
      <div className="cap-won">
        <CoilaCap size={148} />
        <h2 className="sheet-title" id="sheet-title" tabIndex={-1}>{t("You've got the Coilà bean!")}</h2>
        <p>{t("Thanks for all your help. Your corrections now go live straight away.")}</p>
        <Button block onClick={() => { close(); router.push("/me"); }}>{t("See my beans")}</Button>
        <button type="button" className="link" onClick={close}>{t("Close")}</button>
      </div>
    </Sheet>
  );
}
