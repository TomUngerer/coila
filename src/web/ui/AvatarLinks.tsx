import { useNamed } from "@/api/users";
import { Link } from "../router";
import Avatar from "./Avatar";

/** Everyone's avatar, each opening their profile. A plain circle until we know their username. */
export default function AvatarLinks({ userIds, size = 40 }: { userIds: string[]; size?: number }) {
  const { data: users } = useNamed(userIds);
  return (
    <div className="avatar-links">
      {userIds.map((id) => {
        const name = users?.find((u) => u.user_id === id)?.username;
        const face = <Avatar userId={id} size={size} />;
        return name ? <Link key={id} href={`/@${name}`} aria-label={`@${name}`}>{face}</Link> : <span key={id}>{face}</span>;
      })}
    </div>
  );
}
