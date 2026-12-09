"use client";

// The page guard (Story 9.2, FR-40, AD-10): with FEATURE_AUTH on, every page but Log in and Create
// account (and, with FEATURE_DEMO on, the demo front page `/`, Story 9.6) needs a session. Mounted
// in app/layout.tsx around the shell, so a logged-out visitor never sees the toolbar, the launcher
// or plan data, and no plan query fires. While the session is pending nothing renders; a failed
// session read still renders the app (the API guard keeps the data protected). The page it sends to
// Log in (path and query) opens again after Log in (epic-9 retro item 80). On the public deployment
// (FEATURE_AUTH and FEATURE_DEMO on) the app always opens on the landing page `/`: the first page of
// a load that opens the app (a link, a typed address, a new tab or window, Back from another site, a
// reopened or restored tab) that is not `/`, Log in or Create account is replaced with `/`, signed
// in or not, and opens after Log in, Create account or Demo version. A reload, or a tab opened from
// an app page (same-origin referrer), keeps its page, and later pages of the load open as usual.

import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect } from "react";

import { type Session, useSession } from "@/lib/api/session";
import { sessionExpiry } from "@/lib/api/session-expiry";
import { FRONT_PAGE_HREF, isAuthPath, isFrontPagePath, LOGIN_HREF } from "@/lib/view-state/urls";

/** `front-page`: the fresh-open rule sends this first page of a load to the landing page `/`. */
export type GuardDecision = "render" | "wait" | "redirect" | "front-page";

export type GuardSession = { isPending: boolean; data?: Session };

/**
 * The first page of the document, for the fresh-open rule. `navigationType` is how the document
 * was loaded (`PerformanceNavigationTiming.type`: "navigate" for a link, a typed address, a new tab
 * or window; "back_forward" for Back from another site or a reopened or restored tab; "prerender";
 * "reload"; null when unknown). `fromApp` is true when the load came from an app page (its
 * `document.referrer` is same-origin: a tab opened from the app, a hard navigation mid-session).
 * `handled` is true once the rule has had its one chance in this document.
 */
export type FirstPage = { navigationType: string | null; fromApp: boolean; handled: boolean };

/** The rule never fires: no first page is given (e.g. a test of the other decisions). */
const NO_FIRST_PAGE: FirstPage = { navigationType: null, fromApp: false, handled: true };

/** Load types that open the app; a reload (or an unknown type) keeps its page. */
const OPENING_TYPES = new Set(["navigate", "back_forward", "prerender"]);

/** True when this first page opens the app: a load not from an app page, of an opening type. */
function opensTheApp(first: FirstPage): boolean {
  return !first.handled && !first.fromApp && first.navigationType !== null && OPENING_TYPES.has(first.navigationType);
}

/** What the guard does on `pathname` for this session state and (optionally) the load's first page. */
export function guardDecision(
  pathname: string,
  session: GuardSession,
  first: FirstPage = NO_FIRST_PAGE,
): GuardDecision {
  if (isAuthPath(pathname)) return "render";
  if (session.isPending) return "wait";
  // Opening the app always starts on the landing page (public deployment only).
  if (
    opensTheApp(first) &&
    session.data?.feature_auth === true &&
    session.data.feature_demo === true &&
    !isFrontPagePath(pathname)
  ) {
    return "front-page";
  }
  // The demo front page (Story 9.6, FR-50): `/` is public when FEATURE_DEMO is on.
  if (isFrontPagePath(pathname) && session.data?.feature_auth === true && session.data.feature_demo === true) {
    return "render";
  }
  if (session.data?.feature_auth && session.data.user == null) return "redirect";
  return "render";
}

/** Records the page a visitor without a session was sent away from (`SessionExpiry.remember`). */
export type GuardRecorder = { remember: (href: string) => void };

/**
 * Act on a decision: a visitor without a session is sent to Log in, and the first page of a fresh
 * load to the landing page `/` (replacing the page). `href` (the page's path and query), when
 * given, is recorded first, so Log in, Create account or Demo version opens it again (a deep link,
 * epic-9 retro item 80). The front page `/` is not recorded: after Log in it is the saved-plans
 * list anyway. The recorder skips auth pages and keeps the first page recorded.
 */
