import type { Extensions } from "@tiptap/core";
import Image from "@tiptap/extension-image";
import Link from "@tiptap/extension-link";
import Underline from "@tiptap/extension-underline";
import StarterKit from "@tiptap/starter-kit";
import { uploadKeySchema } from "@/shared/lib/upload-key";
import { isExternalHref, sanitizeHref } from "./links";

export type RichTextExtensionOptions = {
  /** Public base URL of the media bucket; images render without `src` when it is missing. */
  mediaBaseUrl?: string | null;
};

/** Public URL of an upload key under the bucket's base URL (same encoding as the R2 driver). */
export function mediaUrl(base: string, key: string): string {
  return `${base.replace(/\/+$/, "")}/${key.split("/").map(encodeURIComponent).join("/")}`;
}

const isUploadKey = (value: unknown) => uploadKeySchema.safeParse(value).success;
const positiveInt = (value: string | null) => {
  const n = value && /^\d+$/.test(value) ? Number(value) : NaN;
  return Number.isInteger(n) && n > 0 ? n : null;
};

/*
 * RTE-004: images store the upload key, alt text, intrinsic size and a decorative flag. Only an <img> whose
 * key (`data-key`, written by this renderer, or `src`) is an app upload key is parsed: remote and data:
 * images in pasted HTML are dropped.
 */
const RichTextImage = Image.extend<{ mediaBaseUrl: string | null }>({
  addOptions() {
    return { ...this.parent!(), inline: false, allowBase64: false, mediaBaseUrl: null };
  },
  addAttributes() {
    return {
      src: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-key") ?? el.getAttribute("src"),
      },
      alt: { default: "", parseHTML: (el) => el.getAttribute("alt") ?? "" },
      width: { default: null, parseHTML: (el) => positiveInt(el.getAttribute("width")) },
      height: { default: null, parseHTML: (el) => positiveInt(el.getAttribute("height")) },
      decorative: {
        default: false,
        parseHTML: (el) => el.getAttribute("data-decorative") === "true",
      },
    };
  },
  parseHTML() {
    return [
      {
        tag: "img",
        getAttrs: (el) =>
          isUploadKey(el.getAttribute("data-key") ?? el.getAttribute("src")) ? null : false,
      },
    ];
  },
  renderHTML({ node }) {
    const { src, alt, width, height, decorative } = node.attrs as {
      src: string;
      alt: string;
      width: number | null;
      height: number | null;
      decorative: boolean;
    };
    const base = this.options.mediaBaseUrl;
    return [
      "img",
      {
        ...(base && isUploadKey(src) ? { src: mediaUrl(base, src) } : {}),
        alt: decorative ? "" : alt,
        width,
        height,
        "data-key": src,
        ...(decorative ? { "data-decorative": "true" } : {}),
        loading: "lazy",
        decoding: "async",
      },
    ];
  },
});

/*
 * RTE-003: a link stores only its href. External links render with target/rel, internal ones without, and an
 * href that fails `sanitizeHref` renders as plain text (the mark is also refused when HTML is parsed).
 */
const RichTextLink = Link.extend({
  addAttributes() {
    return { href: { default: null, parseHTML: (el) => el.getAttribute("href") } };
  },
  renderHTML({ HTMLAttributes }) {
    const href = sanitizeHref(HTMLAttributes.href);
    if (!href) return ["span", 0];
    return isExternalHref(href)
      ? ["a", { href, target: "_blank", rel: "noopener noreferrer" }, 0]
      : ["a", { href }, 0];
  },
}).configure({
  openOnClick: false,
  autolink: true,
  linkOnPaste: true,
  defaultProtocol: "https",
  isAllowedUri: (url) => sanitizeHref(url) !== null,
});

/**
 * RTE-001: the one extension set of the editor and the renderer: doc, paragraph, text, hardBreak, heading
 * (2, 3), bold, italic, underline, bulletList, orderedList, listItem, link, image, code, codeBlock,
 * blockquote. StarterKit's strike and horizontal rule are switched off; its link and underline are replaced
 * by the configured ones above.
 */
export function richTextExtensions(options: RichTextExtensionOptions = {}): Extensions {
  return [
    StarterKit.configure({
      heading: { levels: [2, 3] },
      strike: false,
      horizontalRule: false,
      link: false,
      underline: false,
      // No automatic empty paragraph after a final list or quote: the stored document is what was typed.
      trailingNode: false,
    }),
    Underline,
    RichTextLink,
    RichTextImage.configure({ mediaBaseUrl: options.mediaBaseUrl ?? null }),
  ];
}
