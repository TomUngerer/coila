import { useState } from "react";
import { useEditors, useSetEditor } from "@/api/edits";
import { useIsAdmin } from "@/api/me";
import { EDITOR_CHANGES } from "../../../../../../convex/lib/caps";
import { router } from "../../../../router";
import CoilaCap from "../../../../ui/CoilaCap";
import Button from "../../../../ui/Button";
import { UserRow } from "../../../../ui/rows";
import { Segmented } from "../../../../ui/Field";
import { Empty, ErrorNotice, SkeletonList } from "../../../../ui/State";
import { friendlyError } from "../../../../ui/errors";
import { nf, t } from "../../../../ui/i18n";
import { toast } from "../../../../ui/toast";

type Tab = "asked" | "have";

/** Admins: who has enough approved changes for the Coilà bean, to give it or not, and who has it. Anyone else gets it from their profile. */
export default function Editors() {
  const { data: isAdmin, isPending: asking } = useIsAdmin();
  const { data = [], isPending, error, refetch } = useEditors(!!isAdmin);
  const set = useSetEditor();
  const [picked, setPicked] = useState<Tab | null>(null);
  if (!asking && !isAdmin) return <div className="page"><Empty title={t("Only admins can see this.")} /></div>;
  if (error) return <div className="page"><ErrorNotice error={error} retry={refetch} /></div>;
  if (asking || isPending) return <div className="page"><SkeletonList /></div>;
  const give = async (u: { user_id: string; username: string }, editor: boolean, done: string) => {
    try {
      await set.mutateAsync({ user: u.user_id, editor });
      toast(done);
    } catch (e) {
      toast(friendlyError(e, t("Couldn't save. Try again.")), "error");
    }
  };
  const row = (u: (typeof data)[number]) => (
    <li key={u.user_id}>
      <UserRow user={{ ...u, f_name: t("%{n} approved changes", { n: nf(u.approved) }), l_name: "", editor: !u.asked }} press="main" onClick={() => router.push(`/@${u.username}`)} end={
        u.asked ? (
          <span className="editor-acts">
            <Button variant="light" size="small" disabled={set.isPending} onClick={() => give(u, false, t("Not given. They haven't been told."))}>{t("No")}</Button>
            <Button variant="primary" size="small" disabled={set.isPending} onClick={() => give(u, true, t("@%{name} has the Coilà bean", { name: u.username }))}>{t("Give it")}</Button>
          </span>
        ) : <Button variant="light" size="small" disabled={set.isPending} onClick={() => give(u, false, t("Taken back. They haven't been told."))}>{t("Take back")}</Button>
      } />
    </li>
  );
  const asked = data.filter((u) => u.asked), have = data.filter((u) => !u.asked);
  // Whoever waits for an answer comes first, until a tab is picked.
  const tab = picked ?? (asked.length || !have.length ? "asked" : "have"), rows = tab === "asked" ? asked : have;
  return (
    <div className="page slab people">
      <Segmented<Tab> label={t("Show")} value={tab} onChange={setPicked} options={[{ value: "asked", label: t(asked.length === 1 ? "%{n} eligible (one)" : "%{n} eligible", { n: asked.length }) }, { value: "have", label: t(have.length === 1 ? "%{n} confirmed (one)" : "%{n} confirmed", { n: have.length }) }]} />
      {rows.length ? (
        <>
          <p className="muted">{t("With it, their corrections go live straight away. A place's name and address still wait for you.")}</p>
          <ul className="list list--stack">{rows.map(row)}</ul>
        </>
      ) : tab === "asked" ? (
        <Empty icon={<CoilaCap size={64} />} title={t("Nobody to decide on")}>{t("People with %{n} approved changes show up here, for you to decide. You can also give it from someone's profile, under their coffee beans.", { n: EDITOR_CHANGES })}</Empty>
      ) : <Empty icon={<CoilaCap size={64} />} title={t("Nobody has it yet")} />}
    </div>
  );
}
