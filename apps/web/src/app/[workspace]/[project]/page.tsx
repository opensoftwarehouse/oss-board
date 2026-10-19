import { Suspense } from "react";
import { BoardPage } from "@/components/board/board-page";
import { BoardSkeleton } from "@/components/board/board-skeleton";

export default function ProjectPage({
  params,
}: PageProps<"/[workspace]/[project]">) {
  return (
    <Suspense fallback={<BoardSkeleton />}>
      <Board params={params} />
    </Suspense>
  );
}

async function Board({
  params,
}: {
  params: PageProps<"/[workspace]/[project]">["params"];
}) {
  const { workspace, project } = await params;
  return <BoardPage workspaceSlug={workspace} projectSlug={project} />;
}
