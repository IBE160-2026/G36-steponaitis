"use client";

// Launcher (UX-DR7, UX-DR8, UJ-8, Story 6.5): the toolbar grid button and the features menu, a
// modal drawer opened by the button or `Ctrl+K` / `⌘K` (also inside text fields), drawn as design L4
// "Floor markings" (2026-12-06): a pale floor with the search field, the actions hint and Close on
// top, one sentence saying where you are, the seven steps painted along one yellow floor tape with
// their state and live counts (plan summary only, AD-3), and a dashed zone with the open plan,
// Switch plan and Views as plain links. Typing replaces the floor with grouped results; the
// registered actions are listed there only, not on the floor.
// Everything that is not a flow step comes from the data lists in lib/launcher; an action appended
// to `LAUNCHER_ACTIONS` is found by search with no change to this file.
// While the drawer is open, `#content` and the toolbar are `inert`; closing drops `inert` first and
// then returns focus to the grid button (it sits inside the toolbar).
// The entry of the step on screen keeps the page as it is (epic-6 retro item 51): its link is the
// current path and query, and activating it only closes the drawer. Opening the drawer refetches
// the saved plans, so a plan deleted elsewhere leaves Switch plan once the list answers.

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Dialog } from "radix-ui";
import {
  type ChangeEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent,
  type ReactNode,
  Suspense,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";

import { plateMeta, RECENT_PLANS_MAX } from "@/components/common/app-shell/plan-plate";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Icon } from "@/components/common/icons";
import { showToast } from "@/components/common/toast";
import { type PlanSummary, usePlans, usePlanSummary } from "@/lib/api/plans";
import { usePlanCommands } from "@/lib/commands";
import {
  BAND_ENTRIES,
  ACTIONS_HINT,
  actionsHintExamples,
  ALONG_THE_TAPE,
  CLOSE_LABEL,
  isLauncherShortcut,
  LAUNCHER_ACTIONS,
  LAUNCHER_STEPS,
  type LauncherAction,
  type LauncherConfirm,
  type LauncherContext,
  type LauncherResult,
  type LauncherResultGroup,
  launcherResults,
  type LauncherStep,
  NO_MATCH,
  PLATE_ENTRIES,
  PLATES_LABEL,
  type PlanRef,
  SEARCH_PLACEHOLDER,
  SWITCH_PLAN_LABEL,
  VIEWS_CAPTION,
  STEP_DONE,
  stepCountLines,
  stepState,
  type StepStateText,
  YOU_ARE_HERE,
} from "@/lib/launcher";
import { cn } from "@/lib/utils";
import { type StepKey, stepFromSegment, viewSegment } from "@/lib/view-state/steps";
import { parsePlanPath, planOpenHref, planStepHref } from "@/lib/view-state/urls";

export const LAUNCHER_LABEL = "Launcher";
export const OPEN_LAUNCHER_LABEL = "Open the launcher";

/** An action worded for the open plan (label, disabled reason) with what it needs to run. */
export type ResolvedAction = {
  id: string;
  label: string;
  keywords?: readonly string[];
  disabledReason?: string;
  action: LauncherAction;
};

export function resolveActions(actions: readonly LauncherAction[], ctx: LauncherContext): ResolvedAction[] {
  return actions.map((action) => ({
    id: action.id,
    label: action.label(ctx),
    keywords: action.keywords,
    disabledReason: action.disabledReason?.(ctx),
    action,
  }));
}

export type LauncherResults = LauncherResultGroup<ResolvedAction>[] | null;
type Item = LauncherResult<ResolvedAction>;

/** A modal dialog other than the launcher is open: the shortcut is ignored then. */
function otherModalOpen(): boolean {
  return document.querySelector('[role="dialog"][aria-modal="true"], [role="alertdialog"]') !== null;
}

// ---------------------------------------------------------------------------------------------
// Roving groups: each zone group is one tab stop; ↑/↓ move within it, no wrap.

