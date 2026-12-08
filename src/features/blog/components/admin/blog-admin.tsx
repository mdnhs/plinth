// client: tabs and search in the URL (nuqs), list reads per tab and search, Load more and the row menus (BLG-030..BLG-035)
"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { parseAsString, parseAsStringLiteral, useQueryState } from "nuqs";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { adminFetch, showApiErrorToast, useMobileAppBar } from "@/features/admin-shell/client";
import { useLgUp } from "@/shared/lib/use-lg-up";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";
import { SearchField } from "@/shared/ui/search-field";
import { Tab, Tabs } from "@/shared/ui/tab";
import { ADMIN_TABS, listRowMeta, mobileSheetSubtitle } from "../../lib/admin";
import type { AdminPostList, AdminPostListItem, AdminTab } from "../../schemas/post";
import { BlogEmpty } from "./blog-empty";
import { MOBILE_SEARCH_ID, MobilePostList } from "./mobile-post-list";
import { PostList } from "./post-list";
import { RowMenu, type PostAction } from "./row-menu";

const tabParser = parseAsStringLiteral(ADMIN_TABS).withDefault("all");
const queryParser = parseAsString.withDefault("");

export type BlogAdminProps = {
  /** The first page for the URL's tab and search. */
  initial: AdminPostList;
  /** The site time zone (OD-189) for the meta lines. */
  zone: string;
  /** Server time (ISO) for the relative edit times. */
  now?: string;
};

const listUrl = (tab: AdminTab, q: string, cursor?: string | null) => {
  const params = new URLSearchParams();
  if (tab !== "all") params.set("tab", tab);
  if (q.trim()) params.set("q", q.trim());
  if (cursor) params.set("cursor", cursor);
  const query = params.toString();
  return `/api/admin/blog${query ? `?${query}` : ""}`;
};

/** The last list URL, so the editor's "All posts" goes back to the same tab and search (BLG-036). */
export const LAST_LIST_KEY = "plinth.blog.lastList";

/**
 * `/admin/blog` (BLG-030..BLG-035, Figma `98:3032`): page header with Write a post, the tabs All / Published /
 * Scheduled / Drafts with their counts and the search in the URL (`?tab=`, `?q=`), the post card with the row menus
 * and Load more, and the empty states.
 */
