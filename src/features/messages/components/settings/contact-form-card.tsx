// client: the Contact form card's switches (saved at once), its dirty fields and the "Save contact form" save
"use client";

import { useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import { showApiErrorToast, useOnline, useUnsavedChanges } from "@/features/admin-shell/client";
import { ChipInput, SelectField } from "@/features/content-editor/client";
import { SettingsCard } from "@/features/site-settings/client";
import { Button } from "@/shared/ui/button";
import { IconButton } from "@/shared/ui/icon-button";
import { Input } from "@/shared/ui/input";
import { Switch } from "@/shared/ui/switch";
import { toast } from "@/shared/ui/toast";
import { RETENTION_OPTIONS, changedFields, settingsFieldErrors } from "../../lib/admin";
import {
  CONTACT_SETTINGS_LIMITS,
  retentionDayChoices,
  type ContactSettings,
  type RetentionDays,
} from "../../schemas/contact-settings";
import type { SaveContactSettings } from "./contact-settings-section";

export type ContactFormCardProps = {
  settings: ContactSettings;
  save: SaveContactSettings;
  reload: () => Promise<ContactSettings | null>;
};

type Draft = Pick<ContactSettings, "topics" | "quickReplies" | "retentionDays">;
const draftOf = (s: ContactSettings): Draft => ({
  topics: s.topics,
  quickReplies: s.quickReplies,
  retentionDays: s.retentionDays,
});

const retentionValue = (days: RetentionDays | null) => (days === null ? "never" : String(days));
const retentionDays = (value: string): RetentionDays | null => {
  const days = Number(value);
  return (retentionDayChoices as readonly number[]).includes(days) ? (days as RetentionDays) : null;
};

/** A switch row as drawn (`99:3695`): the label (Label/Small) over the helper (Caption), the 36x20 Switch right. */
export function SettingsToggle({
  slot,
  title,
  helper,
  children,
}: {
  slot: string;
  title: string;
  helper: string;
  children: (describedBy: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div data-slot={slot} className="flex items-center gap-space-4">
      <div className="flex min-w-px flex-1 flex-col gap-space-0-5">
        <span aria-hidden="true" className="text-label-small leading-[18px] text-foreground">
          {title}
        </span>
        <span id={id} className="text-caption leading-4 text-muted-foreground">
          {helper}
        </span>
      </div>
      {children(id)}
    </div>
  );
}

/**
 * "Contact form" (MSG-063, Figma `99:3684`: "What happens when someone sends a message through Let’s Talk."): the
 * undrawn "Accept messages" switch first, the drawn "Spam protection" switch (both save at once with the version, as
 * the Switch note says), the "Topics" chip input (relabelled, OD-242), "Quick replies" (undrawn, up to five) and
 * "Delete done messages after" (OD-247), saved with "Save contact form". The drawn "Email me for every new message"
 * and "Auto-reply to the sender" switches are not rendered: nothing is emailed (OD-245). A dirty card registers its
 * changed fields in the unsaved-changes store.
 */
export function ContactFormCard({ settings, save, reload }: ContactFormCardProps) {
  const online = useOnline();
  const [saved, setSaved] = useState<Draft>(() => draftOf(settings));
  const [draft, setDraft] = useState<Draft>(() => draftOf(settings));
  const [switches, setSwitches] = useState({
    formEnabled: settings.formEnabled,
    spamProtection: settings.spamProtection,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [switching, setSwitching] = useState(false);

  // A save of the other card answers the whole row: the switches follow it, and the fields follow it while clean.
  const [seen, setSeen] = useState(settings);
  if (seen !== settings) {
    setSeen(settings);
    setSwitches({ formEnabled: settings.formEnabled, spamProtection: settings.spamProtection });
    const next = draftOf(settings);
    if (changedFields(saved, draft).length === 0) setDraft(next);
    setSaved(next);
  }

  const dirty = changedFields(saved, draft);
  useEffect(() => {
    useUnsavedChanges.getState().register("settings:contact-form", { dirtyCount: dirty.length });
  }, [dirty.length]);
  useEffect(() => () => useUnsavedChanges.getState().unregister("settings:contact-form"), []);

  const conflict = () =>
    showApiErrorToast(
      { ok: false, kind: "version_conflict", message: "" },
      { subject: "The contact settings", onReload: () => void reload() },
    );

  const toggle = async (key: "formEnabled" | "spamProtection", value: boolean) => {
    const before = switches[key];
    setSwitches((current) => ({ ...current, [key]: value }));
    setSwitching(true);
    const res = await save({ [key]: value });
    setSwitching(false);
    if (res.ok) {
      toast({ type: "success", title: "Contact form saved" });
      return;
    }
    setSwitches((current) => ({ ...current, [key]: before }));
    if (res.kind === "version_conflict") return conflict();
    showApiErrorToast(res, { onRetry: () => void toggle(key, value) });
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (dirty.length === 0) return;
    const patch = Object.fromEntries(dirty.map((key) => [key, draft[key]]));
    setSaving(true);
    setErrors({});
    const res = await save(patch);
    setSaving(false);
    if (res.ok) {
      const next = draftOf(res.data.settings);
      setSaved(next);
      setDraft(next);
      toast({ type: "success", title: "Contact form saved" });
      return;
    }
    if (res.kind === "validation") return setErrors(settingsFieldErrors(res.fieldErrors));
    if (res.kind === "version_conflict") return conflict();
    showApiErrorToast(res);
  };

  const replies = draft.quickReplies;
  const setReplies = (next: string[]) => setDraft((d) => ({ ...d, quickReplies: next }));

  return (
    <form onSubmit={submit} noValidate>
      <SettingsCard
        id="contact"
        title="Contact form"
        description="What happens when someone sends a message through Let’s Talk."
        footer={
          <Button
            type="submit"
            variant="primary"
            data-slot="contact-form-save"
            disabled={!online || dirty.length === 0 || saving}
          >
            {saving ? "Saving…" : "Save contact form"}
          </Button>
        }
      >
        <SettingsToggle
          slot="contact-toggle-form"
          title="Accept messages"
          helper="Turn off to hide the form. Your email and links stay visible."
        >
          {(describedBy) => (
            <Switch
              label="Accept messages"
              labelHidden
              describedBy={describedBy}
              checked={switches.formEnabled}
              disabled={!online || switching}
              onCheckedChange={(value) => void toggle("formEnabled", value)}
            />
          )}
        </SettingsToggle>
        <SettingsToggle
          slot="contact-toggle-spam"
          title="Spam protection"
          helper="Invisible bot check before the form is submitted. Recommended."
        >
          {(describedBy) => (
            <Switch
              label="Spam protection"
              labelHidden
              describedBy={describedBy}
              checked={switches.spamProtection}
              disabled={!online || switching}
              onCheckedChange={(value) => void toggle("spamProtection", value)}
            />
          )}
        </SettingsToggle>
        <div className="flex flex-col gap-space-1-5">
          <ChipInput
            slot="contact-topics"
            label="Topics"
            value={draft.topics}
            onChange={(topics) => setDraft((d) => ({ ...d, topics }))}
            max={CONTACT_SETTINGS_LIMITS.topics}
            maxLength={CONTACT_SETTINGS_LIMITS.topic}
            suggestions={() => []}
            hint="Labels you can give a message in the inbox. Press Enter to add, Backspace to remove."
            placeholder="Add a topic…"
            error={errors.topics}
          />
        </div>
        <fieldset data-slot="contact-quick-replies" className="flex flex-col gap-space-2">
          <legend className="mb-space-1-5 text-label-small leading-[18px] text-foreground">
            Quick replies
          </legend>
          {replies.map((reply, index) => (
            <div key={index} className="flex items-end gap-space-2">
              <Input
                label={`Quick reply ${index + 1}`}
                value={reply}
                maxLength={CONTACT_SETTINGS_LIMITS.quickReply}
                error={errors.quickReplies && !reply.trim() ? errors.quickReplies : undefined}
                onChange={(event) =>
                  setReplies(replies.map((r, i) => (i === index ? event.target.value : r)))
                }
              />
              <IconButton
                icon="delete-02"
                size="md"
                label={`Remove quick reply ${index + 1}`}
                onClick={() => setReplies(replies.filter((_, i) => i !== index))}
              />
            </div>
          ))}
          <p className="text-caption leading-4 text-muted-foreground">
            Shown as one-click starters when you reply.
          </p>
          {errors.quickReplies ? (
            <p role="alert" className="text-caption leading-4 text-destructive">
              {errors.quickReplies}
            </p>
          ) : null}
          <div className="flex">
            <Button
              variant="outline"
              leadingIcon="plus-sign"
              disabled={replies.length >= CONTACT_SETTINGS_LIMITS.quickReplies}
              onClick={() => setReplies([...replies, ""])}
            >
              Add quick reply
            </Button>
          </div>
        </fieldset>
        <SelectField
          label="Delete done messages after"
          value={retentionValue(draft.retentionDays)}
          options={RETENTION_OPTIONS}
          onChange={(value) => setDraft((d) => ({ ...d, retentionDays: retentionDays(value) }))}
        />
      </SettingsCard>
    </form>
  );
}
