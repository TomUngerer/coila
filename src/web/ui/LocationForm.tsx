/** Add or correct a place: details, then opening hours. */
import { EXACT, instagramHandle } from "./exact";
import { useEditorsOnly } from "./editing";
import { useEffect, useRef, useState } from "react";
import { format } from "date-fns";
import { useQueryClient } from "@tanstack/react-query";
import { useInsertLocation, useLocation } from "@/api/locations";
import { usePlaceAttributes } from "@/api/attributes/attributes";
import { useMyEdit, useSubmitEdit } from "@/api/edits";
import { useEditsLive } from "@/api/caps";
import { useLocationOpeningHours } from "@/api/locations/location_hours";
import { useSelectedLocationTypeQuery, useSelectedOpeningHoursQuery } from "@/api/selected";
import formatOpeningDays from "@/helpers/formatOpeningDays";
import useStrings from "@/constants/strings";
import { isValidInstagram, isValidPostcode, isValidWebsite } from "@/helpers/formValidations";
import { router, Screen, useLocalSearchParams } from "../router";
import FormFoot from "./FormFoot";
import PressButton from "./PressButton";
import { PickerField, TextField } from "./Field";
import Icon from "./Icon";
import { TimeField } from "./Picks";
import { Loading } from "./State";
import { useDraft } from "./draft";
import { editSent } from "./editSent";
import { toast } from "./toast";
import { amenityGroups } from "./amenityGroups";
import LabelChips from "./LabelChips";
import { t } from "./i18n";
import { friendlyError } from "./errors";

type Info = { name: string; address: string; postcode: string; city: string; wifi: string; website: string; instagram: string; amenities: number[]; loaded: boolean };
const EMPTY: Info = { name: "", address: "", postcode: "13001", city: "Marseille", wifi: "", website: "", instagram: "", amenities: [], loaded: false };
const hhmm = (s: string) => format(new Date(`1991-06-09T${s}`), "HH:mm");

