"use client";

// Overview (FR-7, FR-18, FR-22, FR-32, UX-DR21/22): the first page of a new plan. Design B
// "Classes and their rules together" (user decision 2026-12-05): the import dates, four figures,
// then one Settings panel whose heading line carries the link to Settings, with each movement
// class beside the rule that produced its count, and the period and pick group beside them.

import Link from "next/link";
import type { ReactNode } from "react";

import { BinSwatch } from "@/components/common/bin-swatch";
import { buttonClassName } from "@/components/common/button";
import { ClassGlyph, type MovementClass } from "@/components/common/class-glyph";
import { Icon } from "@/components/common/icons";
import { PlanLoadError, PlanOpening, showsLoadError } from "@/components/common/plan-status";
import { classRuleText, orMoreSharedJobs, periodText } from "@/components/common/settings-list";
import { CLASS_FILL } from "@/components/common/wall/class-fill";
import { type PlanSummary, usePlanSummary } from "@/lib/api/plans";
import { BEST_TAG, CLASS_LABELS, PARTS_KEPT_IN_PLACE, PERIOD_TERM, PICK_GROUP_TERM, SETTINGS_LOCKED } from "@/lib/copy";
import { formatDate, formatNumber } from "@/lib/format";
import { planSettingsHref } from "@/lib/view-state/urls";

import {
  ALL_PARTS,
  BEST_LOCATIONS,
  bestLocationsNote,
  CLASS_COLUMN,
  DATA_STRIP_LABEL,
  distributionLabel,
  EDIT_SETTINGS,
  EMPTY_BEST_LOCATIONS,
  emptyBestNote,
  FIGURES_HEADING,
  keptInPlaceNote,
  MOST_PICKS,
  MOVEMENT_CLASSES,
  NO_PICKS,
  OTHER_SETTINGS,
  OVERVIEW_TITLE,
  PARTS_CLASSIFIED,
  PARTS_CLASSIFIED_NOTE,
  PARTS_COLUMN,
  PERIOD_FIXED,
  periodNote,
  periodRange,
  PICK_GROUP_NOTE,
  planStateLine,
  RULE_COLUMN,
  RULE_COLUMN_SHORT,
  SETTINGS_EDITABLE,
  SETTINGS_EDITABLE_NOTE,
  SETTINGS_HEADING,
  SETTINGS_LEAD,
  SETTINGS_READ_ONLY,
  SHARE_COLUMN,
  shareText,
  totalShareText,
  VIEW_SETTINGS,
} from "./copy";

const CLASSES = ["fast", "medium", "slow", "dead"] as const satisfies readonly MovementClass[];

type ClassRow = { key: MovementClass; label: string; rule: string; count: number; share: string };

function classRows(summary: PlanSummary, total: number): ClassRow[] {
  return CLASSES.map((key) => ({
    key,
    label: CLASS_LABELS[key],
    rule: classRuleText(key, summary.settings),
    count: summary.class_counts[key],
    share: shareText(summary.class_counts[key], total),
  }));
}

/** Four bins standing side by side, each as wide as its share of the parts (a class with none is left out). */
function Distribution({ rows }: { rows: ClassRow[] }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex gap-[3px]" role="img" aria-label={distributionLabel(rows)} data-class-distribution="">
        {rows
          .filter((row) => row.count > 0)
          .map((row) => (
            <span
              key={row.key}
              className="grid h-[34px] min-w-[26px] place-items-center rounded-sm border-[1.3px] border-ink shadow-[inset_0_3.5px_0_rgba(0,0,0,0.22),inset_0_-1.5px_0_rgba(0,0,0,0.18)]"
              style={{ flex: `${row.count} 1 0`, backgroundColor: CLASS_FILL[row.key] }}
            >
              <span className="mt-0.5 grid h-[13px] w-[21px] place-items-center rounded-xs bg-label-window">
                <ClassGlyph movementClass={row.key} size={9} />
              </span>
            </span>
          ))}
      </div>
      <div className="flex justify-between type-meta text-ink-secondary" aria-hidden="true">
        <span>{MOST_PICKS}</span>
        <span>{NO_PICKS}</span>
      </div>
    </div>
  );
}

function Figure({
  term,
  value,
  note,
  lead = false,
  marker,
  tag,
  children,
  id,
}: {
  term: ReactNode;
  value: number;
  note: string;
  lead?: boolean;
  marker?: ReactNode;
  tag?: ReactNode;
  children?: ReactNode;
  id: string;
}) {
  return (
    <div
      className={
        lead
          ? "flex min-w-0 flex-col gap-1.5 rounded-xl border-[1.5px] border-ink bg-surface px-4 pt-3.5 pb-4"
          : "flex min-w-0 flex-col gap-1.5 rounded-xl border border-border bg-surface px-4 pt-3.5 pb-4"
      }
      data-overview-figure={id}
    >
      <dt className="flex items-center gap-1.5 type-caption font-semibold text-ink-secondary">
        {marker}
        {term}
        {tag}
      </dt>
      <dd className="font-code text-[34px] leading-none font-bold text-ink sm:text-[40px]" data-figure-value="">
        {formatNumber(value)}
      </dd>
      {children}
      <dd className="type-caption text-ink-secondary">{note}</dd>
    </div>
  );
}

