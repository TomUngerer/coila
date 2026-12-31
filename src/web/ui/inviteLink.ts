import { useQuery } from "@tanstack/react-query";
import { api, m } from "@/lib/convex";
import { useMe } from "@/api/me";
import { t } from "./i18n";
import { toast } from "./toast";

export const freshCode = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789"[b % 56]).join("");

/** The link to your profile whose code is your yes in advance: whoever opens it and accepts is a buddy. */
export function useInviteLink() {
  const { data: me } = useMe();
  const { data: code, error, refetch } = useQuery({ queryKey: ["invite-code"], queryFn: () => m(api.people.inviteCode, { fresh: freshCode() }) as Promise<string>, staleTime: 0 });
  const url = me?.username && code ? `${location.origin}/@${me.username}?ponsh=${code}` : null;
  // On a picture, which anyone may see (a story): no code, so whoever scans it only asks. `ask` brings them back here once signed up.
  const askUrl = me?.username ? `${location.origin}/@${me.username}?ask=1` : null;
  const share = async () => {
    try { await navigator.share({ title: "Coilà", text: t("Add me on Coilà: @%{u}", { u: me?.username ?? "" }), url: url! }); } catch { /* closed */ }
  };
  const copy = async () => { await navigator.clipboard.writeText(url!); toast(t("Link copied")); };
  return { me, url, askUrl, error, refetch, share, copy };
}
