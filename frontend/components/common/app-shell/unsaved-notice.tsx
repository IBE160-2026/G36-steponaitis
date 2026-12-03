"use client";

// Says that typed input was not saved once the planner has left the page that holds it (FR-18,
// decided 2026-12-03). On every path change it takes the entries that pages registered in
// `lib/unsaved` for another path and shows each as a toast with its way back. It watches the path,
// not clicks, so links, the launcher (`router.push`) and the browser's Back and Forward are all
// covered. Renders nothing.

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

import { showToast, type ToastOptions } from "@/components/common/toast";
import { takeLeftUnsaved } from "@/lib/unsaved";

export type UnsavedNotify = (message: string, options: ToastOptions) => void;

/** Toasts every unsaved entry whose page is not at `pathname`; the action navigates back to it. */
export function notifyLeftUnsaved(pathname: string, notify: UnsavedNotify, navigate: (path: string) => void): void {
  for (const entry of takeLeftUnsaved(pathname)) {
    notify(entry.message, { action: { label: entry.actionLabel, onClick: () => navigate(entry.path) } });
  }
}

export function UnsavedNotice() {
  const pathname = usePathname();
  const router = useRouter();
  useEffect(() => {
    if (pathname) notifyLeftUnsaved(pathname, showToast, (path) => router.push(path));
  }, [pathname, router]);
  return null;
}
