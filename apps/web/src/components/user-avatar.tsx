import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import type { User } from "@/lib/api/types";
import { cn } from "@/lib/utils";

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return (
    (parts[0]?.[0] ?? "?") + (parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "")
  );
}

/** Square monogram; the system has no round avatars and no hue. */
export function UserAvatar({
  user,
  className,
}: {
  user: Pick<User, "name">;
  className?: string;
}) {
  return (
    <Avatar
      className={cn(
        "size-5 rounded-none bg-foreground/8 text-[0.625rem] text-foreground",
        className,
      )}
      title={user.name}
    >
      <AvatarFallback className="rounded-none bg-transparent font-mono uppercase tracking-wider">
        {initials(user.name)}
      </AvatarFallback>
    </Avatar>
  );
}
