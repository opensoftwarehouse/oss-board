import { Suspense } from "react";
import { BoardSkeleton } from "@/components/board/board-skeleton";
import { WorkspaceHome } from "@/components/shell/workspace-home";

export default function WorkspacePage({ params }: PageProps<"/[workspace]">) {
  return (
    <Suspense fallback={<BoardSkeleton />}>
      <Home params={params} />
    </Suspense>
  );
}

async function Home({
  params,
}: {
  params: PageProps<"/[workspace]">["params"];
}) {
  const { workspace } = await params;
  return <WorkspaceHome workspaceSlug={workspace} />;
}
