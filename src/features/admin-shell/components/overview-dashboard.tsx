// client: Desktop + Mobile Admin Overview screen with registry-backed cards and zero/error states
"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/shared/ui/button";
import { EmptyState } from "@/shared/ui/empty-state";
import { Icon } from "@/shared/ui/icon/icon";
import type { IconName } from "@/shared/ui/icon/icons";
import { StatCard } from "@/shared/ui/stat-card";
import { toast } from "@/shared/ui/toast";
import type { OverviewAttentionItem, OverviewSnapshot } from "../server/overview-registry";

export type OverviewDashboardProps = {
  ownerName: string;
  siteUrl: string;
  snapshot: OverviewSnapshot;
};

const subscribeNoop = () => () => {};

function getClientGreetingPart(): "morning" | "afternoon" | "evening" {
  const hour = new Date().getHours();
  if (hour < 12) return "morning";
  if (hour < 18) return "afternoon";
  return "evening";
}

function getServerGreetingPart(): "day" {
  return "day";
}

const DESKTOP_QUICK_ACTIONS: Array<{ label: string; href: string; icon: IconName }> = [
  { label: "Add experience", href: "/admin/experience", icon: "briefcase-01" },
  { label: "New project", href: "/admin/projects", icon: "code-folder" },
  { label: "Write a post", href: "/admin/blog/new", icon: "note-edit" },
  { label: "Edit hero", href: "/admin/profile", icon: "user" },
];

const MOBILE_QUICK_ADD: Array<{ label: string; href: string; icon: IconName }> = [
  { label: "Experience", href: "/admin/experience", icon: "briefcase-01" },
  { label: "Project", href: "/admin/projects", icon: "code-folder" },
  { label: "Post", href: "/admin/blog/new", icon: "note-edit" },
];

function CardRetryRow({ onRetry }: { onRetry: () => void }) {
  return (
    <div
      data-slot="overview-error-row"
      className="flex flex-wrap items-center justify-between gap-space-3 p-space-5"
    >
      <div className="flex items-center gap-space-3 text-body-small text-muted-foreground">
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-destructive-muted text-destructive"
        >
          <Icon name="alert-circle" size={18} />
        </span>
        <span>Couldn&apos;t load this. Retry</span>
      </div>
      <Button type="button" variant="outline" leadingIcon="refresh" onClick={onRetry}>
        Retry
      </Button>
    </div>
  );
}

/**
 * `/admin` Overview screen (`ADM-040..050`, Figma `2062:7232` Desktop + `2062:12568` Mobile):
 * switches cleanly at `lg` via CSS, preserves strict zero states when no sources are registered (`OD-59`),
 * and isolates individual failed sources behind card-level Retry rows (`ADM-047`).
 */
