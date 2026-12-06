import { randomUUID } from "node:crypto";

import { expect, type Locator, type Page, test } from "./support/test";

import { aislePairs, cardPairs, labelsOf } from "./support/labels";
import { locationRows, postCommand } from "./support/plan-api";
import { createSamplePlan } from "./support/sample-plan";

// UJ-2 / NFR-9 (Story 14.1, FR-48): the location labels of one aisle printed in every Playwright
// project. A label is one (location, part) the plan stocks: the location code large and, on the
// same line, a QR code of the part number (decided 2026-11-28); the part number is not printed as
// text (decided 2026-12-02). The page is checked in emulated
// print media: only the label grid shows, black on white, in rows of 3 that never break across
// pages, and nothing overflows its label. Chromium-based projects attach a real PDF (A4) and
// Firefox, which has no `page.pdf`, a full-page screenshot in print media, for the manual check
// (scanning a printed QR code with a phone camera, which must give the part number, awaits the
// author's hand check).

/** CSS px per mm. */
const MM = 96 / 25.4;

/**
 * The labels with something clipped, as messages (none when every label fits): in a label the code
 * and the QR code lie side by side on one line inside the card's border, the code is whole (no
 * ellipsis), and the card has nothing to scroll.
 */
function clippedLabels(cards: Locator): Promise<string[]> {
  return cards.evaluateAll((elements) => {
    const offenders: string[] = [];
    for (const element of elements) {
      const name = `${element.getAttribute("data-label")} ${element.getAttribute("data-label-part")}`;
      const card = element.getBoundingClientRect();
      if (element.scrollHeight > element.clientHeight || element.scrollWidth > element.clientWidth) {
        offenders.push(`${name}: scrolls`);
      }
      const children = [...element.children].map((child) => child.getBoundingClientRect());
      if (children.length !== 2) offenders.push(`${name}: ${children.length} children`);
      const code = element.children[0];
      if (code && code.scrollWidth > code.clientWidth) offenders.push(`${name}: the code is cut`);
      children.forEach((box, index) => {
        const inside =
          box.top >= card.top - 0.5 &&
          box.bottom <= card.bottom + 0.5 &&
          box.left >= card.left - 0.5 &&
          box.right <= card.right + 0.5;
        if (!inside) offenders.push(`${name}: child ${index} leaves the card`);
        if (box.width === 0 || box.height === 0) offenders.push(`${name}: child ${index} is empty`);
        const before = children[index - 1];
        if (index > 0 && box.left < before.right - 0.5) offenders.push(`${name}: child ${index} overlaps`);
        // One line: each child is centred on the card's middle.
        const middle = (box.top + box.bottom) / 2;
        if (Math.abs(middle - (card.top + card.bottom) / 2) > 1) offenders.push(`${name}: child ${index} is off the line`);
      });
    }
    return offenders;
  });
}

