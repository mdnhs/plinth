// client: tabs and search in the URL (nuqs), the row menus and drag/keyboard reorder of /admin/experience
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { parseAsString, parseAsStringLiteral, useQueryState } from "nuqs";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { adminFetch, showApiErrorToast } from "@/features/admin-shell/client";
import { mediaUrl } from "@/features/content-editor/client";
import { useReorderList } from "@/shared/lib/use-reorder-list";
import { useSerialSaves } from "@/shared/lib/use-serial-saves";
import { Button } from "@/shared/ui/button";
import { EmptyState } from "@/shared/ui/empty-state";
import { Icon } from "@/shared/ui/icon/icon";
import { SearchField } from "@/shared/ui/search-field";
import { StatusBadge } from "@/shared/ui/status-badge";
import { Tab, Tabs } from "@/shared/ui/tab";
import { formatMonth } from "../../lib/period";
import {
  filterAdminList,
  LIST_TABS,
  listCounts,
  relativeTime,
  type ListTab,
} from "../../lib/admin";
import type { AdminExperienceList, AdminExperienceListItem } from "../../schemas/experience";
import { LogoTile, logoVariantKey } from "./logo-tile";
import { MobileExperienceList } from "./mobile-experience-list";
import { RowMenu } from "./row-menu";

const tabParser = parseAsStringLiteral(LIST_TABS).withDefault("all");
const queryParser = parseAsString.withDefault("");

export type ExperienceListProps = {
  initial: AdminExperienceList;
  /** Server time (ISO) for the relative Updated column; the client clock is used when omitted. */
  now?: string;
};

function Period({ item }: { item: AdminExperienceListItem }) {
  if (!item.startMonth) return <span className="text-muted-foreground">—</span>;
  return (
    <span>
      {formatMonth(item.startMonth)} –{" "}
      {item.isCurrent || !item.endMonth ? (
        <span className="font-semibold text-brand-foreground">Present</span>
      ) : (
        formatMonth(item.endMonth)
      )}
    </span>
  );
}

const ICON_LINK =
  "inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md border border-input bg-background text-foreground outline-none hover:bg-accent active:bg-border focus-visible:ring-focus";

/**
 * `/admin/experience` (EXP-030..EXP-033, Figma `92:1451`): header, All / Published / Drafts tabs and the search in
 * the URL (`?tab=`, `?q=`), the roles table with drag and keyboard reorder (All tab, no search; OD-99), row menus,
 * empty states and the footnote.
 */
