import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { R2Image } from "./r2-image";

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "vendor" ? [] : sources(path);
    return /\.tsx$/.test(name) && !/\.test\.tsx$/.test(name) ? [path] : [];
  });
}

describe("R2Image", () => {
  it("[PRO-013] renders the matching R2 variant", () => {
    render(
      <R2Image
        src="https://cdn.example.com/uploads/a-w512.webp"
        width={128}
        height={128}
        alt="me"
      />,
    );
    expect(screen.getByAltText("me").getAttribute("src")).toMatch(/a-w(128|256|512)\.webp/);
  });

  it("[PRO-040] no server component passes an image loader function across the client boundary", () => {
    const offenders = sources("src").filter((file) => {
      const code = readFileSync(file, "utf8");
      const client =
        /^(\s*\/\/[^\n]*\n)*\s*["']use client["']/.test(code) || /^\/\/ client:/.test(code);
      return !client && /\bloader=\{/.test(code);
    });
    expect(offenders).toEqual([]);
  });
});
