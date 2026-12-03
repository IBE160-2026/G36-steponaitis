"use client";

// Settings (FR-18, UX-DR22, decided 2026-12-03): the analysis settings stored with the plan. While
// the plan has no run and no move, the three class limits and the pick-group minimum are number
// inputs with their ranges beside them, saved as one `set_analysis_settings` command; the server
// then computes the plan's classes and pick groups again and every view follows. Once the plan has
// a run or a move (`settings_editable` is false in the plan summary, AD-3) the numbers are shown
// read-only with the reason and Reset…, which asks the shared reset confirm. The period is never
// edited. A change reaches this plan only; a new plan starts from the config file.
//
// Typed numbers that are not saved do not vanish silently: they are kept per plan outside the page
// (./settings-draft), so they are still in the form when the planner comes back in the same tab;
// while they differ from the plan's numbers the page is registered as unsaved (lib/unsaved), so the
// shell toasts once the planner has left it, and the browser asks before a reload or close.

import { type FormEvent, type RefObject, useEffect, useId, useRef, useState } from "react";

import { Button } from "@/components/common/button";
import { Input, InputErrorSlot } from "@/components/common/input";
import { PlanLoadError, PlanOpening, showsLoadError } from "@/components/common/plan-status";
import { ResetPlanConfirm } from "@/components/common/reset-plan-confirm";
import { periodText, SettingsList } from "@/components/common/settings-list";
import { showToast } from "@/components/common/toast";
import { type PlanSummary, usePlanSummary } from "@/lib/api/plans";
import { usePlanCommands } from "@/lib/commands";
import {
  CLASS_LABELS,
  NO_RANGE,
  OPEN_SETTINGS,
  PERIOD_TERM,
  RESET_ITEM,
  SETTINGS_DISCARD,
  SETTINGS_FIELD_LABELS,
  SETTINGS_LOCKED,
  SETTINGS_NO_CHANGES,
  SETTINGS_NOT_SAVED,
  SETTINGS_NOTHING_TO_DISCARD,
  SETTINGS_SAVE,
  SETTINGS_THIS_PLAN_ONLY,
  type SettingsField,
} from "@/lib/copy";
import { askBeforeUnload, clearUnsaved, registerUnsaved } from "@/lib/unsaved";
import { planSettingsHref } from "@/lib/view-state/urls";

import {
  discardSettingsDraft,
  dropDraftWhenLocked,
  resetFromSettings,
  saveSettingsDraft,
  typeSettingsDraft,
  useSettingsDraft,
} from "./settings-draft";
import {
  checkSettings,
  firstErrorField,
  isUntouched,
  liveRanges,
  sameAsStored,
  type SettingsErrors,
  type SettingsNotify,
  type SettingsRanges,
  type SettingsValues,
  storedValues,
} from "./settings-form";

export type SettingsFieldRefs = Record<SettingsField, RefObject<HTMLInputElement | null>>;

/** Which range each input shows beside it. */
const RANGE_OF: Record<SettingsField, keyof SettingsRanges> = {
  fast_min_picks: "fast",
  medium_min_picks: "medium",
  slow_min_picks: "slow",
  pick_group_min_shared_jobs: "pick_group",
};

const ROW_CLASS = "flex flex-col gap-1";
const TERM_CLASS = "type-body-strong text-ink";
const RANGE_CLASS = "text-ink-secondary type-body";

export type SettingsFormViewProps = {
  periodMonths: number;
  values: SettingsValues;
  /** The errors to show: empty until a save was refused by the check. */
  errors: SettingsErrors;
  /** Why Save is disabled: a save is in flight, or the numbers are the plan's own. */
  saveReason: string | undefined;
  /** Why Discard changes is disabled: a save is in flight, or nothing was typed. */
  discardReason: string | undefined;
  /** A save is in flight: the inputs are read-only until it is confirmed. */
  saving?: boolean;
  refs?: Partial<SettingsFieldRefs>;
  onChange?: (field: SettingsField, value: string) => void;
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  onDiscard?: () => void;
};

/** The form itself, without state: the page owns the typed numbers and what a save does. */
export function SettingsFormView(props: SettingsFormViewProps) {
  return <SettingsFormBody id={useId()} {...props} />;
}

