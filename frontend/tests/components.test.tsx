import { renderToStaticMarkup } from "react-dom/server";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { collapsedLabel, FlowBar } from "@/components/common/app-shell/flow-bar";
import { Button } from "@/components/common/button";
import { ClassGlyph, type MovementClass } from "@/components/common/class-glyph";
import { CONFIRM_BUTTON_ORDER } from "@/components/common/confirm-dialog";
import { Icon, ICON_NAMES } from "@/components/common/icons";
import { Input, InputError, InputErrorSlot } from "@/components/common/input";
import { toastDurationMs } from "@/components/common/toast";
import { planStepHref, stepLinkHref, stepOnScreenHref } from "@/lib/view-state/urls";

// Shared components (UX-DR3, UX-DR6, UX-DR10, UX-DR11, UX-DR14, UX-DR16) under NFR-10 (WCAG 2.2 AA)
// and NFR-11 (English UI, glossary terms). Rendered to static markup; Vitest has no DOM.

const html = renderToStaticMarkup;

type AnyElement = ReactElement<{ children?: ReactNode; [prop: string]: any }>; // eslint-disable-line @typescript-eslint/no-explicit-any

function findElement(node: ReactNode, type: string): AnyElement | undefined {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findElement(child, type);
      if (found) return found;
    }
    return undefined;
  }
  if (!isValidElement(node)) return undefined;
  const element = node as AnyElement;
  if (element.type === type) return element;
  return findElement(element.props.children, type);
}

describe("nfr10 class glyphs are SVG shapes", () => {
  it.each<MovementClass>(["fast", "medium", "slow", "dead"])("draws %s as an svg without text glyphs", (movementClass) => {
    const markup = html(<ClassGlyph movementClass={movementClass} />);
    expect(markup).toMatch(/^<svg/);
    expect(markup).toMatch(/<path|<circle/);
    expect(markup).not.toMatch(/[▲◆▼⊘]/u);
    expect(markup).toContain('aria-hidden="true"');
  });

  it("is announced as an image when labelled", () => {
    const markup = html(<ClassGlyph movementClass="fast" label="Fast-moving" />);
    expect(markup).toContain('role="img"');
    expect(markup).toContain('aria-label="Fast-moving"');
  });
});

describe("nfr10 icon set", () => {
  it("renders all thirteen UI icons as outline svgs at a 1.6px stroke", () => {
    expect(ICON_NAMES).toEqual([
      "search", "grid", "lock", "clock", "pin", "palette", "warning", "check", "link", "chevron", "plus", "close",
      "play",
    ]);
    for (const name of ICON_NAMES) {
      const markup = html(<Icon name={name} />);
      expect(markup, name).toMatch(/^<svg/);
      // absoluteStrokeWidth scales the 24-unit viewBox stroke so it renders at 1.6px at any size.
      const stroke = Number(/stroke-width="([\d.]+)"/.exec(markup)?.[1]);
      expect(stroke * (16 / 24), name).toBeCloseTo(1.6, 5);
      expect(markup, name).toContain('stroke-linecap="round"');
      expect(markup, name).toContain('aria-hidden="true"');
    }
  });
});

