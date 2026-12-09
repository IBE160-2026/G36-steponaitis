// The app's QueryClient and its error effects (AD-12). Not under `lib/`: the effects use the toast
// and the plan-changed dialog from `components/`.

import { QueryCache, QueryClient } from "@tanstack/react-query";

import { askPlanChanged } from "@/components/common/plan-changed-dialog";
import { showToast } from "@/components/common/toast";
import { type QueryErrorEffects, queryErrorHandler } from "@/lib/api/query-errors";
import { type Session, SESSION_KEY } from "@/lib/api/session";
import { sessionExpiry } from "@/lib/api/session-expiry";
import { LOGIN_HREF, planIdOfPath } from "@/lib/view-state/urls";

/**
 * The app's QueryClient and the effects it shares with the command flow (AD-12), built once per
 * app by `Providers`. A module of its own, not the component's, so a test can check the wiring:
 * the QueryCache hook scoped by query key, and the plan on screen read from the address bar
 * (epic-6 retro item 50).
 */
export function createAppQueryClient(
  router: { replace: (href: string) => void },
  notify: (message: string) => void = showToast,
): { queryClient: QueryClient; effects: QueryErrorEffects } {
  // The same effects for failed GETs and failed commands: toast, then navigate. They reach the
  // QueryClient through the variable built after them (read only when an effect runs).
  const shared: QueryErrorEffects = {
    notify: (m) => notify(m),
    navigate: (h) => router.replace(h),
    // A 401 (Story 9.3, FR-40): remember this page and the user who was logged in (read before
    // it is cleared; Story 16.0), set the cached session to logged out (as Log out does, so the
    // guard hides plan data at once) and open Log in. Resolves after Log in.
    sessionExpired: () => {
      const user = client.getQueryData<Session>(SESSION_KEY)?.user ?? null;
      const restored = sessionExpiry.expire(window.location.pathname + window.location.search, user);
      client.setQueryData<Session>(SESSION_KEY, (current) => (current ? { ...current, user: null } : current));
      router.replace(LOGIN_HREF);
      return restored;
    },
    // Someone else saved the plan (FR-41): Reload plan or Keep going, asked in a dialog.
    planChanged: askPlanChanged,
    // The plan in the address bar now: a late 404 for a plan the planner has left is ignored.
    planOnScreen: () => planIdOfPath(window.location.pathname),
  };
  // A 401 GET once the cached session is already logged out (Log out, or an expiry already on its
  // way to Log in) changes nothing: the guard sends a guarded page to Log in, and a public page
  // stays. Without this, a query that refetched as Log out cleared the cache (the saved-plans list
  // still mounted) answered 401 on the demo front page Log out had opened, and Log in opened instead.
  // Commands keep `shared`: they wait on the expiry's promise for Log in.
  const queries: QueryErrorEffects = {
    ...shared,
    sessionExpired: () => {
      const session = client.getQueryData<Session>(SESSION_KEY);
      if (session?.feature_auth === true && session.user == null) return Promise.resolve("other-user");
      return shared.sessionExpired();
    },
  };
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
    // One shared hook for every GET (AD-12): a deleted plan on screen goes back to the
    // saved-plans list, an ended session to Log in.
    queryCache: new QueryCache({ onError: queryErrorHandler(queries) }),
  });
  return { queryClient: client, effects: shared };
}