/** The form under a given id prefix (no hook, so a test can walk its tree). */
export function SettingsFormBody({
  id,
  periodMonths,
  values,
  errors,
  saveReason,
  discardReason,
  saving = false,
  refs = {},
  onChange = () => {},
  onSubmit,
  onDiscard,
}: SettingsFormViewProps & { id: string }) {
  const ranges = liveRanges(values);

  function field(name: SettingsField) {
    const inputId = `${id}-${name}`;
    const rangeId = `${inputId}-range`;
    const errorId = `${inputId}-error`;
    const error = errors[name];
    return (
      <div key={name} className={ROW_CLASS} data-field={name}>
        <label htmlFor={inputId} className={TERM_CLASS}>
          {SETTINGS_FIELD_LABELS[name]}
        </label>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Input
            ref={refs[name]}
            id={inputId}
            name={name}
            // Text with a numeric keypad, not type="number": the page words every wrong entry
            // itself ("2.5", "abc"), and a number input hides what was typed from the page.
            type="text"
            inputMode="numeric"
            autoComplete="off"
            spellCheck={false}
            className="w-32"
            value={values[name]}
            readOnly={saving}
            aria-describedby={rangeId}
            errorId={error ? errorId : undefined}
            onChange={(event) => onChange(name, event.currentTarget.value)}
          />
          <span id={rangeId} className={RANGE_CLASS}>
            {ranges[RANGE_OF[name]] ?? NO_RANGE}
          </span>
        </div>
        <InputErrorSlot id={errorId} error={error} />
      </div>
    );
  }

  return (
    <form noValidate onSubmit={onSubmit} className="flex max-w-[480px] flex-col gap-4">
      <div className={ROW_CLASS}>
        <span className={TERM_CLASS}>{PERIOD_TERM}</span>
        <span className={RANGE_CLASS}>{periodText(periodMonths)}</span>
      </div>
      {field("fast_min_picks")}
      {field("medium_min_picks")}
      {field("slow_min_picks")}
      <div className={ROW_CLASS} data-field="dead">
        <span className={TERM_CLASS}>{CLASS_LABELS.dead}</span>
        <span className={RANGE_CLASS}>{ranges.dead ?? NO_RANGE}</span>
      </div>
      {field("pick_group_min_shared_jobs")}
      <div className="flex flex-wrap gap-2 pt-1">
        <Button type="submit" variant="primary" disabledReason={saveReason}>
          {SETTINGS_SAVE}
        </Button>
        <Button variant="tertiary" disabledReason={discardReason} onClick={onDiscard}>
          {SETTINGS_DISCARD}
        </Button>
      </div>
    </form>
  );
}

export type SettingsLockedViewProps = {
  summary: PlanSummary;
  /** Set while a command is pending; Reset… is disabled then and says why. */
  savingReason: string | undefined;
  dialogOpen: boolean;
  onDialogOpenChange: (open: boolean) => void;
  /** Runs on confirm only. */
  onConfirm: () => void;
  resetButton?: RefObject<HTMLButtonElement | null>;
};

/** The numbers read-only, why, and Reset… with the shared Reset plan confirm (Cancel first). */
export function SettingsLockedView({
  summary,
  savingReason,
  dialogOpen,
  onDialogOpenChange,
  onConfirm,
  resetButton,
}: SettingsLockedViewProps) {
  return (
    <>
      <SettingsList settings={summary.settings} />
      <div className="flex max-w-[480px] flex-col items-start gap-3">
        <p className="type-body text-ink">{SETTINGS_LOCKED}</p>
        <Button
          ref={resetButton}
          variant="secondary"
          disabledReason={savingReason}
          onClick={() => onDialogOpenChange(true)}
        >
          {RESET_ITEM}
        </Button>
      </div>
      <ResetPlanConfirm
        open={dialogOpen}
        onOpenChange={onDialogOpenChange}
        moveCount={summary.move_count}
        onConfirm={onConfirm}
        onCloseAutoFocus={(event) => {
          // The dialog has no radix trigger, and Safari does not focus a clicked button: put the
          // focus back on Reset… ourselves (it is gone once the reset made the form editable).
          event.preventDefault();
          resetButton?.current?.focus();
        }}
      />
    </>
  );
}

export type SettingsViewProps = {
  summary: PlanSummary;
  form: Omit<SettingsFormViewProps, "periodMonths">;
  locked: Omit<SettingsLockedViewProps, "summary">;
};

/** The page without state: the form while the plan's settings are editable, else the locked list. */
export function SettingsView({ summary, form, locked }: SettingsViewProps) {
  return (
    <div className="flex max-w-[960px] flex-col gap-6 px-page-gutter py-5">
      <h1 className="type-page-title">Settings</h1>
      {summary.settings_editable ? (
        <SettingsFormView periodMonths={summary.settings.period_months} {...form} />
      ) : (
        <SettingsLockedView summary={summary} {...locked} />
      )}
      <p className="max-w-[480px] type-body text-ink-secondary">{SETTINGS_THIS_PLAN_ONLY}</p>
    </div>
  );
}