export function OverviewView({ summary }: { summary: PlanSummary }) {
  const total = CLASSES.reduce((sum, key) => sum + summary.class_counts[key], 0);
  const rows = classRows(summary, total);
  const editable = summary.settings_editable;
  const leadId = "overview-settings-lead";

  return (
    <div className="flex max-w-[1120px] flex-col gap-4 px-page-gutter py-5">
      <header className="flex flex-col gap-1.5">
        <h1 className="type-page-title">{OVERVIEW_TITLE}</h1>
        <p className="type-body text-ink-secondary">
          <strong className="font-semibold text-ink">{summary.name}</strong> ·{" "}
          {planStateLine(summary.current_round, summary.move_count)}
        </p>
        <dl
          className="flex flex-col gap-1.5 pt-1 sm:flex-row sm:flex-wrap sm:items-baseline sm:gap-y-1.5"
          aria-label={DATA_STRIP_LABEL}
          data-overview-data=""
        >
          {[
            { term: "Data as of", value: formatDate(summary.data_as_of) },
            { term: "Uploaded", value: formatDate(summary.uploaded_at) },
            { term: PERIOD_TERM, value: periodRange(summary.period_start, summary.period_end) },
          ].map((fact) => (
            <div
              key={fact.term}
              className="flex items-baseline gap-2 sm:border-r sm:border-border sm:pr-4 sm:mr-4 sm:last:mr-0 sm:last:border-r-0 sm:last:pr-0"
            >
              <dt className="min-w-20 type-caption text-ink-secondary sm:min-w-0">{fact.term}</dt>
              <dd className="font-code text-base leading-tight font-semibold whitespace-nowrap text-ink">{fact.value}</dd>
            </div>
          ))}
        </dl>
      </header>

      <section aria-labelledby="overview-figures">
        <h2 id="overview-figures" className="sr-only">
          {FIGURES_HEADING}
        </h2>
        <dl className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <Figure id="classified" term={PARTS_CLASSIFIED} value={total} note={PARTS_CLASSIFIED_NOTE} lead>
            <dd className="mt-0.5 flex h-1.5 gap-0.5" aria-hidden="true">
              {rows
                .filter((row) => row.count > 0)
                .map((row) => (
                  <span
                    key={row.key}
                    className="rounded-xs outline-1 -outline-offset-1 outline-ink"
                    style={{ flex: `${row.count} 1 0`, backgroundColor: CLASS_FILL[row.key] }}
                  />
                ))}
            </dd>
          </Figure>
          <Figure
            id="best"
            term={BEST_LOCATIONS}
            value={summary.best_locations}
            note={bestLocationsNote(summary.best_locations)}
            tag={
              <span className="rounded-sm bg-best-on-light px-1 type-tag text-surface" aria-hidden="true" data-best-tag="">
                {BEST_TAG}
              </span>
            }
          />
          <Figure
            id="empty-best"
            term={EMPTY_BEST_LOCATIONS}
            value={summary.empty_best_locations}
            note={emptyBestNote(summary.best_locations)}
          />
          <Figure
            id="kept"
            term={PARTS_KEPT_IN_PLACE}
            value={summary.kept_in_place}
            note={keptInPlaceNote(summary.kept_in_place)}
            marker={<Icon name="pin" size={14} />}
          />
        </dl>
      </section>

      <section aria-labelledby="overview-settings" className="rounded-xl border border-border bg-surface">
        <div
          className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 pt-4 pb-3"
          data-settings-heading-line=""
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <h2 id="overview-settings" className="type-section-title">
              {SETTINGS_HEADING}
            </h2>
            <span
              className="inline-flex h-[18px] items-center rounded-full border border-border bg-row-quiet px-1.5 sm:px-2 type-meta font-semibold whitespace-nowrap text-ink-secondary"
              data-settings-state={editable ? "editable" : "read-only"}
            >
              {editable ? SETTINGS_EDITABLE : SETTINGS_READ_ONLY}
            </span>
          </div>
          <Link
            href={planSettingsHref(summary.id)}
            className={buttonClassName("secondary", "lg")}
            aria-describedby={leadId}
          >
            {editable ? EDIT_SETTINGS : VIEW_SETTINGS}
          </Link>
        </div>
        <div className="border-b border-hairline px-4 pb-4">
          <p id={leadId} className="max-w-[84ch] type-body text-ink-secondary">
            {SETTINGS_LEAD} {editable ? SETTINGS_EDITABLE_NOTE : SETTINGS_LOCKED}
          </p>
        </div>

        <div className="grid lg:grid-cols-[minmax(0,1fr)_280px]">
          <div className="flex min-w-0 flex-col gap-3 p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h3 id="overview-classes" className="type-panel-title">
                {MOVEMENT_CLASSES}
              </h3>
              <p className="type-caption text-ink-secondary">
                <b className="type-code text-ink">{formatNumber(total)}</b> parts · picks counted over{" "}
                {periodText(summary.settings.period_months)}
              </p>
            </div>
            <Distribution rows={rows} />
            <div className="overflow-x-auto">
              <table className="w-full border-collapse" aria-labelledby="overview-classes">
                <thead>
                  <tr className="border-b border-hairline text-left type-column-head text-ink-secondary">
                    <th scope="col" className="px-1.5 sm:px-2 pb-1.5 font-semibold">
                      {CLASS_COLUMN}
                    </th>
                    <th scope="col" className="px-1.5 sm:px-2 pb-1.5 font-semibold">
                      <span className="sm:hidden">{RULE_COLUMN_SHORT}</span>
                      <span className="hidden sm:inline">{RULE_COLUMN}</span>
                    </th>
                    <th scope="col" className="px-1.5 sm:px-2 pb-1.5 text-right font-semibold">
                      {PARTS_COLUMN}
                    </th>
                    <th scope="col" className="px-1.5 sm:px-2 pb-1.5 text-right font-semibold">
                      {SHARE_COLUMN}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.key} data-class={row.key} className="border-b border-hairline">
                      <th scope="row" className="px-1.5 sm:px-2 py-2.5 text-left">
                        <span className="flex items-center gap-2 type-body-strong whitespace-nowrap text-ink sm:gap-2.5">
                          <BinSwatch movementClass={row.key} />
                          {row.label}
                        </span>
                      </th>
                      <td className="px-1.5 sm:px-2 py-2.5 type-body text-ink" data-class-rule="">
                        {row.rule}
                      </td>
                      <td className="px-1.5 sm:px-2 py-2.5 text-right type-rank text-ink" data-class-count="">
                        {formatNumber(row.count)}
                      </td>
                      <td className="px-1.5 sm:px-2 py-2.5 text-right font-code text-[15px] leading-none font-semibold text-ink-secondary">
                        {row.share}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr data-class-total="">
                    <th scope="row" className="px-1.5 sm:px-2 pt-2.5 text-left type-body-strong text-ink">
                      {ALL_PARTS}
                    </th>
                    <td />
                    <td className="px-1.5 sm:px-2 pt-2.5 text-right type-rank text-ink">{formatNumber(total)}</td>
                    <td className="px-1.5 sm:px-2 pt-2.5 text-right font-code text-[15px] leading-none font-semibold text-ink-secondary">
                      {totalShareText(total)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          <div className="flex flex-col gap-4 rounded-b-xl border-t border-hairline bg-row-quiet p-4 lg:rounded-b-none lg:rounded-br-xl lg:border-t-0 lg:border-l">
            <h3 className="sr-only">{OTHER_SETTINGS}</h3>
            <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
              <div className="flex flex-col gap-1">
                <dt className="flex items-center gap-2 type-caption font-semibold text-ink-secondary">
                  {PERIOD_TERM}
                  <span className="inline-flex h-[18px] items-center rounded-full border border-border bg-surface px-1.5 type-meta font-semibold">
                    {PERIOD_FIXED}
                  </span>
                </dt>
                <dd className="type-rank text-ink">{periodText(summary.settings.period_months)}</dd>
                <dd className="type-caption text-ink-secondary">{periodNote(summary.settings.period_months, summary.data_as_of)}</dd>
              </div>
              <div className="flex flex-col gap-1 border-t border-hairline pt-4 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-4 lg:border-t lg:border-l-0 lg:pt-4 lg:pl-0">
                <dt className="type-caption font-semibold text-ink-secondary">{PICK_GROUP_TERM}</dt>
                <dd className="type-rank text-ink">{orMoreSharedJobs(summary.settings.pick_group_min_shared_jobs)}</dd>
                <dd className="type-caption text-ink-secondary">{PICK_GROUP_NOTE}</dd>
              </div>
            </dl>
          </div>
        </div>
      </section>
    </div>
  );
}

export function OverviewPage({ planId }: { planId: string }) {
  const summary = usePlanSummary(planId);
  if (summary.data) return <OverviewView summary={summary.data} />;
  return (
    <div className="flex flex-col gap-4 px-page-gutter py-5">
      {showsLoadError(summary.error) ? <PlanLoadError message={summary.error.message} /> : <PlanOpening planId={planId} />}
    </div>
  );
}
