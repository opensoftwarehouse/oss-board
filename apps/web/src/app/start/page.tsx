import type { Metadata } from "next";
import { BarePage } from "@/components/onboarding/bare-page";
import { StartRedirect } from "@/components/onboarding/start-redirect";
import { setLocale, t } from "@/i18n/generated";

export async function generateMetadata(): Promise<Metadata> {
  await setLocale();
  return { title: t.components.onboarding.start.meta.title };
}

export default function StartPage() {
  return (
    <BarePage>
      <StartRedirect />
    </BarePage>
  );
}
