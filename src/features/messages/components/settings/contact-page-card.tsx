// client: the Let's Talk & contact page card's fields, rich text, dirty state and saves
"use client";

import { useEffect, useState, type FormEvent } from "react";
import { showApiErrorToast, useOnline, useUnsavedChanges } from "@/features/admin-shell/client";
import { SettingsCard } from "@/features/site-settings/client";
import { EMPTY_RICH_TEXT } from "@/shared/lib/rich-text/normalize";
import type { RichTextDoc } from "@/shared/lib/rich-text/types";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { RichTextEditor } from "@/shared/ui/rich-text-editor";
import { Switch } from "@/shared/ui/switch";
import { toast } from "@/shared/ui/toast";
import { changedFields, settingsFieldErrors } from "../../lib/admin";
import { CONTACT_SETTINGS_LIMITS, type ContactSettings } from "../../schemas/contact-settings";
import { SettingsToggle } from "./contact-form-card";
import type { SaveContactSettings } from "./contact-settings-section";

export type ContactPageCardProps = {
  settings: ContactSettings;
  save: SaveContactSettings;
  reload: () => Promise<ContactSettings | null>;
  siteHost: string;
};

type Draft = {
  replyTimeLabel: string;
  bookCallLabel: string;
  bookCallUrl: string;
  pageTitle: string;
  pageIntro: string;
  pageBody: RichTextDoc;
  pageMetaTitle: string;
  pageMetaDescription: string;
};

const draftOf = (s: ContactSettings): Draft => ({
  replyTimeLabel: s.replyTimeLabel,
  bookCallLabel: s.bookCallLabel,
  bookCallUrl: s.bookCallUrl ?? "",
  pageTitle: s.pageTitle,
  pageIntro: s.pageIntro,
  pageBody: s.pageBody ?? EMPTY_RICH_TEXT,
  pageMetaTitle: s.pageMetaTitle ?? "",
  pageMetaDescription: s.pageMetaDescription ?? "",
});

const L = CONTACT_SETTINGS_LIMITS;
const count = (value: string, max: number) => `${[...value].length} / ${max}`;

/**
 * "Let's Talk & contact page" (MSG-064, undrawn, OD-241; the Settings card look of `99:3570`): Reply time, Book a call
 * label and link (https only), "Show the contact page" (saves at once), Page title, Intro, "Good to know" (the shared
 * rich-text editor without images), Search & sharing (meta title 60, description 160, "Show in Google", saved at
 * once) and "Save contact page". A dirty card registers in the unsaved-changes store (SET-023); a 400 shows the field
 * errors, a 409 the conflict toast with Reload, a 401 goes to sign-in (`adminFetch`).
 */
