import { useAuth } from "@/providers/AuthProvider";
import { useLocalSearchParams } from "../../../../router";
import Relationships from "../../../../ui/Relationships";
import { Loading } from "../../../../ui/State";
import { t } from "../../../../ui/i18n";

/** Your own followers and buddies. */
export default function MyRelationships() {
  const { userId } = useAuth();
  const { type } = useLocalSearchParams<{ type?: string }>();
  return userId ? <Relationships id={userId} title={t("Friends")} type={type ?? "friends"} /> : <Loading />;
}
