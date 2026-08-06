"use server";

import { redirect } from "next/navigation";
import { createSupabaseClient } from "@/lib/supabaseClient";

export async function logout() {
  const supabase = createSupabaseClient();
  await supabase.auth.signOut();
  redirect("/login");
}
