// client: interactive email/password sign-in card with rememberMe, 429 cooldown and recovery help
"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { ImageSource } from "@/shared/lib/image-source";
import { Avatar } from "@/shared/ui/avatar";
import { Button } from "@/shared/ui/button";
import { Checkbox } from "@/shared/ui/checkbox";
import { Input } from "@/shared/ui/input";
import { signInWithEmail } from "../lib/auth-client";
import { AuthCard } from "./auth-card";

export type SignInFormProps = {
  ownerName: string;
  ownerAvatar?: ImageSource;
  siteDomain: string;
  nextPath: string;
  expired?: boolean;
};

/**
 * Step 1 admin sign-in card (`AUTH-020..021, AUTH-025..026`, Figma `101:4708`). Submits credentials to
 * `/api/auth/sign-in/email` and routes TOTP challenges to `/admin/sign-in/code?next=...`.
 */
export function SignInForm({
  ownerName,
  ownerAvatar,
  siteDomain,
  nextPath,
  expired = false,
}: SignInFormProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [emailError, setEmailError] = useState<string | undefined>();
  const [passwordError, setPasswordError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [showForgotHelp, setShowForgotHelp] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [cooldown]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting || cooldown > 0) return;

    const trimmedEmail = email.trim();
    const nextEmailErr = !trimmedEmail
      ? "Enter your email address."
      : !trimmedEmail.includes("@")
        ? "Enter a valid email address."
        : undefined;
    const nextPasswordErr = !password ? "Enter your password." : undefined;

    setEmailError(nextEmailErr);
    setPasswordError(nextPasswordErr);
    setFormError(null);
    if (nextEmailErr || nextPasswordErr) return;

    setSubmitting(true);
    const result = await signInWithEmail({ email: trimmedEmail, password, rememberMe });
    if (result.ok) {
      const codeTarget =
        nextPath && nextPath !== "/admin"
          ? `/admin/sign-in/code?next=${encodeURIComponent(nextPath)}`
          : "/admin/sign-in/code";
      if (result.data.twoFactorRedirect) {
        window.location.assign(codeTarget);
      } else {
        window.location.assign(nextPath || "/admin");
      }
      return;
    }

    setSubmitting(false);
    if (result.kind === "rate_limited") {
      setCooldown(result.retryAfterSeconds);
      setFormError(result.message);
      return;
    }
    setFormError(result.message);
  };

  return (
    <AuthCard footnote="Only the site owner can sign in. Visitors use the Let’s Talk form.">
      <div data-slot="auth-avatar" className="flex self-start" aria-hidden="true">
        <Avatar src={ownerAvatar} name={ownerName} size={48} />
      </div>

      <div data-slot="auth-heading" className="flex flex-col gap-space-1">
        <h1 className="text-heading-admin-page text-foreground">Welcome back</h1>
        <p className="text-body-small leading-[22px] text-muted-foreground">
          Sign in to manage {siteDomain}
        </p>
      </div>

      {expired && !formError ? (
        <p
          role="status"
          className="rounded-md border border-warning-border bg-warning-subtle px-space-3 py-space-2 text-body-small text-foreground"
        >
          Your session expired. Sign in again to continue.
        </p>
      ) : null}

      {formError ? (
        <p
          role="alert"
          className="rounded-md border border-destructive/30 bg-destructive-muted px-space-3 py-space-2 text-body-small text-destructive"
        >
          {cooldown > 0 ? `Too many attempts. Try again in ${cooldown}s.` : formError}
        </p>
      ) : null}

      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-space-5">
        <Input
          label="Email"
          type="email"
          name="email"
          autoComplete="email"
          leadingIcon="mail-01"
          placeholder="you@example.com"
          value={email}
          error={emailError}
          disabled={submitting}
          onChange={(e) => {
            setEmail(e.target.value);
            if (emailError) setEmailError(undefined);
          }}
        />

        <div className="flex flex-col gap-space-2">
          <Input
            label="Password"
            type="password"
            name="password"
            autoComplete="current-password"
            leadingIcon="lock"
            placeholder="••••••••••••"
            value={password}
            error={passwordError}
            disabled={submitting}
            labelAction={
              <button
                type="button"
                onClick={() => setShowForgotHelp((open) => !open)}
                className="cursor-pointer text-caption leading-[18px] text-foreground underline outline-none hover:text-foreground-secondary focus-visible:ring-focus"
              >
                Forgot password?
              </button>
            }
            onChange={(e) => {
              setPassword(e.target.value);
              if (passwordError) setPasswordError(undefined);
            }}
          />
          {showForgotHelp ? (
            <p
              role="status"
              className="rounded-md border border-border bg-muted px-space-3 py-space-2 text-caption leading-4 text-muted-foreground"
            >
              Passwords are managed on the server. Run{" "}
              <code className="font-mono text-foreground">pnpm owner:reset</code> to rotate
              credentials and recovery codes.
            </p>
          ) : null}
        </div>

        <Checkbox
          checked={rememberMe}
          onCheckedChange={setRememberMe}
          disabled={submitting}
          label="Keep me signed in on this device for 30 days"
        />

        <Button
          type="submit"
          variant="primary"
          trailingIcon="arrow-right-02"
          disabled={submitting || cooldown > 0}
          className="w-full"
        >
          {submitting
            ? "Signing in…"
            : cooldown > 0
              ? `Try again in ${cooldown}s`
              : "Sign in"}
        </Button>
      </form>
    </AuthCard>
  );
}