export function ExperienceList({ initial, now }: ExperienceListProps) {
  const router = useRouter();
  const [tab, setTab] = useQueryState("tab", tabParser);
  const [query, setQuery] = useQueryState("q", queryParser);
  const [items, setItems] = useState(initial.items);
  // The order version the next save sends: a ref, because saves are queued and each must send the version the
  // previous one returned (two quick moves must not answer 409 against each other).
  const orderVersion = useRef(initial.orderVersion);
  // New server data (router.refresh, or Next showing this kept-alive page again) replaces the local list.
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    setSeen(initial);
    setItems(initial.items);
  }
  useEffect(() => {
    orderVersion.current = initial.orderVersion;
  }, [initial]);
  const clock = useMemo(() => (now ? new Date(now) : new Date()), [now]);

  const counts = listCounts(items);
  const shown = filterAdminList(items, tab, query);
  const reorderable = tab === "all" && query.trim() === "";
  // The mobile list has no search field: a `?q=` from the desktop layout is ignored there (EXP-050).
  const mobileShown = filterAdminList(items, tab, "");
  const mobileReorderable = tab === "all";

  const reload = useCallback(async () => {
    const fresh = await adminFetch<AdminExperienceList>("/api/admin/experience");
    if (fresh.ok) {
      setItems(fresh.data.items);
      orderVersion.current = fresh.data.orderVersion;
    }
  }, []);

  const save = useCallback(
    async (next: AdminExperienceListItem[], previous: AdminExperienceListItem[]) => {
      const res = await adminFetch<{ orderVersion: number }>("/api/admin/experience/order", {
        method: "PUT",
        json: { ids: next.map((i) => i.id), version: orderVersion.current },
      });
      if (res.ok) {
        orderVersion.current = res.data.orderVersion;
        return true;
      }
      if (res.kind === "version_conflict") {
        await reload();
        showApiErrorToast(res, { subject: "The list order" });
        return false;
      }
      setItems(previous);
      showApiErrorToast(res, { subject: "The list order" });
      return false;
    },
    [reload],
  );

  /**
   * Order saves run one after the other (EXP-032); a failed one drops the saves queued behind it, which carry the
   * move the list just reverted.
   */
  const enqueueSave = useSerialSaves();
  const commit = useCallback(
    (next: AdminExperienceListItem[], previous: AdminExperienceListItem[]) =>
      enqueueSave(() => save(next, previous)),
    [enqueueSave, save],
  );

  const reorder = useReorderList({
    items,
    getId: (item) => item.id,
    getLabel: (item) => item.role || item.company || "Untitled role",
    onPreview: setItems,
    onCommit: (next, previous) => void commit(next, previous),
    disabled: !reorderable,
  });

  const emptyFor = (search: string, visible: AdminExperienceListItem[]) => {
    const emptyCopy =
      items.length === 0
        ? null
        : search.trim()
          ? { title: `No roles match “${search.trim()}”` }
          : tab === "drafts"
            ? { title: "No drafts" }
            : tab === "published"
              ? { title: "No published roles" }
              : null;
    return items.length === 0 ? (
      <EmptyState
        icon="briefcase-01"
        title="No roles yet"
        description="Add the places you've worked; they appear in the Experience section."
        action={
          <Button asChild>
            <Link href="/admin/experience/new">
              <Icon name="plus-sign" size={16} />
              Add experience
            </Link>
          </Button>
        }
      />
    ) : emptyCopy && visible.length === 0 ? (
      <EmptyState icon={search.trim() ? "search-01" : "briefcase-01"} title={emptyCopy.title} />
    ) : null;
  };
  const empty = emptyFor(query, shown);

  return (
    <>
      {/* Below lg the mobile list of `108:5117` (OD-54); one list state, two layouts switched by CSS. */}
      <div className="lg:hidden">
        <MobileExperienceList
          items={items}
          shown={mobileShown}
          counts={counts}
          tab={tab}
          onTabChange={(next) => void setTab(next)}
          reorderable={mobileReorderable}
          storagePublicBaseUrl={initial.storagePublicBaseUrl}
          empty={emptyFor("", mobileShown)}
          onPreview={setItems}
          onCommit={(next, previous) => void commit(next, previous)}
          onDone={() => {
            void reload();
            router.refresh();
          }}
        />
      </div>
      <div className="hidden flex-col gap-space-6 lg:flex" data-slot="experience-list-page">
        {/* Page header 92:1619: items-end, gap 16; title block gap 4; actions gap 8. */}
        <div data-slot="experience-list-header" className="flex items-end gap-space-4">
          <div className="flex min-w-px flex-1 flex-col gap-space-1">
            <h1 className="text-heading-admin-page text-foreground">Experience</h1>
            <p className="text-body-small text-foreground-secondary">
              Roles shown in the Experience section. Newest first by default — drag to change the
              order.
            </p>
          </div>
          <div
            data-slot="experience-list-actions"
            className="flex shrink-0 items-center gap-space-2"
          >
            {/* Widths pinned to Figma (155 / 151): Chrome sets these Manrope labels about 1px narrower. */}
            <Button asChild variant="outline" className="w-[155px]">
              <a href="/#experience" target="_blank" rel="noopener noreferrer">
                <Icon name="view" size={16} />
                Preview section
              </a>
            </Button>
            <Button asChild className="w-[151px]">
              <Link href="/admin/experience/new">
                <Icon name="plus-sign" size={16} />
                Add experience
              </Link>
            </Button>
          </div>
        </div>

        {/* List area 92:1624: gap 16. */}
        <div className="flex flex-col gap-space-4">
          {/* Toolbar 92:1625: bottom stroke, gap 24, tabs (gap 24) and the 260px search (8px above the stroke). */}
          <div
            data-slot="experience-list-toolbar"
            className="flex items-end gap-space-6 border-b border-border"
          >
            {/* Tab widths pinned to Figma (46 / 95 / 71): Chrome sets the labels about 1px narrower. */}
            <div className="min-w-px flex-1 [&_[role=tab]:nth-child(1)]:min-w-[46px] [&_[role=tab]:nth-child(2)]:min-w-[95px] [&_[role=tab]:nth-child(3)]:min-w-[71px] [&_[role=tablist]]:gap-space-6">
              <Tabs
                value={tab}
                onValueChange={(v) => void setTab(v as ListTab)}
                label="Filter roles"
              >
                <Tab value="all" count={counts.all}>
                  All
                </Tab>
                <Tab value="published" count={counts.published}>
                  Published
                </Tab>
                <Tab value="drafts" count={counts.drafts}>
                  Drafts
                </Tab>
              </Tabs>
            </div>
            <div data-slot="experience-list-search" className="w-[260px] shrink-0 pb-space-2">
              <SearchField
                value={query}
                onChange={(value) => void setQuery(value || null)}
                placeholder="Search roles or companies…"
              />
            </div>
          </div>

          <p className="sr-only" aria-live="polite">
            {reorder.announcement}
          </p>

          {/* Card 92:1645: radius xl, 1px `border`, `card`, Shadow/sm. */}
          <div
            role="table"
            aria-label="Roles"
            data-slot="experience-list-card"
            className="overflow-hidden rounded-xl border border-border bg-card shadow-sm"
          >
            <div role="rowgroup">
              {/* Table head 92:1646: `surface-subtle`, padding 10/16, gap 16, Label/Group uppercase. */}
              <div
                role="row"
                data-slot="experience-list-head"
                className="flex items-start gap-space-4 border-b border-border bg-surface-subtle px-space-4 py-space-2-5 text-label-group text-foreground-secondary uppercase"
              >
                <span role="columnheader" className="h-4 w-[74px] shrink-0">
                  <span className="sr-only">Order and logo</span>
                </span>
                <span role="columnheader" className="min-w-px flex-1">
                  Role
                </span>
                <span role="columnheader" className="h-4 w-[220px] shrink-0">
                  Period
                </span>
                <span role="columnheader" className="h-4 w-[110px] shrink-0">
                  Status
                </span>
                <span role="columnheader" className="h-4 w-[110px] shrink-0">
                  Updated
                </span>
                <span role="columnheader" className="h-4 w-[84px] shrink-0">
                  <span className="sr-only">Actions</span>
                </span>
              </div>
            </div>
            <div role="rowgroup">
              {shown.map((item) => {
                const label = item.role || item.company || "Untitled role";
                const moving = reorder.movingId === item.id;
                const logo = mediaUrl(
                  initial.storagePublicBaseUrl,
                  logoVariantKey(item.logoKey, item.logoVariants, 80),
                );
                return (
                  <div
                    key={item.id}
                    role="row"
                    ref={reorder.register(item.id)}
                    data-slot="experience-row"
                    data-moving={moving || undefined}
                    className="group flex items-center gap-space-4 border-b border-border px-space-4 py-space-3-5 last:border-b-0 hover:bg-surface-subtle data-[moving]:bg-surface-subtle"
                  >
                    {/* Lead 92:1658: handle 18 + logo 40, gap 16. */}
                    <div
                      role="cell"
                      data-slot="experience-row-lead"
                      className="flex shrink-0 items-center gap-space-4"
                    >
                      <button
                        type="button"
                        aria-label={`Reorder ${label}`}
                        aria-pressed={reorder.keyboardId === item.id}
                        disabled={!reorderable}
                        data-slot="experience-row-handle"
                        onPointerDown={(e) => reorder.onHandlePointerDown(item.id, e)}
                        onKeyDown={(e) => reorder.onHandleKeyDown(item.id, e)}
                        className="flex size-[18px] shrink-0 cursor-grab touch-none items-center justify-center rounded-xs text-muted-foreground outline-none group-hover:text-foreground focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50 active:cursor-grabbing"
                      >
                        <Icon name="drag-drop-vertical" size={18} />
                      </button>
                      <LogoTile company={item.company} logoUrl={logo} size={40} />
                    </div>
                    <div
                      role="cell"
                      data-slot="experience-row-role"
                      className="flex min-w-px flex-1 flex-col gap-space-0-5"
                    >
                      <span className="truncate text-label-strong leading-[19px] text-foreground">
                        {label}
                      </span>
                      <span className="truncate text-label-xsmall leading-4 text-muted-foreground">
                        {[item.company, item.location].filter(Boolean).join(" · ")}
                      </span>
                    </div>
                    <div
                      role="cell"
                      data-slot="experience-row-period"
                      className="flex h-5 w-[220px] shrink-0 items-center text-body-small text-foreground"
                    >
                      <Period item={item} />
                    </div>
                    <div role="cell" className="flex h-[22px] w-[110px] shrink-0 items-start">
                      <StatusBadge status={item.status} />
                    </div>
                    <div
                      role="cell"
                      className="h-5 w-[110px] shrink-0 text-label-xsmall leading-5 text-muted-foreground"
                    >
                      {relativeTime(item.updatedAt, clock)}
                    </div>
                    <div
                      role="cell"
                      data-slot="experience-row-actions"
                      className="flex shrink-0 items-start gap-space-1"
                    >
                      <Link
                        href={`/admin/experience/${item.id}`}
                        aria-label={`Edit ${[item.role, item.company].filter(Boolean).join(" · ") || "role"}`}
                        className={ICON_LINK}
                      >
                        <Icon name="pencil-edit-02" size={22} />
                      </Link>
                      <RowMenu
                        role={item}
                        onEdit={() => router.push(`/admin/experience/${item.id}`)}
                        onDone={() => {
                          void reload();
                          router.refresh();
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            {empty}
          </div>

          {/* Footnote 92:1790: 16px alert-circle, gap 8, Caption `muted-foreground`. */}
          <p
            data-slot="experience-list-footnote"
            className="flex items-center gap-space-2 text-caption leading-4 text-muted-foreground"
          >
            <Icon name="alert-circle" size={16} className="shrink-0" />
            Drafts never appear on the site. The role marked “I currently work here” shows “Present”
            in green.
          </p>
        </div>
      </div>
    </>
  );
}
