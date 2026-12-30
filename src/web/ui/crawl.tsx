/** Crawl cards and lists. */
import type { ReactNode } from "react";
import { Link } from "../router";
import Button from "./Button";
import Icon from "./Icon";
import { t } from "./i18n";

const DEFAULT = "/assets/images/crawls_hero_default.jpg";

/** A crawl as a photo card: big for featured, small in rows. */
export function CrawlCard({ crawl, size = "small" }: { crawl: any; size?: "large" | "small" }) {
  const stops = crawl.location_ids?.length ?? 0;
  return (
    <Link href={`/crawls/${crawl.id}`} className={`crawl-card crawl-card--${size}`}>
      <img src={crawl.image || DEFAULT} alt="" loading="lazy" />
      <span className="crawl-stops" aria-label={`${stops} stops`}>{stops} <Icon name="coffee-cup" size={size === "large" ? 22 : 18} /></span>
      <span className="crawl-card-text">
        <span className="crawl-card-title">{crawl.title}</span>
        {size === "large" && crawl.excerpt ? <span className="crawl-card-excerpt">{crawl.excerpt}</span> : null}
      </span>
    </Link>
  );
}

/** A crawl as a list row with its photo, title, excerpt and author. */
export function CrawlRow({ crawl }: { crawl: any }) {
  return (
    <li>
      <Link href={`/crawls/${crawl.id}`} className="crawl-row">
        <img src={crawl.image || DEFAULT} alt="" loading="lazy" />
        <span className="crawl-row-body">
          <span className="crawl-row-title">{crawl.title}</span>
          {crawl.excerpt ? <span className="crawl-row-excerpt">{crawl.excerpt}</span> : null}
          {crawl.user ? <span className="small bold">by @{crawl.user.username}</span> : null}
        </span>
      </Link>
    </li>
  );
}

/** A titled horizontal shelf with a "View all" link. */
export function Shelf({ title, href, children, empty }: { title: string; href?: string; children?: ReactNode; empty?: ReactNode }) {
  if (!children && !empty) return null;
  return (
    <section className="shelf" aria-label={title}>
      <header className="shelf-head">
        <h2>{title}</h2>
        {href && children ? <Link href={href} className="link small">{t("View all")}</Link> : null}
      </header>
      {children ? <div className="shelf-track">{children}</div> : empty}
    </section>
  );
}

/** Paged list used by the four "View all" pages. */
export function CrawlPages({ query, empty }: { query: any; empty: ReactNode }) {
  const { data, status, hasNextPage, fetchNextPage, isFetchingNextPage } = query;
  if (status === "pending") return <div className="page"><div className="skeleton" style={{ height: 120 }} /></div>;
  if (status === "error") return <div className="page"><p className="notice notice--error">{t("Couldn't load coffee crawls. Try again.")}</p></div>;
  const crawls = data?.pages.flatMap((p: any) => p.crawls) ?? [];
  return (
    <div className="page page--wide stack">
      {crawls.length ? <ul className="list crawl-grid">{crawls.map((c: any) => <CrawlRow key={c.id} crawl={c} />)}</ul> : empty}
      {hasNextPage ? <Button variant="light" loading={isFetchingNextPage} onClick={() => fetchNextPage()}>{t("Load more")}</Button> : null}
    </div>
  );
}
