import { notFound } from "next/navigation";
import { createServerSupabaseClient } from "./supabase/server";

export async function requirePersonalAdmin() {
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
}
