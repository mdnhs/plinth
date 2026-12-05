// client: focus, keyboard (⌘K / Ctrl K on the window, arrows, Enter, Escape, Delete), outside-press and Motion
"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { AnimatePresence, MotionConfig, motion, useIsPresent } from "motion/react";
import { inter } from "./inter";
import "./search-card.css";

/**
 * Search Card: a search bar that morphs open into a card of recent destinations. Adapted from Pin UI "Search
 * Card" (https://www.pinui.xyz/components/search-card; the two registry files, reviewed and copied by hand).
 * The look and motion are the source's; the sample data is gone: rows and chips come in as props.
 *
 * At rest it is a pill with a ⌘K hint. Focus it (click, or ⌘K / Ctrl K from anywhere) and the same surface grows
 * into a card: a panel of recent rows unfolds under the search row, each with a drawn tile, and a row of category
 * chips below that. One white sheet glides between the rows under the pointer (or the arrow keys) and a trash
 * button slides in on the row it rests on, with a tooltip. Typing searches every item; Clear all empties the
 * recents and Restore brings the cleared ones back. Removing a chip hides its rows; the Categories chip brings
 * them all back. Escape clears the query, then folds the card back into the bar, as does a press outside it.
 *
 * `overlay` keeps no room for the open card: the bar sits in its slot and the card opens over the page as a
 * popover. Without it the component keeps the room, as the source does (the bar rests in the middle and rises).
 *
 * The motion language is eased tweens, no springs: ease-in-out for things that change size, ease-out for things
 * that appear or follow the pointer. Reduced motion (the OS setting) drops the moves and keeps the fades.
 */

export type SearchCardTone = "violet" | "blue" | "green" | "orange";
export type SearchCardChipTone = "amber" | "pink" | "green";

export type SearchCardItem = {
  id: string;
  title: string;
  sub: string;
  /** The 44px tile at the start of the row (`SearchCardTile`). */
  tile: ReactNode;
  /** The chip (category) the item belongs to; items without one are never hidden by the chips. */
  chipId?: string;
  /** Extra words typing matches besides the title and sub. */
  keywords?: string;
};

export type SearchCardChip = { id: string; label: string; tone: SearchCardChipTone };

export type SearchCardProps = {
  /** "inherit" follows the page: dark under `html.dark`, light otherwise (no flash, no JS). */
  theme?: "light" | "dark" | "inherit";
  /** The card's corner radius; the inner panel follows it, 6px tighter. */
  corner?: number;
  /** How many rows show before the list scrolls. */
  rows?: number;
  /** Listen for ⌘K / Ctrl K anywhere on the page to open and close it. */
  shortcut?: boolean;
  /** Open over the page as a popover instead of keeping the room the open card needs. */
  overlay?: boolean;
  /** Fade and lift the bar in on mount (the source's entrance). Off for chrome that is there on every load. */
  appear?: boolean;
  /** Shown while the query is empty, newest first. */
  recent: readonly SearchCardItem[];
  /** Everything typing searches. */
  items: readonly SearchCardItem[];
  chips?: readonly SearchCardChip[];
  onSelect: (id: string) => void;
  onRemoveRecent?: (id: string) => void;
  onClearRecent?: () => void;
  /** Called by Restore with the ids Clear all removed. */
  onRestoreRecent?: (ids: string[]) => void;
  /** Accessible name of the search box. */
  label?: string;
  placeholder?: string;
  openPlaceholder?: string;
  recentLabel?: string;
  resultsLabel?: string;
  emptyRecentText?: string;
  noResultsText?: (query: string) => string;
  statusText?: (count: number) => string;
  hint?: string;
  className?: string;
};

const ease = [0.23, 1, 0.32, 1] as const; /* strong ease-out */
const easeInOut = [0.65, 0, 0.35, 1] as const;
/* the rise and the morph: a soft start so the bar lifts off rather than jumps, then a long settle */
const morph = { duration: 0.56, ease: [0.45, 0, 0.15, 1] as const };
const smooth = { duration: 0.32, ease: easeInOut };
const glide = { duration: 0.24, ease };
const fade = { duration: 0.18, ease };
const still = { duration: 0 };

/* the rows' heights, for the room the card keeps (non-overlay): the bar rests in its middle and rises to its top */
const BAR_H = 50;
const HEAD_H = 40;
const ROW_H = 68;
const CHIPS_H = 64;
/* the open card's shadow reaches ~36px below it; keep that inside the room so nothing clips it */
const SHADOW_ROOM = 40;

