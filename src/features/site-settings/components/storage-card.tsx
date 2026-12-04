// client: S3/R2 storage configuration card with write-only encrypted secret, connection test & CORS helper
"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  adminFetch,
  showApiErrorToast,
  useOnline,
  useUnsavedChanges,
} from "@/features/admin-shell/client";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";
import { Input } from "@/shared/ui/input";
import { toast } from "@/shared/ui/toast";
import type { SiteSettings } from "../schemas/settings";
import { SettingsCard } from "./settings-card-shell";

export type StorageCardProps = {
  settings: SiteSettings;
  secretConfiguredInitial: boolean;
  corsRuleJson: string;
  onSaved: (next: SiteSettings) => void;
};

type StorageErrors = {
  accountId?: string;
  bucket?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
  publicBaseUrl?: string;
};

/**
 * Storage settings card (`SET-040..044`, Figma `2092:16773`): Cloudflare R2 account/bucket/key
 * fields, write-only secret input, `Test connection` button, connection status badge, and CORS JSON helper.
 */
export function StorageCard({
  settings,
  secretConfiguredInitial,
  corsRuleJson,
  onSaved,
}: StorageCardProps) {
  const [savedStorage, setSavedStorage] = useState(settings.storage);
  const [accountId, setAccountId] = useState(settings.storage.accountId ?? "");
  const [bucket, setBucket] = useState(settings.storage.bucket ?? "");
  const [accessKeyId, setAccessKeyId] = useState(settings.storage.accessKeyId ?? "");
  const [publicBaseUrl, setPublicBaseUrl] = useState(settings.storage.publicBaseUrl ?? "");
  const [secretInput, setSecretInput] = useState("");
  const [secretConfigured, setSecretConfigured] = useState(secretConfiguredInitial);
  const [storageCheck, setStorageCheck] = useState(settings.storageCheck);
  const [errors, setErrors] = useState<StorageErrors>({});
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [showCors, setShowCors] = useState(false);

  const fieldsDirty =
    accountId.trim() !== (savedStorage.accountId ?? "") ||
    bucket.trim() !== (savedStorage.bucket ?? "") ||
    accessKeyId.trim() !== (savedStorage.accessKeyId ?? "") ||
    publicBaseUrl.trim() !== (savedStorage.publicBaseUrl ?? "");
  const online = useOnline();
  const dirty = fieldsDirty || secretInput.trim().length > 0;

  const allConfigured =
    Boolean(savedStorage.accountId) &&
    Boolean(savedStorage.bucket) &&
    Boolean(savedStorage.accessKeyId) &&
    Boolean(savedStorage.publicBaseUrl) &&
    secretConfigured;

  useEffect(() => {
    useUnsavedChanges.getState().register("settings:storage", { dirtyCount: dirty ? 1 : 0 });
  }, [dirty]);

  useEffect(() => {
    return () => {
      useUnsavedChanges.getState().unregister("settings:storage");
    };
  }, []);

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    if (!dirty || saving) return;

    setSaving(true);
    setErrors({});

    let latestSettings = settings;
    if (fieldsDirty) {
      const res = await adminFetch<SiteSettings>("/api/admin/settings", {
        method: "PATCH",
        json: {
          version: settings.version,
          storage: {
            accountId: accountId.trim() || null,
            bucket: bucket.trim() || null,
            accessKeyId: accessKeyId.trim() || null,
            publicBaseUrl: publicBaseUrl.trim() || null,
          },
        },
      });
      if (!res.ok) {
        setSaving(false);
        if (res.kind === "validation") {
          setErrors({
            accountId: res.fieldErrors["storage.accountId"],
            bucket: res.fieldErrors["storage.bucket"],
            accessKeyId: res.fieldErrors["storage.accessKeyId"],
            publicBaseUrl: res.fieldErrors["storage.publicBaseUrl"],
          });
        } else {
          showApiErrorToast(res);
        }
        return;
      }
      latestSettings = res.data;
      setSavedStorage(res.data.storage);
      setStorageCheck(res.data.storageCheck);
      onSaved(res.data);
    }

    if (secretInput.trim()) {
      const secretRes = await adminFetch("/api/admin/settings/secrets/storage.r2.secretAccessKey", {
        method: "PUT",
        json: { value: secretInput.trim() },
      });
      if (!secretRes.ok) {
        setSaving(false);
        showApiErrorToast(secretRes);
        return;
      }
      setSecretConfigured(true);
      setSecretInput("");
      setStorageCheck({ ok: null, reason: null });
    }

    setSaving(false);
    toast({ type: "success", title: "Storage settings saved" });
    void latestSettings;
  };

  const handleClearSecret = async () => {
    setSaving(true);
    const res = await adminFetch("/api/admin/settings/secrets/storage.r2.secretAccessKey", {
      method: "DELETE",
    });
    setSaving(false);
    if (!res.ok) {
      showApiErrorToast(res);
      return;
    }
    setSecretConfigured(false);
    setStorageCheck({ ok: null, reason: null });
    toast({ type: "info", title: "Secret access key removed" });
  };

  const handleTest = async () => {
    if (dirty || !allConfigured || testing) return;
    setTesting(true);
    const res = await adminFetch<{ ok: boolean; reason?: string }>("/api/admin/storage/test", {
      method: "POST",
    });
    setTesting(false);
    if (!res.ok) {
      showApiErrorToast(res);
      return;
    }
    if (res.data.ok) {
      setStorageCheck({ ok: true, reason: null });
      toast({ type: "success", title: "Storage connected" });
    } else {
      const reason = res.data.reason ?? "network";
      setStorageCheck({ ok: false, reason });
      toast({
        type: "error",
        title: "Storage connection failed",
        description: `Reason: ${reason.replaceAll("_", " ")}`,
      });
    }
  };

  const copyCors = async () => {
    try {
      await navigator.clipboard.writeText(corsRuleJson);
      toast({ type: "success", title: "CORS rule copied" });
    } catch {
      toast({ type: "error", title: "Couldn't copy CORS rule" });
    }
  };

  return (
    <form onSubmit={handleSave} noValidate>
      <SettingsCard
        id="storage"
        title="Storage"
        description="Where your images, CV and uploads are stored. Works with any S3-compatible bucket, like Cloudflare R2."
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              leadingIcon="refresh"
              disabled={dirty || !allConfigured || testing || saving}
              onClick={handleTest}
            >
              {testing ? "Testing…" : "Test connection"}
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={!online || !dirty || saving || testing}
            >
              {saving ? "Saving…" : "Save storage"}
            </Button>
          </>
        }
      >
        <div
          data-slot="storage-status-row"
          className="flex flex-wrap items-center justify-between gap-space-3 rounded-lg border border-border px-space-4 py-space-3"
        >
          <div className="flex min-w-px items-center gap-space-3">
            <span aria-hidden="true" className="text-muted-foreground">
              <Icon name="image-01" size={20} />
            </span>
            <div className="flex min-w-px flex-col">
              <span className="truncate text-label-strong text-foreground">
                {savedStorage.bucket ?? "No bucket configured"}
              </span>
              <span className="text-caption text-muted-foreground">
                {!allConfigured
                  ? "Fill in all fields and save to connect object storage."
                  : storageCheck.ok === true
                    ? "Bucket verified by connection test."
                    : storageCheck.ok === false
                      ? `Last check failed: ${storageCheck.reason ?? "error"}`
                      : "Saved credentials have not been tested yet."}
              </span>
            </div>
          </div>

          {!allConfigured ? (
            <span className="inline-flex items-center gap-space-1-5 rounded-full bg-muted px-space-2-5 py-space-0-5 text-label-xsmall text-muted-foreground">
              Not configured
            </span>
          ) : storageCheck.ok === true ? (
            <span className="inline-flex items-center gap-space-1-5 rounded-full bg-success-subtle px-space-2-5 py-space-0-5 text-label-xsmall text-brand-foreground">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-success" />
              Connected
            </span>
          ) : storageCheck.ok === false ? (
            <span className="inline-flex items-center gap-space-1-5 rounded-full bg-destructive-muted px-space-2-5 py-space-0-5 text-label-xsmall text-destructive">
              Connection failed
            </span>
          ) : (
            <span className="inline-flex items-center gap-space-1-5 rounded-full bg-muted px-space-2-5 py-space-0-5 text-label-xsmall text-muted-foreground">
              Untested
            </span>
          )}
        </div>

        <div className="grid items-start gap-space-4 sm:grid-cols-2">
          <Input
            label="Account ID"
            name="accountId"
            placeholder="32-character hex account ID"
            helper="From your provider's dashboard, top right."
            value={accountId}
            error={errors.accountId}
            disabled={saving}
            onChange={(e) => {
              setAccountId(e.target.value);
              if (errors.accountId) setErrors((prev) => ({ ...prev, accountId: undefined }));
            }}
          />

          <Input
            label="Bucket"
            name="bucket"
            placeholder="my-media-bucket"
            helper="Lowercase, no spaces."
            value={bucket}
            error={errors.bucket}
            disabled={saving}
            onChange={(e) => {
              setBucket(e.target.value);
              if (errors.bucket) setErrors((prev) => ({ ...prev, bucket: undefined }));
            }}
          />

          <Input
            label="Access key ID"
            name="accessKeyId"
            placeholder="R2 access key ID"
            helper="Create an API token with read & write access to this bucket only."
            value={accessKeyId}
            error={errors.accessKeyId}
            disabled={saving}
            onChange={(e) => {
              setAccessKeyId(e.target.value);
              if (errors.accessKeyId) setErrors((prev) => ({ ...prev, accessKeyId: undefined }));
            }}
          />

          <Input
            label="Secret access key"
            name="secretAccessKey"
            type="password"
            leadingIcon="lock"
            placeholder={
              secretConfigured ? "••••••••••••••••••••••••" : "Paste your secret access key"
            }
            helper={
              secretConfigured
                ? "Stored encrypted. Paste a new key to replace it."
                : "Encrypted before storing. Never shown again after saving."
            }
            labelAction={
              secretConfigured ? (
                <button
                  type="button"
                  onClick={() => void handleClearSecret()}
                  className="cursor-pointer text-caption leading-[18px] text-muted-foreground underline underline-offset-2 outline-none hover:text-destructive focus-visible:ring-focus"
                >
                  Clear secret
                </button>
              ) : null
            }
            value={secretInput}
            error={errors.secretAccessKey}
            disabled={saving}
            onChange={(e) => setSecretInput(e.target.value)}
          />

          <div className="sm:col-span-2">
            <Input
              label="Public base URL"
              name="publicBaseUrl"
              type="url"
              leadingIcon="link-01"
              placeholder="https://media.example.com"
              helper="Files load from here, e.g. https://media.alexrivera.dev"
              value={publicBaseUrl}
              error={errors.publicBaseUrl}
              disabled={saving}
              onChange={(e) => {
                setPublicBaseUrl(e.target.value);
                if (errors.publicBaseUrl) {
                  setErrors((prev) => ({ ...prev, publicBaseUrl: undefined }));
                }
              }}
            />
          </div>
        </div>

        <div className="flex flex-col gap-space-2 rounded-lg border border-border bg-surface-subtle p-space-4">
          <div className="flex flex-wrap items-center justify-between gap-space-2">
            <span className="text-caption text-muted-foreground">
              Direct browser uploads require this CORS policy on your R2 bucket.
            </span>
            <button
              type="button"
              onClick={() => setShowCors((v) => !v)}
              className="cursor-pointer text-caption text-foreground underline underline-offset-2 outline-none focus-visible:ring-focus"
            >
              {showCors ? "Hide CORS rule" : "Show CORS rule"}
            </button>
          </div>
          {showCors ? (
            <div className="flex flex-col gap-space-2">
              <pre className="overflow-x-auto rounded-md border border-border bg-background p-space-3 font-mono text-xs text-foreground">
                {corsRuleJson}
              </pre>
              <div className="flex justify-end">
                <Button type="button" variant="outline" leadingIcon="copy-01" onClick={copyCors}>
                  Copy CORS rule
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      </SettingsCard>
    </form>
  );
}
