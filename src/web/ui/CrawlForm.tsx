/** Plan or change a crawl: name, photo, words, then 3 to 6 stops in order. */
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useIsAdmin } from "@/api/me";
import { useSelectedLocationQuery } from "@/api/selected";
import { router } from "../router";
import Button from "./Button";
import { Checkbox, TextArea, TextField } from "./Field";
import Icon from "./Icon";
import { MAX_IMAGE_BYTES, squarePreview, uploadSquareImage } from "./upload";
import { t } from "./i18n";
import type { CrawlDraft } from "./crawlDraft";

export default function CrawlForm({ draft, set, submitLabel, busy, onSubmit, onCancel }: {
  draft: CrawlDraft;
  set: (p: Partial<CrawlDraft> | ((d: CrawlDraft) => CrawlDraft)) => void;
  submitLabel: string;
  busy: boolean;
  onSubmit: (data: { title: string; excerpt: string; description: string; image: string | null; is_featured: boolean; location_ids: number[] }) => Promise<void>;
  onCancel: () => void;
}) {
  const queryClient = useQueryClient();
  const { data: isAdmin } = useIsAdmin();
  const { data: picked } = useSelectedLocationQuery();
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);

  // A place chosen in the picker becomes the next stop.
  useEffect(() => {
    const p: any = picked;
    if (!p?.id) return;
    set((d) => (d.stops.some((s) => s.id === p.id) || d.stops.length >= 6 ? d : { ...d, stops: [...d.stops, { id: p.id, name: p.name }] }));
    queryClient.setQueryData(["selected", "location"], null);
  }, [picked]);

  const move = (i: number, by: number) => set((d) => {
    const stops = [...d.stops];
    const [s] = stops.splice(i, 1);
    stops.splice(i + by, 0, s);
    return { ...d, stops };
  });
  const pickPhoto = async (f?: File) => {
    if (!f) return;
    if (f.size > MAX_IMAGE_BYTES) return setError("That picture is over 20 MB. Pick a smaller one.");
    try { set({ preview: await squarePreview(f), image: null }); } catch { setError(t("Couldn't read that picture")); }
  };
  const submit = async () => {
    setError("");
    if (!draft.title.trim()) return setError("Give the crawl a name.");
    if (draft.stops.length < 3) return setError("Add at least three stops to make it a crawl.");
    try {
      let image = draft.image;
      if (draft.preview && !draft.image) {
        setUploading(true);
        image = await uploadSquareImage(draft.preview);
      }
      await onSubmit({ title: draft.title.trim(), excerpt: draft.excerpt.trim(), description: draft.description.trim(), image, is_featured: draft.is_featured, location_ids: draft.stops.map((s) => s.id) });
    } catch (e: any) {
      setError(e?.message ?? t("Couldn't save the coffee crawl. Try again."));
    } finally {
      setUploading(false);
    }
  };

  return (
    <form className="page page--wide" onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate>
      <div className="split">
        <div className="stack">
          <label className="photo-pick">
            {draft.preview ? <img src={draft.preview} alt={t("Crawl photo")} /> : <span className="photo-empty"><Icon name="camera" size={40} /><span>{t("Add a photo")}</span></span>}
            <input type="file" accept="image/*" className="sr-only" onChange={(e) => pickPhoto(e.target.files?.[0])} />
          </label>
          <TextField label={t("Name")} value={draft.title} onChange={(e) => set({ title: e.target.value })} placeholder={t("Name your coffee crawl")} autoComplete="off" required />
          <TextField label={t("Short description")} value={draft.excerpt} onChange={(e) => set({ excerpt: e.target.value })} placeholder={t("Describe your coffee crawl in one line")} autoComplete="off" />
          <TextArea label={t("Description")} value={draft.description} onChange={(e) => set({ description: e.target.value })} placeholder={t("What makes this route worth trying?")} rows={5} />
          {isAdmin ? <Checkbox label={t("Featured")} checked={draft.is_featured} onChange={(v) => set({ is_featured: v })} /> : null}
        </div>
        <section className="stack-sm" aria-labelledby="stops-h">
          <h2 id="stops-h" className="field-label">{t("Stops")} <span className="muted small">({draft.stops.length} of 6, at least 3)</span></h2>
          {draft.stops.length ? (
            <ol className="list list--card stops-edit">
              {draft.stops.map((s, i) => (
                <li key={s.id} className="item">
                  <span className="stop-num stop-num--sm" aria-hidden="true">{i + 1}</span>
                  <span className="item-body"><span className="item-title">{s.name}</span></span>
                  <span className="row" style={{ gap: 0 }}>
                    <button type="button" className="icon-btn" aria-label={`Move ${s.name} up`} disabled={i === 0} onClick={() => move(i, -1)}><Icon name="arrow-up" size={14} /></button>
                    <button type="button" className="icon-btn" aria-label={`Move ${s.name} down`} disabled={i === draft.stops.length - 1} onClick={() => move(i, 1)}><Icon name="arrow-down" size={14} /></button>
                    <button type="button" className="icon-btn" aria-label={`Remove ${s.name}`} onClick={() => set((d) => ({ ...d, stops: d.stops.filter((x) => x.id !== s.id) }))}><Icon name="xmark" size={16} /></button>
                  </span>
                </li>
              ))}
            </ol>
          ) : null}
          {draft.stops.length < 6 ? <button type="button" className="slot" onClick={() => router.push({ pathname: "/search/places", params: { includeHome: "isFalse" } })}><Icon name="plus" /> {t("Add a stop")}</button> : null}
        </section>
      </div>
      {error ? <p className="notice notice--error" role="alert" style={{ marginTop: 16 }}>{error}</p> : null}
      <div className="flow-foot btn-row">
        <Button variant="light" onClick={onCancel}>{t("Cancel")}</Button>
        <Button type="submit" loading={busy || uploading}>{submitLabel}</Button>
      </div>
    </form>
  );
}