export default function LocationForm({ locationId = null }: { locationId?: number | null }) {
  useEditorsOnly();
  const isNew = locationId === null;
  const queryClient = useQueryClient();
  const { getString } = useStrings();
  const key = `location-${locationId ?? "new"}`;
  const [d, set, clear] = useDraft<Info>(key, () => EMPTY);
  const { data: live, isPending } = useLocation(locationId as any);
  const { data: editsLive } = useEditsLive();
  // What you suggested already and is still waiting: the form carries on from there.
  const { data: mine } = useMyEdit("place", locationId);
  const loc: any = live ? { ...live, ...mine } : live;
  const { data: oh } = useLocationOpeningHours(locationId as any);
  const { data: type } = useSelectedLocationTypeQuery();
  const { data: opening = [] } = useSelectedOpeningHoursQuery();
  const { data: amenities = [] } = usePlaceAttributes();
  const insert = useInsertLocation();
  const send = useSubmitEdit("place", locationId);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const init = useRef(false);
  const { from } = useLocalSearchParams<{ from?: string }>();

  useEffect(() => {
    if (init.current || d.loaded) return;
    if (isNew) {
      init.current = true;
      set({ ...EMPTY, loaded: true });
      queryClient.setQueryData(["selected", "opening", "hours"], []);
      queryClient.setQueryData(["selected", "location_type"], null);
    } else if (loc && oh && mine !== undefined) {
      init.current = true;
      const l: any = loc;
      set({ name: l.name ?? "", address: l.address ?? "", postcode: l.postcode ?? "", city: l.city ?? "", wifi: l.wifi ?? "", website: l.website ?? "", instagram: l.instagram ?? "", amenities: l.attributes ?? [], loaded: true });
      queryClient.setQueryData(["selected", "opening", "hours"], mine?.opening ?? oh);
      queryClient.setQueryData(["selected", "location_type"], l.type ?? null);
    }
  }, [live, oh, mine]);

  if (!isNew && (isPending || mine === undefined)) return <Loading />;
  const ty: any = type;
  const f = (k: keyof Info) => (e: { target: { value: string } }) => { set({ [k]: e.target.value } as any); setError(""); };
  const finish = () => {
    clear();
    queryClient.setQueryData(["selected", "opening", "hours"], []);
    queryClient.setQueryData(["selected", "location_type"], null);
  };
  const removeHour = (h: any) => queryClient.setQueryData(["selected", "opening", "hours"], opening.filter((x: any) => x !== h));

  const submit = async () => {
    if (!d.name.trim()) return setError(t("Enter the place's name."));
    if (!ty) return setError(t("Choose what kind of place it is."));
    if (!d.address.trim()) return setError(t("Enter the street address."));
    if (d.postcode && !isValidPostcode(d.postcode)) return setError(t("That postcode doesn't look French (5 digits)."));
    if (d.website && !isValidWebsite(d.website).isValid) return setError(t("Enter the café's website like this: https://www.moncafe.fr"));
    if (d.instagram && !isValidInstagram(d.instagram.replace(/^@/, "")).isValid) return setError(t("That Instagram handle doesn't look right."));
    setBusy(true);
    setError("");
    try {
      const l: any = loc;
      let coords = { latitude: l?.latitude, longitude: l?.longitude };
      if (isNew || (["address", "postcode", "city"] as const).some((k) => d[k].trim() !== (l?.[k] ?? ""))) {
        const q = `${d.address}, ${d.postcode} ${d.city}`;
        const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
        const hits = res.ok ? await res.json() : [];
        if (!hits?.length) return setError(t("We couldn't find that address on the map. Check the street and postcode."));
        coords = { latitude: Number(hits[0].lat), longitude: Number(hits[0].lon) };
      }
      const data: any = { name: d.name.trim(), type: ty.id, address: d.address.trim(), postcode: d.postcode.trim(), city: d.city.trim(), wifi: d.wifi.trim(), website: d.website.trim(), instagram: d.instagram.trim().replace(/^@/, ""), attributes: d.amenities, ...(coords.latitude != null && coords.longitude != null ? coords : {}) };
      const hours = (xs: any[]) => xs.map((x) => ({ open_time: x.open_time, close_time: x.close_time, days: x.days }));
      let id = locationId;
      if (isNew) id = ((await insert.mutateAsync({ data, opening: hours(opening as any[]) })) as any)?.id;
      else editSent(await send.mutateAsync({ ...data, opening: hours(opening as any[]) }), t("Place updated"));
      if (!id) throw new Error(t("Couldn't save the place."));
      finish();
      if (isNew) toast(t("Place added"));
      if (isNew && from === "explore") return router.replace(`/places/${id}`);
      // Added on the way through a check-in or a visit: back there, with it picked.
      if (isNew) queryClient.setQueryData(["selected", "location"], { id, name: data.name });
      if (isNew) router.back();
      else router.backTo(`/places/${id}`);
    } catch (e: any) {
      setError(friendlyError(e, t("Couldn't save the place.")));
    } finally {
      setBusy(false);
    }
  };

  const Hours = ({ title, rows }: { title: string; rows: any[] }) => {
    // Earliest day first, then morning before afternoon, so a lunch break reads in order.
    rows = [...rows].sort((a, b) => Math.min(...a.days) - Math.min(...b.days) || a.open_time.localeCompare(b.open_time));
    return (
      <section className="field">
        <span className="field-label">{title}</span>
        {rows.length ? (
          <ul className="vf-list">
            {rows.map((h, i) => (
              <li key={i} className="visit-row">
                <span className="visit-row-body"><span className="visit-row-name">{formatOpeningDays(h.days, getString)}</span><span className="visit-row-sub">{hhmm(h.open_time)} – {hhmm(h.close_time)}</span></span>
                <button type="button" className="visit-row-edit" aria-label={t("Remove %{name}", { name: `${formatOpeningDays(h.days, getString)} ${hhmm(h.open_time)} – ${hhmm(h.close_time)}` })} onClick={() => removeHour(h)}><Icon name="trash" size={14} /></button>
              </li>
            ))}
          </ul>
        ) : null}
        <PressButton className="slot" onClick={() => router.push("/places/edit-hours")}><Icon name="plus" /> {t(rows.length ? "Add more times" : "Add times")}</PressButton>
      </section>
    );
  };

  return (
    <form className="page page--wide form" onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate>
      <Screen options={{ title: isNew ? t("New place") : t(editsLive ? "Edit place" : "Suggest a change"), headerTitleAlign: "center" }} />
      <div className="split">
        <div className="stack">
          <TextField label={t("Name")} value={d.name} onChange={f("name")} placeholder={t("Place name")} autoComplete="off" autoCapitalize="words" required />
          <PickerField label={t("Kind of place")} value={ty?.name} placeholder={t("Select type")} onClick={() => router.push("/search/place-types")} />
          <TextField label={t("Street address")} value={d.address} onChange={f("address")} placeholder="1 Quai du Port" autoComplete="off" autoCapitalize="words" required />
          <div className="grid grid--2">
            <TextField label={t("Postcode")} value={d.postcode} onChange={f("postcode")} inputMode="numeric" autoComplete="off" />
            <TextField label={t("City")} value={d.city} onChange={f("city")} autoComplete="off" autoCapitalize="words" />
          </div>
          <TextField label={t("Wifi password")} hint={t("Optional")} value={d.wifi} onChange={f("wifi")} autoComplete="off" {...EXACT} />
          <TextField label={t("Website")} hint={t("Optional")} value={d.website} onChange={f("website")} type="url" autoComplete="off" placeholder="https://www.moncafe.fr"
            onBlur={() => { const w = d.website.trim(); if (w && !/^https?:/i.test(w)) set({ website: `https://${w}` }); }} />
          <TextField label="Instagram" hint={t("Optional")} value={d.instagram} onChange={(e) => f("instagram")({ target: { value: instagramHandle(e.target.value) } })} placeholder={t("yourcafe")} autoComplete="off" {...EXACT} />
        </div>
        <div className="stack">
          {amenities.length ? (
            <fieldset className="field">
              <legend className="field-label">{t("Amenities")}</legend>
              <div className="amenity-groups">
                {amenityGroups(amenities).map((g) => (
                  <div key={g.title} role="group" aria-label={t(g.title)}>
                    <p aria-hidden="true">{t(g.title)}</p>
                    <LabelChips items={g.items} value={d.amenities} onChange={(x) => set({ amenities: x })} />
                  </div>
                ))}
              </div>
            </fieldset>
          ) : null}
          <Hours title={t("Opening hours")} rows={opening as any[]} />
        </div>
      </div>
      <FormFoot error={error} label={isNew ? t("Add place") : t(editsLive ? "Save changes" : "Suggest this change")} busy={busy} onCancel={() => { finish(); router.back(); }} />
    </form>
  );
}

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** Minutes from midnight; a close at or before the open is past midnight (08:00 – 01:00). */
const span = (o: string, c: string) => {
  const m = (x: string) => Number(x.slice(0, 2)) * 60 + Number(x.slice(3, 5));
  return [m(o), m(c) <= m(o) ? m(c) + 24 * 60 : m(c)];
};

