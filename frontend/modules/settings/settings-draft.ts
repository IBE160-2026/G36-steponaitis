// The numbers typed in a plan's Settings form but not saved yet (FR-18, decided 2026-12-03), kept
// outside the page so they are still in the form when the planner comes back to it in the same tab.
// One draft per plan, in memory only: a reload starts from the plan's stored numbers (the browser
// asks first while the form is dirty). The page reads the draft through `useSettingsDraft`. The
// draft is dropped in four cases, each one function here: a confirmed save, Discard changes, a reset
// made from the page, and the page showing a plan whose settings are locked.

import { useCallback, useSyncExternalStore } from "react";

import type { AnalysisSettings } from "@/lib/api/plans";
import type { SendResult } from "@/lib/commands";
import { sendReset } from "@/lib/commands/reset";

import {
  isUntouched,
  sendSettings,
  type SettingsNotify,
  type SettingsNumbers,
  type SettingsSend,
  type SettingsValues,
} from "./settings-form";

const drafts = new Map<string, SettingsValues>();
const listeners = new Set<() => void>();

function changed(): void {
  for (const listener of listeners) listener();
}

/** The numbers typed for `planId` and not saved, or null when nothing was typed. */
export function getSettingsDraft(planId: string): SettingsValues | null {
  return drafts.get(planId) ?? null;
}

/** Drops the draft of `planId`: the form shows the plan's own numbers again. */
export function clearSettingsDraft(planId: string): void {
  if (drafts.delete(planId)) changed();
}

/**
 * Keeps what the planner typed. Text that is exactly the plan's stored numbers is no draft: typing
 * a number back to what it was leaves nothing to keep.
 */
export function typeSettingsDraft(planId: string, values: SettingsValues, stored: AnalysisSettings): void {
  if (isUntouched(values, stored)) {
    clearSettingsDraft(planId);
    return;
  }
  drafts.set(planId, values);
  changed();
}

export function subscribeSettingsDrafts(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The draft of `planId`, following every change to it (also one made while the page was away). */
export function useSettingsDraft(planId: string): SettingsValues | null {
  const get = useCallback(() => getSettingsDraft(planId), [planId]);
  // The same read on the server: nothing is typed there, so it is always "no draft".
  return useSyncExternalStore(subscribeSettingsDrafts, get, get);
}

/** Save: sends the numbers and drops the draft once the server confirmed them; a refused or failed
 * save keeps it, so the numbers stay in the form. */
export async function saveSettingsDraft(
  planId: string,
  send: SettingsSend,
  numbers: SettingsNumbers,
  notify: SettingsNotify,
): Promise<SendResult> {
  const result = await sendSettings(send, numbers, notify);
  if (result.outcome === "confirmed") clearSettingsDraft(planId);
  return result;
}

/** Discard changes: drops the draft. */
export function discardSettingsDraft(planId: string): void {
  clearSettingsDraft(planId);
}

/** Reset… on the page: drops the draft, then resets the plan. */
export function resetFromSettings(planId: string, send: SettingsSend, notify: SettingsNotify): Promise<SendResult> {
  clearSettingsDraft(planId);
  return sendReset(send, notify);
}

/** The page shows `planId`: a plan whose settings are locked has no draft. */
export function dropDraftWhenLocked(planId: string, editable: boolean): void {
  if (!editable) clearSettingsDraft(planId);
}
