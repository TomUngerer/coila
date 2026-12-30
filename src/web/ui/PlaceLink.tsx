import type { ReactNode } from "react";
import { Link } from "../router";
import { hasPage } from "./placePage";

/** A place's name (or card), opening its page. Home, Work and Away have none: there it's only words. */
export default function PlaceLink({ id, className, children }: { id: number | string; className?: string; children: ReactNode }) {
  return hasPage(id) ? <Link href={`/places/${id}`} className={className}>{children}</Link> : <span className={className}>{children}</span>;
}
