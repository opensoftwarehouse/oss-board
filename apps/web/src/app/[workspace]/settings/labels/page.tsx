import type { Metadata } from "next";
import { Suspense } from "react";
import { LabelsPage } from "@/components/labels/labels-page";
import { Skeleton } from "@/components/ui/skeleton";
import { setLocale, t } from "@/i18n/generated";

export async function generateMetadata(): Promise<Metadata> {
  await setLocale();
  return { title: t.components.labels.meta.title };
}

export default function Page({
  params,
}: PageProps<"/[workspace]/settings/labels">) {
  return (
    <Suspense
      fallback={
        <div className="space-y-3 p-8">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-4 w-64" />
        </div>
      }
    >
      <Labels params={params} />
    </Suspense>
  );
}

async function Labels({
  params,
}: {
  params: PageProps<"/[workspace]/settings/labels">["params"];
}) {
  const { workspace } = await params;
  return <LabelsPage workspaceSlug={workspace} />;
}