export type SettingsEditorProps = {
  planId: string;
  summary: PlanSummary;
  /** Shows the toasts (tests pass a spy). */
  notify?: SettingsNotify;
};

/** The page's state: the typed numbers, the check on Save, the save and the reset. */
export function SettingsEditor({ planId, summary, notify = showToast }: SettingsEditorProps) {
  const { sendWithEvents, disabledReason } = usePlanCommands(planId);
  // null until the planner types: the inputs then show the plan's own numbers, also after a save.
  // Kept outside the page, so it is still here when the planner comes back to Settings.
  const draft = useSettingsDraft(planId);
  const [checked, setChecked] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const fast = useRef<HTMLInputElement>(null);
  const medium = useRef<HTMLInputElement>(null);
  const slow = useRef<HTMLInputElement>(null);
  const jobs = useRef<HTMLInputElement>(null);
  const resetButton = useRef<HTMLButtonElement>(null);
  // Set by a reset made here: when it makes the form editable, the first input gets the focus
  // (Reset…, which had it, is gone).
  const focusWhenEditable = useRef(false);
  const refs: SettingsFieldRefs = {
    fast_min_picks: fast,
    medium_min_picks: medium,
    slow_min_picks: slow,
    pick_group_min_shared_jobs: jobs,
  };

  const editable = summary.settings_editable;
  useEffect(() => {
    if (!editable || !focusWhenEditable.current) return;
    focusWhenEditable.current = false;
    fast.current?.focus();
  }, [editable]);
  // A plan whose settings are locked has no draft (someone ran or moved while numbers were typed).
  useEffect(() => dropDraftWhenLocked(planId, editable), [planId, editable]);

  const values = draft ?? storedValues(summary.settings);
  const check = checkSettings(values);
  const saving = disabledReason !== undefined;
  // Typed numbers that differ from the plan's: what would be lost by leaving without Save.
  const dirty = editable && draft !== null && !sameAsStored(draft, summary.settings);

  // While dirty the page is registered as unsaved; the shell toasts when its path is left. No
  // cleanup on unmount: leaving is exactly when the entry must still be there. A save in flight is
  // not "not saved": the command flow reports its outcome itself.
  const path = planSettingsHref(planId);
  const unsaved = dirty && !saving;
  useEffect(() => {
    if (unsaved) registerUnsaved({ path, message: SETTINGS_NOT_SAVED, actionLabel: OPEN_SETTINGS });
    else clearUnsaved(path);
  }, [unsaved, path]);
  // The browser asks before a reload or close while the form is dirty, and stops once it is clean.
  useEffect(() => (dirty ? askBeforeUnload(window) : undefined), [dirty]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    if (check.numbers === null) {
      setChecked(true);
      const failing = firstErrorField(check.errors);
      if (failing) refs[failing].current?.focus();
      return;
    }
    if (sameAsStored(values, summary.settings)) return;
    const result = await saveSettingsDraft(planId, sendWithEvents, check.numbers, notify);
    if (result.outcome !== "confirmed") return; // The typed numbers stay; the client said why.
    setChecked(false);
  }

  function discard() {
    discardSettingsDraft(planId);
    setChecked(false);
  }

  async function reset() {
    focusWhenEditable.current = true;
    setChecked(false);
    const result = await resetFromSettings(planId, sendWithEvents, notify);
    if (result.outcome !== "confirmed") focusWhenEditable.current = false;
  }

  return (
    <SettingsView
      summary={summary}
      form={{
        values,
        errors: checked ? check.errors : {},
        saveReason: disabledReason ?? (sameAsStored(values, summary.settings) ? SETTINGS_NO_CHANGES : undefined),
        discardReason:
          disabledReason ?? (isUntouched(values, summary.settings) ? SETTINGS_NOTHING_TO_DISCARD : undefined),
        saving,
        refs,
        onChange: (field, value) => typeSettingsDraft(planId, { ...values, [field]: value }, summary.settings),
        onSubmit: (event) => void save(event),
        onDiscard: discard,
      }}
      locked={{
        savingReason: disabledReason,
        dialogOpen: resetOpen,
        onDialogOpenChange: setResetOpen,
        onConfirm: () => void reset(),
        resetButton,
      }}
    />
  );
}

export function SettingsPage({ planId }: { planId: string }) {
  const summary = usePlanSummary(planId);
  if (summary.data) return <SettingsEditor planId={planId} summary={summary.data} />;
  return (
    <div className="flex flex-col gap-4 px-page-gutter py-5">
      {showsLoadError(summary.error) ? <PlanLoadError message={summary.error.message} /> : <PlanOpening planId={planId} />}
    </div>
  );
}
