import type { Metadata } from "next";
import { Suspense } from "react";
import { BarePage } from "@/components/onboarding/bare-page";
import { Onboarding } from "@/components/onboarding/onboarding";
import { Skeleton } from "@/components/ui/skeleton";
import { setLocale, t } from "@/i18n/generated";

export async function generateMetadata(): Promise<Metadata> {
  await setLocale();
  return { title: t.components.onboarding.newWorkspace.meta.title };
}

export default function NewWorkspacePage() {
  return (
    <BarePage wide>
      {/* the step is in the query string, which only the client reads */}
      <Suspense fallback={<Skeleton className="h-96 w-full max-w-md" />}>
        <Onboarding />
      </Suspense>
    </BarePage>
  );
}
