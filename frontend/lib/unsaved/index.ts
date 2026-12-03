// Unsaved work on a page (FR-18, decided 2026-12-03): a tiny registry that a page with typed but
// unsaved input writes to while it is dirty, and that the app shell reads on every path change. The
// shell then says, once, that the input was not saved and offers the way back; it never relies on
// the page unmounting. Framework-free and generic: an entry is a path, the sentence and the label
// of the way back, so `lib/` and the shell know nothing of the page that registered.

/** What a dirty page registers: its own path, what to say when it is left, and the action back. */
export type UnsavedEntry = {
  /** The pathname of the page holding the unsaved input; also where the action navigates. */
  path: string;
  message: string;
  actionLabel: string;
};

const entries = new Map<string, UnsavedEntry>();

/** The page at `entry.path` has unsaved input (idempotent; a later entry replaces the earlier). */
export function registerUnsaved(entry: UnsavedEntry): void {
  entries.set(entry.path, entry);
}

/** The page at `path` is clean: saved, discarded, or nothing was typed. */
export function clearUnsaved(path: string): void {
  entries.delete(path);
}

/**
 * The entries of pages that are no longer shown now that the path is `pathname`, each removed from
 * the registry so it is reported once. The page that is shown keeps its entry.
 */
export function takeLeftUnsaved(pathname: string): UnsavedEntry[] {
  const left = [...entries.values()].filter((entry) => entry.path !== pathname);
  for (const entry of left) entries.delete(entry.path);
  return left;
}

/** Every registered entry (tests). */
export function unsavedEntries(): UnsavedEntry[] {
  return [...entries.values()];
}

type UnloadTarget = Pick<Window, "addEventListener" | "removeEventListener">;

/**
 * Makes the browser ask before `target`'s page is reloaded or closed; returns the function that
 * stops asking. Call it while a form is dirty and call the result as soon as it is clean.
 */
export function askBeforeUnload(target: UnloadTarget): () => void {
  const ask = (event: BeforeUnloadEvent) => {
    event.preventDefault();
  };
  target.addEventListener("beforeunload", ask);
  return () => target.removeEventListener("beforeunload", ask);
}
