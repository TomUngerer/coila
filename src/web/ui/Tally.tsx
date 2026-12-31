/** The blocks of "Your stats": a number and what it counts. With `href` it opens the list; on top of that list it's only read. */
import type { ReactNode } from "react";
import { Link } from "../router";
import Icon from "./Icon";
import { nf } from "./i18n";
import { SkNumber } from "./Skeleton";

type Props = { href?: string; icon: string; label?: string; n?: number; of?: string };

function Block({ href, wide, children }: { href?: string; wide?: boolean; children: ReactNode }) {
  const cls = `tally${wide ? " tally--wide" : ""}`;
  return href ? <Link href={href} className={cls}>{children}</Link> : <div className={cls}>{children}</div>;
}

export function Tally({ href, icon, label, n, of }: Props) {
  return (
    <Block href={href}>
      {label ? <span className="tally-label">{label}</span> : null}
      <span className="tally-n"><Icon name={icon} size={18} /> {n === undefined ? <SkNumber /> : nf(n)}{of ? <small>{of}</small> : null}</span>
    </Block>
  );
}

/** The wide one: with a `total`, out of everything in Coilà, with a bar that fills. `percent`: said too, on the right. */
export function TallyOf({ href, icon, label, n, total, of, percent }: Props & { total?: number; percent?: boolean }) {
  const part = n && total ? Math.min(100, (n / total) * 100) : 0;
  return (
    <Block href={href} wide>
      {label ? <span className="tally-label">{label}</span> : null}
      <span className="tally-n">
        <Icon name={icon} size={20} /> {n === undefined ? <SkNumber /> : nf(n)}
        {of ? <small>{of}</small> : null}
        {percent && total ? <small className="tally-percent">{part && part < 1 ? "< 1" : Math.round(part)}{"\u202f"}%</small> : null}
      </span>
      {/* One drink is a sliver, but it shows. */}
      {total ? <span className="tally-bar" aria-hidden="true"><span style={{ width: `${part ? Math.max(2, part) : 0}%` }} /></span> : null}
    </Block>
  );
}
