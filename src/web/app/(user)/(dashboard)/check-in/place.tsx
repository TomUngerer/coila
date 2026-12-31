import { keepBean } from "../../../../ui/beans";
import { useCanEdit } from "../../../../ui/editing";
import { useMe } from "@/api/me";
import { useBuddies } from "@/api/friends";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useInsertUserVisit, useUpdateUserVisit, useUserVisitCurrent } from "@/api/visits";
import { useSelectedLocationQuery, useSetSelectedLocation } from "@/api/selected";
import { calculateExpireTime } from "@/helpers/calculateExpireTime";
import { useAuth } from "@/providers/AuthProvider";
import useStrings from "@/constants/strings";
import { Link, router } from "../../../../router";
import { from as fromHere, t, currentLang } from "../../../../ui/i18n";
import { friendlyError } from "../../../../ui/errors";
import BigButton from "../../../../ui/BigButton";
import Step from "../../../../ui/Step";
import Steps from "../../../../ui/Steps";
import { Checkbox } from "../../../../ui/Field";
import Icon from "../../../../ui/Icon";
import NinjaNote from "../../../../ui/NinjaNote";
import WhereField from "../../../../ui/WhereField";
import { hasPage, isAway, placeName } from "../../../../ui/placePage";
import { LocationPicker } from "../../../../ui/pickers";

/** Step 1 of a check-in: where you are. */
export default function AddLocation() {
  const { userId } = useAuth();
  const canEdit = useCanEdit();
  const { getString } = useStrings();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [changing, setChanging] = useState(false);
  // Picked in the list: the list stays up while the check-in saves, then the next step opens.
  const [going, setGoing] = useState(false);
  const { data: me } = useMe();
  // Nobody to add before a first friend: straight to the coffee. The People circle is still there to tap.
  const known = useBuddies(userId), alone = !known.isPending && !known.error && !known.buddies.length;
  const { data: current, isPending: loadingVisit } = useUserVisitCurrent(userId);
  // Who's coming along while the check-in saves: the new visit starts empty, and the People circle would show one person for a moment.
  const [along, setAlong] = useState<number>();
  // Kept outside the screen, so nothing on the way unticks it. A hidden night stays hidden from bar to bar until you untick it.
  const { data: hide } = useQuery<boolean | null>({ queryKey: ["selected", "private"], queryFn: () => null, enabled: false });
  const isPrivate = hide ?? !!current?.is_private;
  const { data: having } = useQuery<{ id: number; name: string } | null>({ queryKey: ["selected", "having"], queryFn: () => null, enabled: false });
  const { data: selected } = useSelectedLocationQuery();
  const here = current?.location;
  const select = useSetSelectedLocation();
  const insert = useInsertUserVisit();
  const update = useUpdateUserVisit();
  const loading = insert.isPending || update.isPending;

  const label = isAway(selected) ? (selected?.label ?? "").trim() : "";

  /** `to`: the step tapped instead of the button. */
  function checkIn(locationId: number | null, to = alone ? "/check-in/drink" : "/check-in/people") {
    setError(null);
    if (loading || loadingVisit) return; // not before we know whether tonight is hidden
    if (!locationId) return setError(t("Choose a place first."));
    const now = new Date();
    const fields = { timestamp: now, location_id: locationId, expires: calculateExpireTime(now), is_private_session: isPrivate, where: label };
    // "Cinema" then "Restaurant" are two places, though both are "Away". Naming one that had no name isn't moving.
    const same = !!current?.id && Number(current.location?.id) === locationId && (!here?.label || here.label === label);
    // Moving on: whoever was with you probably still is. They're picked on the next step, to untick whoever left;
    // skipping that step takes them along.
    const company: string[] = current?.attendees ?? [];
    const next = () => {
      queryClient.setQueryData(["selected", "users"], same ? null : company); // same bar: whoever is already on the visit stays
      queryClient.setQueryData(["selected", "drink"], having ?? null); // from a coffee's page: only to confirm, two steps on
      queryClient.setQueryData(["selected", "private"], null);
      router.replace(to as any);
    };
    const fail = (e: Error) => { setAlong(undefined); setGoing(false); setError(friendlyError(e, t("Couldn't check you in. Try again."))); };
    setAlong(company.length);
    // Same bar again: update tonight's visit; a new bar: a new visit.
    if (same) update.mutate({ ...fields, id: current.id }, { onSuccess: next, onError: fail });
    else insert.mutate({ ...fields, user_id: userId, ...(to === "/check-in/people" ? {} : { attendee_ids: company }) }, {
      onSuccess: ({ id, bean }) => {
        keepBean(id, bean);
        // What "cancel" undoes (ui/Step.tsx), until the check-in is over.
        queryClient.setQueryData<string[]>(["selected", "started"], (ids) => [...(ids ?? []), id]);
        next();
      },
      onError: fail,
    });
  }

  /** Tapping a place in the list checks you in there: no second button to press. */
  const pick = (l: { id: number; name: string }) => {
    if (loading) return;
    select(l);
    setChanging(false);
    if (isAway(l)) return; // first, what they call it
    if (loadingVisit) return; // the button takes over, once we know whether tonight is hidden
    setGoing(true);
    checkIn(Number(l.id));
  };

  const hideBox = me?.ninja ? <NinjaNote /> : (
    <Checkbox
      label={getString("home.actions.location.hide_button")}
      icon={<Icon name="ninja" size={20} />}
      checked={isPrivate}
      onChange={(v) => queryClient.setQueryData(["selected", "private"], v)}
      hint={isPrivate ? getString("home.actions.location.hide_instructions") : undefined}
    />
  );
  const q = currentLang() === "fr" ? "\u202f?" : "?";
  const picked = selected && !changing && !going ? selected : null;
  const unsaved = !!picked && (Number(picked.id) !== Number(here?.id) || label !== (here?.label ?? "") || isPrivate !== !!current?.is_private);
  return (
    <Step
      title={getString(current ? "home.actions.location.new_title" : "home.actions.location.title")}
      steps={<Steps at={0} friends={along} onConfirm={unsaved ? (to) => checkIn(Number(picked!.id), to) : undefined} />}
      cancel
      list={!picked}
      foot={picked ? <BigButton loading={loading} disabled={loadingVisit} onClick={() => checkIn(Number(picked.id))}>{getString("home.actions.location.button")}</BigButton> : hideBox}
    >
      {having ? <p className="step-note">{t("For your coffee:")} <b>{having.name}</b></p> : null}
      {here && Number(here.id) !== Number(picked?.id) ? <p className="step-note">{getString("home.actions.location.moved_on")} {hasPage(here.id) || here.label ? <b>{fromHere(placeName(here))}</b> : null}{q}</p> : null}
      {picked ? (
        <>
          <BigButton tone="tint" onClick={() => { setError(null); setChanging(true); }} sub={t("change")}>{placeName({ id: picked.id, name: picked.name })}</BigButton>
          <WhereField now />
          {hideBox}
          {error ? <p className="field-error" role="alert">{error}</p> : null}
        </>
      ) : (
        <>
          <LocationPicker inStep exclude={here ? Number(here.id) : undefined} onPick={pick} />
          {canEdit ? <p className="step-note">{getString("home.actions.location.not_in_the_list")} <Link href="/places/new">{getString("home.actions.location.add_it")}</Link></p> : null}
        </>
      )}
    </Step>
  );
}