test("uj2 nfr9 fr48 prints location labels for an aisle on A4 in black and white", async (
  { page, request, browserName },
  testInfo,
) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const planId = (await createSamplePlan(request, `Labels print ${randomUUID().slice(0, 8)}`)).id;
  const labels = await labelsOf(request, planId);
  const aisle = labels.aisles[0];
  const pairs = aislePairs(labels, aisle.aisle);
  const codes = pairs.map(([code]) => code);
  const parts = pairs.map(([, part]) => part);
  expect(pairs.length).toBeGreaterThan(3);

  await page.goto(`/plans/${planId}/labels?aisle=${encodeURIComponent(aisle.aisle)}`);
  const main = page.getByRole("main");
  const cards = main.locator("[data-label]");
  await expect(cards).toHaveCount(codes.length);
  // The server's aisles and order, exactly.
  const picker = main.getByLabel("Aisle", { exact: true });
  await expect(picker.locator("option")).toHaveText(labels.aisles.map((entry) => entry.aisle));
  expect(await cardPairs(cards)).toEqual(pairs);
  await expect(main.locator("[data-labels-count]")).toHaveText(`${pairs.length} labels`);
  await expect(main.locator("[data-labels-empty]")).toHaveCount(0);
  // The screen preview is as wide as the printed A4 page: no label overflows its card there.
  expect(await clippedLabels(cards)).toEqual([]);
  const toolbar = page.locator('header[data-surface="graphite"]');
  const print = main.getByRole("button", { name: "Print", exact: true });
  const heading = main.getByRole("heading", { name: `Location labels · Aisle ${aisle.aisle}`, level: 1 });
  await expect(toolbar).toBeVisible();
  await expect(print).toBeVisible();
  await expect(picker).toBeVisible();
  await expect(heading).toBeVisible();

  await page.emulateMedia({ media: "print" });

  // Only the paper prints.
  await expect(toolbar).toBeHidden();
  await expect(toolbar).toHaveCSS("display", "none");
  await expect(print).toBeHidden();
  await expect(picker).toBeHidden();
  await expect(heading).toBeHidden();
  await expect(page.getByTestId("save-status")).toHaveCSS("display", "none");
  await expect(page.getByRole("link", { name: "Skip to content" })).toHaveCount(0);

  // Pure black on white: every glyph, rule and QR module in the paper is black or white.
  const colours = await page.evaluate(() => {
    const paper = document.querySelector("[data-paper]");
    if (!paper) return { elements: 0, offenders: ["no paper"], body: "", hidden: ["no paper"] };
    const offenders: string[] = [];
    const clear = new Set(["rgba(0, 0, 0, 0)", "transparent", "rgb(255, 255, 255)"]);
    const fills = new Set(["rgb(0, 0, 0)", "rgb(255, 255, 255)", "none"]);
    const elements = [paper, ...paper.querySelectorAll("*")];
    for (const element of elements) {
      const style = getComputedStyle(element);
      const label = `${element.tagName.toLowerCase()}.${element.getAttribute("class") ?? ""}`;
      if (style.color !== "rgb(0, 0, 0)") offenders.push(`${label} color ${style.color}`);
      if (!clear.has(style.backgroundColor)) offenders.push(`${label} background ${style.backgroundColor}`);
      if (style.backgroundImage !== "none") offenders.push(`${label} background-image ${style.backgroundImage}`);
      if (!fills.has(style.fill)) offenders.push(`${label} fill ${style.fill}`);
      for (const side of ["top", "right", "bottom", "left"] as const) {
        const width = parseFloat(style.getPropertyValue(`border-${side}-width`));
        const borderColour = style.getPropertyValue(`border-${side}-color`);
        if (width > 0 && style.getPropertyValue(`border-${side}-style`) !== "none" && borderColour !== "rgb(0, 0, 0)")
          offenders.push(`${label} border-${side} ${borderColour}`);
      }
    }
    // Every QR code is drawn.
    const hidden = [...paper.querySelectorAll("svg")]
      .filter((svg) => {
        const box = svg.getBoundingClientRect();
        return !svg.checkVisibility() || box.width === 0 || box.height === 0;
      })
      .map((svg) => svg.getAttribute("aria-label") ?? "");
    return { elements: elements.length, offenders, body: getComputedStyle(document.body).backgroundColor, hidden };
  });
  expect(colours.elements).toBeGreaterThan(codes.length);
  expect(colours.offenders).toEqual([]);
  expect(colours.body).toBe("rgb(255, 255, 255)");
  expect(colours.hidden).toEqual([]);
  await expect(main.locator("[data-paper] svg")).toHaveCount(codes.length);
  // Every QR code is named after the part number of its own label, never the location code.
  const named = await cards.evaluateAll((elements) =>
    elements.map((element) => element.querySelector("svg")?.getAttribute("aria-label") ?? null),
  );
  expect(named).toEqual(parts.map((part) => `QR code ${part}`));
  await expect(cards.first().getByRole("img")).toBeVisible();
  // Dark modules on a light ground: the background rect is white and the modules are black.
  const qr = cards.first().locator("svg");
  await expect(qr.locator("rect")).toHaveCSS("fill", "rgb(255, 255, 255)");
  await expect(qr.locator("path")).toHaveCSS("fill", "rgb(0, 0, 0)");

  // The fixed grid: rows of 3 that never break, labels 26mm tall with a 1px black cut border.
  const rows = main.locator("[data-label-row]");
  await expect(rows).toHaveCount(Math.ceil(codes.length / 3));
  const breaks = await rows.evaluateAll((elements) => [...new Set(elements.map((row) => getComputedStyle(row).breakInside))]);
  expect(breaks).toEqual(["avoid"]);
  await expect(rows.first()).toHaveCSS("grid-template-columns", /^\S+ \S+ \S+$/);
  const card = cards.first();
  const height = parseFloat(await card.evaluate((element) => getComputedStyle(element).height));
  expect(Math.abs(height - 26 * MM)).toBeLessThan(1);
  await expect(card).toHaveCSS("border-top-width", "1px");
  await expect(card).toHaveCSS("border-top-color", "rgb(0, 0, 0)");
  const code = card.locator("[data-label-code]");
  await expect(code).toHaveText(codes[0]);
  // The part number is not printed as text: the card's only text is the location code.
  await expect(card).toHaveText(codes[0]);
  expect(await cards.evaluateAll((elements) => elements.map((element) => element.textContent))).toEqual(codes);
  await expect(code).toHaveCSS("font-weight", "700");
  await expect(code).toHaveCSS("font-family", /Barlow/);
  await expect(code).toHaveCSS("white-space", "nowrap");
  // The QR code is right of the code on the same line, at least 20mm wide and square.
  const qrBox = await qr.evaluate((element) => {
    const box = element.getBoundingClientRect();
    return { width: box.width, height: box.height, left: box.left };
  });
  expect(qrBox.width).toBeGreaterThanOrEqual(20 * MM - 0.5);
  const codeBox = await code.evaluate((element) => {
    const box = element.getBoundingClientRect();
    return { right: box.right };
  });
  expect(qrBox.left).toBeGreaterThanOrEqual(codeBox.right - 0.5);
  expect(Math.abs(qrBox.width - qrBox.height)).toBeLessThan(0.5);
  // Nothing is clipped in print either (the paper is wider here than the screen's A4 preview).
  expect(await clippedLabels(cards)).toEqual([]);
  const paper = main.locator("[data-paper]");
  await expect(paper).toHaveCSS("padding-top", "0px");

  // The printed artifact for the manual check (scan a QR code with a phone camera).
  if (browserName === "chromium") {
    const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: false });
    expect(pdf.subarray(0, 4).toString("latin1")).toBe("%PDF");
    const raw = pdf.toString("latin1");
    // A4 portrait (595 x 842 pt).
    expect(raw).toMatch(/\/MediaBox\s*\[\s*0\s+0\s+59[45](\.\d+)?\s+84[12](\.\d+)?\s*\]/);
    await testInfo.attach("location-labels.pdf", { body: pdf, contentType: "application/pdf" });
  } else {
    const png = await page.screenshot({ fullPage: true });
    await testInfo.attach("location-labels-print.png", { body: png, contentType: "image/png" });
  }

  await page.emulateMedia({ media: "screen" });
  await expect(print).toBeVisible();
  await expect(toolbar).toBeVisible();
});

