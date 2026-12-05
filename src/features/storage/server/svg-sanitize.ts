import { SaxesParser, type SaxesTagNS } from "saxes";

/**
 * SVG logo sanitizer (EXP-010, OD-94). The upload is parsed with a strict, namespace-aware XML parser (saxes: no DTD
 * processing, no external entities, unknown entities are errors) and checked against an ALLOWLIST of drawing
 * elements and presentation attributes; anything else refuses the whole file. The accepted tree is re-serialised
 * from scratch, and only that output is rasterised, so comments, DOCTYPEs, processing instructions and any byte the
 * parser tolerated never reach librsvg.
 */

const SVG_NS = "http://www.w3.org/2000/svg";
const XLINK_NS = "http://www.w3.org/1999/xlink";
const XML_NS = "http://www.w3.org/XML/1998/namespace";
const XMLNS_NS = "http://www.w3.org/2000/xmlns/";

export const SVG_LIMITS = {
  elements: 5_000,
  depth: 32,
  uses: 100,
  /** Largest declared width, height or viewBox side, in user units. */
  canvasSide: 10_000,
  attributeLength: 100_000,
  textLength: 10_000,
  /**
   * Largest expanded instantiation cost: every element counts once where it is written and again each time a `use`,
   * `mask`, `clip-path` or paint reference instantiates it; path data counts one unit per 16 characters, text 20 per character.
   */
  expandedCost: 10_000,
  /** Largest number of masked or clipped instances after `use` expansion (each one renders its mask). */
  maskedInstances: 64,
} as const;

const ELEMENTS = new Set([
  "svg",
  "g",
  "path",
  "rect",
  "circle",
  "ellipse",
  "line",
  "polyline",
  "polygon",
  "defs",
  "linearGradient",
  "radialGradient",
  "stop",
  "clipPath",
  "mask",
  "title",
  "desc",
  "use",
  "text",
  "tspan",
]);

/** Elements whose character data is kept (everything else may hold only whitespace). */
const TEXT_ELEMENTS = new Set(["title", "desc", "text", "tspan"]);

/** Presentation properties allowed as attributes and inside `style`. */
const PRESENTATION = new Set([
  "fill",
  "fill-opacity",
  "fill-rule",
  "stroke",
  "stroke-width",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-miterlimit",
  "stroke-opacity",
  "opacity",
  "clip-path",
  "clip-rule",
  "mask",
  "stop-color",
  "stop-opacity",
  "mask-type",
  "color",
  "display",
  "visibility",
  "overflow",
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "text-anchor",
  "dominant-baseline",
  "letter-spacing",
  "word-spacing",
  "shape-rendering",
  "vector-effect",
  "paint-order",
  "isolation",
  "mix-blend-mode",
]);

const GEOMETRY = new Set([
  "id",
  "class",
  "x",
  "y",
  "x1",
  "y1",
  "x2",
  "y2",
  "cx",
  "cy",
  "r",
  "rx",
  "ry",
  "fx",
  "fy",
  "fr",
  "dx",
  "dy",
  "width",
  "height",
  "d",
  "points",
  "viewBox",
  "preserveAspectRatio",
  "transform",
  "offset",
  "gradientUnits",
  "gradientTransform",
  "spreadMethod",
  "clipPathUnits",
  "maskUnits",
  "maskContentUnits",
  "version",
  "style",
  "href",
  "pathLength",
  "rotate",
  "textLength",
  "lengthAdjust",
]);

/** Element types `href` may appear on, and what it may point at. */
const HREF_TARGETS: Record<string, Set<string>> = {
  use: new Set(["g", "path", "rect", "circle", "ellipse", "line", "polyline", "polygon", "text"]),
  linearGradient: new Set(["linearGradient", "radialGradient"]),
  radialGradient: new Set(["linearGradient", "radialGradient"]),
};

