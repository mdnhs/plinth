// client: drag-and-drop & keyboard reorderable social links list + Add Link dialog (96:2836)
"use client";

import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type { ProfileSocialLinkRow, SocialPlatform } from "@/server/db/schema";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/shared/ui/dialog";
import { Icon } from "@/shared/ui/icon/icon";
import { Input } from "@/shared/ui/input";
import { Switch } from "@/shared/ui/switch";
import { socialLinkSchema, socialPlatforms } from "../schemas/profile";
import { SOCIAL_PLATFORM_META } from "./social-meta";

function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) {
    return [...items];
  }
  const copy = [...items];
  const [picked] = copy.splice(from, 1);
  if (picked !== undefined) copy.splice(to, 0, picked);
  return copy;
}

export function SocialLinksEditor({
  links,
  onChange,
  errors = {},
}: {
  links: ProfileSocialLinkRow[];
  onChange: (next: ProfileSocialLinkRow[]) => void;
  errors?: Record<number, string>;
}) {
  const [movingIndex, setMovingIndex] = useState<number | null>(null);
  const [liveMsg, setLiveMsg] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [newPlatform, setNewPlatform] = useState<SocialPlatform>("website");
  const [newUrl, setNewUrl] = useState("");
  const [newError, setNewError] = useState<string | undefined>(undefined);

  const rowRefs = useRef<Record<string, HTMLLIElement | null>>({});
  const linksRef = useRef(links);
  useEffect(() => {
    linksRef.current = links;
  }, [links]);

  const startPointerDrag = (index: number, event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 || links.length < 2) return;
    event.preventDefault();
    const draggingId = links[index]?.id;
    if (!draggingId) return;
    setMovingIndex(index);

    const onMove = (ev: PointerEvent) => {
      const current = linksRef.current;
      const fromIdx = current.findIndex((item) => item.id === draggingId);
      if (fromIdx === -1) return;
      for (let i = 0; i < current.length; i++) {
        if (i === fromIdx) continue;
        const el = rowRefs.current[current[i]!.id];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        const mid = rect.top + rect.height / 2;
        if ((i < fromIdx && ev.clientY < mid) || (i > fromIdx && ev.clientY > mid)) {
          onChange(moveItem(current, fromIdx, i));
          setMovingIndex(i);
          break;
        }
      }
    };

    const onUp = () => {
      setMovingIndex(null);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  const handleKeyDown = (index: number, event: KeyboardEvent<HTMLButtonElement>) => {
    const label = SOCIAL_PLATFORM_META[links[index]!.platform].label;
    if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      if (movingIndex === index) {
        setMovingIndex(null);
        setLiveMsg(`${label} dropped at position ${index + 1} of ${links.length}.`);
      } else {
        setMovingIndex(index);
        setLiveMsg(`Grabbed ${label}. Use Arrow Up or Down to move, Space to drop.`);
      }
      return;
    }
    if (movingIndex !== index) return;
    if (event.key === "Escape") {
      event.preventDefault();
      setMovingIndex(null);
      setLiveMsg(`Cancelled moving ${label}.`);
      return;
    }
    if (event.key === "ArrowUp" && index > 0) {
      event.preventDefault();
      onChange(moveItem(links, index, index - 1));
      setMovingIndex(index - 1);
      setLiveMsg(`${label} moved to position ${index} of ${links.length}.`);
    } else if (event.key === "ArrowDown" && index < links.length - 1) {
      event.preventDefault();
      onChange(moveItem(links, index, index + 1));
      setMovingIndex(index + 1);
      setLiveMsg(`${label} moved to position ${index + 2} of ${links.length}.`);
    }
  };

  const handleAddLink = () => {
    const candidate: ProfileSocialLinkRow = {
      id: `social-${newPlatform}-${Date.now().toString(36)}`,
      platform: newPlatform,
      url: newUrl.trim(),
      enabled: true,
    };
    const parsed = socialLinkSchema.safeParse(candidate);
    if (!parsed.success) {
      setNewError(parsed.error.issues[0]?.message ?? "Enter a valid link");
      return;
    }
    onChange([...links, parsed.data]);
    setNewUrl("");
    setNewError(undefined);
    setAddOpen(false);
  };

  return (
    <div className="flex flex-col gap-space-2" data-slot="social-links-editor">
      <div className="flex items-center justify-between gap-space-2">
        <span className="text-label-small text-foreground">Social links</span>
        <span className="text-caption text-muted-foreground">Drag to reorder</span>
      </div>

      <p className="sr-only" aria-live="polite">
        {liveMsg}
      </p>

      <ul className="flex flex-col gap-space-2" aria-label="Social links">
        {links.map((item, idx) => {
          const meta = SOCIAL_PLATFORM_META[item.platform];
          const err = errors[idx];
          const isMoving = movingIndex === idx;
          return (
            <li
              key={item.id}
              ref={(el) => {
                rowRefs.current[item.id] = el;
              }}
              className="flex flex-col gap-1"
            >
              <div
                className={[
                  "flex items-center gap-space-2 rounded-lg transition-colors",
                  isMoving ? "bg-brand-subtle/50 ring-1 ring-brand" : "",
                ].join(" ")}
              >
                <button
                  type="button"
                  onPointerDown={(event) => startPointerDrag(idx, event)}
                  onKeyDown={(event) => handleKeyDown(idx, event)}
                  aria-label={`Reorder ${meta.label}`}
                  aria-pressed={isMoving}
                  className="inline-flex size-11 shrink-0 cursor-grab items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground active:cursor-grabbing focus-visible:outline-none focus-visible:ring-focus"
                >
                  <Icon name="drag-drop-vertical" size={18} />
                </button>

                <div
                  className={[
                    "flex h-11 min-w-px flex-1 items-center gap-space-2-5 rounded-md border bg-background px-space-3 focus-within:ring-focus",
                    err ? "border-destructive" : "border-input",
                  ].join(" ")}
                >
                  <span className="shrink-0 text-foreground-secondary" aria-hidden="true">
                    <Icon name={meta.icon} size={18} />
                  </span>
                  <input
                    type="text"
                    aria-label={`${meta.label} link`}
                    aria-invalid={err ? true : undefined}
                    value={item.url}
                    placeholder={meta.placeholder}
                    onChange={(event) => {
                      const next = [...links];
                      next[idx] = { ...item, url: event.target.value };
                      onChange(next);
                    }}
                    className="min-w-px flex-1 bg-transparent text-body-small text-foreground outline-none placeholder:text-muted-foreground"
                  />
                  {links.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => onChange(links.filter((_, i) => i !== idx))}
                      aria-label={`Remove ${meta.label}`}
                      className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-destructive focus-visible:outline-none focus-visible:ring-focus"
                    >
                      <Icon name="cancel-01" size={14} />
                    </button>
                  ) : null}
                </div>

                <div className="pl-1">
                  <Switch
                    checked={item.enabled}
                    onCheckedChange={(checked) => {
                      const next = [...links];
                      next[idx] = { ...item, enabled: checked };
                      onChange(next);
                    }}
                    label={`Show ${meta.label} on hero`}
                    labelHidden
                    expandedTouchTarget
                  />
                </div>
              </div>
              {err ? (
                <p className="pl-13 text-caption text-destructive" role="alert">
                  {err}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>

      <div className="pt-1">
        <Button
          type="button"
          variant="outline"
          disabled={links.length >= 10}
          onClick={() => {
            setNewUrl("");
            setNewError(undefined);
            setAddOpen(true);
          }}
        >
          <Icon name="plus-sign" size={16} />
          Add link
        </Button>
      </div>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="w-[440px]">
          <div className="flex items-center justify-between gap-space-3">
            <DialogTitle>Add social link</DialogTitle>
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              aria-label="Close"
              className="inline-flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-focus"
            >
              <Icon name="cancel-01" size={18} />
            </button>
          </div>

          <div className="flex flex-col gap-space-4">
            <div className="flex flex-col gap-space-1-5">
              <span className="text-label-small text-foreground">Platform</span>
              <div className="flex flex-wrap gap-space-1-5">
                {socialPlatforms.map((platform) => {
                  const active = newPlatform === platform;
                  return (
                    <button
                      key={platform}
                      type="button"
                      onClick={() => {
                        setNewPlatform(platform);
                        setNewError(undefined);
                      }}
                      className={[
                        "inline-flex items-center gap-space-1-5 rounded-md border px-space-2-5 py-space-1-5 text-label-small transition-colors focus-visible:outline-none focus-visible:ring-focus",
                        active
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-background text-foreground-secondary hover:bg-muted hover:text-foreground",
                      ].join(" ")}
                    >
                      <Icon name={SOCIAL_PLATFORM_META[platform].icon} size={14} />
                      <span>{SOCIAL_PLATFORM_META[platform].label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <Input
              label={newPlatform === "email" ? "Email address" : "Profile URL"}
              value={newUrl}
              onChange={(event) => {
                setNewUrl(event.target.value);
                if (newError) setNewError(undefined);
              }}
              placeholder={SOCIAL_PLATFORM_META[newPlatform].placeholder}
              error={newError}
            />
          </div>

          <div className="flex justify-end gap-space-2 pt-space-1">
            <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button type="button" onClick={handleAddLink}>
              Add link
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
