// The seven steps of the plan flow, in order (UX-DR6, regrouped 2026-12-02), and the plan's views.
// URL helpers live beside this in urls.ts. A view's route segment is its key, except Move list,
// whose route is `print` (AD-17, Story 8.3). Overview and Before/after are plan views but not
// flow steps: the launcher lists them as plates and the flow bar leaves them out.

export const FLOW_STEPS = [
  { key: "locations", number: 1, name: "Locations", segment: "locations" },
  { key: "best-locations", number: 2, name: "Best locations", segment: "best-locations" },
  { key: "recommendations", number: 3, name: "Recommendations", segment: "recommendations" },
  { key: "categories", number: 4, name: "Categories", segment: "categories" },
  { key: "pick-groups", number: 5, name: "Pick groups", segment: "pick-groups" },
  { key: "parts", number: 6, name: "Parts", segment: "parts" },
  { key: "move-list", number: 7, name: "Move list", segment: "print" },
] as const;

export type FlowStep = (typeof FLOW_STEPS)[number];
export type StepKey = FlowStep["key"];

/** Every plan view `planStepHref` addresses and the last view remembers: the two summaries, then the flow steps. */
export const PLAN_VIEWS = [
  { key: "overview", name: "Overview", segment: "overview" },
  { key: "before-after", name: "Before/after", segment: "before-after" },
  ...FLOW_STEPS,
] as const;

export type PlanView = (typeof PLAN_VIEWS)[number];
export type ViewKey = PlanView["key"];

/** The route segment of `view` (`/plans/<id>/<segment>`): `print` for Move list, else its key. */
export function viewSegment(view: ViewKey): PlanView["segment"] {
  return PLAN_VIEWS.find((candidate) => candidate.key === view)?.segment ?? "overview";
}

/** The view a route segment opens (`print` → `move-list`); undefined for any other segment. */
export function viewFromSegment(segment: unknown): ViewKey | undefined {
  return PLAN_VIEWS.find((view) => view.segment === segment)?.key;
}

/** The view named by its key (the stored last view keeps keys); undefined for anything else. */
export function viewFromKey(key: unknown): ViewKey | undefined {
  return PLAN_VIEWS.find((view) => view.key === key)?.key;
}

/**
 * The flow step a plan path's view (`parsePlanPath(...).view`) belongs to: the step of its first
 * segment, so the Category check (`categories/check`) is under Categories. Undefined for Overview,
 * Before/after and every view that is not a step (settings, labels).
 */
export function stepFromSegment(segment: unknown): StepKey | undefined {
  if (typeof segment !== "string") return undefined;
  const first = segment.split("/")[0];
  return FLOW_STEPS.find((step) => step.segment === first)?.key;
}

/**
 * Whether a plan path's view (`parsePlanPath(...).view`) is a flow step's own view: `locations`
 * is, `categories/check` (under Categories) and `overview` are not.
 */
export function isStepView(view: string): boolean {
  const step = stepFromSegment(view);
  return step !== undefined && view === viewSegment(step);
}
