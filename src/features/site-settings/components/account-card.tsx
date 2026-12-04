// client: Account & security card with password change modal, 2-step status and session revocation
"use client";

import { useState, type FormEvent } from "react";
import { adminFetch, showApiErrorToast } from "@/features/admin-shell/client";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Icon } from "@/shared/ui/icon/icon";
import { Input } from "@/shared/ui/input";
import { Switch } from "@/shared/ui/switch";
import { toast } from "@/shared/ui/toast";
import { SettingsCard } from "./settings-card-shell";

export type AdminSessionItem = {
  id: string;
  current: boolean;
  userAgent: string | null;
  ipAddress: string | null;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
};

export type AccountCardProps = {
  email: string;
  passwordUpdatedAt: string | null;
  initialSessions: AdminSessionItem[];
};

function formatTimeAgo(iso: string | null): string {
  if (!iso) return "never";
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 60_000) return "just now";
  const mins = Math.round(ms / 60_000);
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} hours ago`;
  const days = Math.round(hrs / 24);
  if (days < 30) return `${days} days ago`;
  const months = Math.round(days / 30);
  return `${months} months ago`;
}

function summarizeUserAgent(ua: string | null): { mobile: boolean; label: string } {
  if (!ua) return { mobile: false, label: "Browser session" };
  const mobile = /iphone|ipad|android|mobile/i.test(ua);
  const os = /iphone/i.test(ua)
    ? "iPhone"
    : /ipad/i.test(ua)
      ? "iPad"
      : /android/i.test(ua)
        ? "Android"
        : /mac os|macintosh/i.test(ua)
          ? "MacBook"
          : /windows/i.test(ua)
            ? "Windows"
            : /linux/i.test(ua)
              ? "Linux"
              : "Device";
  const browser = /edg\//i.test(ua)
    ? "Edge"
    : /chrome\//i.test(ua)
      ? "Chrome"
      : /firefox\//i.test(ua)
        ? "Firefox"
        : /safari\//i.test(ua)
          ? "Safari"
          : "Browser";
  return { mobile, label: `${os} · ${browser}` };
}

/**
 * Settings › Account & security card (`AUTH-035..042`, Figma `99:3735`): email + password change
 * modal, required 2-step status (`OD-65`), and active session list with per-device revocation.
 */
export function AccountCard({ email, passwordUpdatedAt, initialSessions }: AccountCardProps) {
  const [sessions, setSessions] = useState<AdminSessionItem[]>(initialSessions);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [pwOpen, setPwOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwErrors, setPwErrors] = useState<{
    currentPassword?: string;
    newPassword?: string;
    confirmPassword?: string;
  }>({});
  const [changingPw, setChangingPw] = useState(false);
  const [lastPasswordChange, setLastPasswordChange] = useState(passwordUpdatedAt);

  const handleRevoke = async (sessionId: string) => {
    setRevokingId(sessionId);
    const res = await adminFetch<{ revoked: boolean }>(`/api/admin/sessions/${sessionId}`, {
      method: "DELETE",
    });
    setRevokingId(null);

    if (res.ok) {
      setSessions((prev) => prev.filter((item) => item.id !== sessionId));
      toast({ type: "success", title: "Signed out of device" });
      return;
    }

    showApiErrorToast(res);
  };

  const resetPwForm = () => {
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setPwErrors({});
  };

  const handlePasswordSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const nextErrors: typeof pwErrors = {};
    if (!currentPassword) nextErrors.currentPassword = "Enter your current password.";
    if (newPassword.length < 12) nextErrors.newPassword = "Use at least 12 characters.";
    if (newPassword !== confirmPassword) nextErrors.confirmPassword = "Passwords do not match.";
    if (Object.keys(nextErrors).length > 0) {
      setPwErrors(nextErrors);
      return;
    }

    setChangingPw(true);
    setPwErrors({});
    const res = await adminFetch<{ changed: boolean }>("/api/admin/account/password", {
      method: "POST",
      json: { currentPassword, newPassword },
    });
    setChangingPw(false);

    if (res.ok) {
      setLastPasswordChange(new Date().toISOString());
      setSessions((prev) => prev.filter((item) => item.current));
      resetPwForm();
      setPwOpen(false);
      toast({ type: "success", title: "Password updated" });
      return;
    }

    if (res.kind === "validation") {
      setPwErrors({
        currentPassword: res.fieldErrors.currentPassword,
        newPassword: res.fieldErrors.newPassword,
      });
      return;
    }

    showApiErrorToast(res);
  };

  return (
    <>
      <SettingsCard
        id="account"
        title="Account & security"
        description="Only you can sign in to this admin."
      >
        <div className="flex flex-wrap items-center justify-between gap-space-3">
          <div className="flex min-w-px flex-col">
            <span className="text-label-strong text-foreground">Sign-in email</span>
            <span className="text-caption text-muted-foreground">
              {email} · password changed {formatTimeAgo(lastPasswordChange)}
            </span>
          </div>
          <Button
            type="button"
            variant="outline"
            leadingIcon="lock"
            onClick={() => {
              resetPwForm();
              setPwOpen(true);
            }}
          >
            Change password
          </Button>
        </div>

        <div className="flex items-start justify-between gap-space-4">
          <div className="flex min-w-px flex-col">
            <span className="text-label-strong text-foreground">Two-step verification</span>
            <span className="text-caption text-muted-foreground">
              Ask for a 6-digit code from an authenticator app when signing in. Always required for
              owner access.
            </span>
          </div>
          <Switch
            checked
            onCheckedChange={() => {}}
            disabled
            label="Two-step verification"
            labelHidden
          />
        </div>

        <div
          data-slot="account-sessions"
          className="divide-y divide-border overflow-hidden rounded-lg border border-border"
        >
          {sessions.length === 0 ? (
            <p className="p-space-4 text-caption text-muted-foreground">No active sessions found.</p>
          ) : (
            sessions.map((item) => {
              const info = summarizeUserAgent(item.userAgent);
              return (
                <div
                  key={item.id}
                  data-slot="session-row"
                  data-current={item.current ? "true" : "false"}
                  className="flex flex-wrap items-center justify-between gap-space-3 px-space-4 py-space-3"
                >
                  <div className="flex min-w-px items-center gap-space-3">
                    <span aria-hidden="true" className="text-muted-foreground">
                      <Icon name={info.mobile ? "smartphone" : "laptop"} size={20} />
                    </span>
                    <div className="flex min-w-px flex-col">
                      <span className="truncate text-label-small text-foreground">
                        {info.label}
                      </span>
                      <span className="truncate text-caption text-muted-foreground">
                        {[item.ipAddress, item.current ? "active now" : formatTimeAgo(item.updatedAt)]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </div>
                  </div>

                  {item.current ? (
                    <span className="rounded-md bg-muted px-space-2 py-space-0-5 text-caption text-muted-foreground">
                      This device
                    </span>
                  ) : (
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={revokingId === item.id}
                      onClick={() => void handleRevoke(item.id)}
                    >
                      {revokingId === item.id ? "Signing out…" : "Sign out"}
                    </Button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </SettingsCard>

      <Dialog open={pwOpen} onOpenChange={setPwOpen}>
        <DialogContent>
          <DialogHeader icon="lock" tone="warning">
            <DialogTitle>Change password</DialogTitle>
            <DialogDescription>
              Use a unique passphrase of at least 12 characters. Other active sessions are signed
              out on change.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handlePasswordSubmit} noValidate className="flex flex-col gap-space-4">
            <Input
              label="Current password"
              name="currentPassword"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              error={pwErrors.currentPassword}
              disabled={changingPw}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
            <Input
              label="New password"
              name="newPassword"
              type="password"
              autoComplete="new-password"
              helper="At least 12 characters."
              value={newPassword}
              error={pwErrors.newPassword}
              disabled={changingPw}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <Input
              label="Confirm new password"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              error={pwErrors.confirmPassword}
              disabled={changingPw}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />

            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="ghost" disabled={changingPw}>
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit" variant="primary" disabled={changingPw}>
                {changingPw ? "Updating…" : "Update password"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

