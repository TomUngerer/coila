/** Whoever sent the invite, on the screens of someone who has no account yet. */
import { t } from "./i18n";
import { useInviter, type Host } from "./useInviter";

export function HostPhoto({ host, size }: { host: Host; size: number }) {
  const style = { width: size, height: size, fontSize: Math.round(size / 2) };
  if (!host.ready) return <span className="avatar skeleton" style={style} aria-hidden="true" />;
  return <span className="avatar" style={style} aria-hidden="true">{host.avatar ? <img src={host.avatar} alt="" width={size} height={size} /> : host.name.replace("@", "")[0]?.toUpperCase()}</span>;
}

/** Kept in sight along the way: signing in, or finishing an account made with Google. */
export function InviterLine() {
  const host = useInviter();
  if (!host) return null;
  return <p className="inviter-line"><HostPhoto host={host} size={32} /> <span>{t("%{who} is waiting for you", { who: host.name })}</span></p>;
}
