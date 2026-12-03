// The settings form's rules, without React (FR-18): the four numbers as typed, their check before
// a save, the ranges shown while typing and the `set_analysis_settings` command. The page checks
// what the server checks (whole numbers from 1 to 1,000,000, fast > medium > slow) so a wrong number
// is never sent; the server still decides. No class or pick group is computed here (AD-3): the upper
// end of a range is the limit above it minus one, nothing more.

import { orMorePicks, orMoreSharedJobs, pickRange } from "@/components/common/settings-list";
import type { AnalysisSettings } from "@/lib/api/plans";
import type { CommandBody, SendResult } from "@/lib/commands";
import {
  MEDIUM_NOT_BELOW_FAST,
  SETTING_MAX,
  SETTING_NOT_IN_RANGE,
  type SettingsField,
  settingsSavedToast,
  SLOW_NOT_BELOW_MEDIUM,
} from "@/lib/copy";

/** The fields in the order of the form (and of the focus after a refused save). */
export const SETTINGS_FIELDS = [
  "fast_min_picks",
  "medium_min_picks",
  "slow_min_picks",
  "pick_group_min_shared_jobs",
] as const satisfies readonly SettingsField[];

/** The four numbers as the planner typed them. */
export type SettingsValues = Record<SettingsField, string>;
/** The four numbers, checked. */
export type SettingsNumbers = Record<SettingsField, number>;
export type SettingsErrors = Partial<Record<SettingsField, string>>;

/** The plan's stored settings as the text the inputs start with. */
export function storedValues(settings: AnalysisSettings): SettingsValues {
  return {
    fast_min_picks: String(settings.fast_min_picks),
    medium_min_picks: String(settings.medium_min_picks),
    slow_min_picks: String(settings.slow_min_picks),
    pick_group_min_shared_jobs: String(settings.pick_group_min_shared_jobs),
  };
}

/** The whole number from 1 to 1,000,000 that `text` is, or null: empty, "0", "2.5", "1e3", text. */
export function settingNumber(text: string): number | null {
  const trimmed = text.trim();
  if (!/^[0-9]+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return value >= 1 && value <= SETTING_MAX ? value : null;
}

export type SettingsCheck = { errors: SettingsErrors; numbers: SettingsNumbers | null };

/**
 * Checks the typed numbers: each must be a whole number in range, and then the medium limit must
 * be below the fast one and the slow limit below the medium one. `numbers` is set only when there
 * is no error; an order error sits under the lower of the two limits, as the server reports it.
 */
export function checkSettings(values: SettingsValues): SettingsCheck {
  const errors: SettingsErrors = {};
  const numbers: Partial<SettingsNumbers> = {};
  for (const field of SETTINGS_FIELDS) {
    const value = settingNumber(values[field]);
    if (value === null) errors[field] = SETTING_NOT_IN_RANGE;
    else numbers[field] = value;
  }
  const { fast_min_picks: fast, medium_min_picks: medium, slow_min_picks: slow } = numbers;
  if (fast !== undefined && medium !== undefined && medium >= fast) errors.medium_min_picks = MEDIUM_NOT_BELOW_FAST;
  if (medium !== undefined && slow !== undefined && slow >= medium) errors.slow_min_picks = SLOW_NOT_BELOW_MEDIUM;
  const valid = SETTINGS_FIELDS.every((field) => errors[field] === undefined);
  return { errors, numbers: valid ? (numbers as SettingsNumbers) : null };
}

/** The first field with an error, in form order: it gets the focus after a refused save. */
export function firstErrorField(errors: SettingsErrors): SettingsField | undefined {
  return SETTINGS_FIELDS.find((field) => errors[field] !== undefined);
}

/** True when the typed numbers are the plan's own (also "024" for 24): there is nothing to save. */
export function sameAsStored(values: SettingsValues, settings: AnalysisSettings): boolean {
  return SETTINGS_FIELDS.every((field) => settingNumber(values[field]) === settings[field]);
}

/** True when the text in every input is what the plan's settings put there: nothing to discard. */
export function isUntouched(values: SettingsValues, settings: AnalysisSettings): boolean {
  const stored = storedValues(settings);
  return SETTINGS_FIELDS.every((field) => values[field] === stored[field]);
}

export type SettingsRanges = {
  fast: string | null;
  medium: string | null;
  slow: string | null;
  dead: string | null;
  pick_group: string | null;
};

/**
 * The range each row shows for the numbers typed so far, worded like the read-only list: "30 or
 * more picks", "6–29 picks", "1–5 picks", "0 picks", "5 or more shared jobs". A row whose numbers
 * are missing or out of order has no range (null).
 */
export function liveRanges(values: SettingsValues): SettingsRanges {
  const fast = settingNumber(values.fast_min_picks);
  const medium = settingNumber(values.medium_min_picks);
  const slow = settingNumber(values.slow_min_picks);
  const jobs = settingNumber(values.pick_group_min_shared_jobs);
  return {
    fast: fast === null ? null : orMorePicks(fast),
    medium: medium === null || fast === null || medium >= fast ? null : pickRange(medium, fast - 1),
    slow: slow === null || medium === null || slow >= medium ? null : pickRange(slow, medium - 1),
    dead: slow === null ? null : pickRange(0, slow - 1),
    pick_group: jobs === null ? null : orMoreSharedJobs(jobs),
  };
}

/** The `set_analysis_settings` command of the checked numbers. */
export function settingsCommand(numbers: SettingsNumbers): CommandBody {
  return { type: "set_analysis_settings", ...numbers };
}

export type SettingsSend = (body: CommandBody) => Promise<SendResult>;
export type SettingsNotify = (message: string) => void;

/** Sends the settings and, once the server confirmed them, toasts what its `settings_changed` says. */
export async function sendSettings(
  send: SettingsSend,
  numbers: SettingsNumbers,
  notify: SettingsNotify,
): Promise<SendResult> {
  const result = await send(settingsCommand(numbers));
  if (result.outcome === "confirmed") {
    const event = result.events.find((candidate) => candidate.type === "settings_changed");
    notify(settingsSavedToast(event?.type === "settings_changed" ? event : undefined));
  }
  return result;
}
