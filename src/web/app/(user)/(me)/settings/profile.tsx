import { useEffect, useState } from "react";
import { useMe, useUpdateMe } from "@/api/me";
import { GENDERS } from "@/constants/Data";
import { isValidFirstName, isValidLastName } from "@/helpers/formValidations";
import { useAuth } from "@/providers/AuthProvider";
import useStrings from "@/constants/strings";
import { router } from "../../../../router";
import Avatar from "../../../../ui/Avatar";
import FormFoot from "../../../../ui/FormFoot";
import { TextField } from "../../../../ui/Field";
import { SelectField } from "../../../../ui/Picks";
import Icon from "../../../../ui/Icon";
import { Loading } from "../../../../ui/State";
import { toast } from "../../../../ui/toast";
import { AVATAR_SIZE, MAX_IMAGE_BYTES, uploadSquareImage } from "../../../../ui/upload";
import { t } from "../../../../ui/i18n";
import { friendlyError } from "../../../../ui/errors";

export default function Profile() {
  const { getString } = useStrings();
  const { userId } = useAuth();
  const { data: me } = useMe();
  const update = useUpdateMe();
  const [f, setF] = useState({ first: "", last: "", gender: "" });
  const [photo, setPhoto] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  useEffect(() => {
    if (!me) return;
    setF({ first: me.f_name ?? "", last: me.l_name ?? "", gender: me.gender ?? "" });
  }, [me]);
  if (!me) return <Loading />;
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => { setF((x) => ({ ...x, [k]: e.target.value })); setError(""); };

  const save = async () => {
    const a = isValidFirstName(f.first), b = isValidLastName(f.last);
    if (!f.first || !a.isValid) return setError(t(a.message || "Enter your first name."));
    if (!f.last || !b.isValid) return setError(t(b.message || "Enter your last name."));
    const updates: any = { f_name: f.first.trim(), l_name: f.last.trim(), gender: f.gender || undefined };
    try {
      if (photo) { setUploading(true); updates.image = await uploadSquareImage(photo, AVATAR_SIZE); }
      await update.mutateAsync({ updates });
      toast(getString("settings.profile_updated"));
      router.back();
    } catch (e: any) {
      setError(friendlyError(e, t("Couldn't save. Try again.")));
    } finally {
      setUploading(false);
    }
  };
  return (
    <form className="page form" onSubmit={(e) => { e.preventDefault(); save(); }} noValidate>
      <label className="avatar-pick">
        {photo ? <img src={photo} alt="" className="avatar" style={{ width: 120, height: 120 }} /> : <Avatar userId={userId} size={120} />}
        <span className="btn btn--light btn--small"><Icon name="camera" size={14} /> {getString("settings.change_avatar")}</span>
        <input type="file" accept="image/*" className="sr-only" onChange={(e) => { const file = e.target.files?.[0]; if (!file) return; if (file.size > MAX_IMAGE_BYTES) return setError(t("That picture is over 20 MB.")); setPhoto(URL.createObjectURL(file)); }} />
      </label>
      <div className="grid grid--2">
        <TextField label={getString("settings.first_name_label")} value={f.first} onChange={set("first")} autoComplete="given-name" autoCapitalize="words" spellCheck={false} required />
        <TextField label={getString("settings.last_name_label")} value={f.last} onChange={set("last")} autoComplete="family-name" autoCapitalize="words" spellCheck={false} required />
      </div>
      <SelectField label={t("Gender")} value={f.gender} onChange={(gender) => { setF((x) => ({ ...x, gender })); setError(""); }}
        options={[{ value: "", label: t("Not set") }, ...GENDERS.map((g) => ({ value: g.value, label: t(g.label) }))]} />
      <FormFoot error={error} label={getString("settings.button")} busy={update.isPending || uploading} />
    </form>
  );
}