describe("nfr10 disabled button says why", () => {
  const markup = html(<Button disabledReason="No moves to undo">Undo last move</Button>);

  it("stays focusable with aria-disabled instead of the native disabled attribute", () => {
    expect(markup).toContain('aria-disabled="true"');
    expect(markup).not.toMatch(/\sdisabled(=|\s|>)/);
    expect(markup).toContain("Undo last move");
  });

  it("links the reason with aria-describedby", () => {
    const describedBy = /aria-describedby="([^"]+)"/.exec(markup)?.[1];
    expect(describedBy).toBeTruthy();
    expect(markup).toContain(`id="${describedBy}" role="tooltip"`);
    expect(markup).toMatch(/role="tooltip"[^>]*>No moves to undo</);
    expect(markup).toContain("group-hover:block");
    expect(markup).toContain("group-has-[:focus-visible]:block");
  });

  it("nfr10 ignores clicks and drops native disabled", () => {
    const spy = vi.fn();
    let tree: ReactNode = null;
    // Button uses hooks, so it is called inside a rendering component to get its element tree.
    function Capture() {
      tree = Button({ disabledReason: "x", onClick: spy, disabled: true, children: "y" });
      return tree;
    }
    html(<Capture />);
    const button = findElement(tree, "button");
    expect(button).toBeDefined();
    expect(button?.props.disabled).toBeUndefined();
    button?.props.onClick({ preventDefault() {}, stopPropagation() {} });
    expect(spy).not.toHaveBeenCalled();
  });

  it("renders a normal button without aria-disabled", () => {
    expect(html(<Button>New Plan</Button>)).not.toContain("aria-disabled");
  });

  it("nfr10_keeps_the_same_element_while_saving_so_focus_stays", () => {
    // A button that becomes disabled while it saves (Keep in place, Apply, Manual move…) must keep
    // its element: the same wrapper and the button at the same place, so React does not remount it.
    function treeOf(props: Parameters<typeof Button>[0]): AnyElement {
      let tree: ReactNode = null;
      function Capture() {
        tree = Button(props);
        return tree;
      }
      html(<Capture />);
      return tree as unknown as AnyElement;
    }
    const enabled = treeOf({ children: "Keep in place" });
    const saving = treeOf({ disabledReason: "Saving…", children: "Keep in place" });
    expect(enabled.type).toBe(saving.type);
    const first = (tree: AnyElement) => (Array.isArray(tree.props.children) ? tree.props.children[0] : tree.props.children);
    expect(first(enabled).type).toBe("button");
    expect(first(saving).type).toBe("button");
    // Without a tooltip the wrapper does not take part in layout.
    expect(enabled.props.className).toBe("contents");
    expect(html(<Button>New Plan</Button>)).not.toContain("tooltip");
  });
});

describe("nfr10 input error is linked to its field", () => {
  it("marks the field invalid and describes it by the error", () => {
    const markup = html(
      <>
        <Input aria-describedby="hint" errorId="name-error" />
        <InputError id="name-error">Give the plan a name.</InputError>
      </>,
    );
    expect(markup).toContain('aria-invalid="true"');
    expect(markup).toContain('aria-describedby="hint name-error"');
    expect(markup).toContain('id="name-error"');
    expect(markup).toContain('data-icon="warning"');
  });

  it("nfr10_error_slot_is_a_polite_live_region_that_is_always_in_the_page", () => {
    // Without an error the region is there and empty, so a sentence put into it later is announced
    // even when its field already has the focus. It takes no room (the margin cancels the gap).
    const empty = html(<InputErrorSlot id="name-error" error={null} />);
    expect(empty).toBe('<div aria-live="polite" class="empty:-mt-1" data-input-error-slot=""></div>');
    for (const nothing of [undefined, "", false]) {
      expect(html(<InputErrorSlot id="name-error" error={nothing} />)).toBe(empty);
    }
    expect(html(<InputErrorSlot id="name-error" gap={2} />)).toContain('class="empty:-mt-2"');
    expect(empty).not.toMatch(/hidden|display|role=/);

    // With an error it holds the InputError, under the id the field points at.
    const filled = html(<InputErrorSlot id="name-error" error="Give the plan a name." />);
    expect(filled).toMatch(/^<div aria-live="polite"[^>]*><p id="name-error"/);
    expect(filled).toContain("Give the plan a name.");
    expect(filled).toContain('data-icon="warning"');
    // A field error is polite, never an alert (e2e/new-plan.spec.ts counts the alerts).
    expect(filled).not.toContain('role="alert"');
  });

  it("is not invalid without an error", () => {
    expect(html(<Input />)).not.toContain("aria-invalid");
  });
});

