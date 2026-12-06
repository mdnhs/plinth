import { describe, expect, it } from "vitest";
import type { Db } from "@/server/db/client";
import { emptyProjectEditable } from "../schemas/project";
import { projectReferencesUploadKey, projectSnapshotKeys } from "../server/key-references";

describe("project upload key references", () => {
  it("[PRJ-013] a project holds its cover, cover variants, gallery photos with variants, share image and details images", () => {
    const keys = projectSnapshotKeys({
      ...emptyProjectEditable(),
      coverKey: "cover",
      coverVariants: [{ key: "cover-480", width: 480, height: 320 }],
      gallery: [
        {
          id: "p1",
          key: "photo",
          variants: [{ key: "photo-480", width: 480, height: 320 }],
          width: 1,
          height: 1,
          caption: "",
        },
      ],
      ogImageKey: "og",
      details: {
        type: "doc",
        content: [
          {
            type: "image",
            attrs: { src: "inline", alt: "x", width: 1, height: 1, decorative: false },
          },
        ],
      },
    });
    expect([...keys].sort()).toEqual(["cover", "cover-480", "inline", "og", "photo", "photo-480"]);
  });

  it("[PRJ-013] a database without the project table holds no project keys", async () => {
    const missing = {
      select: () => ({
        from: async () => {
          throw Object.assign(new Error('relation "project" does not exist'), { code: "42P01" });
        },
      }),
    } as unknown as Db;
    expect(await projectReferencesUploadKey(missing, "cover")).toBe(false);
    const broken = {
      select: () => ({
        from: async () => {
          throw new Error("connection lost");
        },
      }),
    } as unknown as Db;
    await expect(projectReferencesUploadKey(broken, "cover")).rejects.toThrow("connection lost");
  });
});
