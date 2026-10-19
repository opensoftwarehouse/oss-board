import type { Metadata } from "next";
import { Suspense } from "react";
import { MembersPage } from "@/components/members/members-page";
import { Skeleton } from "@/components/ui/skeleton";
import { setLocale, t } from "@/i18n/generated";

export async function generateMetadata(): Promise<Metadata> {
  await setLocale();
  return { title: t.components.members.meta.title };
}

export default function Page({
  params,
}: PageProps<"/[workspace]/settings/members">) {
  return (
    <Suspense
      fallback={
        <div className="space-y-3 p-8">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-4 w-64" />
        </div>
      }
    >
      <Members params={params} />
    </Suspense>
  );
}

async function Members({
  params,
}: {
  params: PageProps<"/[workspace]/settings/members">["params"];
}) {
  const { workspace } = await params;
  return <MembersPage workspaceSlug={workspace} />;
}
