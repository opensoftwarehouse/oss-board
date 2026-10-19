import { Suspense } from "react";
import { AppShell } from "@/components/shell/app-shell";
import { Skeleton } from "@/components/ui/skeleton";
import { setLocale } from "@/i18n/generated";

export default function WorkspaceLayout({
  children,
  params,
}: LayoutProps<"/[workspace]">) {
  return (
    <Suspense fallback={<ShellFallback />}>
      <Shell params={params}>{children}</Shell>
    </Suspense>
  );
}

async function Shell({
  params,
  children,
}: {
  params: LayoutProps<"/[workspace]">["params"];
  children: React.ReactNode;
}) {
  const [{ workspace }, locale] = await Promise.all([params, setLocale()]);
  return (
    <AppShell workspaceSlug={workspace} locale={locale}>
      {children}
    </AppShell>
  );
}

function ShellFallback() {
  return (
    <div className="flex min-h-0 flex-1">
      <div className="hidden w-60 shrink-0 space-y-3 border-r p-3 md:block">
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-4 w-28" />
      </div>
      <div className="flex-1" />
    </div>
  );
}
