"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useT } from "@/i18n/use-t";
import { ApiError } from "@/lib/api/client";
import { useAcceptInvite, useMe } from "@/lib/api/hooks";

/**
 * Joins the invite's workspace on an explicit click, never on load: a link
 * preview or prefetch must not spend a one-use invite.
 */
export function AcceptInvite({ token }: { token: string }) {
  const t = useT();
  const L = t.components.onboarding.invite;
  const router = useRouter();
  // On the real API a signed-out visitor gets 401 here, which sends them to
  // /login and back to this page afterwards.
  const me = useMe();
  const accept = useAcceptInvite();

  const reason = (error: unknown) => {
    if (!(error instanceof ApiError)) return L.failed;
    if (error.status === 410) return L.expired;
    // a used-up GitHub invite is deleted, so it reads the same as a revoked one
    if (error.status === 404) return L.gone;
    if (error.status === 403) return L.otherHandle;
    return L.failed;
  };
  const final =
    accept.error instanceof ApiError &&
    [403, 404, 410].includes(accept.error.status);

  if (me.isPending) return <Skeleton className="h-10 w-40" />;
  if (me.isError) {
    return (
      <div className="flex flex-col items-start gap-4">
        <p
          role="alert"
          className="text-destructive-foreground text-[0.8125rem]"
        >
          {t.components.shell.error.title}
        </p>
        <Button onClick={() => me.refetch()}>
          {t.components.shell.error.retry}
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-start gap-4">
      {accept.isError && (
        <p
          role="alert"
          className="text-destructive-foreground text-[0.8125rem]"
        >
          {reason(accept.error)}
        </p>
      )}
      {final ? (
        <Button variant="outline" render={<Link href="/start" />}>
          {L.home}
        </Button>
      ) : (
        <Button
          loading={accept.isPending || accept.isSuccess}
          onClick={() =>
            accept.mutate(token, {
              onSuccess: (workspace) => router.push(`/${workspace.slug}`),
            })
          }
        >
          {L.accept}
        </Button>
      )}
    </div>
  );
}
