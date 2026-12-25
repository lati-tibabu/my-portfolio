import { cache } from "react";
import { notFound } from "next/navigation";
import { createServerSupabaseClient } from "./supabase/server";

/** Cached per request, so the layout and the page share one check. */
export const requirePersonalAdmin = cache(async () => {
  const supabase = await createServerSupabaseClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) notFound();

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", data.user.id)
    .maybeSingle();
  if (profile?.role !== "admin") notFound();

  return supabase;
});
