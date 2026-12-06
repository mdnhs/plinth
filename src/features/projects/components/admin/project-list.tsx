// client: tabs, search and view in the URL (nuqs), selection and bulk actions, row menus and reorder mode
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { parseAsString, parseAsStringLiteral, useQueryState } from "nuqs";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { adminFetch, showApiErrorToast } from "@/features/admin-shell/client";
import { moveItem, useReorderList } from "@/shared/lib/use-reorder-list";
import { useSerialSaves } from "@/shared/lib/use-serial-saves";
import { Button } from "@/shared/ui/button";
import { EmptyState } from "@/shared/ui/empty-state";
import { Icon } from "@/shared/ui/icon/icon";
import { SearchField } from "@/shared/ui/search-field";
import { Tab, Tabs } from "@/shared/ui/tab";
import { toast } from "@/shared/ui/toast";
import {
  bulkTargets,
  bulkToast,
  draftWarning,
  filterAdminList,
  homepageIds,
  LIST_TABS,
  LIST_VIEWS,
  listCounts,
  listFootnote,
  relativeTime,
  type BulkResult,
  type ListTab,
  type ListView,
} from "../../lib/admin";
import type {
  AdminProjectList,
  AdminProjectListItem,
  ProjectBulkAction,
} from "../../schemas/project";
import { BulkBar } from "./bulk-bar";
import { coverThumbUrl, menuProject } from "./list-parts";
import { MobileProjectList } from "./mobile-project-list";
import { ProjectGrid } from "./project-grid";
import { ProjectTable, type ListRow } from "./project-table";
import { DeleteProjectDialog, RowMenu } from "./row-menu";

const tabParser = parseAsStringLiteral(LIST_TABS).withDefault("all");
const queryParser = parseAsString.withDefault("");
const viewParser = parseAsStringLiteral(LIST_VIEWS).withDefault("list");

export type ProjectListProps = {
  initial: AdminProjectList;
  /** Server time (ISO) for the relative Updated column; the client clock is used when omitted. */
  now?: string;
};

const VIEW_OPTION =
  "flex cursor-pointer items-start rounded-sm p-space-2 text-muted-foreground outline-none aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-xs focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50";

/**
 * `/admin/projects` (PRJ-030..PRJ-036, Figma `94:1950`): header with Reorder and Add project, All / Published /
 * Drafts tabs, search and the list/grid toggle in the URL (`?tab=`, `?q=`, `?view=`), the bulk bar for the selected
 * rows, the table (or the grid), row menus, reorder mode, empty states and the footer.
 */
