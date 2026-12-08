// client: the Footer card's fields, live preview, version-checked save and leave guard (PGS-032)
"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { adminFetch, useOnline, useUnsavedChanges } from "@/features/admin-shell/client";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Textarea } from "@/shared/ui/textarea";
import { toast } from "@/shared/ui/toast";
import {
  countDirtyFooterFields,
  footerFormOf,
  footerPreview,
  footerSaveBody,
  validateFooterForm,
  type FooterForm,
} from "../../lib/admin";
import { copyrightLine } from "../../lib/format";
import { type AdminFooter, type AdminPage, type AdminPagesOverview } from "../../schemas/pages";
import { SaveAlertRow, failureText, useSaveAlert } from "./inline-alert";

const FORM_ID = "pages:footer";

/**
 * The Footer card (PGS-032; undrawn, the Settings card look `99:3570`: header 16/24 with H4 and Caption, body
 * 20/24/24 gap 20, the `surface-subtle` footer 12/24 with the action at the right). Wordmark (two lines at most),
 * Copyright name, License link label and URL, a live preview of the copyright and the legal links, and "Save footer"
 * (enabled while dirty and valid). Saves with the version it read: 409 shows the inline conflict alert with Reload.
 */
export function FooterCard({
  footer: initialFooter,
  pages,
  placeholders,
  year,
}: {
  footer: AdminFooter;
  pages: readonly AdminPage[];
  placeholders: AdminPagesOverview["placeholders"];
  year: number;
}) {
  const online = useOnline();
  const register = useUnsavedChanges((s) => s.register);
  const unregister = useUnsavedChanges((s) => s.unregister);
  const discardVersion = useUnsavedChanges((s) => s.discardVersion);
  const [version, setVersion] = useState(initialFooter.version);
  const [baseline, setBaseline] = useState<FooterForm>(() => footerFormOf(initialFooter));
  const [value, setValue] = useState<FooterForm>(baseline);
  const [touched, setTouched] = useState<Partial<Record<keyof FooterForm, boolean>>>({});
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const { alert, clear, show, actionRef } = useSaveAlert();

  const dirtyCount = countDirtyFooterFields(value, baseline);
  const errors = useMemo(
    () => ({ ...validateFooterForm(value), ...serverErrors }),
    [value, serverErrors],
  );
  const valid = Object.keys(validateFooterForm(value)).length === 0;
  const shown = (field: keyof FooterForm) => (touched[field] ? errors[field] : undefined);

  useEffect(() => {
    register(FORM_ID, { dirtyCount, noun: "page" });
  }, [dirtyCount, register]);
  useEffect(() => () => unregister(FORM_ID), [unregister]);
  const seenDiscard = useRef(discardVersion);
  useEffect(() => {
    if (discardVersion !== seenDiscard.current) {
      seenDiscard.current = discardVersion;
      setValue(baseline);
      setTouched({});
      setServerErrors({});
    }
  }, [discardVersion, baseline]);

  const update = (patch: Partial<FooterForm>) => {
    setValue((prev) => ({ ...prev, ...patch }));
    setServerErrors((prev) => {
      const next = { ...prev };
      for (const key of Object.keys(patch)) delete next[key];
      return next;
    });
  };
  const blur = (field: keyof FooterForm) => setTouched((prev) => ({ ...prev, [field]: true }));

  const save = async () => {
    if (saving || !online) return;
    setTouched({ wordmark: true, copyrightHolder: true, licenseLabel: true, licenseUrl: true });
    if (!valid) return;
    clear();
    setSaving(true);
    const sent = value;
    const res = await adminFetch<{ footer: AdminFooter }>("/api/admin/pages/footer", {
      method: "PUT",
      json: footerSaveBody(sent, version),
    });
    setSaving(false);
    if (!res.ok) {
      if (res.kind === "unauthorized") return;
      if (res.kind === "validation") setServerErrors(res.fieldErrors);
      else if (res.kind === "version_conflict") show({ kind: "conflict" });
      else show({ kind: "failed", text: failureText(res, "the footer") });
      return;
    }
    const saved = footerFormOf(res.data.footer);
    setVersion(res.data.footer.version);
    setBaseline(saved);
    // Typing during the save is kept on top of the saved fields.
    setValue((prev) => {
      const next = { ...saved };
      for (const key of Object.keys(prev) as (keyof FooterForm)[]) {
        if (prev[key] !== sent[key]) next[key] = prev[key];
      }
      return next;
    });
    toast({ type: "success", title: "Footer saved" });
  };

  /** 409 Reload: the latest footer from the server, after the leave dialog when there are edits (PGS-034). */
  const reload = async () => {
    if (dirtyCount > 0 && !(await useUnsavedChanges.getState().confirmLeave())) return;
    const res = await adminFetch<AdminPagesOverview>("/api/admin/pages");
    if (!res.ok) {
      if (res.kind !== "unauthorized")
        show({ kind: "failed", text: "Couldn't load the footer. Try again." });
      return;
    }
    const fresh = footerFormOf(res.data.footer);
    setVersion(res.data.footer.version);
    setBaseline(fresh);
    setValue(fresh);
    setTouched({});
    setServerErrors({});
    clear();
  };

  /** Enter starts the second line; a third line is not possible (PGS-006: at most two lines). */
  const capLines = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && event.currentTarget.value.includes("\n")) event.preventDefault();
  };

  const preview = footerPreview(value, placeholders, pages, year);
  const holderShown =
    value.copyrightHolder.trim() || placeholders.fullName || placeholders.siteTitle;

  return (
    <section
      id="footer"
      aria-labelledby="pages-footer-heading"
      data-slot="pages-footer-card"
      className="scroll-mt-[88px] overflow-hidden rounded-xl border border-border bg-card lg:shadow-sm"
    >
      <div
        data-slot="pages-footer-card-header"
        className="flex flex-col gap-space-0-5 border-b border-border px-space-4 py-space-4 lg:px-space-6"
      >
        <h2 id="pages-footer-heading" className="text-heading-h4 leading-[19px] text-foreground">
          Footer
        </h2>
        <p className="text-caption leading-4 text-muted-foreground">
          The name, links and notes at the bottom of every page.
        </p>
      </div>
      <div
        data-slot="pages-footer-card-body"
        className="flex flex-col gap-space-5 p-space-4 lg:px-space-6 lg:pt-space-5 lg:pb-space-6"
      >
        <Textarea
          label="Wordmark"
          rows={2}
          value={value.wordmark}
          placeholder={placeholders.wordmark.join("\n")}
          helper="Leave empty to use your full name on two lines."
          error={shown("wordmark")}
          onKeyDown={capLines}
          onChange={(e) => update({ wordmark: e.target.value })}
          onBlur={() => blur("wordmark")}
        />
        <Input
          label="Copyright name"
          value={value.copyrightHolder}
          placeholder={placeholders.fullName || placeholders.siteTitle}
          helper={`Shown as ${copyrightLine(holderShown, year)}`}
          error={shown("copyrightHolder")}
          onChange={(e) => update({ copyrightHolder: e.target.value })}
          onBlur={() => blur("copyrightHolder")}
        />
        <div className="grid gap-space-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-space-4">
          <Input
            label="License link"
            value={value.licenseLabel}
            placeholder="License"
            error={shown("licenseLabel")}
            onChange={(e) => update({ licenseLabel: e.target.value })}
            onBlur={() => blur("licenseLabel")}
          />
          <Input
            label="License URL"
            type="url"
            inputMode="url"
            value={value.licenseUrl}
            placeholder="https://"
            helper="Optional. Leave the URL empty to hide it."
            error={shown("licenseUrl")}
            onChange={(e) => update({ licenseUrl: e.target.value })}
            onBlur={() => blur("licenseUrl")}
          />
        </div>
        <div className="flex flex-col gap-space-1-5">
          <span
            id="pages-footer-preview-label"
            className="text-label-small leading-[18px] text-foreground"
          >
            Preview
          </span>
          <p
            aria-labelledby="pages-footer-preview-label"
            aria-live="polite"
            data-slot="pages-footer-preview"
            data-testid="pages-footer-preview-text"
            className="rounded-lg border border-border bg-surface-subtle px-space-3 py-space-2-5 text-mono-small leading-4 break-words text-muted-foreground"
          >
            {[preview.copyright, ...preview.legal, "Back to top"].join(" · ")}
          </p>
        </div>
        {alert ? (
          <SaveAlertRow
            alert={alert}
            actionRef={actionRef}
            slot="pages-footer"
            conflictText="The footer changed in another tab. Reload to see the latest."
            onReload={() => void reload()}
            onRetry={() => void save()}
          />
        ) : null}
      </div>
      <div
        data-slot="pages-footer-card-footer"
        className="flex flex-wrap items-center justify-end gap-space-3 border-t border-border bg-surface-subtle px-space-4 py-space-3 lg:px-space-6"
      >
        <Button
          variant="primary"
          disabled={dirtyCount === 0 || !valid || !online || saving}
          onClick={() => void save()}
          className="max-lg:w-full max-lg:after:absolute max-lg:after:inset-x-0 max-lg:after:-inset-y-[3px] relative"
        >
          {saving ? "Saving…" : "Save footer"}
        </Button>
      </div>
    </section>
  );
}
