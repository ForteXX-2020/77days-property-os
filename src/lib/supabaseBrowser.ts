"use client";

import { createBrowserClient } from "@supabase/ssr";
import { getRequiredEnv } from "@/lib/env";
import type { Database } from "@/types/supabase";

let browserClient: ReturnType<typeof createBrowserClient<Database>> | null =
  null;

export function createSupabaseBrowserClient() {
  if (!browserClient) {
    const env = getRequiredEnv();
    browserClient = createBrowserClient<Database>(
      env.supabaseUrl,
      env.supabaseKey
    );
  }

  return browserClient;
}