/* ---------------------------------------------------------------- icons */

/* lucide: search, x, trash-2, rotate-ccw (the source's own glyphs, kept so the card looks the same) */
const Glyph = ({
  size,
  stroke = 2,
  children,
}: {
  size: number;
  stroke?: number;
  children: ReactNode;
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={stroke}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
);
const SearchGlyph = (p: { size: number; stroke?: number }) => (
  <Glyph {...p}>
    <path d="m21 21-4.34-4.34" />
    <circle cx="11" cy="11" r="8" />
  </Glyph>
);
const XGlyph = (p: { size: number; stroke?: number }) => (
  <Glyph {...p}>
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </Glyph>
);
const TrashGlyph = (p: { size: number; stroke?: number }) => (
  <Glyph {...p}>
    <path d="M10 11v6" />
    <path d="M14 11v6" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
    <path d="M3 6h18" />
    <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
  </Glyph>
);
const RestoreGlyph = (p: { size: number; stroke?: number }) => (
  <Glyph {...p}>
    <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
    <path d="M3 3v5h5" />
  </Glyph>
);

/* ---------------------------------------------------------------- tiles */

/* the source's four tile faces and glows */
const TILE_FACES: Record<SearchCardTone, { face: string; glow: string }> = {
  violet: {
    face: "linear-gradient(140deg,#f6cffc 0%,#d79bf3 50%,#a75be6 100%)",
    glow: "rgba(167,91,230,.55)",
  },
  blue: {
    face: "linear-gradient(150deg,#7cc0ff 0%,#3d8af5 55%,#2266e3 100%)",
    glow: "rgba(34,102,227,.55)",
  },
  green: {
    face: "linear-gradient(150deg,#9ee98f 0%,#5cd062 55%,#38b54a 100%)",
    glow: "rgba(56,181,74,.55)",
  },
  orange: {
    face: "linear-gradient(150deg,#ffd28a 0%,#ffa25c 55%,#f47b36 100%)",
    glow: "rgba(244,123,54,.55)",
  },
};

/* the source's chip gradients */
const CHIP_FACES: Record<SearchCardChipTone, { from: string; to: string }> = {
  amber: { from: "#f7c76a", to: "#fbe0a4" },
  pink: { from: "#e2a6f1", to: "#f1cdf7" },
  green: { from: "#a9e2a0", to: "#d4f2cd" },
};

/** A row tile: the source's gradient face (drawn at 76px, shown at 44) with an optional glyph on top. */
export function SearchCardTile({ tone, children }: { tone: SearchCardTone; children?: ReactNode }) {
  const { face, glow } = TILE_FACES[tone];
  return (
    <div className="psearch__tile">
      <div
        className="psearch__tile-art"
        style={{
          background: face,
          boxShadow: `inset 0 1px 1px rgba(255,255,255,.65), 0 6px 14px -6px ${glow}`,
        }}
      >
        <span className="psearch__tile-sheet" />
      </div>
      {children ? <span className="psearch__tile-glyph">{children}</span> : null}
    </div>
  );
}

/* ---------------------------------------------------------------- a row */

function Row({
  item,
  index,
  optionId,
  active,
  hideDivider,
  removable,
  onTrack,
  onRemove,
  onSelect,
}: {
  item: SearchCardItem;
  index: number;
  optionId: string;
  active: boolean;
  hideDivider: boolean;
  removable: boolean;
  onTrack: (id: string, el: HTMLElement) => void;
  onRemove: (id: string) => void;
  onSelect: (id: string) => void;
}) {
  const [tip, setTip] = useState(false);
  const isPresent = useIsPresent();

  const track = (e: { currentTarget: HTMLElement }) => onTrack(item.id, e.currentTarget);

  return (
    <motion.li
      role="none"
      /* a row on its way out is no longer an option */
      aria-hidden={isPresent ? undefined : true}
      /* height only animates for rows added or removed while open; the first render skips it so the card is not
         resized under its own morph */
      initial={{ height: 0 }}
      animate={{ height: "auto", transition: smooth }}
      exit={{
        height: 0,
        opacity: 0,
        transition: { height: smooth, opacity: { duration: 0.16, ease } },
      }}
      onPointerEnter={track}
      data-row-id={item.id}
      className={`psearch__row${isPresent ? "" : " psearch__row--leaving"}`}
      style={{ zIndex: active ? 3 : 2 }}
    >
      <div className="psearch__divider" style={{ opacity: hideDivider ? 0 : 1 }} />

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{
          opacity: 1,
          y: 0,
          transition: { duration: 0.36, ease, delay: 0.1 + index * 0.045 },
        }}
        className="psearch__row-body"
        /* keep the focus in the search box: the row is chosen with a click, not focused */
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => onSelect(item.id)}
      >
        <div
          id={optionId}
          role="option"
          aria-selected={active}
          aria-label={item.title}
          className="psearch__option"
        >
          <motion.div animate={{ scale: active ? 1.05 : 1, y: active ? -1 : 0 }} transition={glide}>
            {item.tile}
          </motion.div>

          <div className="psearch__row-text">
            <div className="psearch__row-title">{item.title}</div>
            <div className="psearch__row-sub">{item.sub}</div>
          </div>
        </div>

        {removable ? (
          /* pointer only: the keyboard removes the highlighted row with Delete (the input's hint says so) */
          <div className="psearch__remove-slot" aria-hidden="true">
            <motion.button
              type="button"
              tabIndex={-1}
              aria-label={`Remove ${item.title}`}
              initial={false}
              animate={{ opacity: active ? 1 : 0, x: active ? 0 : 6 }}
              transition={{ duration: 0.22, ease }}
              whileTap={{ scale: 0.88 }}
              onPointerEnter={() => setTip(true)}
              onPointerLeave={() => setTip(false)}
              onClick={(e) => {
                e.stopPropagation();
                onRemove(item.id);
              }}
              className={`psearch__remove${active ? "" : " psearch__remove--idle"}`}
            >
              <TrashGlyph size={16} />
            </motion.button>

            <AnimatePresence>
              {tip && active && (
                <motion.div
                  initial={{ opacity: 0, x: 4, scale: 0.96 }}
                  animate={{
                    opacity: 1,
                    x: 0,
                    scale: 1,
                    transition: { duration: 0.18, ease, delay: 0.25 },
                  }}
                  exit={{ opacity: 0, x: 2, scale: 0.98, transition: { duration: 0.12, ease } }}
                  style={{ originX: 1 }}
                  className="psearch__tip"
                >
                  Remove
                  <span className="psearch__tip-arrow" />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ) : null}
      </motion.div>
    </motion.li>
  );
}

/* ---------------------------------------------------------------- the list, with one sheet that glides between rows */

/* `q` is the query the highlight was set for: a new query falls back to its first match */
type Highlight = {
  id: string;
  top: number;
  height: number;
  shown: boolean;
  jump: boolean;
  q: string;
};

function List({
  listboxId,
  label,
  visible,
  removable,
  highlight,
  emptyText,
  maxRows,
  listRef,
  onTrack,
  onHide,
  onRemove,
  onSelect,
}: {
  listboxId: string;
  label: string;
  visible: readonly SearchCardItem[];
  removable: boolean;
  highlight: Highlight | null;
  emptyText: string;
  maxRows: number;
  listRef: React.RefObject<HTMLUListElement | null>;
  onTrack: (id: string, el: HTMLElement) => void;
  onHide: () => void;
  onRemove: (id: string) => void;
  onSelect: (id: string) => void;
}) {
  const shownId =
    highlight?.shown && visible.some((i) => i.id === highlight.id) ? highlight.id : null;
  const activeIndex = visible.findIndex((i) => i.id === shownId);

  return (
    <>
      <ul
        ref={listRef}
        id={listboxId}
        role="listbox"
        aria-label={label}
        className="psearch__list"
        style={{ maxHeight: ROW_H * maxRows }}
        onPointerLeave={onHide}
      >
        <motion.div
          aria-hidden
          className="psearch__sheet"
          initial={false}
          animate={{
            y: highlight?.top ?? 0,
            height: highlight?.height ?? 0,
            opacity: shownId ? 1 : 0,
          }}
          transition={{
            y: highlight?.jump ? still : glide,
            height: highlight?.jump ? still : glide,
            opacity: fade,
          }}
        />

        <AnimatePresence initial={false}>
          {visible.map((item, i) => (
            <Row
              key={item.id}
              item={item}
              index={i}
              optionId={`${listboxId}-${item.id}`}
              active={item.id === shownId}
              hideDivider={activeIndex !== -1 && (i === activeIndex || i === activeIndex + 1)}
              removable={removable}
              onTrack={onTrack}
              onSelect={onSelect}
              onRemove={(id) => {
                onHide();
                onRemove(id);
              }}
            />
          ))}
        </AnimatePresence>
      </ul>

      <AnimatePresence initial={false}>
        {visible.length === 0 && (
          <motion.div
            key="empty"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={smooth}
            className="psearch__empty"
          >
            <div>{emptyText}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

/* ---------------------------------------------------------------- chips */

function CountBadge({ value }: { value: number }) {
  return (
    <span className="psearch__count">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={value}
          initial={{ y: 12, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -12, opacity: 0 }}
          transition={smooth}
        >
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

function Chips({
  chips,
  onRestore,
  onRemove,
}: {
  chips: readonly SearchCardChip[];
  onRestore: () => void;
  onRemove: (id: string) => void;
}) {
  return (
    <div className="psearch__chips">
      <motion.button
        layout
        type="button"
        transition={smooth}
        whileTap={{ scale: 0.96 }}
        onClick={onRestore}
        aria-label={`Categories, ${chips.length} selected. Restore all`}
        className="psearch__chip psearch__chip--lead"
      >
        <CountBadge value={chips.length} />
        Categories
      </motion.button>

      <AnimatePresence mode="popLayout" initial={false}>
        {chips.map((chip) => {
          const { from, to } = CHIP_FACES[chip.tone];
          return (
            <motion.div
              key={chip.id}
              layout
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              transition={smooth}
              className="psearch__chip"
              style={{ background: `linear-gradient(90deg,${from} 0%,${to} 100%)` }}
            >
              <motion.button
                type="button"
                aria-label={`Remove ${chip.label}`}
                whileTap={{ scale: 0.86 }}
                transition={smooth}
                onClick={() => onRemove(chip.id)}
                className="psearch__chip-x"
              >
                <XGlyph size={13} stroke={2.4} />
              </motion.button>
              {chip.label}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

/* ---------------------------------------------------------------- the card: a search bar that morphs open */

const noSubscribe = () => () => {};
const isApplePlatform = () => /Mac|iPhone|iPad/.test(navigator.platform);

const matches = (item: SearchCardItem, q: string) =>
  `${item.title} ${item.sub} ${item.keywords ?? ""}`.toLowerCase().includes(q);

export function SearchCard({
  theme = "inherit",
  corner = 26,
  rows = 4,
  shortcut = true,
  overlay = false,
  appear = true,
  recent,
  items,
  chips = [],
  onSelect,
  onRemoveRecent,
  onClearRecent,
  onRestoreRecent,
  label = "Search",
  placeholder = "Search",
  openPlaceholder = "Search…",
  recentLabel = "Recent",
  resultsLabel = "Results",
  emptyRecentText = "No recent searches",
  noResultsText = (q) => `No results for “${q}”`,
  statusText = (n) => `${n} result${n === 1 ? "" : "s"}`,
  hint = "Arrow keys move, Enter opens, Delete removes a recent item, Escape closes.",
  className,
}: SearchCardProps) {
  const maxRows = Math.max(1, Math.round(rows));
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [hiddenChips, setHiddenChips] = useState<readonly string[]>([]);
  const [cleared, setCleared] = useState<string[]>([]);
  const [highlight, setHighlight] = useState<Highlight | null>(null);
  /* the hint is written for the platform once hydrated, so the server and the first render agree */
  const mac = useSyncExternalStore(noSubscribe, isApplePlatform, () => false);
  const inputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const uid = useId();
  const listboxId = `${uid}-list`;
  const hintId = `${uid}-hint`;

  const radius = Math.max(0, Math.min(40, corner));
  const inner = Math.max(0, radius - 6);

  const q = query.trim().toLowerCase();
  const searching = q.length > 0;
  const shownChips = useMemo(
    () => chips.filter((c) => !hiddenChips.includes(c.id)),
    [chips, hiddenChips],
  );
  const visible = useMemo(() => {
    const byChip = (i: SearchCardItem) => !i.chipId || !hiddenChips.includes(i.chipId);
    return searching ? items.filter((i) => byChip(i) && matches(i, q)) : recent.filter(byChip);
  }, [searching, items, recent, hiddenChips, q]);

  /* a new query starts on its first match, so Enter opens it and the sheet shows where it will go */
  const first = searching ? visible[0] : undefined;
  const current: Highlight | null =
    highlight && highlight.q === q
      ? highlight
      : first
        ? { id: first.id, top: 0, height: ROW_H, shown: true, jump: true, q }
        : null;
  const shownId = current?.shown && visible.some((i) => i.id === current.id) ? current.id : null;

  const close = (restore: boolean) => {
    setOpen(false);
    setQuery("");
    setHighlight(null);
    const back = returnFocus.current;
    returnFocus.current = null;
    if (restore && back && back.isConnected && !rootRef.current?.contains(back)) back.focus();
    else inputRef.current?.blur();
  };

  /* ⌘K / Ctrl K toggles from anywhere */
  useEffect(() => {
    if (!shortcut) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (document.activeElement === inputRef.current) close(true);
        else {
          const active = document.activeElement;
          returnFocus.current =
            active instanceof HTMLElement && active !== document.body ? active : null;
          inputRef.current?.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shortcut]);

  /* a press outside folds it back into the bar */
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (rootRef.current?.contains(target) || target?.closest?.("[data-keep-open]")) return;
      close(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  const onTrack = (id: string, el: HTMLElement) => {
    const top = el.offsetTop;
    const height = el.offsetHeight;
    const h = current;
    if (h && h.shown && h.id === id && h.top === top && h.height === height) return;
    setHighlight({ id, top, height, shown: true, jump: !h || !h.shown, q });
  };
  const hide = () => {
    if (current?.shown) setHighlight({ ...current, shown: false, jump: false });
  };

  /* the keyboard places the sheet by index: every row is ROW_H tall once settled */
  const highlightIndex = (index: number) => {
    const item = visible[index];
    if (!item) return;
    setHighlight({
      id: item.id,
      top: index * ROW_H,
      height: ROW_H,
      shown: true,
      jump: !current || !current.shown,
      q,
    });
    const row = listRef.current?.querySelector<HTMLElement>(
      `[data-row-id="${CSS.escape(item.id)}"]`,
    );
    row?.scrollIntoView?.({ block: "nearest" });
  };

  const select = (id: string) => {
    close(false);
    onSelect(id);
  };

  const removeRecent = (id: string) => {
    setHighlight(null);
    onRemoveRecent?.(id);
  };

  const onInputKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    const index = visible.findIndex((i) => i.id === shownId);
    switch (e.key) {
      case "ArrowDown":
      case "ArrowUp": {
        e.preventDefault();
        if (!open) setOpen(true);
        if (visible.length === 0) return;
        const step = e.key === "ArrowDown" ? 1 : -1;
        const next =
          index === -1
            ? step === 1
              ? 0
              : visible.length - 1
            : (index + step + visible.length) % visible.length;
        highlightIndex(next);
        return;
      }
      case "Enter": {
        const target = index !== -1 ? visible[index] : searching ? visible[0] : undefined;
        if (!target) return;
        e.preventDefault();
        select(target.id);
        return;
      }
      case "Delete": {
        if (searching || index === -1) return;
        e.preventDefault();
        removeRecent(visible[index]!.id);
        return;
      }
      case "Escape": {
        e.preventDefault();
        if (query) setQuery("");
        else close(true);
        return;
      }
    }
  };

  const activeDescendant = shownId ? `${listboxId}-${shownId}` : undefined;
  const reserved = BAR_H + 12 + HEAD_H + ROW_H * maxRows + 8 + CHIPS_H + SHADOW_ROOM;

  return (
    <MotionConfig reducedMotion="user">
      <div
        ref={rootRef}
        role="search"
        /* a named landmark: pages that also hold a search field keep their landmarks distinguishable */
        aria-label={label}
        className={[
          "psearch",
          inter.variable,
          open ? "psearch--open" : "",
          overlay ? "psearch--overlay" : "",
          className,
        ]
          .filter(Boolean)
          .join(" ")}
        data-theme={theme}
        data-state={open ? "open" : "closed"}
        style={overlay ? undefined : { minHeight: reserved }}
        onBlur={(e) => {
          /* Tab leaving the card folds it (a press outside is handled by the pointerdown listener) */
          const next = e.relatedTarget as Node | null;
          if (open && next && !rootRef.current?.contains(next)) close(false);
        }}
      >
        <div className="psearch__stage">
          <motion.div
            layout
            layoutDependency={open}
            transition={morph}
            initial={appear ? { opacity: 0, y: 8 } : false}
            animate={{ opacity: 1, y: 0 }}
            onClick={() => {
              if (!open) inputRef.current?.focus();
            }}
            data-slot="search-card"
            className={`psearch__card${open ? " psearch__card--open" : ""}`}
            style={{ borderRadius: radius }}
          >
            {/* the search row: the one piece both shapes share */}
            <motion.div
              layout="position"
              layoutDependency={open}
              transition={morph}
              className="psearch__bar"
            >
              <span className="psearch__glass">
                <SearchGlyph size={17} stroke={2.2} />
              </span>
              <input
                ref={inputRef}
                type="text"
                role="combobox"
                aria-expanded={open}
                aria-controls={open ? listboxId : undefined}
                aria-autocomplete="list"
                aria-activedescendant={open ? activeDescendant : undefined}
                aria-describedby={hintId}
                autoComplete="off"
                spellCheck={false}
                value={query}
                onFocus={() => setOpen(true)}
                onChange={(e) => {
                  setQuery(e.target.value);
                  if (!open) setOpen(true);
                }}
                onKeyDown={onInputKeyDown}
                placeholder={open ? openPlaceholder : placeholder}
                aria-label={label}
                className="psearch__input"
              />

              <AnimatePresence mode="popLayout" initial={false}>
                {open ? (
                  <motion.button
                    key="close"
                    type="button"
                    aria-label={query ? "Clear search" : "Close"}
                    initial={{ opacity: 0, scale: 0.7, rotate: -45 }}
                    animate={{ opacity: 1, scale: 1, rotate: 0 }}
                    exit={{ opacity: 0, scale: 0.7, rotate: -45 }}
                    transition={{ duration: 0.28, ease }}
                    whileTap={{ scale: 0.88 }}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (query) {
                        setQuery("");
                        inputRef.current?.focus();
                      } else close(true);
                    }}
                    className="psearch__close"
                  >
                    <XGlyph size={15} stroke={2.2} />
                  </motion.button>
                ) : (
                  <motion.kbd
                    key="kbd"
                    initial={{ opacity: 0, scale: 0.85 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.85 }}
                    transition={fade}
                    className="psearch__kbd"
                  >
                    {mac ? "⌘K" : "Ctrl K"}
                  </motion.kbd>
                )}
              </AnimatePresence>
            </motion.div>

            {/* everything else unfolds below the bar */}
            <AnimatePresence mode="popLayout" initial={false}>
              {open && (
                <motion.div
                  key="body"
                  layout="position"
                  layoutDependency={open}
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0, transition: { duration: 0.4, ease, delay: 0.14 } }}
                  exit={{ opacity: 0, y: -4, transition: { duration: 0.14, ease: [0.4, 0, 1, 1] } }}
                  className="psearch__body"
                >
                  <div className="psearch__panel" style={{ borderRadius: inner }}>
                    <div className="psearch__head">
                      <span className="psearch__head-label">
                        {searching ? resultsLabel : recentLabel}
                      </span>
                      <AnimatePresence initial={false} mode="popLayout">
                        {!searching && (recent.length > 0 || cleared.length > 0) ? (
                          <motion.button
                            key={recent.length ? "clear" : "restore"}
                            type="button"
                            initial={{ opacity: 0, y: 5 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -5 }}
                            transition={smooth}
                            onClick={() => {
                              if (recent.length) {
                                setCleared(recent.map((i) => i.id));
                                setHighlight(null);
                                onClearRecent?.();
                              } else {
                                onRestoreRecent?.(cleared);
                                setCleared([]);
                                setHiddenChips([]);
                                setQuery("");
                              }
                              inputRef.current?.focus();
                            }}
                            className="psearch__action"
                          >
                            {recent.length ? (
                              "Clear all"
                            ) : (
                              <>
                                <RestoreGlyph size={12} stroke={2.4} /> Restore
                              </>
                            )}
                          </motion.button>
                        ) : null}
                      </AnimatePresence>
                    </div>

                    <List
                      listboxId={listboxId}
                      label={searching ? resultsLabel : recentLabel}
                      visible={visible}
                      removable={!searching && Boolean(onRemoveRecent)}
                      highlight={current}
                      emptyText={searching ? noResultsText(query.trim()) : emptyRecentText}
                      maxRows={maxRows}
                      listRef={listRef}
                      onTrack={onTrack}
                      onHide={hide}
                      onRemove={removeRecent}
                      onSelect={select}
                    />
                    <div className="psearch__foot" />
                  </div>

                  {chips.length > 0 ? (
                    <Chips
                      chips={shownChips}
                      onRestore={() => setHiddenChips([])}
                      onRemove={(id) => setHiddenChips((list) => [...list, id])}
                    />
                  ) : null}
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </div>

        <span id={hintId} className="psearch__sr">
          {hint}
        </span>
        <span role="status" className="psearch__sr">
          {open && searching ? statusText(visible.length) : ""}
        </span>
      </div>
    </MotionConfig>
  );
}
