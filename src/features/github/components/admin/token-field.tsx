// client: write-only token input with the saved mask and its Replace / Remove actions (GHB-043)
"use client";

import { useId, useRef, type Ref } from "react";
import { Icon } from "@/shared/ui/icon/icon";
import { Input } from "@/shared/ui/input";

/** The fine-grained token page on GitHub (owner decision 6): the owner creates the read-only token there. */
export const GITHUB_NEW_TOKEN_URL = "https://github.com/settings/personal-access-tokens/new";

const HELPER =
  "Stored encrypted. Create a fine-grained token with public read-only access; never paste your gh CLI token.";
/** A fixed-length dot mask: not the value, not derived from it, never sent (SET-042, OD-263). */
const MASK = "••••••••••••••••••••••••";

const actionClass =
  "cursor-pointer text-caption leading-[18px] text-muted-foreground underline underline-offset-2 outline-none hover:text-foreground focus-visible:ring-focus";

export type TokenFieldProps = {
  /** A token is saved and readable: the mask shows instead of the input until Replace. */
  masked: boolean;
  /** The saved token cannot be decrypted: the re-enter error state (GHB-023, SET-042). */
  unreadable: boolean;
  /** A saved token is being replaced: the input shows with a Cancel action. */
  replacing: boolean;
  value: string;
  error?: string;
  disabled: boolean;
  inputRef?: Ref<HTMLInputElement>;
  onChange: (value: string) => void;
  onBlur: () => void;
  onReplace: () => void;
  onCancelReplace: () => void;
  onRemove: () => void;
};

/**
 * The "Access token" field of the GitHub card (GHB-043), the Storage card's write-only secret field (`2092:16858`,
 * lock icon) with the spec's helpers. The value lives only in this input until a save succeeds; it is never
 * prefilled, echoed or put in the URL, storage or the unsaved-changes payload (GHB-022).
 */
export function TokenField({
  masked,
  unreadable,
  replacing,
  value,
  error,
  disabled,
  inputRef,
  onChange,
  onBlur,
  onReplace,
  onCancelReplace,
  onRemove,
}: TokenFieldProps) {
  const id = useId();
  const replaceRef = useRef<HTMLButtonElement>(null);
  // Cancel unmounts itself: focus goes back to the Replace action of the mask that returns.
  const cancelReplace = () => {
    onCancelReplace();
    requestAnimationFrame(() => replaceRef.current?.focus());
  };
  const extraId = `${id}-setup`;

  const setup = (
    <div id={extraId} data-slot="github-token-setup" className="flex flex-col gap-space-1">
      <p className="text-caption leading-4 text-muted-foreground">
        Private contributions show only if you turn them on in your GitHub profile.
      </p>
      <p className="text-caption leading-4 text-muted-foreground">
        <a
          href={GITHUB_NEW_TOKEN_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="text-foreground underline underline-offset-2 outline-none focus-visible:ring-focus"
        >
          Create a fine-grained token on GitHub
        </a>
        : Repository access &quot;Public repositories (read-only)&quot;, no permissions needed.
      </p>
    </div>
  );

  const removeAction = (
    <button type="button" className={actionClass} disabled={disabled} onClick={onRemove}>
      Remove
    </button>
  );

  if (masked && !replacing) {
    const labelId = `${id}-label`;
    const helperId = `${id}-helper`;
    return (
      <div className="flex w-full flex-col gap-space-1-5" data-slot="github-token-field">
        <div className="flex items-start gap-space-2">
          <span
            id={labelId}
            data-slot="input-label"
            className="min-w-px flex-1 text-label-small leading-[18px] text-foreground"
          >
            Access token
          </span>
          <span className="flex items-center gap-space-3">
            <button
              ref={replaceRef}
              type="button"
              className={actionClass}
              disabled={disabled}
              onClick={onReplace}
            >
              Replace
            </button>
            {removeAction}
          </span>
        </div>
        <div
          role="group"
          aria-labelledby={labelId}
          aria-describedby={`${helperId} ${extraId}`}
          className="relative"
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-[13px] flex -translate-y-1/2 text-muted-foreground"
          >
            <Icon name="lock" size={16} />
          </span>
          <div
            data-slot="github-token-mask"
            role="img"
            aria-label="Token saved"
            className="w-full rounded-md border border-input bg-background px-space-3 py-space-2-5 pl-9 text-body-small text-muted-foreground"
          >
            <span aria-hidden="true">{MASK}</span>
          </div>
        </div>
        <p
          id={helperId}
          data-slot="input-helper"
          className="text-caption leading-4 text-muted-foreground"
        >
          {HELPER}
        </p>
        {setup}
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col gap-space-1-5" data-slot="github-token-field">
      <Input
        ref={inputRef}
        label="Access token"
        name="githubToken"
        type="password"
        autoComplete="off"
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        leadingIcon="lock"
        placeholder={unreadable ? "Paste the token again" : "Paste your fine-grained token"}
        helper={HELPER}
        error={error ?? (unreadable ? "Re-enter the token." : undefined)}
        aria-describedby={extraId}
        labelAction={
          replacing ? (
            <span className="flex items-center gap-space-3">
              <button
                type="button"
                className={actionClass}
                disabled={disabled}
                onClick={cancelReplace}
              >
                Cancel
              </button>
              {removeAction}
            </span>
          ) : unreadable ? (
            removeAction
          ) : null
        }
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
      />
      {setup}
    </div>
  );
}
