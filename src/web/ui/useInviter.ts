/** Whoever sent the invite, for someone who has no account yet. */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, q } from "@/lib/convex";
import { invite, type Invite } from "./invited";

export type Host = Invite & { name: string; avatar: string | null; ready: boolean };

/** Their first name and photo when the link has its code, and only their username otherwise. */
export function useInviter(): Host | null {
  const [from] = useState(invite);
  const { data, isPending } = useQuery({ queryKey: ["inviter", from?.code], queryFn: () => q(api.people.inviter, { code: from!.code! }), enabled: !!from?.code });
  if (!from) return null;
  // A code that was replaced since: it only asks, like a picture.
  const real = from.code && !isPending && !data ? null : from.code;
  return { username: data?.username ?? from.username, code: real, name: data?.f_name || `@${data?.username ?? from.username}`, avatar: data?.avatar ?? null, ready: !from.code || !isPending };
}