export function BlogAdmin({ initial, zone, now }: BlogAdminProps) {
  const router = useRouter();
  const [tab, setTab] = useQueryState("tab", tabParser);
  const [query, setQuery] = useQueryState("q", queryParser);
  const [list, setList] = useState(initial);
  const [loading, setLoading] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const clock = useMemo(() => (now ? new Date(now) : new Date()), [now]);
  const request = useRef(0);
  // One layout below lg, the other from lg up; both (each hidden by CSS) until the browser knows (BLG-050).
  const lgUp = useLgUp();
  const showMobile = lgUp !== true;
  const showDesktop = lgUp !== false;
  const [searchOpen, setSearchOpen] = useState(() => Boolean(query));

  // New server data (router.refresh, or Next showing this kept-alive page again) replaces the local list.
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    setSeen(initial);
    setList(initial);
  }

  const load = useCallback(async (nextTab: AdminTab, q: string) => {
    const id = (request.current += 1);
    setLoading(true);
    const res = await adminFetch<AdminPostList>(listUrl(nextTab, q));
    if (id !== request.current) return;
    setLoading(false);
    if (res.ok) setList(res.data);
    else showApiErrorToast(res, { subject: "The post list" });
  }, []);

  // Tab and search changes read the list again (the search is debounced while typing).
  const filterKey = `${tab}\u0000${query}`;
  const firstKey = useRef(filterKey);
  useEffect(() => {
    if (filterKey === firstKey.current) return;
    firstKey.current = "";
    const timer = setTimeout(() => void load(tab, query), 250);
    return () => clearTimeout(timer);
  }, [filterKey, load, tab, query]);

  useEffect(() => {
    try {
      sessionStorage.setItem(LAST_LIST_KEY, window.location.search);
    } catch {}
  }, [filterKey]);

  const reload = useCallback(() => {
    void load(tab, query);
    router.refresh();
  }, [load, router, tab, query]);

  const loadMore = async () => {
    if (!list.nextCursor) return;
    // The same request counter as the tab and search reads: a later read wins, a stale page is dropped (M4).
    const id = (request.current += 1);
    setLoading(true);
    const res = await adminFetch<AdminPostList>(listUrl(tab, query, list.nextCursor));
    if (id !== request.current) return;
    setLoading(false);
    if (!res.ok) {
      showApiErrorToast(res, { subject: "The post list" });
      return;
    }
    setList((prev) => ({
      ...res.data,
      items: [
        ...prev.items,
        ...res.data.items.filter((i) => !prev.items.some((p) => p.id === i.id)),
      ],
    }));
  };

  // The mobile app bar's search icon opens the search row (BLG-050); keyed by this route's pathname.
  const pathname = usePathname();
  const setSearch = useMobileAppBar((s) => s.setSearch);
  const clearTrailing = useMobileAppBar((s) => s.clearTrailing);
  const searchShown = searchOpen || Boolean(query);
  useEffect(() => {
    setSearch(pathname, {
      expanded: searchShown,
      // Points at the row only while it is in the page; one press opens it, the next closes it and clears ?q=.
      controls: searchShown ? MOBILE_SEARCH_ID : undefined,
      onClick: () => {
        if (searchShown) {
          // Closing the row clears its search.
          setSearchOpen(false);
          void setQuery(null);
        } else setSearchOpen(true);
      },
    });
  }, [pathname, searchShown, setQuery, setSearch]);
  useEffect(() => () => clearTrailing(pathname), [clearTrailing, pathname]);

  const onDone = (action: PostAction) => {
    reload();
    // The deleted row is gone: focus returns to the page heading (BLG-033).
    if (action === "delete") requestAnimationFrame(() => headingRef.current?.focus());
  };

  const menu = (item: AdminPostListItem) => (
    <RowMenu
      post={{
        id: item.id,
        title: item.title,
        status: item.status,
        version: item.version,
        slug: item.slug,
        hasDraft: item.hasDraft,
      }}
      onEdit={() => router.push(`/admin/blog/${item.id}`)}
      onDone={onDone}
      onReload={reload}
    />
  );

  const { counts } = list;

  return (
    <div className="flex flex-col gap-space-6" data-slot="blog-list-page">
      {/* Page header 98:3191: items-end, gap 16; title block gap 4. Below lg the app bar shows the title: the h1 is
          for assistive technology only (BLG-050). */}
      <div data-slot="blog-list-header" className="flex items-end gap-space-4 max-lg:contents">
        <div className="flex min-w-px flex-1 flex-col gap-space-1 max-lg:contents">
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="text-heading-admin-page text-foreground outline-none max-lg:sr-only"
          >
            Blog
          </h1>
          <p className="text-body-small text-foreground-secondary max-lg:hidden">
            Posts in the Blog section. The 3 newest published posts show on the homepage; pin one to
            keep it first.
          </p>
        </div>
        <div
          data-slot="blog-list-actions"
          className="flex shrink-0 items-center gap-space-2 max-lg:hidden"
        >
          <Button asChild>
            <Link href="/admin/blog/new" data-slot="blog-write" className="min-w-[130px]">
              <Icon name="pencil-edit-02" size={16} />
              Write a post
            </Link>
          </Button>
        </div>
      </div>

      {showMobile ? (
        <div className="lg:hidden" aria-busy={loading || undefined}>
          <MobilePostList
            items={list.items}
            counts={counts}
            tab={tab}
            onTabChange={(v) => void setTab(v)}
            query={query}
            onQueryChange={(value) => void setQuery(value || null)}
            searchOpen={searchShown}
            meta={(item) => listRowMeta(item, clock, zone)}
            subtitle={(item) => mobileSheetSubtitle(item, clock, zone)}
            remaining={list.remaining}
            loading={loading}
            onLoadMore={() => void loadMore()}
            empty={
              list.items.length === 0 ? (
                <BlogEmpty tab={tab} query={query} total={counts.all} />
              ) : null
            }
            onDone={onDone}
            onReload={reload}
          />
        </div>
      ) : null}

      {/* Toolbar 98:3196: bottom stroke, gap 12; tabs (gap 24) and the 260 search (8 below). */}
      {showDesktop ? (
        <div className="flex flex-col gap-space-6 max-lg:hidden">
          <div
            data-slot="blog-list-toolbar"
            className="flex items-end gap-space-3 border-b border-border"
          >
            {/* Tab widths pinned to Figma (47 / 95 / 101 / 68): Chrome sets the labels about 1px narrower. */}
            <div className="min-w-px flex-1 [&_[role=tab]:nth-child(1)]:min-w-[47px] [&_[role=tab]:nth-child(2)]:min-w-[95px] [&_[role=tab]:nth-child(3)]:min-w-[101px] [&_[role=tab]:nth-child(4)]:min-w-[68px] [&_[role=tablist]]:gap-space-6">
              <Tabs
                value={tab}
                onValueChange={(v) => void setTab(v as AdminTab)}
                label="Filter posts"
              >
                <Tab value="all" count={counts.all}>
                  All
                </Tab>
                <Tab value="published" count={counts.published}>
                  Published
                </Tab>
                <Tab value="scheduled" count={counts.scheduled}>
                  Scheduled
                </Tab>
                <Tab value="drafts" count={counts.drafts}>
                  Drafts
                </Tab>
              </Tabs>
            </div>
            <div data-slot="blog-list-search" className="w-[260px] shrink-0 pb-space-2">
              <SearchField
                value={query}
                onChange={(value) => void setQuery(value || null)}
                placeholder="Search posts…"
                label="Search posts"
              />
            </div>
          </div>

          <div aria-busy={loading || undefined}>
            {list.items.length === 0 ? (
              <BlogEmpty tab={tab} query={query} total={counts.all} />
            ) : (
              <PostList
                items={list.items}
                meta={(item) => listRowMeta(item, clock, zone)}
                menu={menu}
                remaining={list.remaining}
                loading={loading}
                onLoadMore={() => void loadMore()}
              />
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
