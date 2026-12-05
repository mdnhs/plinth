import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// The gallery page and every entry without "use client" are Server Components. A function prop written there
// (an inline `onNavigate={() => {}}`, any `on*` handler) reaches a Client Component through the RSC payload, which
// React refuses: the whole /dev/components page fails with "Functions cannot be passed directly to Client
// Components" and no design-system spec can run. jsdom renders it without complaint, so this guard reads the sources.
const GALLERY = join(process.cwd(), "src/app/(dev)/dev/components");

const FUNCTION_PROP =
  /\b(on[A-Z]\w*)=\{|\b(\w+)=\{\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>|\b(\w+)=\{\s*function\b/;

function serverSources(): { file: string; source: string }[] {
  const files = [
    join(GALLERY, "page.tsx"),
    ...readdirSync(join(GALLERY, "entries"))
      .filter((f) => f.endsWith(".tsx"))
      .map((f) => join(GALLERY, "entries", f)),
  ];
  return files
    .map((file) => ({ file, source: readFileSync(file, "utf8") }))
    .filter(({ source }) => !/^\s*(?:\/\/[^\n]*\n\s*)*["']use client["']/.test(source));
}

/** `file:line  prop` for every function prop written in a Server Component source. */
export function functionProps(source: string): string[] {
  return source.split("\n").flatMap((line, i) => {
    const match = FUNCTION_PROP.exec(line);
    return match ? [`${i + 1}: ${match[1] ?? match[2] ?? match[3]}`] : [];
  });
}

describe("gallery Server Components", () => {
  it("[DSN-009] the guard finds the inline onNavigate that broke the gallery (d746af1)", () => {
    expect(
      functionProps(`search={<AdminSearch pathname="/dev/components" onNavigate={() => {}} />}`),
    ).toEqual(["1: onNavigate"]);
    expect(functionProps(`<X render={(p) => p} />`)).toEqual(["1: render"]);
    expect(functionProps(`<X pathname="/dev" items={items} />`)).toEqual([]);
  });

  it("[DSN-009] no server entry or the page passes a function prop to a component", () => {
    const sources = serverSources();
    // The scan must cover the server entries (most entries are Server Components).
    expect(sources.length).toBeGreaterThan(20);
    const found = sources.flatMap(({ file, source }) =>
      functionProps(source).map((hit) => `${file.slice(GALLERY.length + 1)}:${hit}`),
    );
    expect(found).toEqual([]);
  });
});
