import { useAuth } from "@/providers/AuthProvider";
import BeanList from "../../../../ui/BeanList";
import { Loading } from "../../../../ui/State";
import { t } from "../../../../ui/i18n";

/** The cafés you've been to, with their beans. */
export default function MyBeans() {
  const { userId } = useAuth();
  return userId ? <BeanList userId={userId} own title={t("Your beans")} /> : <Loading />;
}
