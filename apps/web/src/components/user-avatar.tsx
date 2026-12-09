import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import type { User } from "@/lib/api/types";
import { cn } from "@/lib/utils";

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return (
    (parts[0]?.[0] ?? "?") + (parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "")
  );
}

/**
 * The GitHub avatar when there is one, over a round monogram with no hue, so
 * people without a picture (and everyone while it loads) read as initials,
 * not colours.
 */
export function UserAvatar({
  user,
  className,
}: {
  user: Pick<User, "name"> & Partial<Pick<User, "avatarUrl">>;
  className?: string;
}) {
  return (
    <Avatar
      className={cn(
        "bg-foreground/8 text-foreground size-5 text-[0.625rem]",
        className,
      )}
      title={user.name}
    >
      {user.avatarUrl && (
        // the name sits next to every avatar, so the image is decorative;
        // GitHub serves avatars without a referrer
        <AvatarImage src={user.avatarUrl} alt="" referrerPolicy="no-referrer" />
      )}
      <AvatarFallback className="bg-transparent font-mono tracking-wider uppercase">
        {initials(user.name)}
      </AvatarFallback>
    </Avatar>
  );
}
