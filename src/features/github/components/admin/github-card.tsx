// client: form state, dirty tracking and save
"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import {
  adminFetch,
  showApiErrorToast,
  useOnline,
  useUnsavedChanges,
  type AdminFetchResult,
} from "@/features/admin-shell/client";
import { SettingsCard, useSettingsSync } from "@/features/site-settings/client";
import { relativeTime } from "@/shared/lib/relative-time";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";
import { Input } from "@/shared/ui/input";
import { toast } from "@/shared/ui/toast";
// Type-only: erased from the client bundle (the admin view is built on the server).
import type { GithubAdminView } from "../../server/admin-view";
import {
  failureMessage,
  reduceUsernameInput,
  tokenError,
  usernameError,
  warningMessage,
} from "../../lib/admin";
import type { GithubFailureCode, GithubWarning } from "../../lib/failure-codes";
import { contributionsLine } from "../../lib/format";
import { RemoveTokenDialog } from "./remove-token-dialog";
import { TokenField } from "./token-field";

const API = "/api/admin/github";
const STORE_ID = "settings:github";

type SaveResponse = GithubAdminView & {
  refresh: { ok: boolean; code?: GithubFailureCode; warnings: GithubWarning[] } | null;
};
type TestResponse =
  | { ok: true; total: number; fetchedAt: string; warnings: GithubWarning[] }
  | { ok: false; code: GithubFailureCode; retryAfter?: number };

export type GithubCardProps = { initial: GithubAdminView };

// Connected `2092:16786` is 24 high (padding 2/10): the line is pinned to 20 (Chrome's normal line is 17).
const badgeBase =
  "inline-flex items-center gap-space-1-5 rounded-full px-space-2-5 py-space-0-5 text-label-xsmall leading-5";

const noSubscribe = () => () => {};

/**
 * True after hydration. Clock times and relative times depend on the viewer's time zone and clock, so the server
 * renders a time-free line and the browser fills in the time (GHB-045: the rate-limit reset time).
 */
function useHydrated(): boolean {
  return useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );
}

function showWarnings(warnings: readonly GithubWarning[]) {
  for (const warning of warnings) toast({ type: "info", title: warningMessage(warning) });
}

/**
 * The admin GitHub card (`#github`, GHB-040..GHB-048): the Storage card's drawn parts (`2092:16773`, OD-261) with
 * the connection row, the username and the write-only token, "Test connection" and "Save GitHub". The token typed
 * here goes only into the PUT body and is cleared after a successful save; the card never receives it back.
 */
