import type { MetadataRoute } from "next";
import { getServiceRoleClient } from "../admin/lib/server";
import { noteShareUrl } from "../lib/noteLinks";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const client = getServiceRoleClient();
  const entries: MetadataRoute.Sitemap = [];
  const pageSize = 1000;

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await client.from("notes")
      .select("share_token, share_name, updated_at")
      .not("share_token", "is", null)
      .contains("share_reader_options", { allowDiscovery: true })
      .order("id")
      .range(offset, offset + pageSize - 1);
    if (error) throw error;

    for (const note of data) {
      if (note.share_token) entries.push({
        url: noteShareUrl(note.share_token, note.share_name),
        lastModified: note.updated_at,
      });
    }

    if (data.length < pageSize) return entries;
  }
}