export function ContactPageCard({ settings, save, reload, siteHost }: ContactPageCardProps) {
  const online = useOnline();
  const [saved, setSaved] = useState<Draft>(() => draftOf(settings));
  const [draft, setDraft] = useState<Draft>(() => draftOf(settings));
  const [switches, setSwitches] = useState({
    pageVisible: settings.pageVisible,
    pageIndexed: settings.pageIndexed,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [switching, setSwitching] = useState(false);

  const [seen, setSeen] = useState(settings);
  if (seen !== settings) {
    setSeen(settings);
    setSwitches({ pageVisible: settings.pageVisible, pageIndexed: settings.pageIndexed });
    const next = draftOf(settings);
    if (changedFields(saved, draft).length === 0) setDraft(next);
    setSaved(next);
  }

  const dirty = changedFields(saved, draft);
  useEffect(() => {
    useUnsavedChanges.getState().register("settings:contact-page", { dirtyCount: dirty.length });
  }, [dirty.length]);
  useEffect(() => () => useUnsavedChanges.getState().unregister("settings:contact-page"), []);

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  const conflict = () =>
    showApiErrorToast(
      { ok: false, kind: "version_conflict", message: "" },
      { subject: "The contact settings", onReload: () => void reload() },
    );

  const toggle = async (key: "pageVisible" | "pageIndexed", value: boolean) => {
    const before = switches[key];
    setSwitches((current) => ({ ...current, [key]: value }));
    setSwitching(true);
    const res = await save({ [key]: value });
    setSwitching(false);
    if (res.ok) {
      toast({ type: "success", title: "Contact page saved" });
      return;
    }
    setSwitches((current) => ({ ...current, [key]: before }));
    if (res.kind === "version_conflict") return conflict();
    showApiErrorToast(res, { onRetry: () => void toggle(key, value) });
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (dirty.length === 0) return;
    const patch = Object.fromEntries(
      dirty.map((key) => {
        const value = draft[key];
        if (key === "bookCallUrl") return [key, (value as string).trim() || null];
        if (key === "pageMetaTitle" || key === "pageMetaDescription")
          return [key, (value as string).trim() || null];
        return [key, value];
      }),
    );
    setSaving(true);
    setErrors({});
    const res = await save(patch);
    setSaving(false);
    if (res.ok) {
      const next = draftOf(res.data.settings);
      setSaved(next);
      setDraft(next);
      toast({ type: "success", title: "Contact page saved" });
      return;
    }
    if (res.kind === "validation") return setErrors(settingsFieldErrors(res.fieldErrors));
    if (res.kind === "version_conflict") return conflict();
    showApiErrorToast(res);
  };

  return (
    <form onSubmit={submit} noValidate>
      <SettingsCard
        id="contact-page"
        title="Let’s Talk & contact page"
        description="Your reply time, a call link and the Contact page."
        footer={
          <Button
            type="submit"
            variant="primary"
            data-slot="contact-page-save"
            disabled={!online || dirty.length === 0 || saving}
          >
            {saving ? "Saving…" : "Save contact page"}
          </Button>
        }
      >
        <Input
          label="Reply time"
          placeholder="e.g. Usually replies within 24 hours"
          value={draft.replyTimeLabel}
          counter={count(draft.replyTimeLabel, L.replyTimeLabel)}
          error={errors.replyTimeLabel}
          onChange={(e) => set("replyTimeLabel", e.target.value)}
        />
        <div className="grid items-start gap-space-4 sm:grid-cols-2">
          <Input
            label="Book a call label"
            placeholder="e.g. Book a 15-min call"
            value={draft.bookCallLabel}
            counter={count(draft.bookCallLabel, L.bookCallLabel)}
            error={errors.bookCallLabel}
            onChange={(e) => set("bookCallLabel", e.target.value)}
          />
          <Input
            label="Book a call link"
            type="url"
            inputMode="url"
            placeholder="https://…"
            helper="A full https:// link."
            value={draft.bookCallUrl}
            error={errors.bookCallUrl}
            onChange={(e) => set("bookCallUrl", e.target.value)}
          />
        </div>
        <SettingsToggle
          slot="contact-toggle-page"
          title="Show the contact page"
          helper={`The Contact page at ${siteHost}/contact. Off: the page answers “not found”.`}
        >
          {(describedBy) => (
            <Switch
              label="Show the contact page"
              labelHidden
              describedBy={describedBy}
              checked={switches.pageVisible}
              disabled={!online || switching}
              onCheckedChange={(value) => void toggle("pageVisible", value)}
            />
          )}
        </SettingsToggle>
        <Input
          label="Page title"
          placeholder="Let’s talk"
          value={draft.pageTitle}
          counter={count(draft.pageTitle, L.pageTitle)}
          error={errors.pageTitle}
          onChange={(e) => set("pageTitle", e.target.value)}
        />
        <Input
          label="Intro"
          value={draft.pageIntro}
          counter={count(draft.pageIntro, L.pageIntro)}
          error={errors.pageIntro}
          onChange={(e) => set("pageIntro", e.target.value)}
        />
        <RichTextEditor
          label="Good to know"
          hint="Shown below the form on the Contact page"
          value={draft.pageBody}
          onChange={(doc) => set("pageBody", doc)}
        />
        {errors.pageBody ? (
          <p role="alert" className="text-caption leading-4 text-destructive">
            {errors.pageBody}
          </p>
        ) : null}
        <div data-slot="contact-page-sharing" className="flex flex-col gap-space-4">
          <h3 className="text-label-group leading-4 text-foreground-secondary uppercase">
            Search & sharing
          </h3>
          <Input
            label="Meta title"
            placeholder={draft.pageTitle || "Let’s talk"}
            value={draft.pageMetaTitle}
            counter={count(draft.pageMetaTitle, L.pageMetaTitle)}
            error={errors.pageMetaTitle}
            onChange={(e) => set("pageMetaTitle", e.target.value)}
          />
          <Input
            label="Meta description"
            placeholder={draft.pageIntro}
            helper="Leave empty to use the intro."
            value={draft.pageMetaDescription}
            counter={count(draft.pageMetaDescription, L.pageMetaDescription)}
            error={errors.pageMetaDescription}
            onChange={(e) => set("pageMetaDescription", e.target.value)}
          />
          <SettingsToggle
            slot="contact-toggle-indexed"
            title="Show in Google"
            helper="Off asks search engines not to index the Contact page."
          >
            {(describedBy) => (
              <Switch
                label="Show in Google"
                labelHidden
                describedBy={describedBy}
                checked={switches.pageIndexed}
                disabled={!online || switching}
                onCheckedChange={(value) => void toggle("pageIndexed", value)}
              />
            )}
          </SettingsToggle>
        </div>
      </SettingsCard>
    </form>
  );
}
