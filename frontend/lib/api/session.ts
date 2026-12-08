"use client";

// GET /api/session (Story 1.7): the signed-in user, feature flags and the upload limit.

import { type QueryClient, useQuery } from "@tanstack/react-query";

import { parseErrorBody } from "@/lib/api/errors";
import type { components } from "@/lib/api/schema";

export type Session = components["schemas"]["Session"];

/** The query key of GET /api/session; invalidated after Create account (Story 9.1). */
export const SESSION_KEY = ["session"] as const;

export async function fetchSession(): Promise<Session> {
  const response = await fetch("/api/session");
  if (!response.ok) throw parseErrorBody(response.status, await response.text());
  return (await response.json()) as Session;
}

export function useSession() {
  return useQuery({ queryKey: SESSION_KEY, queryFn: fetchSession, staleTime: Infinity });
}

/**
 * After a successful Log in, Create account or Demo version (epic-9 retro item 80): set the cached
 * session's user to `user` at once, then refetch GET /api/session. A failed refetch keeps that
 * user, so the page guard lets the planner through instead of sending them back to Log in; a
 * successful one replaces the cache with the server's session. A session never read (a failed read)
 * stays unread.
 */
export function refreshSessionAs(queryClient: QueryClient, user: string): Promise<void> {
  queryClient.setQueryData<Session>(SESSION_KEY, (current) => (current ? { ...current, user } : current));
  return queryClient.invalidateQueries({ queryKey: SESSION_KEY });
}