type RovingItemProps = {
  "data-roving-index": number;
  tabIndex: number;
  onFocus: () => void;
};

function RovingGroup({
  label,
  count,
  className,
  children,
}: {
  label: string;
  /** How many roving items the group holds. */
  count: number;
  className?: string;
  children: (item: (index: number) => RovingItemProps) => ReactNode;
}) {
  const [active, setActive] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const current = Math.min(active, Math.max(0, count - 1));

  function onKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const items = [...(ref.current?.querySelectorAll<HTMLElement>("[data-roving-index]") ?? [])];
    const at = items.findIndex((element) => element === document.activeElement);
    if (at < 0) return;
    event.preventDefault();
    const next = Math.min(items.length - 1, Math.max(0, at + (event.key === "ArrowDown" ? 1 : -1)));
    items[next]?.focus();
  }

  const item = (index: number): RovingItemProps => ({
    "data-roving-index": index,
    tabIndex: index === current ? 0 : -1,
    onFocus: () => setActive(index),
  });

  return (
    <div ref={ref} role="group" aria-label={label} onKeyDown={onKeyDown} className={className}>
      {children(item)}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// The drawer's body: the floor markings (blank query) or the grouped results.

export type LauncherBodyProps = {
  planId: string;
  currentStep?: StepKey;
  /**
   * The current path and query, set only when the page on screen is `currentStep`'s own view (not
   * the Category check under Categories): that step's link keeps it (epic-6 retro item 51).
   */
  currentHref?: string;
  /** Undefined until the summary loads: then the steps show links and states only, with no Plan block. */
  summary?: PlanSummary;
  /** The other saved plans (the open plan excluded), in server order. */
  plans: readonly PlanRef[];
  /** `launcherResults(...)`; null shows the floor markings. */
  results: LauncherResults;
  query: string;
  /** Index of the highlighted result (across all groups). */
  highlight: number;
  listboxId: string;
  optionId: (index: number) => string;
  onActivate: (item: Item) => void;
};

const ENTRY_LINK = "rounded outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2";

/** A plain left click activates the entry; a modified or middle click keeps the link's default (new tab). */
function preventAnd(run: () => void) {
  return (event: MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    run();
  };
}

/** The tape's top edge, from the top of the steps (xl and up); its centre line is 5.5px lower. */
const TAPE_TOP = "top-[42px]";

/** One straight floor tape behind the seven steps: brand-yellow core, ink edges, arrowhead at the right. */
function Tape() {
  return (
    <div
      aria-hidden="true"
      data-tape=""
      className={cn("pointer-events-none absolute inset-x-0 hidden items-center xl:flex", TAPE_TOP)}
    >
      <span className="h-[11px] min-w-0 flex-1 border-y-[1.5px] border-ink bg-brand-mark" />
      <svg width="22" height="24" viewBox="0 0 22 24" className="-my-[6.5px] -ml-px shrink-0">
        <path d="M0 1 21 12 0 23Z" className="fill-brand-mark" />
        <path
          d="M.75 7.25V1.5L20.5 12 .75 22.5v-5.75"
          fill="none"
          strokeWidth="1.5"
          strokeLinejoin="round"
          className="stroke-ink"
        />
      </svg>
    </div>
  );
}

/**
 * A step's marker on the tape (decorative, xl and up): an ink disc with a check (Done), a pin with
 * the "You are here" tag above the tape (current), otherwise a small white ring.
 */
function StepMarker({ state }: { state: StepStateText }) {
  let marker: ReactNode;
  if (state === YOU_ARE_HERE) {
    marker = (
      <>
        {/* The tag's words come from CSS: the state line below already says them as text. */}
        <span
          data-tag={YOU_ARE_HERE}
          className="absolute top-0 left-1.5 flex h-7 items-center gap-1 rounded-md border-[1.5px] border-ink bg-surface px-2 text-[12.5px] leading-none font-bold whitespace-nowrap text-ink after:content-[attr(data-tag)]"
        >
          <Icon name="pin" size={14} />
        </span>
        <span className="absolute top-[28px] left-[21px] size-0 border-x-[7px] border-t-[10px] border-x-transparent border-t-ink" />
        <span className="absolute top-[40.5px] left-[21px] size-[14px] rounded-full border-2 border-surface bg-ink" />
      </>
    );
  } else if (state === STEP_DONE) {
    marker = (
      <span className="absolute top-[37.5px] left-[18px] grid size-[20px] place-items-center rounded-full bg-ink text-surface">
        <Icon name="check" size={14} />
      </span>
    );
  } else {
    marker = (
      <span className="absolute top-[41.5px] left-[22px] size-[12px] rounded-full border-[1.5px] border-ink bg-surface" />
    );
  }
  return (
    <span aria-hidden="true" className="relative hidden h-[66px] shrink-0 xl:block">
      {marker}
    </span>
  );
}

/** One flow step painted on the floor: its marker, then one link with number, code, name, state and counts. */
function StepMarking({
  step,
  planId,
  currentStep,
  currentHref,
  summary,
  onActivate,
}: {
  step: LauncherStep;
  planId: string;
  currentStep?: StepKey;
  /** The current path and query when the page on screen is `currentStep`'s own view. */
  currentHref?: string;
  summary?: PlanSummary;
  onActivate: (item: Item) => void;
}) {
  const state = stepState(step.key, currentStep, summary);
  const current = state === YOU_ARE_HERE;
  const counts = summary ? stepCountLines(step.key, summary) : [];
  return (
    <div role="group" aria-label={step.name} className="relative flex min-w-0 flex-col">
      <StepMarker state={state} />
      <Link
        href={step.key === currentStep && currentHref !== undefined ? currentHref : planStepHref(planId, step.key)}
        aria-current={current ? "step" : undefined}
        onClick={preventAnd(() => onActivate({ kind: "step", id: `step:${step.key}`, step }))}
        className={cn(
          ENTRY_LINK,
          "flex min-w-0 flex-1 flex-col items-start gap-0.5 border-[1.5px] px-3.5 pt-2.5 pb-3 text-left break-words text-ink",
          "hover:border-ink hover:bg-surface focus-visible:border-ink focus-visible:bg-surface",
          current ? "border-ink bg-surface" : "border-transparent",
        )}
      >
        <span className="flex items-baseline gap-2">
          <span className={cn("font-code text-[48px] leading-none font-bold", current ? "text-ink" : "text-ink-muted")}>
            {step.number}
          </span>
          <span className="type-tag tracking-[0.12em] text-ink-secondary">{step.code}</span>
        </span>
        <span className="mt-1 text-[16px] leading-[1.25] font-semibold">{step.name}</span>
        <span className={cn("text-[13px] leading-[1.4]", current ? "font-bold text-ink" : "font-medium text-ink-secondary")}>
          {state}
        </span>
        {counts.map((line) => (
          <span key={line} className={cn("text-[13px] leading-[1.4]", current ? "font-semibold" : "font-normal")}>
            {line}
          </span>
        ))}
      </Link>
    </div>
  );
}

/** The sentence's id: it is the drawer's accessible description while the floor shows. */
const WHERE_ID = "launcher-where";

/** "You are at step 3 of 7, Recommendations, in the plan …" — or "You are in the plan …" off a step. */
function WhereYouAre({ currentStep, summary }: { currentStep?: StepKey; summary?: PlanSummary }) {
  const step = LAUNCHER_STEPS.find((candidate) => candidate.key === currentStep);
  const plan = summary && <strong className="font-bold text-ink">{summary.name}</strong>;
  let where: ReactNode = null;
  if (step) {
    where = (
      <>
        {`You are at step ${step.number} of ${LAUNCHER_STEPS.length}, `}
        <strong className="font-bold text-ink">{step.name}</strong>
        {plan && <>, in the plan {plan}</>}.
      </>
    );
  } else if (plan) {
    where = <>You are in the plan {plan}.</>;
  }
  if (where === null) return null;
  return (
    <p id={WHERE_ID} className="text-[15px] leading-[1.4] wrap-anywhere text-ink-secondary">
      {where}
      {/* The tape shows from xl up only; below it the steps wrap. */}
      <span className="hidden xl:inline"> {ALONG_THE_TAPE}</span>
    </p>
  );
}

const ZONE_LABEL = "block type-tag tracking-[0.12em] text-ink-secondary uppercase";

/** A label in the dashed zone (decorative: each group is named by `aria-label`). */
function ZoneLabel({ children }: { children: ReactNode }) {
  return (
    <span aria-hidden="true" className={ZONE_LABEL}>
      {children}
    </span>
  );
}

const ZONE_LINK = cn(ENTRY_LINK, "type-body-strong text-ink underline-offset-2 hover:underline");

/** The open plan: its name and meta. Not a link. */
function PlanBlock({ summary }: { summary: PlanSummary }) {
  return (
    <div className="flex w-64 max-w-full min-w-0 shrink-0 flex-col gap-1.5">
      <span className={ZONE_LABEL}>Plan</span>
      <span className="truncate font-code text-[18px] leading-tight font-bold text-ink">{summary.name}</span>
      <span className="type-meta text-ink-secondary">{plateMeta(summary.data_as_of, summary.current_round)}</span>
    </div>
  );
}

/** Switch plan: the other recent plans, then `BAND_ENTRIES`, as plain links (one tab stop, ↑/↓ inside). */
function SwitchPlanGroup({
  planId,
  plans,
  onActivate,
}: {
  planId: string;
  plans: readonly PlanRef[];
  onActivate: (item: Item) => void;
}) {
  const recent = plans.slice(0, RECENT_PLANS_MAX);
  return (
    <RovingGroup
      label={SWITCH_PLAN_LABEL}
      count={recent.length + BAND_ENTRIES.length}
      className="flex min-w-0 flex-[1_1_20rem] flex-col gap-2"
    >
      {(item) => (
        <>
          <ZoneLabel>{SWITCH_PLAN_LABEL}</ZoneLabel>
          {recent.length > 0 && (
            <ul className="flex flex-wrap gap-x-5 gap-y-1">
              {recent.map((plan, index) => (
                <li key={plan.id} className="min-w-0">
                  <Link
                    href={planOpenHref(plan.id)}
                    {...item(index)}
                    onClick={preventAnd(() => onActivate({ kind: "plan", id: `plan:${plan.id}`, plan }))}
                    className={cn(ZONE_LINK, "block truncate underline")}
                  >
                    {plan.name}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <ul className="flex flex-wrap gap-x-5 gap-y-1">
            {BAND_ENTRIES.map((entry, index) => (
              <li key={entry.id}>
                <Link
                  href={entry.href(planId)}
                  {...item(recent.length + index)}
                  onClick={preventAnd(() => onActivate({ kind: "band", id: `band:${entry.id}`, entry }))}
                  className={ZONE_LINK}
                >
                  {entry.name}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </RovingGroup>
  );
}

/** Views: Overview, Before/after and Location labels as plain links (one tab stop, ↑/↓ inside). */
function ViewsGroup({ planId, onActivate }: { planId: string; onActivate: (item: Item) => void }) {
  return (
    <RovingGroup label={PLATES_LABEL} count={PLATE_ENTRIES.length} className="flex min-w-0 flex-col gap-2">
      {(item) => (
        <>
          <ZoneLabel>{PLATES_LABEL}</ZoneLabel>
          <ul className="flex flex-wrap gap-x-5 gap-y-1">
            {PLATE_ENTRIES.map((entry, index) => (
              <li key={entry.id}>
                <Link
                  href={entry.href(planId)}
                  {...item(index)}
                  onClick={preventAnd(() => onActivate({ kind: "band", id: `band:${entry.id}`, entry }))}
                  className={ZONE_LINK}
                >
                  {entry.name}
                </Link>
              </li>
            ))}
          </ul>
          <p className="type-meta text-ink-secondary">{VIEWS_CAPTION}</p>
        </>
      )}
    </RovingGroup>
  );
}

function itemLabel(item: Item): { code?: string; name: string; description?: string; disabled: boolean } {
  switch (item.kind) {
    case "step":
      return { code: item.step.code, name: item.step.name, disabled: false };
    case "action":
      return {
        name: item.action.label,
        description: item.action.disabledReason,
        disabled: item.action.disabledReason !== undefined,
      };
    case "band":
      return { code: item.entry.code, name: item.entry.name, description: item.entry.description, disabled: false };
    case "plan":
      return { name: item.plan.name, disabled: false };
  }
}

function ResultsList({
  results,
  query,
  highlight,
  listboxId,
  optionId,
  onActivate,
}: Pick<LauncherBodyProps, "query" | "highlight" | "listboxId" | "optionId" | "onActivate"> & {
  results: LauncherResultGroup<ResolvedAction>[];
}) {
  const headId = useId();
  if (results.length === 0) {
    return (
      <p role="status" className="px-2 py-3 type-body text-ink">
        {NO_MATCH(query)}
      </p>
    );
  }
  // Each group's first option index in the flat list the highlight moves through.
  const starts = results.map((_, at) => results.slice(0, at).reduce((sum, group) => sum + group.items.length, 0));
  return (
    <div id={listboxId} role="listbox" aria-label="Results" className="flex flex-col gap-3">
      {results.map((group, groupIndex) => (
        <div key={group.label} role="group" aria-labelledby={`${headId}-${groupIndex}`} className="flex flex-col gap-0.5">
          <div id={`${headId}-${groupIndex}`} role="presentation" className="px-2 type-column-head text-ink-secondary">
            {group.label}
          </div>
          {group.items.map((item, itemIndex) => {
            const at = starts[groupIndex] + itemIndex;
            const label = itemLabel(item);
            const selected = at === highlight;
            return (
              <div
                key={item.id}
                id={optionId(at)}
                role="option"
                aria-selected={selected}
                aria-disabled={label.disabled ? "true" : undefined}
                // Keep focus in the search field while an option is clicked.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  if (!label.disabled) onActivate(item);
                }}
                className={cn(
                  "flex min-h-control-md cursor-pointer items-baseline gap-2 border-l-[3px] px-2 py-1",
                  selected ? "border-ink bg-selected-tint" : "border-transparent",
                  label.disabled && "cursor-not-allowed text-ink-disabled",
                )}
              >
                {label.code && <span className="w-10 shrink-0 type-code">{label.code}</span>}
                <span className="type-body-strong">{label.name}</span>
                {label.description && <span className="min-w-0 truncate type-caption text-ink-secondary">{label.description}</span>}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/** The drawer's contents below the search field (no data fetching; rendered in tests too). */
export function LauncherBody({
  planId,
  currentStep,
  currentHref,
  summary,
  plans,
  results,
  query,
  highlight,
  listboxId,
  optionId,
  onActivate,
}: LauncherBodyProps) {
  if (results !== null) {
    return (
      <ResultsList
        results={results}
        query={query}
        highlight={highlight}
        listboxId={listboxId}
        optionId={optionId}
        onActivate={onActivate}
      />
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <WhereYouAre currentStep={currentStep} summary={summary} />
      <div className="relative">
        <Tape />
        <div className="grid grid-cols-2 gap-x-2 gap-y-3 sm:grid-cols-4 xl:grid-cols-7">
          {LAUNCHER_STEPS.map((step) => (
            <StepMarking
              key={step.key}
              step={step}
              planId={planId}
              currentStep={currentStep}
              currentHref={currentHref}
              summary={summary}
              onActivate={onActivate}
            />
          ))}
        </div>
      </div>
      <div className="flex flex-wrap gap-x-10 gap-y-4 rounded border-[1.5px] border-dashed border-ink-secondary px-5 py-4">
        {summary && <PlanBlock summary={summary} />}
        <SwitchPlanGroup planId={planId} plans={plans} onActivate={onActivate} />
        <ViewsGroup planId={planId} onActivate={onActivate} />
      </div>
    </div>
  );
}

/** The drawer's Close button with its visual `Esc` hint (it must sit inside the launcher's `Dialog.Root`). */
export function LauncherClose() {
  return (
    <Dialog.Close asChild>
      <button
        type="button"
        aria-keyshortcuts="Escape"
        className="group ml-auto flex shrink-0 items-center gap-2 rounded-lg text-[13px] leading-none font-medium text-ink-secondary"
      >
        <kbd
          aria-hidden="true"
          className="rounded border border-b-2 border-input-border bg-surface px-1.5 py-0.5 font-code text-[12px] leading-none font-bold text-ink"
        >
          Esc
        </kbd>
        <span>{CLOSE_LABEL}</span>
        <span className="grid size-9 place-items-center rounded-lg border border-input-border bg-surface text-ink group-hover:border-ink">
          <Icon name="close" size={18} />
        </span>
      </button>
    </Dialog.Close>
  );
}

// ---------------------------------------------------------------------------------------------
// The button, the shortcut, the dialog and the confirm.

/**
 * Whether the plan path's view (`parsePlanPath(...).view`) is a flow step's own view: `locations`
 * is, `categories/check` (under Categories) and `overview` are not.
 */
export function isStepView(view: string): boolean {
  const step = stepFromSegment(view);
  return step !== undefined && view === viewSegment(step);
}

/**
 * Where activating an entry goes: undefined for an action, null for the step on screen (`currentStep`
 * with `currentHref` set: the drawer only closes and the page keeps its query), else the entry's href.
 */
export function entryTarget(
  item: Item,
  planId: string,
  currentStep?: StepKey,
  currentHref?: string,
): string | null | undefined {
  if (item.kind === "step" && item.step.key === currentStep && currentHref !== undefined) return null;
  return hrefOf(item, planId);
}

function hrefOf(item: Item, planId: string): string | undefined {
  switch (item.kind) {
    case "step":
      return planStepHref(planId, item.step.key);
    case "plan":
      return planOpenHref(item.plan.id);
    case "band":
      return item.entry.href(planId);
    case "action":
      return undefined;
  }
}

type PendingConfirm = { confirm: LauncherConfirm; run: () => void };

function PlanLauncher({
  planId,
  currentStep,
  onStepView,
  actions,
}: {
  planId: string;
  currentStep?: StepKey;
  /** The page on screen is `currentStep`'s own view (`/plans/<id>/<segment>`, no sub-view). */
  onStepView: boolean;
  actions: readonly LauncherAction[];
}) {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const viewQuery = useSearchParams()?.toString() ?? "";
  const currentHref = onStepView ? (viewQuery ? `${pathname}?${viewQuery}` : pathname) : undefined;
  const summary = usePlanSummary(planId).data;
  const { data: plans, refetch: refetchPlans } = usePlans();
  const { sendWithEvents, disabledReason } = usePlanCommands(planId);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(0);
  const [top, setTop] = useState(64);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirm, setConfirm] = useState<PendingConfirm | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const isOpen = useRef(false);
  // What to do once the drawer has closed (and focus is back on the grid button).
  const pending = useRef<(() => void) | null>(null);
  const listboxId = useId();
  const hintId = useId();
  const optionPrefix = useId();
  const optionId = useCallback((index: number) => `${optionPrefix}-${index}`, [optionPrefix]);

  const ctx = useMemo<LauncherContext | undefined>(
    () =>
      summary && {
        planId,
        summary,
        savingReason: disabledReason,
        navigate: (href) => router.push(href),
        send: sendWithEvents,
        notify: (text) => {
          showToast(text);
        },
      },
    [planId, summary, disabledReason, router, sendWithEvents],
  );
  const resolved = useMemo(() => (ctx ? resolveActions(actions, ctx) : []), [actions, ctx]);
  const otherPlans = useMemo(
    () => (plans ?? []).filter((plan) => plan.id !== planId).map((plan) => ({ id: plan.id, name: plan.name })),
    [plans, planId],
  );
  const results = launcherResults(query, { actions: resolved, plans: otherPlans });
  const flat = results?.flatMap((group) => group.items) ?? [];
  const highlighted = Math.min(highlight, flat.length - 1);

  // The toolbar header, kept from opening: on unmount `button.current` is already null.
  const headerRef = useRef<HTMLElement | null>(null);
  const header = useCallback(() => {
    headerRef.current = button.current?.closest("header") ?? headerRef.current;
    return headerRef.current;
  }, []);

  const setBackgroundInert = useCallback((inert: boolean) => {
    const elements = [document.getElementById("content"), inert ? header() : headerRef.current];
    for (const element of elements) element?.toggleAttribute("inert", inert);
  }, [header]);

  const openDrawer = useCallback(() => {
    setTop(Math.max(0, header()?.getBoundingClientRect().bottom ?? 64));
    setQuery("");
    setHighlight(0);
    setOpen(true);
    // A plan deleted elsewhere since the last fetch leaves Switch plan once the list answers.
    void refetchPlans();
  }, [header, refetchPlans]);

  // Keep the highlighted result visible in the scrolling drawer.
  const highlightedId = results !== null && highlighted >= 0 ? optionId(highlighted) : undefined;
  useEffect(() => {
    if (highlightedId) document.getElementById(highlightedId)?.scrollIntoView({ block: "nearest" });
  }, [highlightedId]);

  useEffect(() => {
    isOpen.current = open;
    if (open) setBackgroundInert(true);
  }, [open, setBackgroundInert]);

  // The page behind never stays inert once the launcher is gone.
  useEffect(() => () => setBackgroundInert(false), [setBackgroundInert]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!isLauncherShortcut(event)) return;
      if (isOpen.current) {
        event.preventDefault();
        search.current?.focus();
        return;
      }
      // Another modal keeps the focus: no launcher, and no browser search bar either.
      if (otherModalOpen()) {
        event.preventDefault();
        return;
      }
      event.preventDefault();
      openDrawer();
    }
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [openDrawer]);

  function closeThen(next: () => void) {
    pending.current = next;
    setOpen(false);
  }

  function activate(item: Item) {
    if (item.kind === "action") {
      const { action, disabledReason: reason } = item.action;
      if (reason !== undefined || !ctx) return;
      const ask = action.confirm?.(ctx);
      if (ask) {
        closeThen(() => {
          setConfirm({ confirm: ask, run: () => void action.run(ctx) });
          setConfirmOpen(true);
        });
      } else {
        closeThen(() => void action.run(ctx));
      }
      return;
    }
    const href = entryTarget(item, planId, currentStep, currentHref);
    // The step on screen: the drawer closes and the page stays as it is (its query too).
    if (href === null) closeThen(() => {});
    else if (href) closeThen(() => router.push(href));
  }

  function onSearchChange(event: ChangeEvent<HTMLInputElement>) {
    setQuery(event.target.value);
    setHighlight(0);
  }

  function onSearchKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (results === null || event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (flat.length === 0) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      setHighlight(Math.min(flat.length - 1, Math.max(0, highlighted + step)));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const item = flat[highlighted];
      if (item) activate(item);
    }
  }

  return (
    <>
      <Dialog.Root
        open={open}
        onOpenChange={(next) => {
          if (next) openDrawer();
          else setOpen(false);
        }}
      >
        <Dialog.Trigger asChild>
          <button
            ref={button}
            type="button"
            aria-label={OPEN_LAUNCHER_LABEL}
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-keyshortcuts="Control+K Meta+K"
            data-pressed={open ? "true" : undefined}
            className={cn(
              "grid size-9 shrink-0 place-items-center rounded-lg border border-flow-track-edge",
              open ? "bg-surface text-ink" : "bg-flow-track text-on-dark-nav",
            )}
          >
            <Icon name="grid" size={18} />
          </button>
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay
            style={{ top }}
            className="fixed inset-x-0 bottom-0 z-50 bg-ink/30 data-[state=open]:animate-in data-[state=open]:fade-in-0"
          />
          <Dialog.Content
            aria-modal="true"
            aria-describedby={WHERE_ID}
            style={{ top, maxHeight: `calc(100dvh - ${top}px)` }}
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              search.current?.focus();
            }}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              setBackgroundInert(false);
              button.current?.focus();
              const next = pending.current;
              pending.current = null;
              next?.();
            }}
            className="fixed inset-x-0 z-50 overflow-y-auto border-b border-border bg-ground px-page-gutter pt-3 pb-4 text-ink shadow-overlay"
          >
            <Dialog.Title className="sr-only">{LAUNCHER_LABEL}</Dialog.Title>
            <div className="mx-auto flex max-w-[1440px] flex-col gap-4">
              <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                <div className="relative max-w-[640px] min-w-0 flex-[1_1_20rem]">
                  <Icon
                    name="search"
                    size={18}
                    className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink"
                  />
                  <input
                    ref={search}
                    type="text"
                    role="combobox"
                    aria-label={SEARCH_PLACEHOLDER}
                    aria-autocomplete="list"
                    aria-expanded={results !== null && flat.length > 0}
                    aria-controls={results !== null && flat.length > 0 ? listboxId : undefined}
                    aria-activedescendant={highlightedId}
                    aria-describedby={hintId}
                    placeholder={SEARCH_PLACEHOLDER}
                    autoComplete="off"
                    spellCheck={false}
                    value={query}
                    onChange={onSearchChange}
                    onKeyDown={onSearchKeyDown}
                    className="h-11 w-full min-w-0 rounded-lg border border-input-border bg-surface pr-3 pl-11 text-ink type-body placeholder:text-ink-muted"
                  />
                </div>
                <p id={hintId} className="min-w-0 flex-[1_1_16rem]">
                  <span className="block type-body-strong text-ink">{ACTIONS_HINT}</span>
                  <span className="block type-body text-ink-secondary">{actionsHintExamples(summary?.current_round)}</span>
                </p>
                <LauncherClose />
              </div>
              <LauncherBody
                planId={planId}
                currentStep={currentStep}
                currentHref={currentHref}
                summary={summary}
                plans={otherPlans}
                results={results}
                query={query}
                highlight={highlighted}
                listboxId={listboxId}
                optionId={optionId}
                onActivate={activate}
              />
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      {confirm && (
        <ConfirmDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          title={confirm.confirm.title}
          description={confirm.confirm.description}
          confirmLabel={confirm.confirm.confirmLabel}
          destructive={confirm.confirm.destructive}
          onConfirm={confirm.run}
          // The confirm has no trigger of its own: focus goes back to the grid button.
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            button.current?.focus();
          }}
        />
      )}
    </>
  );
}

/**
 * The toolbar's launcher on a plan path; nothing elsewhere. It reads the query (`useSearchParams`),
 * so it sits in its own Suspense boundary: a prerendered route renders it in the browser only.
 */
export function Launcher({ actions = LAUNCHER_ACTIONS }: { actions?: readonly LauncherAction[] }) {
  const planPath = parsePlanPath(usePathname() ?? "");
  if (!planPath) return null;
  const currentStep = stepFromSegment(planPath.view);
  return (
    <Suspense fallback={null}>
      <PlanLauncher
        key={planPath.planId}
        planId={planPath.planId}
        currentStep={currentStep}
        onStepView={isStepView(planPath.view)}
        actions={actions}
      />
    </Suspense>
  );
}

