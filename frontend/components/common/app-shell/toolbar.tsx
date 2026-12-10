"use client";

// App toolbar (UX-DR4): 64px louvre-panel graphite with the product mark, the product name, the
// plan plate and the flow bar. Sticky while the viewport is at least 500px tall; below that it
// scrolls with the page. It lives in the root layout, so it learns the open plan from the URL
// (AD-20) and reads only the plan summary and saved-plans queries (AD-3). Off plan paths the steps are plain text.
// On Log in and Create account (Story 9.1) it holds only the product mark and name.
// On plan paths the launcher slot (Story 6.5) follows the flow bar; the toolbar never imports a module.
// On every page but Log in and Create account the account slot (the avatar user menu, Story 9.3) sits at the right end.
// The flow bar's step on screen links to the current path and query, so clicking it keeps the view
// (as the launcher does, epic-6 retro item 51); it reads the query in its own Suspense boundary.

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { type ReactNode, Suspense } from "react";

import { FlowBar } from "@/components/common/app-shell/flow-bar";
import { PlanPlate, PlanPlatePlaceholder, planMenuItems } from "@/components/common/app-shell/plan-plate";
import { ProductMark } from "@/components/common/app-shell/product-mark";
import { usePlans, usePlanSummary } from "@/lib/api/plans";
import { usePlanCommands } from "@/lib/commands";
import { type StepKey, stepFromSegment } from "@/lib/view-state/steps";
import {
  isAuthPath,
  parsePlanPath,
  SAVED_PLANS_HREF,
  stepLinkHref,
  stepOnScreenHref,
} from "@/lib/view-state/urls";

type PlanFlowBarProps = { planId: string; currentStep?: StepKey; doneSteps: StepKey[] };

/** The flow bar on a plan path: the step on screen links to the current URL with its query. */
function PlanFlowBar({ planId, currentStep, doneSteps }: PlanFlowBarProps) {
  const pathname = usePathname() ?? "";
  const currentHref = stepOnScreenHref(pathname, useSearchParams()?.toString() ?? "");
  return (
    <FlowBar
      currentStep={currentStep}
      doneSteps={doneSteps}
      hrefFor={(step) => stepLinkHref(planId, step, currentStep, currentHref)}
      onScreenStep={currentHref !== undefined ? currentStep : undefined}
    />
  );
}

function PlanToolbarParts({ planId, view }: { planId: string; view: string }) {
  const summary = usePlanSummary(planId);
  // The saved plans for the plate menu's recent plans (UX-DR5); the menu works without them. The
  // plate waits for the list's first answer (or its error), so its menu is whole when it can first
  // open: recent plans that arrived into an open menu pushed "All saved plans" under the pointer.
  // Opening the menu refetches the list, so a plan deleted elsewhere leaves it (epic-6 retro item 51).
  const plans = usePlans();
  const { saved } = usePlanCommands(planId);
  const currentStep = stepFromSegment(view);
  const doneSteps: StepKey[] = summary.data?.steps.filter((step) => step.checked).map((step) => step.key) ?? [];
  return (
    <>
      {summary.data && !plans.isPending ? (
        <PlanPlate
          name={summary.data.name}
          menu={planMenuItems(planId, plans.data)}
          dataAsOf={summary.data.data_as_of}
          uploadedAt={summary.data.uploaded_at}
          round={summary.data.current_round}
          saved={saved}
          onMenuOpen={() => void plans.refetch()}
          plans={plans.data}
        />
      ) : (
        <PlanPlatePlaceholder />
      )}
      <Suspense
        fallback={
          <FlowBar currentStep={currentStep} doneSteps={doneSteps} hrefFor={(step) => stepLinkHref(planId, step)} />
        }
      >
        <PlanFlowBar planId={planId} currentStep={currentStep} doneSteps={doneSteps} />
      </Suspense>
    </>
  );
}

export type ToolbarProps = {
  /** The launcher's grid button (app/layout.tsx passes it in); rendered after the flow bar on plan paths only. */
  launcher?: ReactNode;
  /** The account control (the avatar user menu; app/layout.tsx passes it in); at the right end on non-auth paths. */
  account?: ReactNode;
};

export function Toolbar({ launcher, account }: ToolbarProps) {
  const pathname = usePathname() ?? "";
  const planPath = parsePlanPath(pathname);
  return (
    <header
      data-surface="graphite"
      className="static z-40 flex print:hidden min-h-toolbar-height flex-wrap items-center gap-x-6 gap-y-2 border-b border-shell-edge bg-louvre-shell px-page-gutter py-3 tall:sticky tall:top-0"
    >
      <Link href={SAVED_PLANS_HREF} className="flex shrink-0 items-center gap-2 rounded-sm">
        <ProductMark />
        <span className="font-code text-[15px] leading-none font-bold whitespace-nowrap text-white">
          Smart Warehouse Planner
        </span>
      </Link>
      {planPath ? (
        <>
          <PlanToolbarParts key={planPath.planId} planId={planPath.planId} view={planPath.view} />
          {launcher}
        </>
      ) : isAuthPath(pathname) ? null : (
        <FlowBar />
      )}
      {account && !isAuthPath(pathname) && <div className="ml-auto flex shrink-0 items-center">{account}</div>}
    </header>
  );
}
