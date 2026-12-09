"use client";

import { ChevronsUpDown, CircleUser, LogOut } from "lucide-react";
import Link from "next/link";
import { LOCALES, useLocaleSwitch } from "@/components/locale-toggle";
import { useThemeSwitch } from "@/components/theme-toggle";
import {
  Menu,
  MenuCheckboxItem,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioSegment,
  MenuSeparator,
  MenuTrigger,
} from "@/components/ui/menu";
import { SidebarMenuButton } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { UserAvatar } from "@/components/user-avatar";
import type { Locale } from "@/i18n/generated";
import { useT } from "@/i18n/use-t";
import { useMe } from "@/lib/api/hooks";
import { authClient } from "@/lib/auth-client";
import { DATA_SOURCE } from "@/lib/data-source";

async function signOut() {
  await authClient.signOut();
  // a full load drops the query cache, so nothing of this session lingers
  window.location.assign("/login");
}

/**
 * The person in the sidebar footer. Their account, language and theme live
 * in its menu, so the footer is one row and every choice is a menu item the
 * arrow keys reach.
 */
export function UserMenu({
  workspaceSlug,
  locale,
}: {
  workspaceSlug: string;
  locale: Locale;
}) {
  const t = useT();
  const me = useMe();
  const { shown, speak } = useLocaleSwitch(locale);
  const theme = useThemeSwitch();

  return (
    <Menu>
      <MenuTrigger
        render={<SidebarMenuButton size="lg" />}
        data-testid="user-menu"
      >
        {me.data ? (
          <>
            <UserAvatar user={me.data} className="size-8" />
            <span className="grid min-w-0 flex-1 leading-tight">
              <span className="text-foreground truncate text-[0.8125rem] font-medium">
                {me.data.name}
              </span>
              <span className="num text-muted-foreground truncate text-[0.6875rem]">
                @{me.data.handle}
              </span>
            </span>
          </>
        ) : (
          <Skeleton className="h-4 w-20" />
        )}
        <ChevronsUpDown className="text-muted-foreground size-3.5" />
      </MenuTrigger>
      <MenuPopup align="start" side="top" className="min-w-60">
        {me.data && (
          <div className="flex items-center gap-3 px-2 pt-2 pb-2.5">
            <UserAvatar user={me.data} className="size-10 text-[0.75rem]" />
            <span className="grid min-w-0 leading-tight">
              <span className="truncate font-medium">{me.data.name}</span>
              <span className="num text-muted-foreground truncate text-[0.75rem]">
                @{me.data.handle}
              </span>
            </span>
          </div>
        )}
        <MenuSeparator />
        <MenuItem render={<Link href={`/${workspaceSlug}/settings/account`} />}>
          <CircleUser />
          {t.components.shell.account}
        </MenuItem>
        <MenuCheckboxItem
          // a checkbox, so assistive tech hears the state, not just a new label
          variant="switch"
          checked={theme.dark}
          onClick={(e) => theme.toggle(e.currentTarget)}
        >
          {t.components.theme.dark}
        </MenuCheckboxItem>
        <MenuSeparator />
        <MenuGroup className="flex items-center justify-between gap-3 py-1 pe-1">
          <MenuGroupLabel className="py-0 text-[0.8125rem] font-normal">
            {t.components.language.label}
          </MenuGroupLabel>
          <MenuRadioGroup
            value={shown}
            onValueChange={(next) => speak(next as Locale)}
            className="bg-foreground/5 flex gap-0.5 rounded-lg p-0.5"
          >
            {LOCALES.map((code) => (
              <MenuRadioSegment
                key={code}
                value={code}
                lang={code}
                aria-label={t.components.language[code]}
                closeOnClick={false}
              >
                {code}
              </MenuRadioSegment>
            ))}
          </MenuRadioGroup>
        </MenuGroup>
        <MenuSeparator />
        {DATA_SOURCE === "api" ? (
          <MenuItem onClick={signOut}>
            <LogOut />
            {t.components.shell.signOut}
          </MenuItem>
        ) : (
          // the demo has no session: leaving is just going back
          <MenuItem render={<Link href="/login" />}>
            <LogOut />
            {t.components.shell.signOut}
          </MenuItem>
        )}
      </MenuPopup>
    </Menu>
  );
}