export function ProjectList({ initial, now }: ProjectListProps) {
  const router = useRouter();
  const [tab, setTab] = useQueryState("tab", tabParser);
  const [query, setQuery] = useQueryState("q", queryParser);
  const [view, setView] = useQueryState("view", viewParser);
  const [items, setItems] = useState(initial.items);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [reordering, setReordering] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // The order version the next save sends: a ref, because saves are queued (two quick moves must not 409).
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
  // The selection belongs to one tab and search: it clears when either changes (PRJ-033).
  const filterKey = `${tab}\u0000${query}`;
  const [seenFilter, setSeenFilter] = useState(filterKey);
  if (seenFilter !== filterKey) {
    setSeenFilter(filterKey);
    setSelected(new Set());
  }
  const clock = useMemo(() => (now ? new Date(now) : new Date()), [now]);

  const counts = listCounts(items);
  const shown = filterAdminList(items, tab, query);
  const canReorder = tab === "all" && query.trim() === "";
  const inReorder = reordering && canReorder;
  const layout: ListView = inReorder ? "list" : view;
  const onHomepage = homepageIds(items);
  const shownIds = new Set(shown.map((i) => i.id));
  // The mobile list has no search field: a `?q=` from the desktop layout is ignored there (PRJ-050).
  const mobileShown = filterAdminList(items, tab, "");
  const selectedShown = shown.filter((i) => selected.has(i.id));

  const reload = useCallback(async () => {
    const fresh = await adminFetch<AdminProjectList>("/api/admin/projects");
    if (fresh.ok) {
      setItems(fresh.data.items);
      orderVersion.current = fresh.data.orderVersion;
    }
  }, []);

  const refreshAll = useCallback(() => {
    void reload();
    router.refresh();
  }, [reload, router]);

  const save = useCallback(
    async (next: AdminProjectListItem[], previous: AdminProjectListItem[]) => {
      const res = await adminFetch<{ orderVersion: number }>("/api/admin/projects/order", {
        method: "PUT",
        json: { ids: next.map((i) => i.id), version: orderVersion.current },
      });
      if (res.ok) {
        orderVersion.current = res.data.orderVersion;
        return true;
      }
      if (res.kind === "version_conflict") {
        // 409: the list changed elsewhere; show the server's order (PRJ-034).
        await reload();
        showApiErrorToast(res, { subject: "The project order", onReload: () => void reload() });
        return false;
      }
      setItems(previous);
      showApiErrorToast(res, { subject: "The project order" });
      return false;
    },
    [reload],
  );

  /**
   * Order saves run one after the other (PRJ-034); a failed one drops the saves queued behind it, which carry the
   * move the list just reverted (Task 4 review M1).
   */
  const enqueueSave = useSerialSaves();
  const commit = useCallback(
    (next: AdminProjectListItem[], previous: AdminProjectListItem[]) =>
      enqueueSave(() => save(next, previous)),
    [enqueueSave, save],
  );

  const reorder = useReorderList({
    items,
    getId: (item) => item.id,
    getLabel: (item) => item.editing.name || "Untitled project",
    onPreview: setItems,
    onCommit: (next, previous) => void commit(next, previous),
    disabled: !inReorder,
  });

  const move = (id: string, delta: -1 | 1) => {
    const index = items.findIndex((i) => i.id === id);
    const target = index + delta;
    if (index === -1 || target < 0 || target >= items.length) return;
    const previous = items;
    const next = moveItem(items, index, target);
    setItems(next);
    void commit(next, previous);
  };

  const runBulk = async (action: ProjectBulkAction) => {
    const targets = bulkTargets(action, selectedShown);
    if (targets.length === 0) {
      toast({
        type: "info",
        title: action === "publish" ? "Nothing to publish" : "Nothing to move to drafts",
        description:
          action === "publish"
            ? "The selected projects are live without unpublished changes."
            : "The selected projects are already drafts.",
      });
      return;
    }
    setBusy(true);
    const res = await adminFetch<{ results: BulkResult[]; revalidated?: false }>(
      "/api/admin/projects/bulk",
      {
        method: "POST",
        json: { action, items: targets.map((i) => ({ id: i.id, version: i.version })) },
      },
    );
    setBusy(false);
    if (!res.ok) {
      // Some items may have been written before the failure: show the server's list (Task 3 review M3).
      showApiErrorToast(res, { subject: "These projects", onReload: refreshAll });
      refreshAll();
      return;
    }
    const { results, revalidated } = res.data;
    const failed = new Set(results.filter((r) => !r.ok).map((r) => r.id));
    // The failed rows stay selected (PRJ-033); rows the action skipped stay selected too.
    setSelected(
      (prev) => new Set([...prev].filter((id) => !results.some((r) => r.id === id && r.ok))),
    );
    const summary = bulkToast(action, results);
    toast({
      ...summary,
      description:
        revalidated === false
          ? "Saved, but the site may show the old version for a few minutes."
          : failed.size > 0
            ? "The projects that failed stay selected."
            : undefined,
    });
    refreshAll();
  };

  const emptyFor = (visible: AdminProjectListItem[], search: string) => {
    if (items.length === 0) {
      // First run `101:4484`: the 520-wide Empty State, centred in the card.
      return (
        <div data-slot="project-first-run" className="mx-auto w-full max-w-[520px]">
          <EmptyState
            icon="code-folder"
            title="No projects yet"
            description="Add your first case study — a title, a cover image and 2 lines are enough to publish."
            action={
              <Button asChild>
                <Link href="/admin/projects/new">
                  <Icon name="plus-sign" size={16} />
                  Add project
                </Link>
              </Button>
            }
          />
        </div>
      );
    }
    if (visible.length > 0) return null;
    if (search.trim()) {
      return <EmptyState icon="search-01" title={`No projects match “${search.trim()}”`} />;
    }
    return (
      <EmptyState
        icon="code-folder"
        title={tab === "drafts" ? "No drafts" : "No published projects"}
      />
    );
  };
  const empty = emptyFor(shown, query);

  const rows: ListRow[] = shown.map((item) => ({
    item,
    name: item.editing.name || "Untitled project",
    selected: !inReorder && selected.has(item.id),
    onHomepage: onHomepage.has(item.id),
    warning: draftWarning(item),
    thumbUrl: coverThumbUrl(
      initial.storagePublicBaseUrl,
      item.editing,
      layout === "grid" ? 128 : 144,
    ),
    updated: relativeTime(item.updatedAt, clock),
  }));

  const select = (id: string, checked: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });

  const menu = (row: ListRow) => (
    <RowMenu
      project={menuProject(row.item)}
      onEdit={() => router.push(`/admin/projects/${row.item.id}`)}
      onDone={refreshAll}
      trigger={layout === "grid" ? "round" : "outline"}
    />
  );

  return (
    <>
      {/* Below lg the mobile list of `109:5057` (OD-54); one list state, two layouts switched by CSS. */}
      <div className="lg:hidden">
        <MobileProjectList
          items={items}
          shown={mobileShown}
          counts={counts}
          tab={tab}
          onTabChange={(next) => {
            setReordering(false);
            void setTab(next);
          }}
          reorderable={tab === "all"}
          storagePublicBaseUrl={initial.storagePublicBaseUrl}
          empty={emptyFor(mobileShown, "")}
          onPreview={setItems}
          onCommit={(next, previous) => void commit(next, previous)}
          onDone={refreshAll}
        />
      </div>
      <div className="hidden flex-col gap-space-6 lg:flex" data-slot="project-list-page">
        {/* Page header 94:2122: items-end, gap 16; title block gap 4; actions gap 8. */}
        <div data-slot="project-list-header" className="flex items-end gap-space-4">
          <div className="flex min-w-px flex-1 flex-col gap-space-1">
            <h1 className="text-heading-admin-page text-foreground">Projects</h1>
            <p className="text-body-small text-foreground-secondary">
              Case studies shown in Proof of Work. The first 4 published projects appear on the
              homepage.
            </p>
          </div>
          <div data-slot="project-list-actions" className="flex shrink-0 items-center gap-space-2">
            <Button
              variant="outline"
              leadingIcon={inReorder ? "checkmark-circle-02" : "drag-drop-vertical"}
              aria-pressed={inReorder}
              disabled={!canReorder || items.length < 2}
              onClick={() => {
                setReordering((on) => !on);
                setSelected(new Set());
              }}
            >
              {inReorder ? "Done" : "Reorder"}
            </Button>
            <Button asChild>
              <Link href="/admin/projects/new">
                <Icon name="plus-sign" size={16} />
                Add project
              </Link>
            </Button>
          </div>
        </div>

        {/* List area 94:2127: gap 16. */}
        <div className="flex flex-col gap-space-4">
          {/* Toolbar 94:2128: bottom stroke, gap 12, tabs (gap 24) and the tools (search 240 + view toggle, gap 8). */}
          <div
            data-slot="project-list-toolbar"
            className="flex items-end gap-space-3 border-b border-border"
          >
            {/* Tab widths pinned to Figma (46 / 96 / 68): Chrome sets the labels about 1px narrower. */}
            <div className="min-w-px flex-1 [&_[role=tab]:nth-child(1)]:min-w-[46px] [&_[role=tab]:nth-child(2)]:min-w-[96px] [&_[role=tab]:nth-child(3)]:min-w-[68px] [&_[role=tablist]]:gap-space-6">
              <Tabs
                value={tab}
                onValueChange={(v) => {
                  setReordering(false);
                  void setTab(v as ListTab);
                }}
                label="Filter projects"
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
            <div
              data-slot="project-list-tools"
              className="flex shrink-0 items-center gap-space-2 pb-space-2"
            >
              <div className="w-[240px]">
                <SearchField
                  value={query}
                  onChange={(value) => {
                    setReordering(false);
                    void setQuery(value || null);
                  }}
                  placeholder="Search projects or tags…"
                />
              </div>
              {/* View toggle 94:2148: `muted`, padding 2, gap 2, radius md; options padding 8, radius sm. */}
              <div
                role="group"
                aria-label="View"
                data-slot="project-view-toggle"
                className="flex gap-space-0-5 rounded-md bg-muted p-space-0-5"
              >
                <button
                  type="button"
                  aria-label="List view"
                  aria-pressed={layout === "list"}
                  onClick={() => void setView(null)}
                  className={VIEW_OPTION}
                >
                  <Icon name="menu-01" size={16} />
                </button>
                <button
                  type="button"
                  aria-label="Grid view"
                  aria-pressed={layout === "grid"}
                  disabled={inReorder}
                  onClick={() => void setView("grid")}
                  className={VIEW_OPTION}
                >
                  <Icon name="dashboard-square-01" size={16} />
                </button>
              </div>
            </div>
          </div>

          {selectedShown.length > 0 && !inReorder ? (
            <BulkBar
              count={selectedShown.length}
              busy={busy}
              onPublish={() => void runBulk("publish")}
              onUnpublish={() => void runBulk("unpublish")}
              onDelete={() => setConfirmDelete(true)}
              onClear={() => setSelected(new Set())}
            />
          ) : null}

          <p className="sr-only" aria-live="polite">
            {reorder.announcement}
          </p>

          {layout === "grid" ? (
            <ProjectGrid rows={rows} onSelect={select} menu={menu} empty={empty} />
          ) : (
            <ProjectTable
              rows={rows}
              allSelected={shown.length > 0 && shown.every((i) => selected.has(i.id))}
              onSelectAll={(checked) => setSelected(checked ? new Set(shownIds) : new Set())}
              onSelect={select}
              reorder={
                inReorder
                  ? {
                      register: reorder.register,
                      movingId: reorder.movingId,
                      keyboardId: reorder.keyboardId,
                      onHandlePointerDown: reorder.onHandlePointerDown,
                      onHandleKeyDown: reorder.onHandleKeyDown,
                      move,
                    }
                  : null
              }
              menu={menu}
              empty={empty}
            />
          )}

          {/* Table footer 94:2370: Caption `muted-foreground`. */}
          {items.length > 0 ? (
            <p
              data-slot="project-list-footnote"
              className="text-caption leading-4 text-muted-foreground"
            >
              {listFootnote(shown.length, counts)}
            </p>
          ) : null}
        </div>

        <DeleteProjectDialog
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          count={selectedShown.length}
          onConfirm={() => {
            setConfirmDelete(false);
            void runBulk("delete");
          }}
        />
      </div>
    </>
  );
}
