import type { Metadata } from "next";
import { BareHeading, BarePage } from "@/components/onboarding/bare-page";
import { NewWorkspaceForm } from "@/components/onboarding/new-workspace-form";
import { setLocale, t } from "@/i18n/generated";

export async function generateMetadata(): Promise<Metadata> {
  await setLocale();
  return { title: t.components.onboarding.newWorkspace.meta.title };
}

export default async function NewWorkspacePage() {
  await setLocale();
  const L = t.components.onboarding.newWorkspace;
  return (
    <BarePage>
      <BareHeading title={L.title} lead={L.lead} />
      <NewWorkspaceForm />
    </BarePage>
  );
}
