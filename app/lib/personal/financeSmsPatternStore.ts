import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { isFinanceSchemaMissing } from "./financeModel";
import {
  DEFAULT_SMS_PATTERNS,
  smsProviders,
  templateToPattern,
  type SmsPattern,
  type SmsPatternOptions,
} from "./financeSmsPatterns";

const TABLE = "personal_finance_sms_patterns";

export const isBuiltInSmsPattern = (key: string) => DEFAULT_SMS_PATTERNS.some((p) => p.key === key);

/** Patterns from the database; the built-in ones until the table exists. */
export async function loadSmsPatterns(client: SupabaseClient): Promise<{ patterns: SmsPattern[]; missing: boolean }> {
  const { data, error } = await client.from(TABLE).select("*").order("priority").order("key");
  if (error) {
    if (isFinanceSchemaMissing(error)) return { patterns: DEFAULT_SMS_PATTERNS, missing: true };
    throw new Error(error.message);
  }
  return { patterns: data?.length ? (data as SmsPattern[]) : DEFAULT_SMS_PATTERNS, missing: false };
}

export const smsPatternSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, "Enter a name.").max(120),
  provider: z.enum(smsProviders),
  action: z.enum(["transaction", "ignore"]),
  direction: z.enum(["in", "out"]).default("out"),
  category_slug: z.string().trim().min(1).max(80).default("uncategorized"),
  /** Either a template with {placeholders}, or a regular expression. */
  mode: z.enum(["template", "regex"]),
  source: z.string().trim().min(3, "Enter the message pattern.").max(2000),
  sample: z.string().trim().max(2000).default(""),
});

export function buildSmsPattern(input: z.infer<typeof smsPatternSchema>) {
  const pattern = input.mode === "template" ? templateToPattern(input.source) : input.source;
  try {
    new RegExp(pattern, "i");
  } catch {
    throw new Error("That regular expression is not valid.");
  }
  if (input.action === "transaction" && !pattern.includes("(?<amount>")) {
    throw new Error("Mark the amount with {amount}.");
  }
  return pattern;
}

export async function saveSmsPattern(client: SupabaseClient, input: z.infer<typeof smsPatternSchema>) {
  const pattern = buildSmsPattern(input);
  let options: SmsPatternOptions = {};
  if (input.id) {
    const { data, error } = await client.from(TABLE).select("options,action").eq("id", input.id).single();
    if (error) throw new Error(error.message);
    options = data.options as SmsPatternOptions;
  }
  const row = {
    name: input.name,
    provider: input.provider,
    action: input.action,
    direction: input.action === "transaction" ? input.direction : null,
    pattern,
    category_slug: input.category_slug,
    options: { ...options, template: input.mode === "template" ? input.source : undefined },
    sample: input.sample,
    updated_at: new Date().toISOString(),
  };
  const { error } = input.id
    ? await client.from(TABLE).update(row).eq("id", input.id)
    : // New patterns run before the built-in ones: they are added for messages those miss.
      await client.from(TABLE).insert({ ...row, key: `custom_${Date.now().toString(36)}`, priority: input.action === "ignore" ? 15 : 50 });
  if (error) throw new Error(error.message);
}

export async function setSmsPatternActive(client: SupabaseClient, id: string, active: boolean) {
  const { error } = await client.from(TABLE).update({ is_active: active, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) throw new Error(error.message);
}

export async function deleteSmsPattern(client: SupabaseClient, id: string) {
  const { data, error } = await client.from(TABLE).select("key").eq("id", id).single();
  if (error) throw new Error(error.message);
  if (isBuiltInSmsPattern(data.key)) throw new Error("Built-in patterns can be turned off, not deleted.");
  const removed = await client.from(TABLE).delete().eq("id", id);
  if (removed.error) throw new Error(removed.error.message);
}
