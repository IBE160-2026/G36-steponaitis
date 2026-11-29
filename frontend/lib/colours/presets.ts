// The six Key colours (FR-42): their defaults, the fixed backgrounds they are checked against,
// the derived-token defaults and the eight preset colours per entry, all from DESIGN.md.

export const KEY_COLOUR_ENTRIES = ["fast", "medium", "slow", "dead", "best", "selection"] as const;

export type KeyColourEntry = (typeof KEY_COLOUR_ENTRIES)[number];
export type KeyColours = Record<KeyColourEntry, string>;

export const DEFAULT_COLOURS: Readonly<KeyColours> = Object.freeze({
  fast: "#D85144",
  medium: "#F0B323",
  slow: "#417DDC",
  dead: "#8C939A",
  best: "#3DAE6B",
  selection: "#9466F0",
});

/**
 * The seven presets every entry offers next to its own default, in the popover's order. Each is a
 * different hue from the six defaults and from the other six, and passes every entry's contrast
 * check, so the same seven work for all six entries.
 */
export const SHARED_PRESETS = Object.freeze([
  { id: "orange", hex: "#D87015" },
  { id: "brown", hex: "#B28253" },
  { id: "lime", hex: "#73991B" },
  { id: "teal", hex: "#169D94" },
  { id: "cyan", hex: "#1795CC" },
  { id: "magenta", hex: "#D160C8" },
  { id: "pink", hex: "#EC5683" },
] as const);

export type SharedPreset = (typeof SHARED_PRESETS)[number]["id"];

function presetsOf(entry: KeyColourEntry): readonly string[] {
  return Object.freeze([DEFAULT_COLOURS[entry], ...SHARED_PRESETS.map((preset) => preset.hex)]);
}

/** Eight colours per entry, in DESIGN.md `components.colour-presets` order: its default, then the shared seven. */
export const COLOUR_PRESETS: Readonly<Record<KeyColourEntry, readonly string[]>> = Object.freeze({
  fast: presetsOf("fast"),
  medium: presetsOf("medium"),
  slow: presetsOf("slow"),
  dead: presetsOf("dead"),
  best: presetsOf("best"),
  selection: presetsOf("selection"),
});

/** Fixed backgrounds the colours are drawn on (DESIGN.md `colors`). */
export const WALL = "#30353A";
export const OPEN_SLOT = "#141719";
export const INK = "#1B1E22";
export const WHITE = "#FFFFFF";

/** Fixed derived-token defaults; Reset restores these. */
export const DEFAULT_BEST_ON_LIGHT = "#267A4B";
export const DEFAULT_SELECTED_TINT = "#F3EFFD";
