import { useState } from "react";
import { useCaps } from "@/api/caps";
import { normalizeString } from "@/helpers/normalizeString";
import { COLOURS } from "../../../convex/lib/caps";
import { Link, Screen } from "../router";
import { useAboveKeyboard } from "./aboveKeyboard";
import { beanName, beanNext, visitsOf } from "./beans";
import Cap from "./Cap";
import { SearchInput } from "./Field";
import { nf, t } from "./i18n";
import { Empty, SkeletonList } from "./State";

/** More cafés than fit on a screen: a search box appears. */
const SEARCH_FROM = 9;

/** Every café someone has a bean for, by roast, the most roasted first. Yours say what the next roast takes. */
export default function BeanList({ userId, own, title }: { userId: string; own?: boolean; title: string }) {
  const { data, isPending } = useCaps(userId);
  const [query, setQuery] = useState("");
  const searchBox = useAboveKeyboard();
  // The gold ones of someone whose visits you can't see come without their café.
  const cafes = (data ?? []).filter((b) => b.num !== null);
  const search = cafes.length >= SEARCH_FROM, find = search ? normalizeString(query) : "";
  const found = find ? cafes.filter((b) => normalizeString(b.name ?? "").includes(find)) : cafes;
  const roasts = [...COLOURS].reverse().map((colour) => ({ colour, beans: found.filter((b) => b.colour === colour) })).filter((r) => r.beans.length);
  return (
    <>
      <Screen options={{ title, headerTitleAlign: "center", headerStyle: { backgroundColor: "var(--bg)" }, headerShadowVisible: false }} />
      <div className="page picker slab people beans" data-search={search || undefined}>
        {search ? <div className="people-search" ref={searchBox}><SearchInput value={query} onChange={setQuery} placeholder={t("Name of the café")} label={t("Search cafés")} /></div> : null}
        {isPending ? <SkeletonList rows={6} /> : roasts.length ? roasts.map(({ colour, beans }) => (
          <section key={colour}>
            <h2 className="section-title beans-roast"><Cap colour={colour} size={30} /> {beanName(colour)} <span>{nf(beans.length)}</span></h2>
            <ul className="card cap-cafes">
              {beans.map((b) => (
                <li key={b.num}>
                  <Link href={`/places/${b.num}`}>
                    <b>{b.name}</b>
                    <span className="muted">{[b.visits ? visitsOf(b.visits) : null, own && colour !== "gold" && colour !== "dark" ? beanNext(b) : null].filter(Boolean).join(" · ")}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )) : <Empty title={t(find ? "No café by that name." : "No coffee beans yet")} />}
      </div>
    </>
  );
}