/**
 * The part labels with something clipped, as messages (none when every label fits): in a label
 * the description, the part number and the QR code lie one under the other inside the card's
 * border, the description and the part number are whole (no ellipsis), and the card has nothing
 * to scroll.
 */
function clippedPartLabels(cards: Locator): Promise<string[]> {
  return cards.evaluateAll((elements) => {
    const offenders: string[] = [];
    for (const element of elements) {
      const name = `${element.getAttribute("data-label")} ${element.getAttribute("data-label-part")}`;
      const card = element.getBoundingClientRect();
      if (element.scrollHeight > element.clientHeight || element.scrollWidth > element.clientWidth) {
        offenders.push(`${name}: scrolls`);
      }
      const kinds = [...element.children].map((child) =>
        child.hasAttribute("data-label-description")
          ? "description"
          : child.hasAttribute("data-label-part-number")
            ? "number"
            : child.tagName.toLowerCase(),
      );
      if (kinds.join(" ") !== "description number svg") offenders.push(`${name}: children are ${kinds.join(" ")}`);
      const [description, number] = element.children;
      if (description && description.scrollHeight > description.clientHeight + 1) {
        offenders.push(`${name}: the description is cut`);
      }
      if (number && number.scrollWidth > number.clientWidth) offenders.push(`${name}: the part number is cut`);
      const children = [...element.children].map((child) => child.getBoundingClientRect());
      children.forEach((box, index) => {
        const inside =
          box.top >= card.top - 0.5 &&
          box.bottom <= card.bottom + 0.5 &&
          box.left >= card.left - 0.5 &&
          box.right <= card.right + 0.5;
        if (!inside) offenders.push(`${name}: child ${index} leaves the card`);
        if (box.width === 0 || box.height === 0) offenders.push(`${name}: child ${index} is empty`);
        if (index > 0 && box.top < children[index - 1].bottom - 0.5) offenders.push(`${name}: child ${index} overlaps`);
      });
    }
    return offenders;
  });
}

