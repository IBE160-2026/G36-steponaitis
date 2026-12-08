"use client";

import { QueryClientProvider } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { type ReactNode, useLayoutEffect, useState } from "react";

import { PlanChangedDialogHost } from "@/components/common/plan-changed-dialog";
import { Toaster } from "@/components/common/toast";
import { applyKeyColours } from "@/lib/colours";
import { CommandsProvider } from "@/lib/commands";

import { createAppQueryClient } from "./query-client";

export function Providers({ children }: { children: ReactNode }) {
  const router = useRouter();
  // The boot script in the root layout set the stored Key colours before first paint; React's
  // development remount of <html> can drop them, so set the same values again (harmless in
  // production).
  useLayoutEffect(applyKeyColours, []);
  // Built once: the QueryCache hook closes over these effects.
  const [{ queryClient, effects }] = useState(() => createAppQueryClient(router));
  return (
    <QueryClientProvider client={queryClient}>
      <CommandsProvider effects={effects}>{children}</CommandsProvider>
      <Toaster />
      <PlanChangedDialogHost />
    </QueryClientProvider>
  );
}
