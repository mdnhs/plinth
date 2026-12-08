// client: connects Sidebar, Topbar, the ⌘K Search Card, unsaved-changes guard and sign-out
"use client";

import { useMemo, useRef, useState, type MouseEvent, type ReactNode, type RefObject } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { ImageSource } from "@/shared/lib/image-source";
import { MobileAppBar } from "@/shared/ui/admin/mobile-app-bar";
import { MobileTabBar } from "@/shared/ui/admin/mobile-tab-bar";
import { AdminSidebar } from "@/shared/ui/admin/sidebar";
import { AdminTopbar } from "@/shared/ui/admin/topbar";
import { BottomSheet, BottomSheetItem } from "@/shared/ui/bottom-sheet";
import { useToastClearance } from "@/shared/ui/toast";
import { Icon } from "@/shared/ui/icon/icon";
import { SearchField } from "@/shared/ui/search-field";
import { Sheet } from "@/shared/ui/sheet";
import { toast } from "@/shared/ui/toast";
import {
  ADMIN_JUMP_TARGETS,
  ADMIN_MOBILE_TABS,
  ADMIN_NAV_GROUPS,
  withNavCounts,
  withTabCounts,
  type NavCountStat,
  ADMIN_PRIMARY_ITEM,
  breadcrumbForPath,
  hidesMobileTabBar,
  isRootMobilePath,
  mobileBackHrefForPath,
  mobileTabIdForPath,
  mobileTitleForPath,
  mobileSearchForPath,
  mobileTrailingForPath,
} from "../lib/admin-nav";
import { useMobileAppBar } from "../store/mobile-app-bar";
import { AdminSearch } from "./admin-search";
import { ADMIN_SIDEBAR_ID, AdminSidebarToggle, useAdminSidebarState } from "./admin-sidebar-state";
import { selectDirtyTotal, useUnsavedChanges } from "../store/unsaved-changes";

async function confirmAndNavigate(
  href: string,
  router: ReturnType<typeof useRouter>,
  trigger?: HTMLElement | null,
) {
  if (selectDirtyTotal(useUnsavedChanges.getState()) > 0) {
    const discard = await useUnsavedChanges.getState().confirmLeave();
    if (!discard) {
      trigger?.focus();
      return;
    }
  }
  router.push(href);
}

