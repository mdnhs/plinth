// client: manages focus, paste and arrow navigation across 6 numeric OTP cells
"use client";

import { useRef, type ClipboardEvent, type KeyboardEvent } from "react";

export type OtpCodeInputProps = {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
};

const LENGTH = 6;

/**
 * 6-cell numeric OTP input matching Figma `101:4806` (334x52: six 49x52 cells with 8px gap,
 * `Mono/Input` 20px text, `rounded-lg`, `border-input`, green focus halo).
 */
export function OtpCodeInput({
  value,
  onChange,
  disabled = false,
  invalid = false,
  describedBy,
}: OtpCodeInputProps) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const slots = Array.from({ length: LENGTH }, (_, index) => {
    const ch = value[index];
    return ch && /\d/.test(ch) ? ch : " ";
  });
  const digits = slots.map((ch) => (ch === " " ? "" : ch));

  const commitSlots = (next: string[]) => {
    const joined = next.map((ch) => (/\d/.test(ch) ? ch : " ")).join("");
    onChange(/\d/.test(joined) ? joined : "");
  };

  const setDigit = (index: number, digit: string) => {
    const next = [...slots];
    next[index] = digit || " ";
    commitSlots(next);
  };

  const focusIndex = (index: number) => {
    const clamped = Math.max(0, Math.min(LENGTH - 1, index));
    refs.current[clamped]?.focus();
    refs.current[clamped]?.select();
  };

  const handleInput = (index: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, "");
    if (!cleaned) {
      setDigit(index, "");
      return;
    }
    if (cleaned.length > 1) {
      const merged = [...slots];
      for (let offset = 0; offset < cleaned.length && index + offset < LENGTH; offset++) {
        merged[index + offset] = cleaned[offset]!;
      }
      commitSlots(merged);
      focusIndex(Math.min(LENGTH - 1, index + cleaned.length));
      return;
    }
    setDigit(index, cleaned);
    if (index < LENGTH - 1) focusIndex(index + 1);
  };

  const handleKeyDown = (index: number, event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Backspace") {
      if (digits[index]) {
        event.preventDefault();
        setDigit(index, "");
        return;
      }
      if (index > 0) {
        event.preventDefault();
        const next = [...slots];
        next[index - 1] = " ";
        commitSlots(next);
        focusIndex(index - 1);
      }
      return;
    }
    if (event.key === "ArrowLeft" && index > 0) {
      event.preventDefault();
      focusIndex(index - 1);
      return;
    }
    if (event.key === "ArrowRight" && index < LENGTH - 1) {
      event.preventDefault();
      focusIndex(index + 1);
      return;
    }
    if (event.key === "Home") {
      event.preventDefault();
      focusIndex(0);
      return;
    }
    if (event.key === "End") {
      event.preventDefault();
      focusIndex(LENGTH - 1);
    }
  };

  const handlePaste = (index: number, event: ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData.getData("text").replace(/\D/g, "");
    if (!pasted) return;
    event.preventDefault();
    const next = [...slots];
    // Full 6-digit paste fills from index 0 so pasting into any cell works naturally.
    const start = pasted.length >= LENGTH ? 0 : index;
    for (let offset = 0; offset < pasted.length && start + offset < LENGTH; offset++) {
      next[start + offset] = pasted[offset]!;
    }
    commitSlots(next);
    focusIndex(Math.min(LENGTH - 1, start + pasted.length - 1));
  };

  return (
    <div
      role="group"
      aria-label="6-digit verification code"
      aria-describedby={describedBy}
      data-slot="otp-code-group"
      className="grid grid-cols-6 gap-space-2"
    >
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(el) => {
            refs.current[index] = el;
          }}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete={index === 0 ? "one-time-code" : "off"}
          maxLength={LENGTH}
          disabled={disabled}
          value={digit}
          aria-label={`Digit ${index + 1} of ${LENGTH}`}
          aria-invalid={invalid ? true : undefined}
          data-slot="otp-digit"
          onChange={(e) => handleInput(index, e.target.value)}
          onKeyDown={(e) => handleKeyDown(index, e)}
          onPaste={(e) => handlePaste(index, e)}
          onFocus={(e) => e.currentTarget.select()}
          className={[
            "h-[52px] w-full rounded-lg border bg-background text-center text-mono-input text-foreground outline-none transition-shadow",
            "disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground",
            invalid
              ? "border-destructive focus-visible:ring-focus-error"
              : "border-input focus-visible:border-ring focus-visible:ring-focus",
          ].join(" ")}
        />
      ))}
    </div>
  );
}