describe("nfr11 flow bar steps", () => {
  it("collapses to Plan steps with no current step", () => {
    expect(collapsedLabel()).toBe("Plan steps");
    const markup = html(<FlowBar />);
    expect(markup).toMatch(/<span>Plan steps<\/span><svg[^>]*data-icon="chevron"/);
  });

  it("collapses to Step N of 7 with a current step", () => {
    expect(collapsedLabel("recommendations")).toBe("Step 3 of 7 · Recommendations");
    expect(html(<FlowBar currentStep="recommendations" />)).toContain("Step 3 of 7 · Recommendations");
  });

  it("lists the seven steps in order inside the Plan steps navigation", () => {
    const markup = html(<FlowBar />);
    expect(markup).toContain('<nav aria-label="Plan steps"');
    const names = [...markup.matchAll(/<span>([^<]+)<\/span><span class="sr-only">/g)].map((m) => m[1]);
    expect(names).toEqual([
      "Locations", "Best locations", "Recommendations", "Categories", "Pick groups", "Parts", "Move list",
    ]);
    const numbers = [...markup.matchAll(/<span class="sr-only">, step (\d+)/g)].map((m) => Number(m[1]));
    // The track and the collapsed popover's list are both rendered only once here (the popover is closed).
    expect(numbers).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(markup).not.toContain("aria-current");
    expect(markup).not.toContain("<a ");
  });

  it("marks the current step and announces done steps", () => {
    const markup = html(<FlowBar currentStep="pick-groups" doneSteps={["locations", "parts"]} />);
    expect(markup.match(/aria-current="step"/g)).toHaveLength(1);
    expect(markup).toMatch(/aria-current="step"[^>]*>.*?Pick groups/);
    expect(markup.match(/, done/g)).toHaveLength(2);
    expect(markup).toContain('<span class="sr-only">, step 1, done</span>');
    expect(markup).toContain('<span class="sr-only">, step 6, done</span>');
  });

  it("announces a checked current step as done", () => {
    const markup = html(<FlowBar currentStep="locations" doneSteps={["locations", "parts"]} />);
    expect(markup).toMatch(/aria-current="step"[^>]*>.*?Locations<\/span><span class="sr-only">, step 1, done<\/span>/);
    expect(markup.match(/, done/g)).toHaveLength(2);
  });

  it("links steps only when hrefFor is given", () => {
    const markup = html(<FlowBar hrefFor={(step) => planStepHref("p1", step)} />);
    expect(markup.match(/<a /g)).toHaveLength(7);
    expect(markup).toContain('href="/plans/p1/print"');
    expect(markup).toContain('href="/plans/p1/categories"');
    // Overview and Before/after are not steps: the launcher's plates open them.
    expect(markup).not.toContain('href="/plans/p1/overview"');
    expect(markup).not.toContain('href="/plans/p1/before-after"');
    expect(markup).not.toContain('href="/plans/p1/move-list"');
  });

  it("fr9_flow_bar_step_on_screen_keeps_the_query", () => {
    const here = "/plans/p1/locations?aisle=3&part=P";
    expect(stepOnScreenHref("/plans/p1/locations", "aisle=3&part=P")).toBe(here);
    expect(stepOnScreenHref("/plans/p1/locations", "")).toBe("/plans/p1/locations");
    expect(stepOnScreenHref("/plans/p1/print", "aisle=A")).toBe("/plans/p1/print?aisle=A");
    // Not a step's own view: no current href.
    for (const path of ["/plans/p1/categories/check", "/plans/p1/overview", "/plans/p1/settings", "/plans", "/plans/new"]) {
      expect(stepOnScreenHref(path, "aisle=3")).toBeUndefined();
    }

    // The pill on screen links to the current URL; every other step to its own bare URL.
    const markup = html(
      <FlowBar currentStep="locations" hrefFor={(step) => stepLinkHref("p1", step, "locations", here)} />,
    );
    expect(markup.match(/<a /g)).toHaveLength(7);
    expect(markup).toMatch(/<a [^>]*aria-current="step" href="\/plans\/p1\/locations\?aisle=3&amp;part=P"/);
    expect(markup).toContain('href="/plans/p1/best-locations"');
    expect(markup).toContain('href="/plans/p1/print"');
    // On the Category check, Categories opens `/categories`.
    const check = stepOnScreenHref("/plans/p1/categories/check", "aisle=3");
    expect(stepLinkHref("p1", "categories", "categories", check)).toBe("/plans/p1/categories");
  });
});

describe("nfr10 toast duration", () => {
  it("shows a short message for 10 seconds and a long one for longer", () => {
    expect(toastDurationMs("x".repeat(40))).toBe(10_000);
    expect(toastDurationMs("x".repeat(300))).toBeGreaterThan(10_000);
    expect(toastDurationMs("x".repeat(300))).toBeLessThan(toastDurationMs("x".repeat(400)));
  });
});

describe("nfr10 confirm dialog puts Cancel first", () => {
  // radix renders the dialog through a portal, which renders nothing on the server, so the
  // footer order is asserted through the constant the dialog builds its buttons from.
  it("orders Cancel before the confirm action", () => {
    expect(CONFIRM_BUTTON_ORDER).toEqual(["cancel", "confirm"]);
  });
});
