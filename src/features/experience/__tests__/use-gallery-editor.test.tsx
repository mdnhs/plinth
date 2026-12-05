import { act, renderHook } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import type { ExperienceGalleryItemRow } from "@/server/db/schema";
import { useGalleryEditor } from "../components/admin/use-gallery-editor";
import type { UploadResult } from "../lib/upload";

const jpg = (name: string) => new File([new Uint8Array(10)], name, { type: "image/jpeg" });

function uploaded(key: string): UploadResult {
  return {
    ok: true,
    image: { key, variants: [{ key, width: 480, height: 320 }], width: 1600, height: 1067 },
  };
}

describe("useGalleryEditor", () => {
  it("[EXP-038] two uploads finishing together both land in the gallery", async () => {
    const answers: ((r: UploadResult) => void)[] = [];
    const upload = vi.fn(() => new Promise<UploadResult>((resolve) => answers.push(resolve)));
    const { result } = renderHook(() => {
      const [gallery, setGallery] = useState<ExperienceGalleryItemRow[]>([]);
      const editor = useGalleryEditor({
        gallery,
        onChange: setGallery,
        disabled: false,
        upload,
        onStorageMissing: () => {},
      });
      return { gallery, editor };
    });
    act(() => result.current.editor.addFiles([jpg("a.jpg"), jpg("b.jpg")]));
    expect(upload).toHaveBeenCalledTimes(2);
    await act(async () => {
      answers[0]!(uploaded("uploads/2026/a.webp"));
      answers[1]!(uploaded("uploads/2026/b.webp"));
    });
    expect(result.current.gallery.map((p) => p.key)).toEqual([
      "uploads/2026/a.webp",
      "uploads/2026/b.webp",
    ]);
    expect(result.current.editor.pending).toEqual([]);
  });

  it("[EXP-038] a caption typed while an upload finishes is kept", async () => {
    let answer!: (r: UploadResult) => void;
    const upload = vi.fn(() => new Promise<UploadResult>((resolve) => (answer = resolve)));
    const first: ExperienceGalleryItemRow = {
      id: "p1",
      key: "uploads/2026/p1.webp",
      variants: [],
      width: 10,
      height: 10,
      caption: "",
    };
    const { result } = renderHook(() => {
      const [gallery, setGallery] = useState<ExperienceGalleryItemRow[]>([first]);
      const editor = useGalleryEditor({
        gallery,
        onChange: setGallery,
        disabled: false,
        upload,
        onStorageMissing: () => {},
      });
      return { gallery, editor };
    });
    act(() => result.current.editor.addFiles([jpg("b.jpg")]));
    await act(async () => {
      result.current.editor.setCaption("p1", "Team");
      answer(uploaded("uploads/2026/b.webp"));
    });
    expect(result.current.gallery.map((p) => [p.key, p.caption])).toEqual([
      ["uploads/2026/p1.webp", "Team"],
      ["uploads/2026/b.webp", ""],
    ]);
  });

  it("[EXP-038] an Error tile can be dismissed", () => {
    const { result } = renderHook(() =>
      useGalleryEditor({
        gallery: [],
        onChange: () => {},
        disabled: false,
        upload: vi.fn(),
        onStorageMissing: () => {},
      }),
    );
    const big = new File([new Uint8Array(6 * 1024 * 1024)], "big.jpg", { type: "image/jpeg" });
    act(() => result.current.addFiles([big]));
    expect(result.current.pending).toHaveLength(1);
    act(() => result.current.dismiss(result.current.pending[0]!.id));
    expect(result.current.pending).toEqual([]);
  });
});
