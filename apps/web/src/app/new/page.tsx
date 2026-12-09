import type { Metadata } from "next";
import { BarePage } from "@/components/onboarding/bare-page";
import { NewWorkspaceForm } from "@/components/onboarding/new-workspace-form";
import { setLocale, t } from "@/i18n/generated";

export async function generateMetadata(): Promise<Metadata> {
  await setLocale();
  return { title: t.components.onboarding.newWorkspace.meta.title };
}

export default function NewWorkspacePage() {
  return (
    <BarePage wide>
      <NewWorkspaceForm />
    </BarePage>
  );
}
