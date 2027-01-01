import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

/**
 * Bank logos addressed by content hash, so browsers and the Android app can
 * cache them forever. Public: a logo is not private and the hash is unguessable.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ hash: string }> }) {
  const { hash } = await params;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!/^[0-9a-f]{32}$/.test(hash) || !url || !key) return new Response(null, { status: 404 });

  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data } = await client.from("personal_finance_accounts").select("logo").eq("logo_hash", hash).limit(1);
  const match = /^data:(image\/(?:png|webp));base64,(.+)$/.exec((data?.[0]?.logo as string | undefined) ?? "");
  if (!match) return new Response(null, { status: 404 });

  return new Response(Buffer.from(match[2], "base64"), {
    headers: {
      "Content-Type": match[1],
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
