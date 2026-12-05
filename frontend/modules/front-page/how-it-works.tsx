// How it works (Story 9.6, FR-50, UX-DR54): the section the front page header's How it works link
// jumps to, above the four "One part, start to finish" panels. What the app is, how to use it, the
// three rules and how many rounds to run, drawn as warehouse signage: the five steps read as aisle
// signs on a graphite rack beam (a white number plate and the step label in Barlow on the louvre
// shell, uprights between the signs and the text hung below; one row of five at xl, a rack of shelf
// labels from sm, stacked on phones). The three rules are reason cards (accent left edge, ink RULE n
// tag) with a small sketch of what each rule moves; how many rounds is a strip of the printed move
// list, black on white, with ROUND boxes and a tick box per line. Static picture: no controls, no
// state. Every string comes from copy.ts; RULE n and ROUND n are aria-hidden tags.

import type { ReactNode } from "react";

import { BinSwatch } from "@/components/common/bin-swatch";
import { Icon } from "@/components/common/icons";

import {
  BEST_TAG,
  GUIDE_INTRO,
  GUIDE_RULES,
  GUIDE_STEPS,
  GUIDE_TITLE,
  type GuideRule,
  HOW_IT_WORKS_ID,
  ROUNDS_TEXT,
  ROUNDS_TITLE,
  RULES_NOTE,
  RULES_TITLE,
} from "./copy";

const TITLE_ID = "front-page-guide-title";

const SUBTITLE = "type-rank text-ink";

function StepSigns() {
  const last = GUIDE_STEPS.length - 1;
  return (
    <ol className="flex flex-col gap-4 sm:gap-3 xl:grid xl:grid-cols-5 xl:gap-0">
      {GUIDE_STEPS.map((step, index) => (
        <li
          key={step.label}
          data-guide-step={index + 1}
          className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-start sm:gap-5 xl:flex-col xl:gap-3"
        >
          <p
            className={[
              "flex min-h-[52px] items-center gap-3 rounded-md border border-shell-edge border-l-[5px] border-l-upright bg-louvre-shell px-3 py-2.5",
              "sm:w-[184px] sm:shrink-0 xl:w-auto xl:rounded-none",
              index === 0 ? "xl:rounded-l-md" : "",
              index === last
                ? "xl:rounded-r-md xl:border-r-[5px] xl:border-r-upright"
                : "xl:border-r-0",
            ].join(" ")}
          >
            <span
              aria-hidden="true"
              className="flex size-[30px] shrink-0 items-center justify-center rounded-sm border-[1.2px] border-ink bg-surface font-code text-[18px] leading-none font-bold text-ink"
            >
              {index + 1}
            </span>
            <strong className="min-w-0 font-code text-[19px] leading-none font-bold break-words text-on-dark uppercase">
              {step.label}
            </strong>
          </p>
          <p className="max-w-[40em] type-body text-ink-secondary sm:pt-1.5 xl:px-4 xl:pt-0">
            {step.text}
          </p>
        </li>
      ))}
    </ol>
  );
}

function BestTag() {
  return (
    <span className="rounded-sm bg-best-on-light px-1.5 py-[3px] type-tag text-surface">
      {BEST_TAG}
    </span>
  );
}

function Arrow() {
  return (
    <span className="font-sans text-[15px] leading-none text-ink-secondary">
      →
    </span>
  );
}

/** A small picture of what each rule moves, drawn with the shared bin swatches. Decorative. */
const RULE_SKETCHES: Record<GuideRule["number"], ReactNode> = {
  1: (
    <>
      <BinSwatch movementClass="fast" />
      <BinSwatch movementClass="medium" />
      <Arrow />
      <BestTag />
    </>
  ),
  2: (
    <>
      <BestTag />
      <Arrow />
      <BinSwatch movementClass="slow" />
      <BinSwatch movementClass="dead" />
    </>
  ),
  3: (
    <>
      <BinSwatch movementClass="medium" />
      <Icon name="link" size={14} className="text-ink" />
      <BinSwatch movementClass="fast" />
    </>
  ),
};

function RuleCards() {
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <h3 className={SUBTITLE}>{RULES_TITLE}</h3>
      <ol className="grid gap-3 lg:grid-cols-3">
        {GUIDE_RULES.map((rule) => (
          <li
            key={rule.number}
            data-guide-rule={rule.number}
            className="flex min-w-0 flex-col gap-2 rounded-lg border border-border border-l-[6px] border-l-accent bg-surface p-4"
          >
            <div
              aria-hidden="true"
              className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pb-1"
            >
              <span className="inline-flex h-5 items-center rounded-md bg-ink px-1.5 font-code text-[12px] leading-none font-bold text-surface">
                {`RULE ${rule.number}`}
              </span>
              <span className="flex items-center gap-1.5">
                {RULE_SKETCHES[rule.number]}
              </span>
            </div>
            <p className="font-sans text-[16px] leading-tight font-bold text-ink">
              {rule.name}
            </p>
            <p className="type-body text-ink-secondary">{rule.text}</p>
          </li>
        ))}
      </ol>
      <p className="flex items-start gap-2 type-reason text-ink-secondary">
        <Icon name="pin" size={14} className="mt-px text-ink" />
        <span>{RULES_NOTE}</span>
      </p>
    </div>
  );
}

/** The decorative round track: two printed ROUND boxes, then a dashed one for the next run. */
function RoundTrack() {
  return (
    <div
      aria-hidden="true"
      className="flex flex-wrap items-center gap-2 border-b-[1.5px] border-print-ink pb-3"
    >
      {[1, 2, 3].map((round) => (
        <span key={round} className="flex items-center gap-2">
          {round > 1 && <span className="h-[1.5px] w-4 bg-print-ink" />}
          <span
            className={
              round < 3
                ? "border-[1.5px] border-print-ink px-1.5 py-0.5 font-code text-[12px] font-bold"
                : "border-[1.5px] border-dashed border-ink-muted px-1.5 py-0.5 font-code text-[12px] font-bold text-ink-muted"
            }
          >
            {`ROUND ${round}`}
          </span>
        </span>
      ))}
    </div>
  );
}

function RoundsSheet() {
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <h3 className={SUBTITLE}>{ROUNDS_TITLE}</h3>
      <div className="flex flex-col gap-3 border border-print-ink bg-print-paper p-4 text-print-ink">
        <RoundTrack />
        {ROUNDS_TEXT.map((paragraph) => (
          <p
            key={paragraph}
            className="flex items-start gap-2.5 type-print-body"
          >
            <span
              aria-hidden="true"
              className="mt-[3px] size-3.5 shrink-0 border border-print-ink"
            />
            <span>{paragraph}</span>
          </p>
        ))}
      </div>
    </div>
  );
}

/** How it works: steps as aisle signs, the three rules as reason cards, rounds as a move-list strip. */
export function HowItWorks() {
  return (
    <section
      id={HOW_IT_WORKS_ID}
      aria-labelledby={TITLE_ID}
      tabIndex={-1}
      className="mx-auto flex w-full max-w-[1392px] flex-col gap-8 px-page-gutter pt-6 pb-10"
    >
      <div className="flex flex-col gap-3">
        <h2 id={TITLE_ID} className="type-section-title text-ink">
          {GUIDE_TITLE}
        </h2>
        <p className="max-w-[40em] type-lead text-ink-secondary max-sm:text-[16px]">
          {GUIDE_INTRO}
        </p>
      </div>
      <StepSigns />
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,400px)] xl:gap-10">
        <RuleCards />
        <RoundsSheet />
      </div>
    </section>
  );
}
