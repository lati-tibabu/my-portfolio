import { createHash, randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

const TABLE = "personal_finance_device_tokens";
/** A key that is not renewed for this long stops working. The app renews weekly. */
const LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

function newToken() {
  const token = `fsk_${randomBytes(32).toString("base64url")}`;
  const now = Date.now();
  return {
    token,
    columns: {
      token_hash: hash(token),
      rotated_at: new Date(now).toISOString(),
      expires_at: new Date(now + LIFETIME_MS).toISOString(),
    },
  };
}

/** Create or replace the key for one device. The caller must already be a verified admin. */
export async function issueDeviceToken(
  client: SupabaseClient,
  device: { userId: string; deviceId: string; deviceName: string },
) {
  const next = newToken();
  const { error } = await client.from(TABLE).upsert(
    {
      user_id: device.userId,
      device_id: device.deviceId,
      device_name: device.deviceName,
      previous_token_hash: null,
      ...next.columns,
    },
    { onConflict: "device_id" },
  );
  if (error) throw new Error(error.message);
  return { token: next.token, expires_at: next.columns.expires_at };
}

/**
 * Returns the device row for a valid key, otherwise null.
 * The replaced key keeps working until the new one is first used, so a lost
 * rotation response cannot lock the phone out.
 */
export async function verifyDeviceToken(client: SupabaseClient, token: string) {
  if (!token.startsWith("fsk_")) return null;
  const digest = hash(token);
  const { data, error } = await client
    .from(TABLE)
    .select("id,user_id,token_hash,expires_at")
    .or(`token_hash.eq.${digest},previous_token_hash.eq.${digest}`)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data || Date.parse(data.expires_at) <= Date.now()) return null;

  const { data: profile } = await client.from("profiles").select("role").eq("id", data.user_id).maybeSingle();
  if (profile?.role !== "admin") return null;

  await client
    .from(TABLE)
    .update({
      last_used_at: new Date().toISOString(),
      ...(data.token_hash === digest ? { previous_token_hash: null } : {}),
    })
    .eq("id", data.id);
  return { id: data.id as string, tokenHash: data.token_hash as string, presentedHash: digest };
}

export type VerifiedDevice = NonNullable<Awaited<ReturnType<typeof verifyDeviceToken>>>;

export async function rotateDeviceToken(client: SupabaseClient, device: VerifiedDevice) {
  const next = newToken();
  const { data, error } = await client
    .from(TABLE)
    .update({ ...next.columns, previous_token_hash: device.presentedHash })
    .eq("id", device.id)
    // Only one of two concurrent rotations may win.
    .eq("token_hash", device.tokenHash)
    .select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) return null;
  return { token: next.token, expires_at: next.columns.expires_at };
}

export async function revokeDeviceToken(client: SupabaseClient, device: VerifiedDevice) {
  const { error } = await client.from(TABLE).delete().eq("id", device.id);
  if (error) throw new Error(error.message);
}
