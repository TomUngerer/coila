import { useState } from "react";
import { useDeleteLocation, useLocation, useLocationDeletable } from "@/api/locations";
import { useIsAdmin } from "@/api/me";
import { router, Screen, useLocalSearchParams } from "../../../../../router";
import Button from "../../../../../ui/Button";
import Icon from "../../../../../ui/Icon";
import LocationForm from "../../../../../ui/LocationForm";
import Sheet from "../../../../../ui/Sheet";
import { toast } from "../../../../../ui/toast";
import { t } from "../../../../../ui/i18n";
import { friendlyError } from "../../../../../ui/errors";

export default function EditLocation() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const num = Number(id);
  const { data: isAdmin } = useIsAdmin();
  // Admins only, and only a place nobody's been to (convex/places.ts): otherwise there's no bin at all.
  const { data: deletable } = useLocationDeletable(num, !!isAdmin);
  const { data: place } = useLocation(num);
  const del = useDeleteLocation();
  const [confirm, setConfirm] = useState(false);
  const remove = () => del.mutate(num, {
    onSuccess: () => { toast(t("Place deleted")); router.replace("/explore"); },
    onError: (e) => { setConfirm(false); toast(friendlyError(e, t("Couldn't delete the place. Try again.")), "error"); },
  });
  return (
    <>
      {deletable ? <Screen options={{ headerRight: () => <button type="button" className="icon-btn" onClick={() => setConfirm(true)} aria-label={t("Delete place")}><Icon name="trash" /></button> }} /> : null}
      <LocationForm locationId={num} />
      <Sheet open={confirm} onClose={() => setConfirm(false)} title={place?.name ? t("Delete %{name}?", { name: place.name }) : t("Delete place")}>
        <p>{t("Nobody has been here yet. It goes for everyone, with its opening hours and favourites.")}</p>
        <div className="btn-row">
          <Button variant="light" press={() => setConfirm(false)}>{t("Cancel")}</Button>
          <Button variant="danger" loading={del.isPending} onClick={remove}>{t("Delete")}</Button>
        </div>
      </Sheet>
    </>
  );
}