export function GithubCard({ initial }: GithubCardProps) {
  const sync = useSettingsSync();
  const [view, setView] = useState(initial);
  const [username, setUsername] = useState(initial.username ?? "");
  const [token, setToken] = useState("");
  const [replacing, setReplacing] = useState(false);
  const [errors, setErrors] = useState<{ username?: string; token?: string }>({});
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const tokenRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const removedRef = useRef(false);
  // Set by the failed-save toast's Retry, so a resubmit that finds nothing left to send still answers.
  const retryRef = useRef(false);
  const hydrated = useHydrated();
  const online = useOnline();

  const reduced = reduceUsernameInput(username);
  const tokenValue = token.trim();
  const dirty = reduced !== (view.username ?? "") || tokenValue.length > 0;
  const valid = !usernameError(reduced) && !tokenError(tokenValue);
  const tokenSaved = view.token.configured && !view.token.unreadable;
  const configured = Boolean(view.username) && tokenSaved;
  const version = sync?.version ?? view.version;

  useEffect(() => {
    useUnsavedChanges.getState().register(STORE_ID, { dirtyCount: dirty ? 1 : 0 });
  }, [dirty]);
  useEffect(() => () => useUnsavedChanges.getState().unregister(STORE_ID), []);

  const adopt = (next: GithubAdminView) => {
    setView(next);
    sync?.settle({ version: next.version, githubUsername: next.username });
  };

  const reread = async () => {
    const res = await adminFetch<GithubAdminView>(API);
    if (res.ok) adopt(res.data);
    return res.ok ? res.data : null;
  };

  const validateUsername = () => {
    const next = reduceUsernameInput(username);
    if (next !== username) setUsername(next);
    setErrors((prev) => ({ ...prev, username: usernameError(next) }));
  };

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    const retried = retryRef.current;
    retryRef.current = false;
    if (saving) return;
    if (!dirty) {
      // A Retry after a partial commit whose re-read left the card clean: everything landed, so nothing is sent
      // again; re-read once more and say so instead of doing nothing.
      if (retried) {
        const now = await reread();
        if (now) toast({ type: "success", title: "GitHub is already saved" });
        else toast({ type: "error", title: "Couldn't load the GitHub settings" });
      }
      return;
    }
    const fieldErrors = { username: usernameError(reduced), token: tokenError(tokenValue) };
    setErrors(fieldErrors);
    if (fieldErrors.username || fieldErrors.token) return;

    setSaving(true);
    const before = view.token.updatedAt;
    const res: AdminFetchResult<SaveResponse> = await adminFetch<SaveResponse>(API, {
      method: "PUT",
      json: {
        username: reduced === "" ? null : reduced,
        ...(tokenValue ? { token: tokenValue } : {}),
        version,
      },
    });
    if (!res.ok) {
      if (res.kind === "validation") {
        setErrors({ username: res.fieldErrors.username, token: res.fieldErrors.token });
      } else if (res.kind === "version_conflict") {
        showApiErrorToast(res, { onReload: () => void reread() });
      } else if (res.kind !== "unauthorized") {
        // The settings write commits before the token is saved and refreshed: re-read what was stored instead of
        // assuming either way. A token that did reach the store leaves the input.
        const now = await reread();
        if (now && now.token.updatedAt !== before && now.token.configured) {
          setToken("");
          setReplacing(false);
        }
        // Retry resubmits the form as it is then (the re-read version, a token input cleared when it landed), never
        // this render's values: that would replay a stale version and keep the token alive in the toast.
        showApiErrorToast(res, {
          onRetry: () => {
            retryRef.current = true;
            formRef.current?.requestSubmit();
          },
        });
      }
      setSaving(false);
      return;
    }
    const { refresh, ...next } = res.data;
    adopt(next);
    setUsername(next.username ?? "");
    setToken("");
    setReplacing(false);
    setErrors({});
    setSaving(false);
    toast({ type: "success", title: "GitHub saved" });
    // `refresh` is null when nothing GitHub-related changed (no request was made); a failed refresh shows in the
    // connection row with its reason (GHB-044).
    if (refresh?.ok) showWarnings(refresh.warnings);
  };

  const handleTest = async () => {
    if (dirty || !configured || testing || saving) return;
    setTesting(true);
    const res = await adminFetch<TestResponse>(`${API}/test`, { method: "POST" });
    setTesting(false);
    if (!res.ok) {
      showApiErrorToast(res);
      return;
    }
    const result = res.data;
    if (result.ok) {
      setView((prev) => ({
        ...prev,
        sync: {
          ...prev.sync,
          state: "ready",
          fetchedAt: result.fetchedAt,
          total: result.total,
          lastError: null,
          rateLimitResetAt: null,
        },
      }));
      toast({ type: "success", title: `Connected · ${contributionsLine(result.total)}` });
      showWarnings(result.warnings);
      return;
    }
    const resetAt =
      result.retryAfter !== undefined ? new Date(Date.now() + result.retryAfter * 1000) : undefined;
    setView((prev) => ({
      ...prev,
      token: result.code === "token_unreadable" ? { ...prev.token, unreadable: true } : prev.token,
      sync: {
        ...prev.sync,
        state: prev.sync.state === "ready" ? "ready" : "error",
        lastError: { code: result.code, at: new Date().toISOString() },
        rateLimitResetAt: resetAt ? resetAt.toISOString() : prev.sync.rateLimitResetAt,
      },
    }));
    toast({
      type: "error",
      title: "Connection failed",
      description: failureMessage(result.code, resetAt),
    });
  };

  const handleRemove = async () => {
    setRemoving(true);
    const res = await adminFetch<GithubAdminView>(`${API}/token`, { method: "DELETE" });
    setRemoving(false);
    setConfirmRemove(false);
    if (!res.ok) {
      showApiErrorToast(res);
      return;
    }
    adopt(res.data);
    setToken("");
    setReplacing(false);
    // The Remove trigger is gone with the mask: the dialog hands focus to the empty token input instead.
    removedRef.current = true;
    toast({ type: "info", title: "GitHub token removed" });
  };

  const lastError = view.sync.lastError;
  const resetAt = view.sync.rateLimitResetAt ? new Date(view.sync.rateLimitResetAt) : undefined;
  const status: "not_configured" | "connected" | "failed" | "untested" = !configured
    ? "not_configured"
    : lastError
      ? "failed"
      : view.sync.state === "ready"
        ? "connected"
        : "untested";
  const meta =
    status === "failed" && lastError
      ? failureMessage(lastError.code, hydrated ? resetAt : undefined)
      : view.sync.fetchedAt
        ? hydrated
          ? `Synced ${relativeTime(view.sync.fetchedAt, new Date())}`
          : "Synced"
        : "Not synced yet";

  return (
    <form ref={formRef} onSubmit={handleSave} noValidate>
      <SettingsCard
        id="github"
        title="GitHub"
        description="The contribution heatmap on your home page and the hero's GitHub stat."
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              leadingIcon="refresh"
              disabled={dirty || !configured || testing || saving}
              onClick={() => void handleTest()}
            >
              {testing ? "Testing…" : "Test connection"}
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={!online || !dirty || !valid || saving || testing}
            >
              {saving ? "Saving…" : "Save GitHub"}
            </Button>
          </>
        }
      >
        <div
          data-slot="github-status-row"
          data-status={status}
          className="flex flex-wrap items-center justify-between gap-space-3 rounded-lg border border-border px-space-4 py-space-3"
        >
          <div className="flex min-w-px items-center gap-space-3">
            <span aria-hidden="true" className="text-muted-foreground">
              <Icon name="github" size={20} />
            </span>
            <div className="flex min-w-px flex-col">
              <span
                data-slot="github-status-title"
                className="truncate text-label-strong text-foreground"
              >
                {view.username ? `@${view.username}` : "No username saved"}
              </span>
              <span data-slot="github-status-meta" className="text-caption text-muted-foreground">
                {meta}
              </span>
            </div>
          </div>
          {status === "not_configured" ? (
            <span
              data-slot="github-badge"
              className={`${badgeBase} bg-muted text-muted-foreground`}
            >
              Not configured
            </span>
          ) : status === "connected" ? (
            <span
              data-slot="github-badge"
              className={`${badgeBase} bg-success-subtle text-brand-foreground`}
            >
              <span aria-hidden="true" className="size-1.5 rounded-full bg-success" />
              Connected
            </span>
          ) : status === "failed" ? (
            <span
              data-slot="github-badge"
              className={`${badgeBase} bg-destructive-muted text-destructive`}
            >
              Connection failed
            </span>
          ) : null}
        </div>

        <div className="grid items-start gap-space-4 sm:grid-cols-2">
          <Input
            label="GitHub username"
            name="githubUsername"
            leadingText="@"
            autoComplete="off"
            spellCheck={false}
            autoCapitalize="off"
            placeholder="alexrivera"
            helper="Your public profile handle, e.g. alexrivera."
            value={username}
            error={errors.username}
            disabled={saving}
            onChange={(e) => {
              setUsername(e.target.value);
              if (errors.username) setErrors((prev) => ({ ...prev, username: undefined }));
            }}
            onPaste={(e) => {
              const pasted = e.clipboardData.getData("text");
              const next = reduceUsernameInput(pasted);
              if (next === pasted) return;
              e.preventDefault();
              setUsername(next);
            }}
            onBlur={validateUsername}
          />

          <TokenField
            masked={tokenSaved}
            unreadable={view.token.unreadable}
            replacing={replacing}
            value={token}
            error={errors.token}
            disabled={saving || removing}
            inputRef={tokenRef}
            onChange={(next) => {
              setToken(next);
              if (errors.token) setErrors((prev) => ({ ...prev, token: undefined }));
            }}
            onBlur={() => setErrors((prev) => ({ ...prev, token: tokenError(token.trim()) }))}
            onReplace={() => {
              setReplacing(true);
              requestAnimationFrame(() => tokenRef.current?.focus());
            }}
            onCancelReplace={() => {
              setReplacing(false);
              setToken("");
              setErrors((prev) => ({ ...prev, token: undefined }));
            }}
            onRemove={() => setConfirmRemove(true)}
          />
        </div>
      </SettingsCard>
      <RemoveTokenDialog
        open={confirmRemove}
        onOpenChange={setConfirmRemove}
        onConfirm={() => void handleRemove()}
        busy={removing}
        onCloseAutoFocus={(event) => {
          if (!removedRef.current) return;
          removedRef.current = false;
          event.preventDefault();
          tokenRef.current?.focus();
        }}
      />
    </form>
  );
}