export function followGuard(
  decision: GuardDecision,
  router: { replace: (href: string) => void },
  href?: string,
  recorder: GuardRecorder = sessionExpiry,
): void {
  if (decision !== "redirect" && decision !== "front-page") return;
  if (href !== undefined && !isFrontPagePath(href.split(/[?#]/)[0])) recorder.remember(href);
  router.replace(decision === "front-page" ? FRONT_PAGE_HREF : LOGIN_HREF);
}

/** How this document was loaded (`FirstPage.navigationType`); null outside a browser. */
export function navigationType(): string | null {
  if (typeof performance === "undefined" || typeof performance.getEntriesByType !== "function") return null;
  const entry = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  return entry?.type ?? null;
}

/** True when the document was loaded from an app page (`document.referrer` is same-origin). */
export function cameFromApp(): boolean {
  if (typeof document === "undefined" || typeof location === "undefined" || document.referrer === "") return false;
  try {
    return new URL(document.referrer).origin === location.origin;
  } catch {
    return false;
  }
}

/**
 * The fresh-open rule's state for this document (module-level, so only a new document resets it).
 * `handled` turns true at the first decision that is not `wait`. `leavingFrom` is the page the rule
 * sent to `/` while that navigation is on its way: the page stays blank (no flash of it, no plan
 * query) until the path changes.
 */
export type FirstPageState = { handled: boolean; leavingFrom: string | null };

const firstPageState: FirstPageState = { handled: false, leavingFrom: null };

/** The load's first page as `guardDecision` sees it on `pathname`. */
export function firstPageOf(
  pathname: string,
  state: FirstPageState = firstPageState,
  type: string | null = navigationType(),
  fromApp: boolean = cameFromApp(),
): FirstPage {
  return { navigationType: type, fromApp, handled: state.handled && state.leavingFrom !== pathname };
}

/** Record what the guard decided on `pathname` (from its effect): the rule acts once per document. */
export function noteFirstPage(
  decision: GuardDecision,
  pathname: string,
  state: FirstPageState = firstPageState,
): void {
  if (state.leavingFrom !== null && state.leavingFrom !== pathname) state.leavingFrom = null;
  if (decision === "wait") return;
  if (decision === "front-page" && !state.handled) state.leavingFrom = pathname;
  state.handled = true;
}

/**
 * The page Log out is opening, if any. Log out marks the cached session logged out before it opens
 * its page (Log in, or the demo front page with FEATURE_DEMO on, Story 9.6), so for a moment the
 * guard sees a visitor without a session on the page being left. While this is set the guard does
 * not race Log out's navigation with its own redirect to Log in; it is cleared once that page opens,
 * or once `LEAVE_HOLD_MS` pass without it opening (an aborted navigation), after which the guard
 * redirects as usual. Session expiry never sets it, so a 401 still opens Log in. `lapsed` is true
 * from a hold's expiry until the guard next acts: the page being left is not a deep link, so that
 * redirect records nothing (epic-9 retro item 80).
 */
const leaving: { href: string | null; until: number; lapsed: boolean } = { href: null, until: 0, lapsed: false };

/**
 * How long Log out's navigation may take before the guard stops waiting for it. Long enough for a
 * slow load of the page being opened: a shorter hold sent a planner whose front page took over 5 s
 * to Log in instead. The page being left is blank meanwhile.
 */
export const LEAVE_HOLD_MS = 15_000;

/** Log out is about to open `href` (called just before it marks the session logged out). */
export function leaveTo(href: string, now: number = Date.now()): void {
  leaving.href = href;
  leaving.until = now + LEAVE_HOLD_MS;
  leaving.lapsed = false;
}

/** The ms left of a Log out hold, or 0 when none is in place (it ends on arrival or expiry). */
function holdLeft(pathname: string, now: number): number {
  if (leaving.href !== null && (pathname === leaving.href || now >= leaving.until)) {
    leaving.lapsed = pathname !== leaving.href;
    leaving.href = null;
  }
  return leaving.href === null ? 0 : leaving.until - now;
}

/**
 * Act on a decision unless Log out is on its way out: once its page is open, or the hold has run
 * out, the hold ends; until then a redirect is left to Log out. Returns the ms left of a hold that
 * is still in place (0 when none), so the caller can look again when it runs out. With `search`
 * (the page's query, "" for none) a redirect records `pathname + search` for after Log in, unless
 * it follows a Log out hold that ran out (the page Log out was leaving).
 */
export function followGuardAfterLogout(
  decision: GuardDecision,
  pathname: string,
  router: { replace: (href: string) => void },
  now: number = Date.now(),
  search?: string,
  recorder: GuardRecorder = sessionExpiry,
): number {
  if (holdLeft(pathname, now) > 0 && decision === "redirect") return holdLeft(pathname, now);
  const afterLapsedHold = leaving.lapsed;
  if (decision !== "wait") leaving.lapsed = false;
  const href = search === undefined || afterLapsedHold ? undefined : pathname + search;
  followGuard(decision, router, href, recorder);
  return holdLeft(pathname, now);
}

export function AuthGuard({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "";
  const session = useSession();
  const router = useRouter();
  const decision = guardDecision(pathname, session, firstPageOf(pathname));

  useEffect(() => {
    noteFirstPage(decision, pathname);
    // The query from the address bar, not `useSearchParams`: that would need a Suspense boundary
    // around the whole app (the guard is in the root layout). Effects run in the browser only.
    const follow = () => followGuardAfterLogout(decision, pathname, router, Date.now(), window.location.search);
    const left = follow();
    if (left === 0) return;
    // Log out's navigation may never arrive (aborted): look again once the hold runs out.
    const timer = setTimeout(follow, left);
    return () => clearTimeout(timer);
  }, [decision, pathname, router]);

  return decision === "render" ? children : null;
}