const FRAGMENT = /^#([A-Za-z_][\w.-]{0,127})$/;
const ALLOWED_URL = /url\(\s*(["']?)#[A-Za-z_][\w.-]{0,127}\1\s*\)/gi;
const ALLOWED_FUNCTIONS = new Set([
  "rgb",
  "rgba",
  "hsl",
  "hsla",
  "matrix",
  "translate",
  "translatex",
  "translatey",
  "scale",
  "scalex",
  "scaley",
  "rotate",
  "skewx",
  "skewy",
]);

type Node = {
  name: string;
  attrs: [string, string][];
  children: (Node | string)[];
  parent: Node | null;
};

export type SanitizedSvg = { ok: true; svg: string } | { ok: false; reason: string; tooLarge?: boolean };

class Refused extends Error {
  constructor(
    readonly reason: string,
    readonly tooLarge = false,
  ) {
    super(reason);
  }
}

/** A presentation or geometry value: no backslash (CSS escapes), no comment, `url()` only as `url(#id)`. */
function checkValue(value: string): void {
  if (value.length > SVG_LIMITS.attributeLength) throw new Refused("attribute too long");
  if (/[\\]|\/\*|@|<|&/.test(value)) throw new Refused("escaped or markup value");
  const rest = value.replace(ALLOWED_URL, "");
  if (/url\s*\(/i.test(rest)) throw new Refused("external url()");
  for (const match of rest.matchAll(/([a-z-]+)\s*\(/gi)) {
    if (!ALLOWED_FUNCTIONS.has(match[1]!.toLowerCase())) throw new Refused(`function ${match[1]}()`);
  }
  if (/(?:javascript|data|vbscript)\s*:/i.test(rest)) throw new Refused("scheme in value");
}

function checkStyle(style: string): void {
  checkValue(style);
  for (const declaration of style.split(";")) {
    if (!declaration.trim()) continue;
    const colon = declaration.indexOf(":");
    if (colon < 0) throw new Refused("bad style");
    const property = declaration.slice(0, colon).trim().toLowerCase();
    if (!PRESENTATION.has(property)) throw new Refused(`style property ${property}`);
  }
}

function lengthValue(value: string | undefined): number | null {
  if (value === undefined) return null;
  const match = /^\s*([0-9]*\.?[0-9]+(?:e[+-]?\d+)?)\s*(px)?\s*$/i.exec(value);
  return match ? Number(match[1]) : null;
}

function checkCanvas(root: Node): void {
  const attr = (name: string) => root.attrs.find(([n]) => n === name)?.[1];
  const sides: number[] = [];
  for (const name of ["width", "height"]) {
    const raw = attr(name);
    if (raw === undefined || /%\s*$/.test(raw)) continue;
    const n = lengthValue(raw);
    if (n === null) throw new Refused(`unsupported ${name}`);
    sides.push(n);
  }
  const viewBox = attr("viewBox");
  if (viewBox !== undefined) {
    const parts = viewBox.trim().split(/[\s,]+/).map(Number);
    if (parts.length !== 4 || parts.some((p) => !Number.isFinite(p))) throw new Refused("bad viewBox");
    sides.push(parts[2]!, parts[3]!);
    if (parts[2]! <= 0 || parts[3]! <= 0) throw new Refused("empty viewBox");
  }
  if (sides.some((side) => !(side > 0) || side > SVG_LIMITS.canvasSide)) {
    throw new Refused("canvas too large", true);
  }
}

function escapeText(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function escapeAttr(value: string): string {
  return escapeText(value).replace(/"/g, "&quot;");
}

function serialize(node: Node, root: boolean): string {
  const attrs = node.attrs.map(([name, value]) => ` ${name}="${escapeAttr(value)}"`).join("");
  const ns = root ? ` xmlns="${SVG_NS}"` : "";
  if (node.children.length === 0) return `<${node.name}${ns}${attrs}/>`;
  const inner = node.children
    .map((child) => (typeof child === "string" ? escapeText(child) : serialize(child, false)))
    .join("");
  return `<${node.name}${ns}${attrs}>${inner}</${node.name}>`;
}

function containsUse(node: Node): boolean {
  return node.children.some((c) => typeof c !== "string" && (c.name === "use" || containsUse(c)));
}

function isAncestor(candidate: Node, node: Node): boolean {
  for (let p: Node | null = node; p; p = p.parent) if (p === candidate) return true;
  return false;
}

function parseTree(text: string): Node {
  const parser = new SaxesParser({ xmlns: true });
  let root: Node | null = null;
  let current: Node | null = null;
  let elements = 0;
  let depth = 0;
  let textLength = 0;
  parser.on("error", () => {
    throw new Refused("not well-formed XML");
  });
  parser.on("doctype", (doctype) => {
    // A plain public DOCTYPE (editor exports) is dropped; an internal subset (entities) is refused.
    if (/[[<]/.test(doctype)) throw new Refused("DTD internal subset");
  });
  parser.on("processinginstruction", () => {
    throw new Refused("processing instruction");
  });
  parser.on("opentag", (tag: SaxesTagNS) => {
    if (root && !current) throw new Refused("content after the root");
    if (tag.uri !== SVG_NS) throw new Refused(`foreign element ${tag.name}`);
    if (!ELEMENTS.has(tag.local)) throw new Refused(`element ${tag.local}`);
    if (!root && tag.local !== "svg") throw new Refused("root is not svg");
    elements += 1;
    depth += 1;
    if (elements > SVG_LIMITS.elements) throw new Refused("too many elements");
    if (depth > SVG_LIMITS.depth) throw new Refused("nested too deep");
    const attrs: [string, string][] = [];
    for (const attribute of Object.values(tag.attributes)) {
      const { prefix, local, uri, value } = attribute;
      if (uri === XMLNS_NS || (prefix === "" && local === "xmlns")) {
        if (value !== SVG_NS && value !== XLINK_NS) throw new Refused(`namespace ${value}`);
        continue;
      }
      if (uri === XML_NS) {
        if (local !== "space") throw new Refused(`xml:${local}`);
        continue;
      }
      let name = local;
      if (uri === XLINK_NS) {
        if (local !== "href") throw new Refused(`xlink:${local}`);
      } else if (uri) {
        throw new Refused(`foreign attribute ${attribute.name}`);
      } else if (!GEOMETRY.has(local) && !PRESENTATION.has(local)) {
        throw new Refused(`attribute ${local}`);
      }
      if (local === "href") {
        if (!HREF_TARGETS[tag.local] || !FRAGMENT.test(value)) throw new Refused("href");
        name = "href";
      } else if (local === "style") {
        checkStyle(value);
      } else {
        checkValue(value);
      }
      attrs.push([name, value]);
    }
    const node: Node = { name: tag.local, attrs, children: [], parent: current };
    if (current) current.children.push(node);
    else root = node;
    current = node;
  });
  parser.on("closetag", () => {
    depth -= 1;
    current = current?.parent ?? null;
  });
  const onText = (value: string) => {
    if (!current) {
      if (value.trim()) throw new Refused("text outside the root");
      return;
    }
    if (!TEXT_ELEMENTS.has(current.name)) {
      if (value.trim()) throw new Refused("text in a drawing element");
      return;
    }
    textLength += value.length;
    if (textLength > SVG_LIMITS.textLength) throw new Refused("too much text");
    current.children.push(value);
  };
  parser.on("text", onText);
  parser.on("cdata", onText);

  parser.write(text).close();
  const parsed = root as Node | null;
  if (!parsed) throw new Refused("no svg root");
  return parsed;
}

/** Checks `<use>` and gradient references: each must resolve, never to an ancestor or a subtree with `<use>`. */
function checkReferences(root: Node): void {
  const byId = new Map<string, Node>();
  const all: Node[] = [];
  const walk = (node: Node) => {
    all.push(node);
    const id = node.attrs.find(([n]) => n === "id")?.[1];
    if (id !== undefined) {
      if (byId.has(id)) throw new Refused("duplicate id");
      byId.set(id, node);
    }
    for (const child of node.children) if (typeof child !== "string") walk(child);
  };
  walk(root);
  let uses = 0;
  for (const node of all) {
    const href = node.attrs.find(([n]) => n === "href")?.[1];
    if (node.name === "use") {
      uses += 1;
      if (uses > SVG_LIMITS.uses) throw new Refused("too many use elements");
    }
    if (href === undefined) continue;
    const target = byId.get(href.slice(1));
    if (!target) throw new Refused("dangling reference");
    if (!HREF_TARGETS[node.name]!.has(target.name)) throw new Refused("reference to a wrong element");
    if (isAncestor(target, node)) throw new Refused("self reference");
    if (target.name === "use" || containsUse(target)) throw new Refused("nested use");
    if (target.attrs.some(([n]) => n === "href")) throw new Refused("chained reference");
  }
}

const URL_REF = /url\(\s*["']?#([A-Za-z_][\w.-]{0,127})/g;

/** Every `#id` a node points at: `href`, and `url(#id)` in any attribute or `style`. */
function referencesOf(node: Node): string[] {
  const ids: string[] = [];
  for (const [name, value] of node.attrs) {
    if (name === "href") ids.push(value.slice(1));
    for (const match of value.matchAll(URL_REF)) ids.push(match[1]!);
  }
  return ids;
}

/** True when the node itself is masked or clipped (attribute or `style` property with a `url()`). */
function isMasked(node: Node): boolean {
  for (const [name, value] of node.attrs) {
    if ((name === "mask" || name === "clip-path") && /url\(/i.test(value)) return true;
    if (name === "style") {
      for (const declaration of value.split(";")) {
        const [property, ...rest] = declaration.split(":");
        const prop = property?.trim().toLowerCase();
        if ((prop === "mask" || prop === "clip-path") && /url\(/i.test(rest.join(":"))) return true;
      }
    }
  }
  return false;
}

/**
 * Bounds the work librsvg does (EXP-010): the expanded cost (each reference pays the referenced subtree's expanded
 * cost, memoised; cycles are refused; path data costs one unit per 16 characters and text 20 per character) and the number of masked/clipped instances after `use` expansion. Mask and
 * clip path content may not itself be masked or clipped, so mask chains cannot nest. sharp's timeout cannot
 * interrupt librsvg, so these bounds are what keeps a render short.
 */
function checkCost(root: Node): void {
  const byId = new Map<string, Node>();
  const walk = (node: Node) => {
    const id = node.attrs.find(([n]) => n === "id")?.[1];
    if (id !== undefined) byId.set(id, node);
    for (const child of node.children) if (typeof child !== "string") walk(child);
  };
  walk(root);

  const costMemo = new Map<Node, number>();
  const maskedMemo = new Map<Node, number>();
  const visiting = new Set<Node>();
  const elementsOf = (node: Node) => node.children.filter((c): c is Node => typeof c !== "string");

  const cost = (node: Node): number => {
    const known = costMemo.get(node);
    if (known !== undefined) return known;
    if (visiting.has(node)) throw new Refused("reference cycle");
    visiting.add(node);
    const data = node.attrs.find(([n]) => n === "d" || n === "points")?.[1] ?? "";
    const text = node.children.reduce((n, c) => n + (typeof c === "string" ? c.length : 0), 0);
    let total = 1 + Math.ceil(data.length / 16) + text * 20;
    for (const child of elementsOf(node)) total += cost(child);
    for (const id of referencesOf(node)) {
      const target = byId.get(id);
      if (target) total += cost(target);
      if (total > SVG_LIMITS.expandedCost) throw new Refused("expanded drawing too large");
    }
    visiting.delete(node);
    if (total > SVG_LIMITS.expandedCost) throw new Refused("expanded drawing too large");
    costMemo.set(node, total);
    return total;
  };

  const masked = (node: Node): number => {
    const known = maskedMemo.get(node);
    if (known !== undefined) return known;
    let total = isMasked(node) ? 1 : 0;
    for (const child of elementsOf(node)) total += masked(child);
    if (node.name === "use") {
      const target = byId.get(node.attrs.find(([n]) => n === "href")?.[1]?.slice(1) ?? "");
      if (target) total += masked(target);
    }
    if (total > SVG_LIMITS.maskedInstances) throw new Refused("too many masked instances");
    maskedMemo.set(node, total);
    return total;
  };

  cost(root);
  masked(root);
  const insideMasks = (node: Node, inside: boolean) => {
    for (const child of elementsOf(node)) {
      if (inside && masked(child) > 0) throw new Refused("masked content inside a mask or clip path");
      insideMasks(child, inside || child.name === "mask" || child.name === "clipPath");
    }
  };
  insideMasks(root, false);
}

/** Parses, allowlists and re-serialises an SVG upload; `ok: false` with the reason when it is refused. */
export function sanitizeSvg(text: string): SanitizedSvg {
  try {
    const root = parseTree(text.replace(/^﻿/, ""));
    checkCanvas(root);
    checkReferences(root);
    checkCost(root);
    return { ok: true, svg: serialize(root, true) };
  } catch (error) {
    if (error instanceof Refused) return { ok: false, reason: error.reason, tooLarge: error.tooLarge };
    return { ok: false, reason: "not well-formed XML" };
  }
}
