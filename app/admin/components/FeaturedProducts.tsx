import { MAX_FEATURED } from "../lib/featured";
import type { MarketplaceRecord } from "../lib/types";
import { Button } from "./ui";

/** The home page line-up, in the order visitors see it. */
export default function FeaturedProducts({
  items,
  busy,
  onChange,
}: {
  items: MarketplaceRecord[];
  busy: boolean;
  onChange: (ids: string[]) => void;
}) {
  const ids = items.map((item) => item.id);
  const move = (from: number, to: number) => {
    const next = [...ids];
    next.splice(to, 0, ...next.splice(from, 1));
    onChange(next);
  };

  return (
    <section aria-label="Featured on the home page" className="rounded-xl border border-[var(--color-surface-border)] p-4">
      <h3 className="text-sm font-semibold">Featured on the home page ({items.length}/{MAX_FEATURED})</h3>
      {items.length === 0 ? (
        <p className="mt-2 text-xs text-[var(--color-on-surface-variant)]">
          Nothing is featured yet, so the home page shows the {MAX_FEATURED} newest products. Use “Feature” on a product below.
        </p>
      ) : (
        <ol className="mt-3 space-y-2">
          {items.map((item, index) => (
            <li key={item.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--color-surface-border)] px-3 py-2">
              <span className="w-6 font-mono text-xs">{index + 1}</span>
              <span className="min-w-0 flex-1 truncate text-sm">{item.name}</span>
              <Button size="sm" disabled={busy || index === 0} aria-label={`Move ${item.name} up`} onClick={() => move(index, index - 1)}>↑</Button>
              <Button size="sm" disabled={busy || index === items.length - 1} aria-label={`Move ${item.name} down`} onClick={() => move(index, index + 1)}>↓</Button>
              <Button size="sm" disabled={busy} onClick={() => onChange(ids.filter((id) => id !== item.id))}>Remove</Button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
