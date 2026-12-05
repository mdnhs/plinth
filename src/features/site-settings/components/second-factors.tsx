// client: second-factor management (authenticator app, passkeys, backup codes) with dialogs and browser WebAuthn
"use client";

import {
  useCallback,
  useId,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type ReactNode,
} from "react";
import { encode } from "uqr";
import {
  adminFetch,
  showApiErrorToast,
  type AdminFetchResult,
} from "@/features/admin-shell/client";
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
import { Input } from "@/shared/ui/input";
import { toast } from "@/shared/ui/toast";

export type SecurityState = {
  totp: { enabled: boolean };
  passkeys: { id: string; name: string; createdAt: string; lastUsedAt: string | null }[];
  backupCodes: { available: boolean };
  passwordOnly: boolean;
};

const API = "/api/admin/security";
const noopSubscribe = () => () => {};

function timeAgo(iso: string | null): string {
  if (!iso) return "never";
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 60_000) return "just now";
  const mins = Math.round(ms / 60_000);
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} hours ago`;
  return `${Math.round(hrs / 24)} days ago`;
}

const dateLabel = (iso: string) =>
  new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(new Date(iso));

/** QR code drawn in the browser from the otpauth URI (no external service, AUTH-058). */
function QrCode({ value }: { value: string }) {
  const { data, size } = encode(value, { ecc: "M", border: 2 });
  let path = "";
  data.forEach((row, y) =>
    row.forEach((on, x) => {
      if (on) path += `M${x} ${y}h1v1h-1z`;
    }),
  );
  return (
    <svg
      role="img"
      aria-label="QR code for your authenticator app. If you can't scan it, type the setup key below."
      viewBox={`0 0 ${size} ${size}`}
      width={176}
      height={176}
      shapeRendering="crispEdges"
      className="rounded-md bg-white"
      data-slot="totp-qr"
    >
      <path d={path} fill="#000" />
    </svg>
  );
}

function BackupCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  return (
    <div className="flex flex-col gap-space-4">
      <ul
        aria-label="Backup codes"
        data-slot="backup-codes"
        className="grid grid-cols-2 gap-space-2 rounded-lg border border-border bg-muted p-space-4 font-mono text-body-small text-foreground"
      >
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          leadingIcon="copy-01"
          onClick={() => {
            void navigator.clipboard?.writeText(codes.join("\n"));
            toast({ type: "success", title: "Backup codes copied" });
          }}
        >
          Copy codes
        </Button>
        <Button type="button" variant="primary" onClick={onDone}>
          I saved them
        </Button>
      </DialogFooter>
    </div>
  );
}

type Step = "password" | "scan" | "codes";

function useFieldErrors() {
  const [errors, setErrors] = useState<Record<string, string>>({});
  /** Returns true when the error was shown in a field. */
  const apply = (res: AdminFetchResult<unknown>) => {
    if (!res.ok && res.kind === "validation") {
      setErrors(res.fieldErrors);
      return;
    }
    if (!res.ok) showApiErrorToast(res);
  };
  return { errors, setErrors, apply };
}

/** Set up authenticator: password, then QR + manual key + code, then backup codes (first factor only). */
function TotpSetupDialog({
  open,
  onOpenChange,
  onChanged,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChanged: () => void;
}) {
  const [step, setStep] = useState<Step>("password");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [setup, setSetup] = useState<{ totpURI: string; manualKey: string } | null>(null);
  const [codes, setCodes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const { errors, setErrors, apply } = useFieldErrors();

  const start = async (event: FormEvent) => {
    event.preventDefault();
    if (!password) return setErrors({ password: "Enter your password" });
    setBusy(true);
    const res = await adminFetch<{ totpURI: string; manualKey: string }>(`${API}/totp/start`, {
      method: "POST",
      json: { password },
    });
    setBusy(false);
    if (!res.ok) return apply(res);
    setErrors({});
    setSetup(res.data);
    setStep("scan");
  };

  const activate = async (event: FormEvent) => {
    event.preventDefault();
    if (!/^\d{6}$/.test(code)) return setErrors({ code: "Enter the 6-digit code" });
    setBusy(true);
    const res = await adminFetch<{ enabled: boolean; backupCodes?: string[] }>(
      `${API}/totp/activate`,
      { method: "POST", json: { password, code } },
    );
    setBusy(false);
    if (!res.ok) return apply(res);
    onChanged();
    toast({ type: "success", title: "Authenticator app is on" });
    if (res.data.backupCodes) {
      setCodes(res.data.backupCodes);
      setStep("codes");
    } else {
      onOpenChange(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader icon="lock" tone="warning">
          <DialogTitle>
            {step === "codes" ? "Save your backup codes" : "Set up authenticator app"}
          </DialogTitle>
          <DialogDescription>
            {step === "password"
              ? "Enter your password to start. Other signed-in devices are signed out when the app is on."
              : step === "scan"
                ? "Scan the QR code with your authenticator app, or type the setup key, then enter the 6-digit code it shows."
                : "Each code signs you in once if you lose your second factor. They are shown only now."}
          </DialogDescription>
        </DialogHeader>
        {step === "password" ? (
          <form onSubmit={start} noValidate className="flex flex-col gap-space-4">
            <Input
              label="Password"
              name="password"
              type="password"
              autoComplete="current-password"
              value={password}
              error={errors.password}
              disabled={busy}
              onChange={(e) => setPassword(e.target.value)}
            />
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="ghost" disabled={busy}>
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit" variant="primary" disabled={busy}>
                {busy ? "Checking…" : "Continue"}
              </Button>
            </DialogFooter>
          </form>
        ) : step === "scan" && setup ? (
          <form onSubmit={activate} noValidate className="flex flex-col gap-space-4">
            <div className="flex flex-wrap items-center gap-space-4">
              <QrCode value={setup.totpURI} />
              <div className="flex min-w-px flex-1 flex-col gap-space-1">
                <span className="text-label-small text-foreground">Setup key</span>
                <code
                  data-slot="totp-manual-key"
                  className="break-all rounded-md bg-muted px-space-2 py-space-1 font-mono text-caption text-foreground"
                >
                  {setup.manualKey}
                </code>
                <Button
                  type="button"
                  variant="ghost"
                  leadingIcon="copy-01"
                  onClick={() => {
                    void navigator.clipboard?.writeText(setup.manualKey);
                    toast({ type: "success", title: "Setup key copied" });
                  }}
                >
                  Copy key
                </Button>
              </div>
            </div>
            <Input
              label="6-digit code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              error={errors.code}
              disabled={busy}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            />
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="ghost" disabled={busy}>
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit" variant="primary" disabled={busy || code.length !== 6}>
                {busy ? "Verifying…" : "Turn on"}
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <BackupCodes codes={codes} onDone={() => onOpenChange(false)} />
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Add passkey: password and name, then the browser prompt; first factor shows backup codes. */
function PasskeyAddDialog({
  open,
  onOpenChange,
  onChanged,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChanged: () => void;
}) {
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const { errors, setErrors, apply } = useFieldErrors();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const next: Record<string, string> = {};
    if (!password) next.password = "Enter your password";
    if (!name.trim()) next.name = "Name the passkey";
    if (Object.keys(next).length > 0) return setErrors(next);
    setBusy(true);
    setErrors({});
    const options = await adminFetch<Record<string, unknown>>(`${API}/passkeys/options`, {
      method: "POST",
      json: { password },
    });
    if (!options.ok) {
      setBusy(false);
      return apply(options);
    }
    let response: unknown;
    try {
      const { startRegistration } = await import("@simplewebauthn/browser");
      response = await startRegistration({
        optionsJSON: options.data as unknown as Parameters<
          typeof startRegistration
        >[0]["optionsJSON"],
      });
    } catch {
      setBusy(false);
      toast({
        type: "error",
        title: "Passkey not added",
        description: "The browser prompt was cancelled or failed. Try again.",
      });
      return;
    }
    const res = await adminFetch<{ passkey: { id: string }; backupCodes?: string[] }>(
      `${API}/passkeys`,
      { method: "POST", json: { password, name: name.trim(), response } },
    );
    setBusy(false);
    if (!res.ok) return apply(res);
    onChanged();
    toast({ type: "success", title: "Passkey added" });
    if (res.data.backupCodes) setCodes(res.data.backupCodes);
    else onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader icon="lock" tone="warning">
          <DialogTitle>{codes ? "Save your backup codes" : "Add a passkey"}</DialogTitle>
          <DialogDescription>
            {codes
              ? "Each code signs you in once if you lose your second factor. They are shown only now."
              : "A passkey is asked for after your password when you sign in. Other signed-in devices are signed out."}
          </DialogDescription>
        </DialogHeader>
        {codes ? (
          <BackupCodes codes={codes} onDone={() => onOpenChange(false)} />
        ) : (
          <form onSubmit={submit} noValidate className="flex flex-col gap-space-4">
            <Input
              label="Password"
              name="password"
              type="password"
              autoComplete="current-password"
              value={password}
              error={errors.password}
              disabled={busy}
              onChange={(e) => setPassword(e.target.value)}
            />
            <Input
              label="Passkey name"
              name="name"
              placeholder="e.g. MacBook Touch ID"
              maxLength={60}
              value={name}
              error={errors.name}
              disabled={busy}
              onChange={(e) => setName(e.target.value)}
            />
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="ghost" disabled={busy}>
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit" variant="primary" disabled={busy}>
                {busy ? "Waiting for the passkey…" : "Add passkey"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

type Removal = { kind: "totp" } | { kind: "passkey"; id: string; name: string };

/** Remove a factor: confirm with the password; explicit warning when it leaves password-only (AUTH-059). */
function RemoveDialog({
  removal,
  leavesPasswordOnly,
  onClose,
  onChanged,
}: {
  removal: Removal | null;
  leavesPasswordOnly: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const { errors, setErrors, apply } = useFieldErrors();

  const label = removal?.kind === "totp" ? "the authenticator app" : `“${removal?.name ?? ""}”`;
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!removal) return;
    if (!password) return setErrors({ password: "Enter your password" });
    setBusy(true);
    const url = removal.kind === "totp" ? `${API}/totp` : `${API}/passkeys/${removal.id}`;
    const res = await adminFetch<{ removed: boolean }>(url, {
      method: "DELETE",
      json: { password },
    });
    setBusy(false);
    if (!res.ok) return apply(res);
    onChanged();
    toast({
      type: "success",
      title: removal.kind === "totp" ? "Authenticator app removed" : "Passkey removed",
    });
    onClose();
  };

  return (
    <Dialog open={removal !== null} onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent>
        <DialogHeader icon="delete-02" tone="destructive">
          <DialogTitle>Remove {label}?</DialogTitle>
          <DialogDescription>
            {leavesPasswordOnly
              ? "This is your last second factor. Sign-in will need only your password, and your backup codes stop working. Other signed-in devices are signed out."
              : "You can still sign in with your other second factor. Other signed-in devices are signed out."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="flex flex-col gap-space-4">
          {leavesPasswordOnly ? (
            <p
              role="alert"
              data-slot="password-only-warning"
              className="rounded-md border border-destructive/30 bg-destructive-muted px-space-3 py-space-2 text-body-small text-foreground"
            >
              Sign-in will need only your password.
            </p>
          ) : null}
          <Input
            label="Password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            error={errors.password}
            disabled={busy}
            onChange={(e) => setPassword(e.target.value)}
          />
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost" disabled={busy}>
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" variant="destructive" disabled={busy}>
              {busy ? "Removing…" : leavesPasswordOnly ? "Remove and use password only" : "Remove"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RenameDialog({
  target,
  onClose,
  onChanged,
}: {
  target: { id: string; name: string } | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [name, setName] = useState(target?.name ?? "");
  const [busy, setBusy] = useState(false);
  const { errors, setErrors, apply } = useFieldErrors();
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!target) return;
    if (!name.trim()) return setErrors({ name: "Name the passkey" });
    setBusy(true);
    const res = await adminFetch(`${API}/passkeys/${target.id}`, {
      method: "PATCH",
      json: { name: name.trim() },
    });
    setBusy(false);
    if (!res.ok) return apply(res);
    onChanged();
    toast({ type: "success", title: "Passkey renamed" });
    onClose();
  };
  return (
    <Dialog open={target !== null} onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Rename passkey</DialogTitle>
          <DialogDescription>The name helps you tell your passkeys apart.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="flex flex-col gap-space-4">
          <Input
            label="Passkey name"
            name="name"
            maxLength={60}
            value={name}
            error={errors.name}
            disabled={busy}
            onChange={(e) => setName(e.target.value)}
          />
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost" disabled={busy}>
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" variant="primary" disabled={busy}>
              Save name
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RegenerateDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const [password, setPassword] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const { errors, setErrors, apply } = useFieldErrors();
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!password) return setErrors({ password: "Enter your password" });
    setBusy(true);
    const res = await adminFetch<{ backupCodes: string[] }>(`${API}/backup-codes`, {
      method: "POST",
      json: { password },
    });
    setBusy(false);
    if (!res.ok) return apply(res);
    setCodes(res.data.backupCodes);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader icon="lock" tone="warning">
          <DialogTitle>
            {codes ? "Save your new backup codes" : "Regenerate backup codes"}
          </DialogTitle>
          <DialogDescription>
            {codes
              ? "Your old codes no longer work. These are shown only now."
              : "New codes replace the old ones, which stop working."}
          </DialogDescription>
        </DialogHeader>
        {codes ? (
          <BackupCodes codes={codes} onDone={() => onOpenChange(false)} />
        ) : (
          <form onSubmit={submit} noValidate className="flex flex-col gap-space-4">
            <Input
              label="Password"
              name="password"
              type="password"
              autoComplete="current-password"
              value={password}
              error={errors.password}
              disabled={busy}
              onChange={(e) => setPassword(e.target.value)}
            />
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="ghost" disabled={busy}>
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit" variant="primary" disabled={busy}>
                Regenerate
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Row({
  title,
  caption,
  children,
  slot,
}: {
  title: string;
  caption: ReactNode;
  children?: ReactNode;
  slot: string;
}) {
  return (
    <div
      data-slot={slot}
      className="flex flex-wrap items-center justify-between gap-space-3 px-space-4 py-space-3"
    >
      <div className="flex min-w-px flex-col">
        <span className="text-label-small text-foreground">{title}</span>
        <span className="text-caption text-muted-foreground">{caption}</span>
      </div>
      {children ? <div className="flex flex-wrap gap-space-2">{children}</div> : null}
    </div>
  );
}

/**
 * Two-step verification in Account & security (AUTH-057..059, OD-128): authenticator app, passkeys and backup
 * codes. Not drawn in Figma: rows and dialogs are built from the Settings row, Button, Input and Dialog.
 */
export function SecondFactors({
  initial,
  onFactorChange,
}: {
  initial: SecurityState;
  onFactorChange?: () => void;
}) {
  const headingId = useId();
  const [state, setState] = useState<SecurityState>(initial);
  const [failed, setFailed] = useState(false);
  const webauthn = useSyncExternalStore(
    noopSubscribe,
    () => "PublicKeyCredential" in window,
    () => false,
  );
  const [totpOpen, setTotpOpen] = useState(false);
  const [passkeyOpen, setPasskeyOpen] = useState(false);
  const [regenOpen, setRegenOpen] = useState(false);
  const [removal, setRemoval] = useState<Removal | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);

  const load = useCallback(async () => {
    const res = await adminFetch<SecurityState>(API);
    setFailed(!res.ok);
    if (res.ok) setState(res.data);
  }, []);

  const changed = () => {
    onFactorChange?.();
    void load();
  };

  const factorCount = (state.totp.enabled ? 1 : 0) + state.passkeys.length;

  return (
    <div className="flex flex-col gap-space-3" data-slot="second-factors">
      <div className="flex flex-col">
        <span id={headingId} className="text-label-strong text-foreground">
          Two-step verification
        </span>
        <span className="text-caption text-muted-foreground">
          After your password, ask for a code from an authenticator app or a passkey.
        </span>
      </div>

      {state?.passwordOnly ? (
        <p
          data-slot="password-only-note"
          className="rounded-md border border-warning-border bg-warning-subtle px-space-3 py-space-2 text-body-small text-foreground"
        >
          Sign-in needs only your password. Add an authenticator app or a passkey for a second step.
        </p>
      ) : null}

      <div
        role="group"
        aria-labelledby={headingId}
        className="divide-y divide-border overflow-hidden rounded-lg border border-border"
      >
        {failed ? (
          <div className="flex items-center justify-between gap-space-3 px-space-4 py-space-3">
            <span className="text-caption text-muted-foreground">
              Couldn&apos;t load your second factors.
            </span>
            <Button type="button" variant="outline" onClick={() => void load()}>
              Retry
            </Button>
          </div>
        ) : !state ? (
          <div
            className="px-space-4 py-space-3 text-caption text-muted-foreground"
            aria-busy="true"
          >
            Loading…
          </div>
        ) : (
          <>
            <Row
              slot="factor-totp"
              title="Authenticator app"
              caption={state.totp.enabled ? "On · asks for a 6-digit code" : "Off"}
            >
              {state.totp.enabled ? (
                <Button type="button" variant="ghost" onClick={() => setRemoval({ kind: "totp" })}>
                  Remove
                </Button>
              ) : (
                <Button type="button" variant="outline" onClick={() => setTotpOpen(true)}>
                  Set up
                </Button>
              )}
            </Row>
            <Row
              slot="factor-passkeys"
              title="Passkeys"
              caption={
                state.passkeys.length === 0
                  ? "None yet"
                  : `${state.passkeys.length} passkey${state.passkeys.length === 1 ? "" : "s"}`
              }
            >
              {webauthn ? (
                <Button
                  type="button"
                  variant="outline"
                  leadingIcon="plus-sign"
                  onClick={() => setPasskeyOpen(true)}
                >
                  Add passkey
                </Button>
              ) : null}
            </Row>
            {state.passkeys.map((key) => (
              <Row
                key={key.id}
                slot="passkey-row"
                title={key.name}
                caption={`Added ${dateLabel(key.createdAt)} · Last used ${timeAgo(key.lastUsedAt)}`}
              >
                <Button
                  type="button"
                  variant="ghost"
                  aria-label={`Rename ${key.name}`}
                  onClick={() => setRenaming({ id: key.id, name: key.name })}
                >
                  Rename
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  aria-label={`Remove ${key.name}`}
                  onClick={() => setRemoval({ kind: "passkey", id: key.id, name: key.name })}
                >
                  Remove
                </Button>
              </Row>
            ))}
            {state.backupCodes.available ? (
              <Row
                slot="factor-backup-codes"
                title="Backup codes"
                caption="Single-use codes for when your second factor is not at hand"
              >
                <Button type="button" variant="ghost" onClick={() => setRegenOpen(true)}>
                  Regenerate
                </Button>
              </Row>
            ) : null}
          </>
        )}
      </div>

      <TotpSetupDialog open={totpOpen} onOpenChange={setTotpOpen} onChanged={changed} />
      <PasskeyAddDialog open={passkeyOpen} onOpenChange={setPasskeyOpen} onChanged={changed} />
      <RegenerateDialog open={regenOpen} onOpenChange={setRegenOpen} />
      <RemoveDialog
        removal={removal}
        leavesPasswordOnly={factorCount <= 1}
        onClose={() => setRemoval(null)}
        onChanged={changed}
      />
      <RenameDialog
        target={renaming}
        onClose={() => setRenaming(null)}
        onChanged={() => void load()}
      />
    </div>
  );
}