async function performSignOut(signingOut: RefObject<boolean>) {
  if (signingOut.current) return;
  if (selectDirtyTotal(useUnsavedChanges.getState()) > 0) {
    const discard = await useUnsavedChanges.getState().confirmLeave();
    if (!discard) return;
  }
  signingOut.current = true;
  try {
    const res = await fetch("/api/auth/sign-out", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    if (!res.ok) {
      signingOut.current = false;
      toast({
        type: "error",
        title: "Couldn't sign out",
        description: "Check your connection and try again.",
      });
      return;
    }
    window.location.replace("/admin/sign-in");
  } catch {
    signingOut.current = false;
    toast({
      type: "error",
      title: "Couldn't sign out",
      description: "Check your connection and try again.",
    });
  }
}

/** Wired desktop sidebar for `(shell)/layout.tsx` (ADM-011, ADM-018, ADM-037, AUTH-029). */
export function AdminShellSidebar({
  ownerName,
  ownerAvatar,
  siteDomain,
  siteUrl,
  navCounts,
  className,
}: {
  ownerName: string;
  ownerAvatar?: ImageSource;
  siteDomain: string;
  siteUrl: string;
  /**
   * Counts registered by content slices, by href (EXP-078); items without one show no count (ADM-012); an
   * `unread` count is the unread badge (MSG-059).
   */
  navCounts?: Record<string, NavCountStat>;
  className?: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const signingOut = useRef(false);
  const groups = useMemo(() => withNavCounts(ADMIN_NAV_GROUPS, navCounts), [navCounts]);
  const { collapsed } = useAdminSidebarState();

  const handleNavigate = (href: string, event: MouseEvent<HTMLAnchorElement>) => {
    if (
      event.defaultPrevented ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      event.button !== 0
    ) {
      return;
    }
    if (href === pathname) return;
    if (selectDirtyTotal(useUnsavedChanges.getState()) > 0) {
      event.preventDefault();
      const trigger = event.currentTarget;
      void confirmAndNavigate(href, router, trigger);
    }
  };

  return (
    <AdminSidebar
      owner={{ name: ownerName, role: "Portfolio admin", avatar: ownerAvatar }}
      primaryItem={ADMIN_PRIMARY_ITEM}
      groups={groups}
      site={{ label: "Site is live", domain: siteDomain, href: siteUrl }}
      activeHref={pathname}
      onNavigate={handleNavigate}
      onSignOut={() => void performSignOut(signingOut)}
      collapsed={collapsed}
      id={ADMIN_SIDEBAR_ID}
      className={className}
    />
  );
}

/**
 * Wired desktop topbar with the sidebar hamburger, breadcrumb, the Search Card global search and View site
 * (ADM-014, ADM-018, ADM-025..ADM-028, OD-123, OD-124). A chosen page goes through the unsaved-changes guard
 * (ADM-037) like every other in-app navigation.
 */
export function AdminShellTopbar({ siteUrl, className }: { siteUrl: string; className?: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const { section, page } = breadcrumbForPath(pathname);

  return (
    <AdminTopbar
      section={section}
      page={page}
      siteUrl={siteUrl}
      leading={<AdminSidebarToggle />}
      className={className}
      search={
        <AdminSearch
          pathname={pathname}
          onNavigate={(href) => {
            if (href !== pathname) void confirmAndNavigate(href, router);
          }}
        />
      }
    />
  );
}

/**
 * Mobile header bar (`ADM-015..018`, `AUTH-029`): Root bars expose search + account sheet with
 * live-site link and sign-out; Detail bars expose back navigation to the section hub.
 */
export function AdminShellMobileHeader({
  ownerName,
  ownerAvatar,
  siteDomain,
  siteUrl,
  className,
}: {
  ownerName: string;
  ownerAvatar?: ImageSource;
  siteDomain: string;
  siteUrl: string;
  className?: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const signingOut = useRef(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");

  const isRoot = isRootMobilePath(pathname);
  const { page } = breadcrumbForPath(pathname);
  const backHref = mobileBackHrefForPath(pathname);
  const override = useMobileAppBar((s) => s.trailing);
  // A page's own Detail bar (the Messages `?id` detail, MSG-066) wins over the route's bar.
  const detail = useMobileAppBar((s) => s.detail);
  const routeTrailing = mobileTrailingForPath(pathname);
  const trailing = routeTrailing ? { ...routeTrailing, ...override } : null;
  const searchOverride = useMobileAppBar((s) => s.search);
  const routeSearch = mobileSearchForPath(pathname);
  const secondary = routeSearch ? { ...routeSearch, ...searchOverride } : null;

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ADMIN_JUMP_TARGETS;
    return ADMIN_JUMP_TARGETS.filter(
      (item) => item.label.toLowerCase().includes(q) || item.section.toLowerCase().includes(q),
    );
  }, [query]);

  const jumpTo = (href: string) => {
    setSearchOpen(false);
    setQuery("");
    if (href !== pathname) {
      void confirmAndNavigate(href, router);
    }
  };

  const handleBack = (event?: MouseEvent<HTMLAnchorElement>) => {
    if (event && selectDirtyTotal(useUnsavedChanges.getState()) > 0) {
      event.preventDefault();
      void confirmAndNavigate(backHref, router, event.currentTarget);
    }
  };

  return (
    <>
      <header
        className={["sticky top-0 z-40 bg-background pt-[env(safe-area-inset-top)]", className]
          .filter(Boolean)
          .join(" ")}
      >
        {detail ? (
          <MobileAppBar
            type="detail"
            title={detail.title}
            onBack={() => detail.onBack()}
            trailing={detail.trailing}
          />
        ) : isRoot ? (
          <MobileAppBar
            type="root"
            title={page}
            owner={{ name: ownerName, avatar: ownerAvatar }}
            onSearch={() => setSearchOpen(true)}
            onAccount={() => setAccountOpen(true)}
          />
        ) : (
          <MobileAppBar
            type="detail"
            title={mobileTitleForPath(pathname)}
            backHref={backHref}
            trailing={trailing}
            secondary={secondary}
            onBack={handleBack}
            trailingLabel="Account menu"
            onTrailing={() => setAccountOpen(true)}
          />
        )}
      </header>

      <Sheet open={accountOpen} onOpenChange={setAccountOpen}>
        <BottomSheet title={ownerName} subtitle={siteDomain}>
          <div className="flex flex-col gap-space-1">
            <a
              href={siteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center gap-space-2-5 rounded-lg px-space-2-5 py-[14px] text-label-small text-foreground outline-none hover:bg-muted focus-visible:ring-focus"
            >
              <Icon name="arrow-up-right-01" size={16} className="text-muted-foreground" />
              <span className="flex-1">View live site</span>
            </a>
            <BottomSheetItem
              destructive
              icon="logout-01"
              onClick={() => {
                setAccountOpen(false);
                void performSignOut(signingOut);
              }}
            >
              Sign out
            </BottomSheetItem>
          </div>
        </BottomSheet>
      </Sheet>

      <Sheet open={searchOpen} onOpenChange={setSearchOpen}>
        <BottomSheet title="Jump to page" subtitle="Filter admin sections">
          <div className="flex flex-col gap-space-3">
            <SearchField
              aria-label="Search or jump to"
              placeholder="Search or jump to…"
              value={query}
              onChange={setQuery}
            />
            <div className="flex max-h-64 flex-col gap-space-0-5 overflow-y-auto">
              {matches.map((item) => (
                <BottomSheetItem key={item.href} icon={item.icon} onClick={() => jumpTo(item.href)}>
                  {item.label}
                </BottomSheetItem>
              ))}
            </div>
          </div>
        </BottomSheet>
      </Sheet>
    </>
  );
}

/** Mobile bottom tab bar wired to pathname and the dirty-form navigation guard (`ADM-015..018`). */
export function AdminShellMobileTabBar({
  navCounts,
  className,
}: {
  /** The registered nav counts: an `unread` one puts its badge on the matching tab (ADM-022, MSG-059). */
  navCounts?: Record<string, NavCountStat>;
  className?: string;
}) {
  const pathname = usePathname();
  const tabs = useMemo(() => withTabCounts(ADMIN_MOBILE_TABS, navCounts), [navCounts]);
  const router = useRouter();
  const activeId = mobileTabIdForPath(pathname);
  const detailHidesTabBar = useMobileAppBar((s) => Boolean(s.detail?.hideTabBar));
  const hidden = hidesMobileTabBar(pathname) || detailHidesTabBar;

  const handleSelect = (href: string, event: MouseEvent<HTMLAnchorElement>) => {
    if (
      event.defaultPrevented ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      event.button !== 0
    ) {
      return;
    }
    if (href === pathname) return;
    if (selectDirtyTotal(useUnsavedChanges.getState()) > 0) {
      event.preventDefault();
      void confirmAndNavigate(href, router, event.currentTarget);
    }
  };

  if (hidden) return null;
  return (
    <DockedTabBar className={className}>
      <MobileTabBar items={tabs} activeId={activeId} onSelect={handleSelect} />
    </DockedTabBar>
  );
}

/** The docked tab bar: while it is shown the toasts (a deleted message's Undo) sit above it (MSG-067). */
function DockedTabBar({ className, children }: { className?: string; children: ReactNode }) {
  const bar = useRef<HTMLDivElement>(null);
  useToastClearance(bar, { docked: true });
  return (
    <div ref={bar} className={["sticky bottom-0 z-40", className].filter(Boolean).join(" ")}>
      {children}
    </div>
  );
}