test("uj2 nfr9 fr48 label type chooses part labels: description, part number and QR code", async (
  { page, request, browserName },
  testInfo,
) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const planId = (await createSamplePlan(request, `Labels type ${randomUUID().slice(0, 8)}`)).id;
  const labels = await labelsOf(request, planId);
  const aisle = labels.aisles[0];
  const pairs = aislePairs(labels, aisle.aisle);
  expect(pairs.length).toBeGreaterThan(3);
  const described = aisle.labels.map((label) => `${label.description}${label.part}`);
  expect(aisle.labels.every((label) => label.description !== "")).toBe(true);

  await page.goto(`/plans/${planId}/labels?aisle=${encodeURIComponent(aisle.aisle)}`);
  const main = page.getByRole("main");
  const cards = main.locator("[data-label]");
  const paper = main.locator("[data-paper]");
  await expect(cards).toHaveCount(pairs.length);
  await expect(paper).toHaveAttribute("data-label-type", "location");

  // Label type is the button right of Print; Print stays the one primary button.
  const print = main.getByRole("button", { name: "Print", exact: true });
  const typeButton = main.getByRole("button", { name: "Label type", exact: true });
  await expect(typeButton).toBeVisible();
  const [printBox, typeBox] = [await print.boundingBox(), await typeButton.boundingBox()];
  if (!printBox || !typeBox) throw new Error("Print and Label type have no box");
  expect(typeBox.x).toBeGreaterThanOrEqual(printBox.x + printBox.width);
  expect(Math.abs(typeBox.y - printBox.y)).toBeLessThan(2);
  await expect(main.locator("button.bg-ink, a.bg-ink")).toHaveText("Print");

  // The menu lists the two label types, the shown one checked.
  await typeButton.click();
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  const choices = menu.getByRole("menuitemradio");
  await expect(choices).toHaveCount(2);
  await expect(choices.nth(0)).toHaveAccessibleName("Location labels");
  await expect(choices.nth(1)).toHaveAccessibleName("Part labels");
  await expect(menu.getByRole("menuitemradio", { name: "Location labels" })).toHaveAttribute("aria-checked", "true");
  await expect(menu.getByRole("menuitemradio", { name: "Part labels" })).toHaveAttribute("aria-checked", "false");

  // Part labels: the same labels in the same order, each with its description, its part number
  // and the QR code of the part number; the location code is not on the label.
  await menu.getByRole("menuitemradio", { name: "Part labels" }).click();
  await expect(menu).toBeHidden();
  await expect(page).toHaveURL(new RegExp(`/plans/${planId}/labels\\?aisle=${aisle.aisle}&type=part$`));
  await expect(paper).toHaveAttribute("data-label-type", "part");
  await expect(main.getByRole("heading", { name: `Part labels · Aisle ${aisle.aisle}`, level: 1 })).toBeVisible();
  await expect(main.locator("[data-labels-count]")).toHaveText(`${pairs.length} labels`);
  await expect(cards).toHaveCount(pairs.length);
  expect(await cardPairs(cards)).toEqual(pairs);
  expect(await cards.evaluateAll((elements) => elements.map((element) => element.textContent))).toEqual(described);
  const named = await cards.evaluateAll((elements) =>
    elements.map((element) => element.querySelector("svg")?.getAttribute("aria-label") ?? null),
  );
  expect(named).toEqual(pairs.map(([, part]) => `QR code ${part}`));
  await page.evaluate(() => document.fonts.ready);
  expect(await clippedPartLabels(cards)).toEqual([]);

  // The description in bold bigger letters, the part number slightly smaller, the QR code at the bottom.
  const card = cards.first();
  const description = card.locator("[data-label-description]");
  const number = card.locator("[data-label-part-number]");
  await expect(description).toHaveText(aisle.labels[0].description);
  await expect(description).toHaveCSS("font-weight", "700");
  await expect(number).toHaveText(aisle.labels[0].part);
  await expect(number).toHaveCSS("font-weight", "400");
  const sizes = await card.evaluate((element) =>
    [...element.querySelectorAll("span")].map((span) => parseFloat(getComputedStyle(span).fontSize)),
  );
  expect(sizes[0]).toBeCloseTo((13 * 96) / 72, 1);
  expect(sizes[1]).toBeCloseTo((11 * 96) / 72, 1);
  const height = parseFloat(await card.evaluate((element) => getComputedStyle(element).height));
  expect(Math.abs(height - 42 * MM)).toBeLessThan(1);
  const qrBox = await card.locator("svg").evaluate((element) => {
    const box = element.getBoundingClientRect();
    const parent = element.parentElement?.getBoundingClientRect();
    return { width: box.width, height: box.height, below: (parent?.bottom ?? 0) - box.bottom };
  });
  expect(qrBox.width).toBeGreaterThanOrEqual(20 * MM - 0.5);
  expect(Math.abs(qrBox.width - qrBox.height)).toBeLessThan(0.5);
  expect(qrBox.below).toBeLessThan(2 * MM + 1);

  // In print only the paper shows, in rows of 3 that never break, and nothing is clipped.
  await page.emulateMedia({ media: "print" });
  await expect(typeButton).toBeHidden();
  await expect(print).toBeHidden();
  const rows = main.locator("[data-label-row]");
  await expect(rows).toHaveCount(Math.ceil(pairs.length / 3));
  const breaks = await rows.evaluateAll((elements) => [...new Set(elements.map((row) => getComputedStyle(row).breakInside))]);
  expect(breaks).toEqual(["avoid"]);
  await expect(card).toHaveCSS("border-top-color", "rgb(0, 0, 0)");
  await expect(description).toHaveCSS("color", "rgb(0, 0, 0)");
  expect(await clippedPartLabels(cards)).toEqual([]);
  if (browserName === "chromium") {
    const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: false });
    expect(pdf.subarray(0, 4).toString("latin1")).toBe("%PDF");
    await testInfo.attach("part-labels.pdf", { body: pdf, contentType: "application/pdf" });
  } else {
    const png = await page.screenshot({ fullPage: true });
    await testInfo.attach("part-labels-print.png", { body: png, contentType: "image/png" });
  }
  await page.emulateMedia({ media: "screen" });

  // The type stays when the aisle changes and after a reload, and Location labels brings the code back.
  const other = labels.aisles[1];
  await main.getByLabel("Aisle", { exact: true }).selectOption(other.aisle);
  await expect(page).toHaveURL(new RegExp(`/plans/${planId}/labels\\?aisle=${other.aisle}&type=part$`));
  await expect(paper).toHaveAttribute("data-label-type", "part");
  await expect(cards).toHaveCount(other.labels.length);
  await page.reload();
  await expect(paper).toHaveAttribute("data-label-type", "part");
  await expect(cards.first().locator("[data-label-description]")).toHaveText(other.labels[0].description);
  await typeButton.click();
  await expect(page.getByRole("menuitemradio", { name: "Part labels" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("menuitemradio", { name: "Location labels" }).click();
  await expect(page).toHaveURL(new RegExp(`/plans/${planId}/labels\\?aisle=${other.aisle}$`));
  await expect(paper).toHaveAttribute("data-label-type", "location");
  await expect(cards.first()).toHaveText(other.labels[0].location.code);
  expect(await clippedLabels(cards)).toEqual([]);
});

test("uj2 fr48 an unknown aisle shows the first server aisle and replaces the URL", async ({ page, request }) => {
  test.setTimeout(90_000);
  const planId = (await createSamplePlan(request, `Labels aisle ${randomUUID().slice(0, 8)}`)).id;
  const labels = await labelsOf(request, planId);
  const first = labels.aisles[0];

  await page.goto(`/plans/${planId}/labels?aisle=ZZ`);
  await expect(page).toHaveURL(new RegExp(`/plans/${planId}/labels\\?aisle=${first.aisle}$`));
  const main = page.getByRole("main");
  await expect(main.getByLabel("Aisle", { exact: true })).toHaveValue(first.aisle);
  const card = main.locator("[data-label]").first();
  await expect(card).toHaveAttribute("data-label", first.labels[0].location.code);
  await expect(card).toHaveAttribute("data-label-part", first.labels[0].part);
});

test("uj2 fr48 location labels show a load error when the labels request fails", async ({ page, request }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const planId = (await createSamplePlan(request, `Labels error ${randomUUID().slice(0, 8)}`)).id;
  await page.route(`**/api/plans/${planId}/labels`, (route) =>
    route.fulfill({ status: 500, contentType: "text/plain", body: "Internal Server Error" }),
  );

  await page.goto(`/plans/${planId}/labels`);
  const main = page.getByRole("main");
  await expect(main.getByRole("alert")).toBeVisible();
  await expect(main.locator("[data-paper]")).toHaveCount(0);
});

/** Replaces `window.print` with a recorder of whether the label of (`code`, `part`) is on the paper at each print. */
async function recordPrints(page: Page, code: string, part: string): Promise<void> {
  await page.evaluate(
    ([location, number]) => {
      const target = window as unknown as { __labelPrints: boolean[] };
      target.__labelPrints = [];
      window.print = () => {
        const label = document.querySelector(`[data-label="${location}"][data-label-part="${number}"]`);
        target.__labelPrints.push(label !== null);
      };
    },
    [code, part],
  );
}

function recordedPrints(page: Page): Promise<boolean[]> {
  return page.evaluate(() => (window as unknown as { __labelPrints: boolean[] }).__labelPrints);
}

test("uj2 fr48 ad17 print fetches the labels again, so another planner's move is on the printout", async ({
  page,
  request,
}) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const planId = (await createSamplePlan(request, `Labels fresh ${randomUUID().slice(0, 8)}`)).id;
  const aisle = (await labelsOf(request, planId)).aisles.find((entry) => entry.labels.length > 0);
  expect(aisle, "an aisle with labels").toBeDefined();
  if (!aisle) return;
  const { location, part } = aisle.labels[0];
  const empty = (await locationRows(request, planId)).find((row) => !row.occupied && row.location.aisle === aisle.aisle);
  expect(empty, `an empty location in aisle ${aisle.aisle}`).toBeDefined();
  if (!empty) return;
  const to = empty.location.code;

  await page.goto(`/plans/${planId}/labels?aisle=${aisle.aisle}`);
  const main = page.getByRole("main");
  const before = main.locator(`[data-label="${location.code}"][data-label-part="${part}"]`);
  const after = main.locator(`[data-label="${to}"][data-label-part="${part}"]`);
  await expect(before).toHaveCount(1);
  await expect(after).toHaveCount(0);

  // Another planner moves the part within the aisle (through the API): this page is not told.
  await postCommand(request, planId, { type: "manual_move", part, from: location.code, to });
  await recordPrints(page, to, part);

  // Print fetches the labels again and prints only once the new labels are on the paper.
  const fetched = page.waitForResponse(
    (response) => response.url().endsWith(`/api/plans/${planId}/labels`) && response.request().method() === "GET",
  );
  await main.getByRole("button", { name: "Print", exact: true }).click();
  await fetched;
  await expect.poll(() => recordedPrints(page)).toEqual([true]);
  await expect(after).toHaveCount(1);
  await expect(before).toHaveCount(0);
});

