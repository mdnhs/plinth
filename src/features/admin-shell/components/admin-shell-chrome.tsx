// client: connects Sidebar, Topbar, ⌘K jump-to palette, unsaved-changes guard and sign-out
"use client";

import { useEffect, useMemo, useRef, useState, type MouseEvent, type RefObject } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { ImageSource } from "@/shared/lib/image-source";
import { MobileAppBar } from "@/shared/ui/admin/mobile-app-bar";
import { MobileTabBar } from "@/shared/ui/admin/mobile-tab-bar";
import { AdminSidebar } from "@/shared/ui/admin/sidebar";
import { AdminTopbar } from "@/shared/ui/admin/topbar";
import { BottomSheet, BottomSheetItem } from "@/shared/ui/bottom-sheet";
import { Icon } from "@/shared/ui/icon/icon";
import { SearchField } from "@/shared/ui/search-field";
import { Sheet } from "@/shared/ui/sheet";
import { toast } from "@/shared/ui/toast";
import {
  ADMIN_JUMP_TARGETS,
  ADMIN_MOBILE_TABS,
  ADMIN_NAV_GROUPS,
  withNavCounts,
  ADMIN_PRIMARY_ITEM,
  breadcrumbForPath,
  hidesMobileTabBar,
  isRootMobilePath,
  mobileBackHrefForPath,
  mobileTabIdForPath,
  mobileTitleForPath,
  mobileTrailingForPath,
} from "../lib/admin-nav";
import { useMobileAppBar } from "../store/mobile-app-bar";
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
  /** Counts registered by content slices, by href (EXP-078); items without one show no count (ADM-012). */
  navCounts?: Record<string, { count: number }>;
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
 * Wired desktop topbar with the sidebar hamburger, breadcrumb, ⌘K jump-to palette and View site (ADM-014,
 * ADM-018, ADM-072, OD-49, OD-123).
 */
export function AdminShellTopbar({ siteUrl, className }: { siteUrl: string; className?: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const searchRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);

  const { section, page } = breadcrumbForPath(pathname);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ADMIN_JUMP_TARGETS;
    return ADMIN_JUMP_TARGETS.filter(
      (item) => item.label.toLowerCase().includes(q) || item.section.toLowerCase().includes(q),
    );
  }, [query]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchRef.current?.focus();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const jumpTo = (href: string) => {
    setOpen(false);
    setQuery("");
    if (href !== pathname) {
      void confirmAndNavigate(href, router, searchRef.current);
    }
  };

  return (
    <AdminTopbar
      section={section}
      page={page}
      siteUrl={siteUrl}
      searchValue={query}
      onSearchChange={(value) => {
        setQuery(value);
        setOpen(true);
      }}
      onSearchFocus={() => setOpen(true)}
      onSearchBlur={() => {
        // Allow click on palette items before closing on blur.
        setTimeout(() => setOpen(false), 120);
      }}
      onSearchKeyDown={(event) => {
        if (event.key === "Escape") {
          setOpen(false);
          setQuery("");
          searchRef.current?.blur();
        } else if (event.key === "Enter" && matches[0]) {
          event.preventDefault();
          jumpTo(matches[0].href);
        }
      }}
      searchRef={searchRef}
      leading={<AdminSidebarToggle />}
      className={className}
      searchPalette={
        open ? (
          <div
            role="listbox"
            aria-label="Jump to admin page"
            className="absolute top-[calc(100%+6px)] right-0 left-0 z-50 max-h-72 overflow-y-auto rounded-lg border border-border bg-background p-space-1-5 shadow-md"
          >
            {matches.length === 0 ? (
              <p className="px-space-2-5 py-space-2 text-caption text-muted-foreground">
                No matching pages.
              </p>
            ) : (
              matches.map((item) => (
                <button
                  key={item.href}
                  type="button"
                  role="option"
                  aria-selected={pathname === item.href}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    jumpTo(item.href);
                  }}
                  className="flex w-full cursor-pointer items-center gap-space-2-5 rounded-md px-space-2-5 py-space-2 text-left text-label-small text-foreground outline-none hover:bg-muted focus-visible:ring-focus"
                >
                  <Icon name={item.icon} size={16} className="text-muted-foreground" />
                  <span className="flex-1 truncate">{item.label}</span>
                  <span className="text-caption text-muted-foreground">{item.section}</span>
                </button>
              ))
            )}
          </div>
        ) : null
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
  const routeTrailing = mobileTrailingForPath(pathname);
  const trailing = routeTrailing ? { ...routeTrailing, ...override } : null;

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
        {isRoot ? (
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
export function AdminShellMobileTabBar({ className }: { className?: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const activeId = mobileTabIdForPath(pathname);
  const hidden = hidesMobileTabBar(pathname);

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
    <div className={["sticky bottom-0 z-40", className].filter(Boolean).join(" ")}>
      <MobileTabBar items={ADMIN_MOBILE_TABS} activeId={activeId} onSelect={handleSelect} />
    </div>
  );
}
