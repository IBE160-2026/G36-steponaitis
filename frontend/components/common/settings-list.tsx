// The plan's analysis settings, read-only (FR-18, UX-DR22). Used by the overview and settings
// modules. Every number comes from the plan's stored snapshot, never from the config file. The
// value texts are exported one by one, so the settings form words its ranges the same way.

import type { AnalysisSettings } from "@/lib/api/plans";
import { CLASS_LABELS, type MovementClass, PERIOD_TERM, PICK_GROUP_TERM } from "@/lib/copy";
import { formatNumber } from "@/lib/format";

export type SettingsRow = { term: string; value: string };

function picks(count: number): string {
  return `${formatNumber(count)} ${count === 1 ? "pick" : "picks"}`;
}

/** "6–23 picks"; one number when the range holds one ("0 picks", "1 pick"). */
export function pickRange(from: number, to: number): string {
  return from === to ? picks(from) : `${formatNumber(from)}–${formatNumber(to)} picks`;
}

/** "24 or more picks": the open-ended fast-moving class. */
export function orMorePicks(from: number): string {
  return `${formatNumber(from)} or more picks`;
}

/** "5 or more shared jobs": what makes two parts a pick group. */
export function orMoreSharedJobs(from: number): string {
  return `${formatNumber(from)} or more shared jobs`;
}

/** "12 months" (singular "1 month"). */
export function periodText(months: number): string {
  return `${formatNumber(months)} ${months === 1 ? "month" : "months"}`;
}

/** The rule a movement class's count was computed with: "24 or more picks", "6–23 picks", "0 picks". */
export function classRuleText(movementClass: MovementClass, settings: AnalysisSettings): string {
  if (movementClass === "fast") return orMorePicks(settings.fast_min_picks);
  if (movementClass === "medium") return pickRange(settings.medium_min_picks, settings.fast_min_picks - 1);
  if (movementClass === "slow") return pickRange(settings.slow_min_picks, settings.medium_min_picks - 1);
  return pickRange(0, settings.slow_min_picks - 1);
}

/** The rows of the settings list, in display order. */
export function settingsRows(settings: AnalysisSettings): SettingsRow[] {
  return [
    { term: PERIOD_TERM, value: periodText(settings.period_months) },
    ...(["fast", "medium", "slow", "dead"] as const).map((key) => ({
      term: CLASS_LABELS[key],
      value: classRuleText(key, settings),
    })),
    { term: PICK_GROUP_TERM, value: orMoreSharedJobs(settings.pick_group_min_shared_jobs) },
  ];
}

export function SettingsList({ settings }: { settings: AnalysisSettings }) {
  return (
    <dl className="grid max-w-[480px] grid-cols-[auto_1fr] gap-x-6 gap-y-2 type-body">
      {settingsRows(settings).map((row) => (
        <div key={row.term} className="contents">
          <dt className="text-ink-secondary">{row.term}</dt>
          <dd className="text-ink">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}
