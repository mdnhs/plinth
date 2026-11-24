// client: controlled input with an onChange handler
"use client";

import { Icon } from "@/shared/ui/icon/icon";

type SearchFieldProps = {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
};

/*
 * Figma Search Field 115:760: 280x36, border input, radius md, padding 12 (8 vertical, but the height is
 * fixed at 36 and the 22px line is centred), gap 8, 16px search-01 icon, Body/Small placeholder in
 * muted-foreground. The hidden ⌘K shortcut (top bar search only) is not part of this API. There is no
 * Focus node: keyboard focus uses the project ring-focus on the whole field (docs/figma-issues.md).
 */
export function SearchField({ value, onChange, placeholder = "Search…" }: SearchFieldProps) {
  return (
    <div
      role="search"
      className="flex h-9 w-full items-center gap-space-2 rounded-md border border-input bg-background px-space-3 py-space-2 has-[:focus-visible]:ring-focus"
    >
      <Icon name="search-01" size={16} className="shrink-0 text-foreground" />
      <input
        type="search"
        value={value}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="h-[22px] min-w-px flex-1 bg-transparent text-body-small text-foreground outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
      />
    </div>
  );
}