export function OverviewDashboard({ ownerName, siteUrl, snapshot }: OverviewDashboardProps) {
  const router = useRouter();
  const part = useSyncExternalStore(subscribeNoop, getClientGreetingPart, getServerGreetingPart);
  const firstName = ownerName.trim().split(/\s+/)[0] || "there";
  const greeting = `Good ${part}, ${firstName}`;

  const copyPortfolioLink = async () => {
    try {
      await navigator.clipboard.writeText(siteUrl);
      toast({ type: "success", title: "Portfolio link copied" });
    } catch {
      toast({ type: "error", title: "Couldn't copy portfolio link" });
    }
  };

  const handleRetry = () => {
    router.refresh();
  };

  const {
    stats,
    attention,
    activity,
    checklist,
    completenessPercent,
    remainingChecks,
    failedSources,
  } = snapshot;

  const mobileSummary =
    stats.unreadMessages === 0 && stats.drafts === 0
      ? "Nothing needs your attention right now."
      : `${stats.unreadMessages} ${stats.unreadMessages === 1 ? "message" : "messages"} and ${stats.drafts} ${stats.drafts === 1 ? "draft" : "drafts"} need you.`;

  return (
    <>
      {/* Desktop Overview (Figma 2062:7232) */}
      <div className="hidden flex-col gap-space-6 lg:flex" data-slot="overview-desktop">
        {/* Page header 90:1135: title block (gap 4) and actions, bottom-aligned (items-end), gap 16. */}
        <div data-slot="overview-header" className="flex items-end gap-space-4">
          <div className="flex min-w-px flex-1 flex-col gap-space-1">
            <h1 className="text-heading-admin-page text-foreground">{greeting}</h1>
            <p className="text-body-small text-foreground-secondary">
              Here&apos;s what needs your attention on your portfolio today.
            </p>
          </div>
          <div
            data-slot="overview-header-actions"
            className="flex shrink-0 items-start gap-space-2"
          >
            {/* Fixed labels: the Figma widths 169 / 130 are pinned (Chrome sets Manrope about 1px narrower). */}
            <Button
              type="button"
              variant="outline"
              leadingIcon="copy-01"
              onClick={() => void copyPortfolioLink()}
              className="min-w-[169px]"
            >
              Copy portfolio link
            </Button>
            <Button asChild variant="primary" className="min-w-[130px]">
              {/* asChild ignores leadingIcon: the plus-sign is part of the link (Figma 90:1126). */}
              <Link href="/admin/projects">
                <Icon name="plus-sign" size={16} />
                New project
              </Link>
            </Button>
          </div>
        </div>

        <div className="grid gap-space-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Unread messages"
            value={stats.unreadMessages}
            hint={stats.hints.unreadMessages}
            icon="inbox"
          />
          <StatCard
            label="Published items"
            value={stats.publishedItems}
            hint={stats.hints.publishedItems}
            icon="checkmark-circle-02"
          />
          <StatCard
            label="Drafts"
            value={stats.drafts}
            hint={stats.hints.drafts}
            icon="pencil-edit-02"
          />
          <StatCard
            label="Profile completeness"
            value={`${completenessPercent}%`}
            hint={`${remainingChecks} ${remainingChecks === 1 ? "thing" : "things"} left to finish`}
            icon="user"
          />
        </div>

        <div className="grid items-start gap-space-6 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="flex min-w-0 flex-col gap-space-6">
            <section
              aria-labelledby="overview-attention-heading"
              data-slot="overview-attention"
              className="overflow-hidden rounded-xl border border-border bg-card shadow-sm"
            >
              <div
                data-slot="overview-card-header"
                className="flex items-center gap-space-2 border-b border-border px-space-5 py-space-4"
              >
                <h2
                  id="overview-attention-heading"
                  className="min-w-px flex-1 text-heading-h4 leading-[19px] text-foreground"
                >
                  Needs your attention
                </h2>
                <span className="shrink-0 text-caption leading-4 text-muted-foreground">
                  {attention.length} {attention.length === 1 ? "item" : "items"}
                </span>
              </div>

              {failedSources.attention.length > 0 ? (
                <CardRetryRow onRetry={handleRetry} />
              ) : attention.length === 0 ? (
                <EmptyState
                  icon="checkmark-circle-02"
                  title="Nothing needs your attention."
                  description="New messages, unfinished drafts, and missing media alerts show up here."
                />
              ) : (
                <div className="divide-y divide-border">
                  {/* Items 90:1188..90:1224: padding 14/16/14/20, gap 14; 34px icon tile (padding 8, radius md);
                      the first item's action is Primary, the others Outline (Figma Reply / Continue / Upload). */}
                  {attention.map((item, index) => (
                    <div
                      key={item.id}
                      data-slot="overview-attention-row"
                      className="flex items-center gap-space-3-5 py-space-3-5 pr-space-4 pl-space-5"
                    >
                      <span
                        aria-hidden="true"
                        data-slot="overview-attention-icon"
                        className={[
                          "flex size-[34px] shrink-0 items-center justify-center rounded-md p-space-2",
                          item.tone === "brand"
                            ? "bg-success-subtle text-brand-foreground"
                            : item.tone === "danger"
                              ? "bg-destructive-muted text-destructive"
                              : "bg-muted text-foreground",
                        ].join(" ")}
                      >
                        <Icon name={item.icon} size={18} />
                      </span>
                      <div className="flex min-w-px flex-1 flex-col gap-space-0-5">
                        <span className="truncate text-label-strong leading-[19px] text-foreground">
                          {item.title}
                        </span>
                        <span className="truncate text-caption leading-4 text-muted-foreground">
                          <AttentionDetail item={item} />
                        </span>
                      </div>
                      <Button asChild variant={index === 0 ? "primary" : "outline"}>
                        <Link href={item.href}>
                          {item.actionLabel}
                          <Icon name="arrow-right-02" size={16} />
                        </Link>
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section
              aria-labelledby="overview-activity-heading"
              data-slot="overview-activity"
              className="overflow-hidden rounded-xl border border-border bg-card shadow-sm"
            >
              <div
                data-slot="overview-card-header"
                className="flex items-center gap-space-2 border-b border-border px-space-5 py-space-4"
              >
                <h2
                  id="overview-activity-heading"
                  className="min-w-px flex-1 text-heading-h4 leading-[19px] text-foreground"
                >
                  Recent activity
                </h2>
              </div>

              {failedSources.activity.length > 0 ? (
                <CardRetryRow onRetry={handleRetry} />
              ) : activity.length === 0 ? (
                <p className="px-space-5 py-space-6 text-body-small text-muted-foreground">
                  No activity yet.
                </p>
              ) : (
                // Timeline 90:1266: padding 16/20/20, rows 22 high with gap 16 and no dividers; each event is the
                // 16px icon, the Body/Small sentence (actor SemiBold) and the Caption time, gap 12.
                <ul
                  data-slot="overview-timeline"
                  className="flex flex-col gap-space-4 px-space-5 pt-space-4 pb-space-5"
                >
                  {activity.map((event) => (
                    <li
                      key={event.id}
                      data-slot="overview-event"
                      className="flex h-[22px] items-center gap-space-3"
                    >
                      <Icon
                        name={event.icon}
                        size={16}
                        className="shrink-0 text-muted-foreground"
                      />
                      <p className="min-w-px flex-1 truncate text-body-small text-foreground">
                        <bdi className="font-semibold">{event.actor}</bdi> {event.verb}{" "}
                        {event.subject}
                      </p>
                      <span className="shrink-0 text-caption leading-4 text-muted-foreground">
                        {event.relativeTime}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <div className="flex min-w-0 flex-col gap-space-6">
            <section
              aria-labelledby="overview-completeness-heading"
              data-slot="overview-completeness"
              className="flex flex-col gap-space-4 rounded-xl border border-border bg-card p-space-5 shadow-sm"
            >
              <div className="flex items-center justify-between gap-space-2">
                <h2
                  id="overview-completeness-heading"
                  className="text-heading-h4 leading-[19px] text-foreground"
                >
                  Profile completeness
                </h2>
                <span className="text-label-strong leading-[19px] text-brand-foreground">
                  {completenessPercent}%
                </span>
              </div>

              <div
                role="progressbar"
                aria-label="Profile completeness"
                aria-valuenow={completenessPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                className="h-2 w-full overflow-hidden rounded-full bg-muted"
              >
                <div
                  className="h-full rounded-full bg-brand transition-[width]"
                  style={{ width: `${completenessPercent}%` }}
                />
              </div>

              {failedSources.checklist.length > 0 ? (
                <CardRetryRow onRetry={handleRetry} />
              ) : checklist.length === 0 ? (
                <p className="text-caption text-muted-foreground">
                  No completeness checks registered yet.
                </p>
              ) : (
                <ul className="flex flex-col gap-space-2-5">
                  {/* Checks 90:1302..90:1330: gap 10; done = 18px checkmark-circle-02 in `brand` and a struck-through
                      `muted-foreground` label (x 28); todo = a 16px `border` circle in a 20px wrap (label at x 30). */}
                  {checklist.map((rule) => (
                    <li
                      key={rule.id}
                      data-slot="overview-check"
                      data-done={rule.done ? "true" : "false"}
                      className="flex items-center gap-space-2-5 text-body-small"
                    >
                      {rule.done ? (
                        <Icon
                          name="checkmark-circle-02"
                          size={18}
                          className="shrink-0 text-brand"
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          data-slot="overview-check-todo"
                          className="flex size-5 shrink-0 items-center justify-center"
                        >
                          <span className="size-4 rounded-full shadow-[inset_0_0_0_1.5px_var(--border)]" />
                        </span>
                      )}
                      <span
                        className={
                          rule.done ? "text-muted-foreground line-through" : "text-foreground"
                        }
                      >
                        {rule.label}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section
              aria-labelledby="overview-quick-actions-heading"
              data-slot="overview-quick-actions"
              className="flex flex-col gap-space-3 rounded-xl border border-border bg-card p-space-5 shadow-sm"
            >
              <h2
                id="overview-quick-actions-heading"
                className="text-heading-h4 leading-[19px] text-foreground"
              >
                Quick actions
              </h2>
              {/* Grid 90:1336: 155 x 72 actions, gap 8; each padding 12 inside a 1px `border`, radius lg, gap 8, the
                  20px icon in `foreground` and the Label/Small label. */}
              <div className="grid grid-cols-2 gap-space-2">
                {DESKTOP_QUICK_ACTIONS.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    data-slot="overview-quick-action"
                    className="flex flex-col gap-space-2 rounded-lg border border-border bg-background p-space-3 text-label-small leading-[18px] text-foreground outline-none transition-colors hover:bg-surface-subtle focus-visible:ring-focus"
                  >
                    <Icon name={item.icon} size={20} />
                    <span>{item.label}</span>
                  </Link>
                ))}
              </div>
            </section>
          </div>
        </div>
      </div>

      {/* Mobile Overview (Figma 2062:12568) */}
      <div className="flex flex-col gap-space-5 lg:hidden" data-slot="overview-mobile">
        <div className="flex flex-col gap-space-0-5">
          <h1 className="text-heading-h3 text-foreground">{greeting}</h1>
          <p className="text-body-small text-muted-foreground">{mobileSummary}</p>
        </div>

        <div className="grid grid-cols-3 gap-space-2-5">
          <div className="flex flex-col gap-space-1 rounded-xl border border-border bg-card p-space-3-5">
            <span className="text-heading-h2 leading-9 text-brand-foreground">
              {stats.unreadMessages}
            </span>
            <span className="text-caption text-muted-foreground">Unread</span>
          </div>
          <div className="flex flex-col gap-space-1 rounded-xl border border-border bg-card p-space-3-5">
            <span className="text-heading-h2 leading-9 text-foreground">{stats.drafts}</span>
            <span className="text-caption text-muted-foreground">Draft</span>
          </div>
          <div className="flex flex-col gap-space-1 rounded-xl border border-border bg-card p-space-3-5">
            <span className="text-heading-h2 leading-9 text-foreground">
              {completenessPercent}%
            </span>
            <span className="text-caption text-muted-foreground">Complete</span>
          </div>
        </div>

        <div className="flex flex-col gap-space-2">
          <div className="flex items-center justify-between px-space-1 text-label-group text-muted-foreground uppercase">
            <h2>Needs your attention</h2>
            <span>{attention.length}</span>
          </div>
          <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            {failedSources.attention.length > 0 ? (
              <CardRetryRow onRetry={handleRetry} />
            ) : attention.length === 0 ? (
              <p className="p-space-4 text-body-small text-muted-foreground">
                Nothing needs your attention.
              </p>
            ) : (
              attention.map((item) => (
                <Link
                  key={item.id}
                  href={item.href}
                  className="flex items-center gap-space-3 px-space-3-5 py-space-3 outline-none hover:bg-surface-subtle focus-visible:ring-focus"
                >
                  <span
                    aria-hidden="true"
                    className={[
                      "flex size-9 shrink-0 items-center justify-center rounded-lg",
                      item.tone === "brand"
                        ? "bg-brand-subtle text-brand-foreground"
                        : "bg-muted text-muted-foreground",
                    ].join(" ")}
                  >
                    <Icon name={item.icon} size={20} />
                  </span>
                  <div className="flex min-w-px flex-1 flex-col">
                    <span className="truncate text-label-strong text-foreground">{item.title}</span>
                    <span
                      className={[
                        "truncate text-caption",
                        item.tone === "danger" ? "text-destructive" : "text-muted-foreground",
                      ].join(" ")}
                    >
                      <AttentionDetail item={item} />
                    </span>
                  </div>
                  <Icon
                    name="arrow-right-02"
                    size={18}
                    className="shrink-0 text-muted-foreground"
                  />
                </Link>
              ))
            )}
          </div>
        </div>

        <div className="flex flex-col gap-space-2">
          <h2 className="px-space-1 text-label-group text-muted-foreground uppercase">Quick add</h2>
          <div className="grid grid-cols-3 gap-space-2-5">
            {MOBILE_QUICK_ADD.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="flex flex-col items-center gap-space-2 rounded-xl border border-border bg-card px-space-2 py-space-4 text-label-small text-foreground outline-none hover:bg-surface-subtle focus-visible:ring-focus"
              >
                <Icon name={item.icon} size={22} className="text-muted-foreground" />
                <span>{item.label}</span>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

/** An attention row's detail: a visitor-typed name isolated in `<bdi>` before the rest (MSG-090). */
function AttentionDetail({ item }: { item: OverviewAttentionItem }) {
  if (!item.detailName) return <>{item.detail}</>;
  return (
    <>
      <bdi>{item.detailName}</bdi>
      {` · ${item.detail}`}
    </>
  );
}
