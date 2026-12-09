import type { Metadata } from "next";
import { Suspense } from "react";
import { AcceptInvite } from "@/components/onboarding/accept-invite";
import { BareHeading, BarePage } from "@/components/onboarding/bare-page";
import { Skeleton } from "@/components/ui/skeleton";
import { setLocale, t } from "@/i18n/generated";

export async function generateMetadata(): Promise<Metadata> {
  await setLocale();
  return {
    title: t.components.onboarding.invite.meta.title,
    // the token in the URL is a credential; keep it out of search results
    robots: { index: false },
    referrer: "no-referrer",
  };
}

export default async function InvitePage({
  params,
}: PageProps<"/invite/[token]">) {
  await setLocale();
  const L = t.components.onboarding.invite;
  return (
    <BarePage>
      <BareHeading title={L.title} lead={L.lead} />
      <Suspense fallback={<Skeleton className="h-10 w-40" />}>
        <Accept params={params} />
      </Suspense>
    </BarePage>
  );
}

async function Accept({
  params,
}: {
  params: PageProps<"/invite/[token]">["params"];
}) {
  const { token } = await params;
  return <AcceptInvite token={token} />;
}
