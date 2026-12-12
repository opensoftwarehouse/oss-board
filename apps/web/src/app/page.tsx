import type { Metadata } from "next";
import { Landing } from "@/components/landing/landing";
import { setLocale, t } from "@/i18n/generated";

export async function generateMetadata(): Promise<Metadata> {
  await setLocale();
  const L = t.components.landing.meta;
  return { title: { absolute: L.title }, description: L.description };
}

export default function Home() {
  return <Landing />;
}
