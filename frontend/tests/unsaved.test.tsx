import { afterEach, describe, expect, it, vi } from "vitest";

import { notifyLeftUnsaved } from "@/components/common/app-shell/unsaved-notice";
import type { ToastOptions } from "@/components/common/toast";
import { OPEN_SETTINGS, SETTINGS_NOT_SAVED } from "@/lib/copy";
import {
  askBeforeUnload,
  clearUnsaved,
  registerUnsaved,
  takeLeftUnsaved,
  type UnsavedEntry,
  unsavedEntries,
} from "@/lib/unsaved";

// FR-18 (decided 2026-12-03): typed input that is not saved must not vanish silently. A dirty page
// registers itself in `lib/unsaved`; the shell's UnsavedNotice toasts once its path is left, with
// the way back; and the browser asks before a reload or close. Vitest has no DOM: the shell's
// decision is tested as the function its effect calls, the real navigation in
// e2e/plan-overview.spec.ts. The browser's own beforeunload prompt cannot be tested here.

const SETTINGS = "/plans/3f2b8c1e-9a4d-4e2f-8b7a-1c2d3e4f5a6b/settings";
const ENTRY: UnsavedEntry = { path: SETTINGS, message: SETTINGS_NOT_SAVED, actionLabel: OPEN_SETTINGS };

afterEach(() => {
  for (const entry of unsavedEntries()) clearUnsaved(entry.path);
});

describe("fr18 unsaved registry", () => {
  it("fr18_a_dirty_page_is_registered_once_under_its_path", () => {
    expect(unsavedEntries()).toEqual([]);
    registerUnsaved(ENTRY);
    registerUnsaved({ ...ENTRY });
    expect(unsavedEntries()).toEqual([ENTRY]);
    registerUnsaved({ ...ENTRY, message: "Other words." });
    expect(unsavedEntries()).toEqual([{ ...ENTRY, message: "Other words." }]);
  });

  it("fr18_a_clean_page_clears_its_own_entry_only", () => {
    registerUnsaved(ENTRY);
    registerUnsaved({ ...ENTRY, path: "/plans/other/settings" });
    clearUnsaved(SETTINGS);
    expect(unsavedEntries().map((entry) => entry.path)).toEqual(["/plans/other/settings"]);
    clearUnsaved("/plans/never-registered/settings");
    expect(unsavedEntries()).toHaveLength(1);
  });

  it("fr18_leaving_the_registered_path_gives_the_entry_once", () => {
    registerUnsaved(ENTRY);
    // Still on the page: nothing was left, and the entry stays.
    expect(takeLeftUnsaved(SETTINGS)).toEqual([]);
    expect(unsavedEntries()).toEqual([ENTRY]);
    // Another path: the entry is handed out and removed.
    expect(takeLeftUnsaved("/plans")).toEqual([ENTRY]);
    expect(unsavedEntries()).toEqual([]);
    expect(takeLeftUnsaved("/plans/new")).toEqual([]);
  });

  it("fr18_the_page_that_is_shown_keeps_its_entry_when_another_is_left", () => {
    const other = { ...ENTRY, path: "/plans/other/settings" };
    registerUnsaved(ENTRY);
    registerUnsaved(other);
    expect(takeLeftUnsaved(other.path)).toEqual([ENTRY]);
    expect(unsavedEntries()).toEqual([other]);
  });
});

describe("fr18 unsaved notice", () => {
  function leave(pathname: string) {
    const notify = vi.fn<(message: string, options: ToastOptions) => void>();
    const navigate = vi.fn();
    notifyLeftUnsaved(pathname, notify, navigate);
    return { notify, navigate };
  }

  it("fr18_leaving_a_dirty_page_toasts_once_with_the_way_back", () => {
    expect(SETTINGS_NOT_SAVED).toBe(
      "The settings were not saved. The numbers you typed are still on the Settings page.",
    );
    expect(OPEN_SETTINGS).toBe("Open Settings");
    registerUnsaved(ENTRY);
    const { notify, navigate } = leave("/plans");
    expect(notify).toHaveBeenCalledOnce();
    const [message, options] = notify.mock.calls[0];
    expect(message).toBe(SETTINGS_NOT_SAVED);
    expect(options.action?.label).toBe(OPEN_SETTINGS);
    expect(navigate).not.toHaveBeenCalled();
    options.action!.onClick();
    expect(navigate).toHaveBeenCalledExactlyOnceWith(SETTINGS);
    // The next path change says nothing more: the entry was taken.
    expect(leave("/plans/new").notify).not.toHaveBeenCalled();
  });

  it("fr18_every_way_of_leaving_is_a_path_change_also_to_another_plans_settings", () => {
    registerUnsaved(ENTRY);
    expect(leave("/plans/other/settings").notify).toHaveBeenCalledOnce();
  });

  it("fr18_no_toast_while_the_path_is_the_dirty_pages_own", () => {
    registerUnsaved(ENTRY);
    expect(leave(SETTINGS).notify).not.toHaveBeenCalled();
    expect(unsavedEntries()).toEqual([ENTRY]);
  });

  it("fr18_no_toast_when_nothing_was_typed", () => {
    expect(leave("/plans").notify).not.toHaveBeenCalled();
  });

  it("fr18_no_toast_after_the_page_cleared_its_entry_by_a_save_or_discard", () => {
    registerUnsaved(ENTRY);
    clearUnsaved(SETTINGS);
    expect(leave("/plans").notify).not.toHaveBeenCalled();
  });
});

describe("fr18 ask before unload", () => {
  it("fr18_the_browser_is_asked_while_dirty_and_no_longer_once_clean", () => {
    const listeners = new Map<string, EventListenerOrEventListenerObject>();
    const target = {
      addEventListener: vi.fn((type: string, listener: EventListenerOrEventListenerObject) => {
        listeners.set(type, listener);
      }),
      removeEventListener: vi.fn((type: string, listener: EventListenerOrEventListenerObject) => {
        if (listeners.get(type) === listener) listeners.delete(type);
      }),
    };

    const stop = askBeforeUnload(target as unknown as Window);
    expect(target.addEventListener).toHaveBeenCalledExactlyOnceWith("beforeunload", expect.any(Function));
    const event = { preventDefault: vi.fn() };
    (listeners.get("beforeunload") as (event: unknown) => void)(event);
    expect(event.preventDefault).toHaveBeenCalledOnce();

    stop();
    expect(target.removeEventListener).toHaveBeenCalledExactlyOnceWith(
      "beforeunload",
      target.addEventListener.mock.calls[0][1],
    );
    expect(listeners.has("beforeunload")).toBe(false);
  });
});
