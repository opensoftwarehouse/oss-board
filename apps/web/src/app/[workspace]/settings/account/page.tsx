import type { Metadata } from "next";
import { AccountPage } from "@/components/account/account-page";
import { setLocale, t } from "@/i18n/generated";

export async function generateMetadata(): Promise<Metadata> {
  await setLocale();
  return { title: t.components.account.meta.title };
}

/** Under a workspace only to keep the sidebar; the account is the same in all of them. */
export default function Page() {
  return <AccountPage />;
}
