import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { NOTES_URL } from "./lib/noteLinks";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://latitibabu.com";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const host = (await headers()).get("host")?.split(":")[0].toLowerCase();
  const origin = host === new URL(NOTES_URL).hostname || host?.startsWith("notes.") ? NOTES_URL : siteUrl;
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/api"],
    },
    sitemap: `${origin}/sitemap.xml`,
    host: origin,
  };
}
