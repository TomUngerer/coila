import { useUser } from "@/api/users";
import { useAuth } from "@/providers/AuthProvider";
import { Link, Redirect, Screen, useLocalSearchParams } from "../../../../../router";
import BeanList from "../../../../../ui/BeanList";
import { Empty, Loading } from "../../../../../ui/State";
import { t } from "../../../../../ui/i18n";

/** The cafés someone else has been to, as far as you may see their visits. Yours are at /me/beans. */
export default function UserBeans() {
  const { userId } = useAuth();
  const { username } = useLocalSearchParams<{ username: string }>();
  const { data: user, isPending, isError } = useUser(username ?? null);
  const title = username ? `@${username}` : "";
  if (user && user.user_id === userId) return <Redirect href="/me/beans" />;
  if (user) return <BeanList userId={user.user_id} title={title} />;
  return (
    <>
      <Screen options={{ title, headerTitleAlign: "center", headerStyle: { backgroundColor: "var(--bg)" }, headerShadowVisible: false }} />
      {isPending && !isError ? <Loading /> : <div className="page"><Empty title={t("No one goes by that name.")} action={<Link href="/explore?tab=people" className="btn btn--small">{t("Find people")}</Link>} /></div>}
    </>
  );
}
