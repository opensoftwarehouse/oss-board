"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useT } from "@/i18n/use-t";
import { useWorkspaces } from "@/lib/api/hooks";

/** Sends a fresh sign-in to its first workspace, or to /new when it has none. */
export function StartRedirect() {
  const t = useT();
  const router = useRouter();
  const workspaces = useWorkspaces();
  const first = workspaces.data?.[0];
  const done = workspaces.isSuccess;

  useEffect(() => {
    // replace: Back from the board should not land on this hop again
    if (done) router.replace(first ? `/${first.slug}` : "/new");
  }, [done, first, router]);

  if (workspaces.isError) {
    return (
      <div className="flex flex-col items-start gap-4">
        <p>{t.components.shell.error.title}</p>
        <Button onClick={() => workspaces.refetch()}>
          {t.components.shell.error.retry}
        </Button>
      </div>
    );
  }
  return (
    <p
      role="status"
      className="text-muted-foreground flex items-center gap-2 text-[0.8125rem]"
    >
      <Spinner />
      {t.components.onboarding.start.loading}
    </p>
  );
}
