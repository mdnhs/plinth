// client: General settings card with title/email validation, domain badge and versioned PATCH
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

export type GeneralCardProps = {
  settings: SiteSettings;
  siteDomain: string;
  onSaved: (next: SiteSettings) => void;
};

function validateTitle(raw: string): string | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return "Site title is required.";
  if (trimmed.length > 80) return "Keep site title at 80 characters or fewer.";
  return undefined;
}

function validateEmail(raw: string): string | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return "Enter a valid email address.";
  }
  return undefined;
}

/**
 * General settings card (`SET-030..032`, Figma `99:3570`): Site title, optional Contact email,
 * read-only Connected domain row, dirty guard and independent versioned `PATCH /api/admin/settings`.
 */
export function GeneralCard({ settings, siteDomain, onSaved }: GeneralCardProps) {
  const [savedTitle, setSavedTitle] = useState(settings.title);
  const [savedEmail, setSavedEmail] = useState(settings.contactEmail ?? "");
  const [title, setTitle] = useState(settings.title);
  const [contactEmail, setContactEmail] = useState(settings.contactEmail ?? "");
  const [errors, setErrors] = useState<{ title?: string; contactEmail?: string }>({});
  const [saving, setSaving] = useState(false);

  const online = useOnline();
  const dirty = title.trim() !== savedTitle.trim() || contactEmail.trim() !== savedEmail.trim();
  const clientValid = !validateTitle(title) && !validateEmail(contactEmail);

  useEffect(() => {
    useUnsavedChanges.getState().register("settings:general", { dirtyCount: dirty ? 1 : 0 });
  }, [dirty]);

  useEffect(() => {
    return () => {
      useUnsavedChanges.getState().unregister("settings:general");
    };
  }, []);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const titleErr = validateTitle(title);
    const emailErr = validateEmail(contactEmail);
    if (titleErr || emailErr) {
      setErrors({ title: titleErr, contactEmail: emailErr });
      return;
    }

    setSaving(true);
    setErrors({});
    const trimmedTitle = title.trim();
    const trimmedEmail = contactEmail.trim();

    const res = await adminFetch<SiteSettings>("/api/admin/settings", {
      method: "PATCH",
      json: {
        version: settings.version,
        title: trimmedTitle,
        contactEmail: trimmedEmail ? trimmedEmail : null,
      },
    });
    setSaving(false);

    if (res.ok) {
      setSavedTitle(res.data.title);
      setSavedEmail(res.data.contactEmail ?? "");
      setTitle(res.data.title);
      setContactEmail(res.data.contactEmail ?? "");
      onSaved(res.data);
      toast({ type: "success", title: "General settings saved" });
      return;
    }

    if (res.kind === "validation") {
      setErrors({
        title: res.fieldErrors.title,
        contactEmail: res.fieldErrors.contactEmail,
      });
      return;
    }

    showApiErrorToast(res);
  };

  return (
    <form onSubmit={handleSubmit} noValidate>
      <SettingsCard
        id="general"
        title="General"
        description="Basic details used across the site."
        footer={
          // Figma "Save general" 111 wide (105:4610); Chrome sets the label about 1px narrower.
          <Button
            type="submit"
            variant="primary"
            disabled={!online || !dirty || !clientValid || saving}
            className="min-w-[111px]"
          >
            {saving ? "Saving…" : "Save general"}
          </Button>
        }
      >
        <div className="grid items-start gap-space-4 sm:grid-cols-2">
          <Input
            label="Site title"
            name="siteTitle"
            value={title}
            error={errors.title}
            disabled={saving}
            onBlur={() => setErrors((prev) => ({ ...prev, title: validateTitle(title) }))}
            onChange={(e) => {
              const next = e.target.value;
              setTitle(next);
              if (errors.title) setErrors((prev) => ({ ...prev, title: validateTitle(next) }));
            }}
          />

          <Input
            label="Contact email"
            name="contactEmail"
            type="email"
            leadingIcon="mail-01"
            placeholder="hello@example.com"
            helper="Shown in Let's Talk and the footer."
            value={contactEmail}
            error={errors.contactEmail}
            disabled={saving}
            onBlur={() =>
              setErrors((prev) => ({ ...prev, contactEmail: validateEmail(contactEmail) }))
            }
            onChange={(e) => {
              const next = e.target.value;
              setContactEmail(next);
              if (errors.contactEmail) {
                setErrors((prev) => ({ ...prev, contactEmail: validateEmail(next) }));
              }
            }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-space-3 rounded-lg border border-border px-space-4 py-space-3">
          <div className="flex min-w-px items-center gap-space-3">
            <span aria-hidden="true" className="text-muted-foreground">
              <Icon name="globe-02" size={20} />
            </span>
            <div className="flex min-w-px flex-col">
              <span className="truncate text-label-strong text-foreground">{siteDomain}</span>
              <span className="text-caption text-muted-foreground">
                HTTPS active · managed by your hosting provider
              </span>
            </div>
          </div>

          <span className="inline-flex items-center gap-space-1-5 rounded-full bg-success-subtle px-space-2-5 py-space-0-5 text-label-xsmall text-brand-foreground">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-success" />
            Connected
          </span>
        </div>
      </SettingsCard>
    </form>
  );
}