/**
 * Pick days and a time range; appends to ["selected", "opening", "hours"]. A day can take more than one range
 * (shut for lunch: add the morning, then the afternoon), as long as they don't overlap.
 */
export function HoursEditor() {
  const queryClient = useQueryClient();
  const { getString } = useStrings();
  const qk = ["selected", "opening", "hours"];
  const rows = (queryClient.getQueryData<any[]>(qk) ?? []) as any[];
  const [open, setOpen] = useState("08:00");
  const [close, setClose] = useState("18:00");
  const [o, c] = span(open, close);
  // Days whose times already cover part of the range being entered.
  const clash = (n: number) => rows.some((r) => {
    if (!r.days.includes(n)) return false;
    const [ro, rc] = span(r.open_time, r.close_time);
    return o < rc && ro < c;
  });
  const has = new Set(rows.flatMap((r) => r.days));
  const [days, setDays] = useState<number[]>([]);
  const [error, setError] = useState("");
  const toggle = (n: number) => setDays((xs) => (xs.includes(n) ? xs.filter((x) => x !== n) : [...xs, n]));
  const submit = () => {
    if (!open || !close) return setError(t("Enter both times."));
    if (!days.length) return setError(t("Choose at least one day."));
    const clashes = days.filter(clash);
    if (clashes.length) return setError(t("%{days} already has times that overlap these.", { days: formatOpeningDays(clashes, getString) }));
    queryClient.setQueryData(qk, [...rows, { open_time: `${open}:00`, close_time: `${close}:00`, days: [...days].sort() }]);
    router.back();
  };
  return (
    <form className="page form" onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate>
      <div className="grid grid--2">
        <TimeField label={t("Opens")} value={open} onChange={setOpen} />
        <TimeField label={t("Closes")} value={close} onChange={setClose} />
      </div>
      <fieldset className="field">
        <legend className="field-label">{t("On these days")}</legend>
        <div className="row-wrap">
          {DAYS.map((name, i) => {
            const n = i + 1;
            // A day with overlapping times can't take these; one with other times can (the afternoon after the morning).
            // Already picked before the times changed: it stays tappable, to take it off.
            const no = clash(n);
            return <button key={n} type="button" className="chip" aria-pressed={days.includes(n)} disabled={no && !days.includes(n)} onClick={() => toggle(n)} title={no ? t("Already open at these times") : has.has(n) ? t("Already has other times") : undefined}>{t(name)}</button>;
          })}
        </div>
      </fieldset>
      <FormFoot error={error} label={t("Add times")} />
    </form>
  );
}
