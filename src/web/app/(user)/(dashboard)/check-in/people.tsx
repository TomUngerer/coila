import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useUpdateUserVisitAttendees } from "@/api/visits/visit_attendees";
import { useOutings, type Asked } from "@/api/outings";
import { useUserVisitCurrent } from "@/api/visits";
import { useSelectedUsersQuery } from "@/api/selected";
import { useFriendGroupsByUser } from "@/api/groups";
import useUserSearch from "@/api/searches/userSearch";
import { arraysEqual } from "@/helpers/arraysEqual";
import { useAuth } from "@/providers/AuthProvider";
import useStrings from "@/constants/strings";
import { Link, router, useLocalSearchParams } from "../../../../router";
import BigButton from "../../../../ui/BigButton";
import Step from "../../../../ui/Step";
import Steps from "../../../../ui/Steps";
import { rollAway } from "../../../../ui/circle";
import { haptic } from "../../../../ui/haptics";
import AvatarGroup from "../../../../ui/AvatarGroup";
import { UserPicker } from "../../../../ui/pickers";
import { Loading } from "../../../../ui/State";
import { toast } from "../../../../ui/toast";
import { t } from "../../../../ui/i18n";
import { friendlyError } from "../../../../ui/errors";

const idsOf = (list: any[] | null | undefined): string[] => (list ?? []).map((u) => (typeof u === "string" ? u : u.user_id)).filter(Boolean);

/** Step 2: who's with you. */
export default function AddUsers() {
  const { userId } = useAuth();
  const { data: picked } = useSelectedUsersQuery();
  const { data: current, isPending } = useUserVisitCurrent(userId);
  const outings = useOutings();
  if (isPending || (outings.isPending && outings.fetchStatus === "fetching")) return <Loading />;
  return <People visit={current} asked={outings.data?.asked ?? []} start={picked ? idsOf(picked as any[]) : idsOf(current?.attendees)} />;
}

function People({ visit, asked, start }: { visit: any; asked: Asked[]; start: string[] }) {
  const { direct } = useLocalSearchParams<{ direct?: string }>();
  const { userId } = useAuth();
  const { getString } = useStrings();
  const queryClient = useQueryClient();
  const update = useUpdateUserVisitAttendees();
  const search = useUserSearch(userId!, start);
  const ids = search.selectedUserIds;
  // A refresh keeps who's picked.
  useEffect(() => { queryClient.setQueryData(["selected", "users"], ids); }, [ids, queryClient]);
  const saved = idsOf(visit?.attendees);
  const changed = ids.length !== saved.length || ids.some((id) => !saved.includes(id));
  /** `to`: the step tapped instead of the button. */
  const save = (to?: string) => {
    if (!visit?.id || update.isPending) return;
    update.mutate(
      { visitId: visit.id, newAttendeeIds: ids },
      {
        onSuccess: () => {
          if (!to && direct) return rollAway(router.home);
          if (to === "/check-in/place") queryClient.setQueryData(["selected", "location"], visit.location ?? null);
          router.replace((to ?? "/check-in/drink") as any);
        },
        onError: (e: any) => toast(friendlyError(e, t("Couldn't save. Try again.")), "error"),
      },
    );
  };
  return (
    <Step
      title={getString("home.actions.users.title")}
      steps={<Steps at={1} friends={ids.length} onConfirm={visit?.id && changed ? save : undefined} />}
      cancel
      list
      foot={<BigButton tone={ids.length ? "ink" : "grey"} loading={update.isPending} onClick={() => save()}>{getString(ids.length || visit?.attendees?.length ? "home.actions.users.button" : "home.actions.users.button_empty")}</BigButton>}
    >
      <UserPicker search={search} inStep asked={asked}>
        <Groups ids={ids} setIds={search.setSelectedUserIds} />
      </UserPicker>
    </Step>
  );
}

function Groups({ ids, setIds }: { ids: string[]; setIds: (v: string[]) => void }) {
  const { userId } = useAuth();
  const { data, isPending } = useFriendGroupsByUser(userId);
  if (isPending) return null;
  const groups: any[] = data ?? [];
  if (!groups.length) return <p className="step-note">{t("Always the same crew?")} <Link href="/groups">{t("Make a group")}</Link></p>;
  return (
    <section className="step-groups" aria-label={t("Your groups")}>
      {groups.map((g) => {
        const on = arraysEqual(ids, g.friend_ids);
        return (
          <button key={g.id} type="button" className="big big--group" data-tone="paper" aria-pressed={on} onClick={() => { haptic(); setIds(on ? [] : g.friend_ids); }}>
            <span className="ellipsis">{g.title}</span>
            <AvatarGroup userIds={g.friend_ids} size={30} max={4} />
          </button>
        );
      })}
      <p className="step-note"><Link href="/groups">{t("Manage groups")}</Link></p>
    </section>
  );
}