test("uj2 fr48 ad17 print does not print when the labels cannot be fetched again", async ({ page, request }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const planId = (await createSamplePlan(request, `Labels stale ${randomUUID().slice(0, 8)}`)).id;
  await page.goto(`/plans/${planId}/labels`);
  const main = page.getByRole("main");
  const print = main.getByRole("button", { name: "Print", exact: true });
  await expect(main.locator("[data-label]").first()).toBeVisible();
  await expect(print).not.toHaveAttribute("aria-disabled", "true");

  await page.route(`**/api/plans/${planId}/labels`, (route) =>
    route.fulfill({ status: 500, contentType: "text/plain", body: "Internal Server Error" }),
  );
  await recordPrints(page, "", "");
  await print.click();

  // The error shows above the stale paper, Print waits, and nothing was printed.
  await expect(main.getByRole("alert")).toBeVisible();
  await expect(print).toHaveAttribute("aria-disabled", "true");
  expect(await recordedPrints(page)).toEqual([]);
});

test("uj2 fr15 fr48 the labels search finds a part or a location and shows its label", async ({ page, request }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const planId = (await createSamplePlan(request, `Labels search ${randomUUID().slice(0, 8)}`)).id;
  const labels = await labelsOf(request, planId);
  const stocked = labels.aisles.filter((aisle) => aisle.labels.length > 0);
  expect(stocked.length).toBeGreaterThan(1);
  const [first, other] = [stocked[0], stocked[stocked.length - 1]];
  // A part from the last stocked aisle, at the end of it so the page must scroll to it.
  const wanted = other.labels[other.labels.length - 1];
  const firstAisleOf = (part: string) => labels.aisles.find((aisle) => aisle.labels.some((l) => l.part === part));
  const partAisle = firstAisleOf(wanted.part)!;

  await page.goto(`/plans/${planId}/labels?aisle=${first.aisle}`);
  const main = page.getByRole("main");
  const field = main.getByRole("searchbox", { name: "Search parts and locations" });
  await expect(main.locator("[data-label]").first()).toBeVisible();

  // A part: the page moves to the first aisle with its label, outlines it and scrolls to it.
  await field.fill(wanted.part);
  const results = main.getByRole("region", { name: "Search results" });
  await results.locator(`[data-search-part="${wanted.part}"]`).click();
  await expect(results).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/plans/${planId}/labels\\?aisle=${encodeURIComponent(partAisle.aisle)}$`));
  const partCards = main.locator(`[data-label-found][data-label-part="${wanted.part}"]`);
  await expect(partCards.first()).toBeInViewport();
  const partCount = partAisle.labels.filter((label) => label.part === wanted.part).length;
  await expect(main.locator("[data-label-found]")).toHaveCount(partCount);
  await expect(main.getByRole("status").filter({ hasText: `Part ${wanted.part}:` })).toHaveText(
    `Part ${wanted.part}: ${partCount} ${partCount === 1 ? "label" : "labels"} in aisle ${partAisle.aisle}.`,
  );

  // A location: the search stays on Labels (it does not open the Locations table).
  const code = first.labels[0].location.code;
  await field.fill(code);
  await results.locator(`[data-search-location="${code}"]`).click();
  await expect(page).toHaveURL(new RegExp(`/plans/${planId}/labels\\?aisle=${encodeURIComponent(first.aisle)}$`));
  const codeCount = first.labels.filter((label) => label.location.code === code).length;
  await expect(main.locator(`[data-label-found][data-label="${code}"]`)).toHaveCount(codeCount);
  await expect(main.locator("[data-label-found]").first()).toBeInViewport();

  // Choosing another aisle clears the outline.
  await main.getByLabel("Aisle", { exact: true }).selectOption(other.aisle);
  await expect(main.locator("[data-label-found]")).toHaveCount(0);
});

test("uj2 fr48 one chosen label prints alone in the number of copies asked for", async ({ page, request }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const planId = (await createSamplePlan(request, `Labels one ${randomUUID().slice(0, 8)}`)).id;
  const aisle = (await labelsOf(request, planId)).aisles.find((entry) => entry.labels.length > 2);
  expect(aisle, "an aisle with three labels").toBeDefined();
  if (!aisle) return;
  const [, second, third] = aisle.labels;

  await page.goto(`/plans/${planId}/labels?aisle=${encodeURIComponent(aisle.aisle)}&type=part`);
  const main = page.getByRole("main");
  await expect(main.getByText("To print one label, click it on the paper or find it with Search.")).toBeVisible();

  // A click chooses a label; Enter on another chooses that one instead.
  const card = (label: { location: { code: string }; part: string }) =>
    main.getByRole("button", { name: `Label ${label.location.code}, part ${label.part}` });
  await card(second).click();
  await expect(card(second)).toHaveAttribute("aria-pressed", "true");
  const bar = main.getByRole("region", { name: "Print label" });
  await expect(bar.locator("[data-labels-chosen]")).toHaveText(`Chosen label: part ${second.part} in ${second.location.code}`);
  await card(third).focus();
  await page.keyboard.press("Enter");
  await expect(card(third)).toHaveAttribute("aria-pressed", "true");
  await expect(card(second)).toHaveAttribute("aria-pressed", "false");

  // Copies outside 1 to 99 say why and disable Print label.
  const copies = bar.getByLabel("Copies");
  const printOne = bar.getByRole("button", { name: "Print label" });
  await copies.fill("0");
  await expect(bar.locator("[data-input-error-slot]")).toHaveText("Enter a whole number of copies from 1 to 99.");
  await expect(copies).toHaveAttribute("aria-invalid", "true");
  await expect(printOne).toHaveAttribute("aria-disabled", "true");
  await copies.fill("4");
  await expect(printOne).not.toHaveAttribute("aria-disabled", "true");

  // Print label fetches the labels again, then prints only the chosen label, 4 times.
  await page.evaluate(() => {
    const target = window as unknown as { __onePrints: string[][] };
    target.__onePrints = [];
    window.print = () => {
      const cards = [...document.querySelectorAll("[data-paper-one] [data-label]")];
      target.__onePrints.push(cards.map((el) => `${el.getAttribute("data-label")} ${el.getAttribute("data-label-part")}`));
    };
  });
  const fetched = page.waitForResponse(
    (response) => response.url().endsWith(`/api/plans/${planId}/labels`) && response.request().method() === "GET",
  );
  await printOne.click();
  await fetched;
  const one = `${third.location.code} ${third.part}`;
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __onePrints: string[][] }).__onePrints))
    .toEqual([[one, one, one, one]]);

  // In print media only the copies show, as part labels; the aisle's paper is hidden.
  await page.emulateMedia({ media: "print" });
  await expect(main.locator("[data-paper]")).toBeHidden();
  const printed = main.locator("[data-paper-one] [data-label]");
  await expect(printed).toHaveCount(4);
  await expect(printed.first()).toBeVisible();
  await expect(printed.first().locator("[data-label-part-number]")).toHaveText(third.part);
  await expect(bar).toBeHidden();

  // After printing, the page prints the aisle again.
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await expect(main.locator("[data-paper-one]")).toHaveCount(0);
  await expect(main.locator("[data-paper]")).toBeVisible();
  await page.emulateMedia({ media: "screen" });

  // Clear forgets the choice.
  await bar.getByRole("button", { name: "Clear" }).click();
  await expect(bar).toHaveCount(0);
  await expect(card(third)).toHaveAttribute("aria-pressed", "false");
});
