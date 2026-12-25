import { supabaseBrowser } from "../../lib/supabase/browser";
import type { MarketplaceRecord } from "./types";

export const MAX_FEATURED = 6;

/** False until the featured-products migration has been run. */
export const supportsFeatured = (records: MarketplaceRecord[]) =>
  records.some((item) => typeof item.is_featured === "boolean");

export const featuredInOrder = (records: MarketplaceRecord[]) =>
  records
    .filter((item) => item.is_featured)
    .sort((a, b) => (a.featured_order ?? MAX_FEATURED) - (b.featured_order ?? MAX_FEATURED));

/** Makes `next` the featured list, numbered 1..n, and unfeatures anything dropped from it. */
export async function saveFeatured(previous: string[], next: string[]) {
  const set = async (id: string, order: number | null) => {
    const { error } = await supabaseBrowser
      .from("marketplace_items")
      .update({ is_featured: order !== null, featured_order: order })
      .eq("id", id);
    if (error) throw new Error(error.message);
  };
  // Remove first, so swapping one product for another never exceeds the limit.
  for (const id of previous.filter((id) => !next.includes(id))) await set(id, null);
  for (const [index, id] of next.entries()) await set(id, index + 1);
}
