"use client";

// The part number button of the Categories tables (FR-46, FR-52): it opens that part's panel.

export type OpenPart = (part: string, opener?: HTMLElement | null) => void;

export function PartButton({ part, onOpenPart }: { part: string; onOpenPart?: OpenPart }) {
  return (
    <button
      type="button"
      data-open-part={part}
      onClick={(event) => onOpenPart?.(part, event.currentTarget)}
      className="rounded-sm type-code-table text-ink underline underline-offset-2"
    >
      {part}
    </button>
  );
}
