import { useState } from "react";
import { api, m } from "@/lib/convex";
import { useGolden } from "@/api/caps";
import { GOLD_INVITES } from "../../../../../convex/lib/caps";
import BigButton from "../../../ui/BigButton";
import Icon from "../../../ui/Icon";
import QRCode from "../../../ui/QRCode";
import { invitePicture } from "../../../ui/invitePicture";
import Cap from "../../../ui/Cap";
import { ErrorNotice, Loading } from "../../../ui/State";
import { toast } from "../../../ui/toast";
import { friendlyError } from "../../../ui/errors";
import { t } from "../../../ui/i18n";
import { freshCode, useInviteLink } from "../../../ui/inviteLink";

/** A QR code and link to your profile. Its code is your yes in advance: whoever opens it and accepts is a buddy. */
export default function Invite() {
  const { me, url, askUrl, error, refetch, share, copy } = useInviteLink();
  const { data: golden } = useGolden(me?.user_id ?? "");
  const [renewing, setRenewing] = useState(false);
  const renew = async () => {
    setRenewing(true);
    try {
      await m(api.people.inviteCode, { fresh: freshCode(), renew: true });
      await refetch(); // not setQueryData: that isn't kept on the phone, and the old link would be back next time
      toast(t("New link created. Your old links will no longer add people as friends."));
    } catch (e) { toast(friendlyError(e, t("Couldn't save. Try again.")), "error"); }
    setRenewing(false);
  };
  if (error && !url) return <div className="page"><ErrorNotice error={error} retry={() => refetch()} /></div>;
  if (!me || !url || !askUrl) return <Loading />;
  const download = async () => {
    try {
      const a = document.createElement("a");
      a.href = await invitePicture(askUrl, me.username!);
      a.download = `coila-invite-${me.username}.png`;
      a.click();
      toast(t("Whoever scans this picture sends you a request to accept."));
    } catch (e) { toast(friendlyError(e, t("Couldn't save. Try again.")), "error"); }
  };
  return (
    <div className="page invite">
      <div className="qr-card">
        <QRCode value={url} label={t("QR code for @%{u}'s profile", { u: me.username ?? "" })} />
        <p className="invite-name">@{me.username}</p>
      </div>
      <p className="muted">{t("People you know can open this link to become your friend. They'll be able to see where you're out, so only share it with people you trust.")}</p>
      <p className="invite-bean"><Cap colour="gold" size={44} /> <span>{golden?.has ? t("You have the golden bean: %{n} friends joined thanks to you.", { n: GOLD_INVITES }) : <>{t("The golden bean is yours once %{n} people you invited are your friends.", { n: GOLD_INVITES })}{golden?.n ? <> <b>{t("%{n} so far", { n: golden.n })}</b></> : null}</>}</span></p>
      <div className="invite-more">
        <BigButton tone="grey" onClick={copy}><Icon name="link" size={15} /> {t("Copy link")}</BigButton>
        <BigButton tone="grey" onClick={download}><Icon name="download" size={15} /> {t("Download")}</BigButton>
      </div>
      <button type="button" className="step-cancel" disabled={renewing} onClick={renew}>{t("make a new link")}</button>
      {"share" in navigator ? (
        <div className="flow-foot step-foot invite-foot">
          <BigButton onClick={share}><Icon name="share-nodes" size={17} /> {t("Share")}</BigButton>
        </div>
      ) : null}
    </div>
  );
}
