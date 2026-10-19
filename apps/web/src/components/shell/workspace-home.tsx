"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { BoardSkeleton } from "@/components/board/board-skeleton";
import { useProjects, useWorkspaces } from "@/lib/api/hooks";

/** /[workspace] has no page of its own: it forwards to the first project. */
export function WorkspaceHome({ workspaceSlug }: { workspaceSlug: string }) {
  const router = useRouter();
  const workspace = useWorkspaces().data?.find((w) => w.slug === workspaceSlug);
  const first = useProjects(workspace?.id).data?.[0];

  useEffect(() => {
    if (first) router.replace(`/${workspaceSlug}/${first.slug}`);
  }, [first, router, workspaceSlug]);

  return <BoardSkeleton />;
}
