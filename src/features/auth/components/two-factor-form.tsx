// client: TOTP 6-digit code and backup recovery code challenge form
"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import Link from "next/link";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";
import { Input } from "@/shared/ui/input";
import { verifyBackupCode, verifyTotpCode } from "../lib/auth-client";
import { AuthCard } from "./auth-card";
import { OtpCodeInput } from "./otp-code-input";

export type TwoFactorFormProps = {
  siteDomain: string;
  nextPath: string;
};

/**
 * Step 2 admin challenge (`AUTH-022..024, AUTH-040..041`, Figma `101:4765`): verifies 6-digit TOTP
 * or lets a user with a lost authenticator device redeem a single-use recovery code.
 */
export function TwoFactorForm({ siteDomain, nextPath }: TwoFactorFormProps) {
  const errorId = useId();
  const [mode, setMode] = useState<"totp" | "recovery">("totp");
  const [totpCode, setTotpCode] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [cooldown]);

  const isTotpComplete = /^\d{6}$/.test(totpCode);
  const trimmedRecovery = recoveryCode.trim();
  const isRecoveryValid = trimmedRecovery.length >= 6;

  const switchMode = (nextMode: "totp" | "recovery") => {
    setMode(nextMode);
    setError(null);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting || cooldown > 0) return;

    if (mode === "totp") {
      if (!isTotpComplete) {
        setError("Enter the 6-digit code from your authenticator app.");
        return;
      }
      setSubmitting(true);
      setError(null);
      const res = await verifyTotpCode(totpCode);
      if (res.ok) {
        window.location.assign(nextPath || "/admin");
        return;
      }
      setSubmitting(false);
      if (res.kind === "rate_limited") setCooldown(res.retryAfterSeconds);
      setError(res.message);
      return;
    }

    if (!isRecoveryValid) {
      setError("Enter one of your recovery codes.");
      return;
    }
    setSubmitting(true);
    setError(null);
    const res = await verifyBackupCode(trimmedRecovery);
    if (res.ok) {
      window.location.assign(nextPath || "/admin");
      return;
    }
    setSubmitting(false);
    if (res.kind === "rate_limited") setCooldown(res.retryAfterSeconds);
    setError(res.message);
  };

  return (
    <AuthCard>
      <div
        aria-hidden="true"
        className="flex size-12 items-center justify-center rounded-xl bg-muted text-foreground"
      >
        <Icon name="lock" size={24} />
      </div>

      <div className="flex flex-col gap-space-1">
        <h1 className="text-heading-admin-page text-foreground">
          {mode === "totp" ? "Enter your code" : "Use a recovery code"}
        </h1>
        <p className="text-body-small leading-[22px] text-muted-foreground">
          {mode === "totp"
            ? `Open your authenticator app and type the 6-digit code for "${siteDomain}".`
            : "Enter one of the single-use recovery codes saved when two-step verification was enabled."}
        </p>
      </div>

      {error ? (
        <p
          id={errorId}
          role="alert"
          className="rounded-md border border-destructive/30 bg-destructive-muted px-space-3 py-space-2 text-body-small text-destructive"
        >
          {cooldown > 0 ? `Too many attempts. Try again in ${cooldown}s.` : error}
        </p>
      ) : null}

      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-space-5">
        {mode === "totp" ? (
          <OtpCodeInput
            value={totpCode}
            disabled={submitting}
            invalid={Boolean(error)}
            describedBy={error ? errorId : undefined}
            onChange={(next) => {
              setTotpCode(next);
              if (error) setError(null);
            }}
          />
        ) : (
          <Input
            label="Recovery code"
            type="text"
            name="backupCode"
            autoComplete="one-time-code"
            placeholder="e.g. a1b2c-d3e4f"
            value={recoveryCode}
            disabled={submitting}
            className="font-mono"
            onChange={(e) => {
              setRecoveryCode(e.target.value);
              if (error) setError(null);
            }}
          />
        )}

        <Button
          type="submit"
          variant="primary"
          disabled={
            submitting ||
            cooldown > 0 ||
            (mode === "totp" ? !isTotpComplete : !isRecoveryValid)
          }
          className="w-full"
        >
          {submitting
            ? "Verifying…"
            : cooldown > 0
              ? `Try again in ${cooldown}s`
              : "Verify"}
        </Button>
      </form>

      <div className="flex flex-wrap items-center justify-center gap-x-space-1-5 gap-y-space-1 text-caption">
        {mode === "totp" ? (
          <>
            <span className="text-muted-foreground">Lost your phone?</span>
            <button
              type="button"
              onClick={() => switchMode("recovery")}
              className="cursor-pointer text-foreground underline underline-offset-2 outline-none focus-visible:ring-focus"
            >
              Use a recovery code
            </button>
          </>
        ) : (
          <>
            <span className="text-muted-foreground">Have your authenticator?</span>
            <button
              type="button"
              onClick={() => switchMode("totp")}
              className="cursor-pointer text-foreground underline underline-offset-2 outline-none focus-visible:ring-focus"
            >
              Use 6-digit code
            </button>
          </>
        )}
        <span aria-hidden="true" className="text-muted-foreground">
          ·
        </span>
        <Link
          href="/admin/sign-in"
          className="text-muted-foreground underline underline-offset-2 outline-none hover:text-foreground focus-visible:ring-focus"
        >
          Back to sign in
        </Link>
      </div>
    </AuthCard>
  );
}

