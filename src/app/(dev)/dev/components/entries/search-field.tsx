// client: the gallery entry holds the controlled value of the search fields
"use client";

import { useState } from "react";
import { SearchField } from "@/shared/ui/search-field";

// Figma Search Field 115:760 (280x36, placeholder "Search…"). No Focus node: the spec checks the ring.
export function SearchFieldEntry() {
  const [empty, setEmpty] = useState("");
  const [typed, setTyped] = useState("Design system");
  return (
    <div className="flex flex-col items-start gap-space-4">
      <div data-figma="search-field" className="w-[280px] bg-border">
        <SearchField value={empty} onChange={setEmpty} />
      </div>
      <div data-figma="search-field-value" className="w-[280px]">
        <SearchField
          value={typed}
          onChange={setTyped}
          placeholder="Search projects…"
          label="Search projects"
        />
      </div>
    </div>
  );
}
