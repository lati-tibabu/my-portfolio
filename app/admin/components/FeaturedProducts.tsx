import { FiArrowDown, FiArrowUp, FiStar, FiX } from "react-icons/fi";
import { MAX_FEATURED } from "../lib/featured";
import type { MarketplaceRecord } from "../lib/types";
import { Button } from "./ui";

export default function FeaturedProducts({ items, busy, onChange }: {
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
    <section id="featured-products" tabIndex={-1} aria-labelledby="featured-products-title" className="pw-card studio-featured">
      <div className="pw-section-head">
        <FiStar size={18} aria-hidden />
        <h2 id="featured-products-title" className="pw-section-title">Homepage lineup</h2>
        <span className="pw-badge" aria-label={`${items.length} of ${MAX_FEATURED} featured slots used`}>
          {items.length}/{MAX_FEATURED}
        </span>
      </div>
      {items.length === 0 ? (
        <p className="pw-meta">The homepage shows the {MAX_FEATURED} newest products. Use Feature to choose your own lineup.</p>
      ) : (
        <>
          <p className="pw-meta">Listed in the order visitors see them.</p>
          <ol className="studio-featured-list">
            {items.map((item, index) => (
              <li key={item.id}>
                <span className="studio-featured-position" aria-hidden>{index + 1}</span>
                <span className="studio-featured-name">{item.name}</span>
                <div className="studio-featured-actions">
                  <Button size="sm" disabled={busy || index === 0} aria-label={`Move ${item.name} up`} onClick={() => move(index, index - 1)}><FiArrowUp aria-hidden /></Button>
                  <Button size="sm" disabled={busy || index === items.length - 1} aria-label={`Move ${item.name} down`} onClick={() => move(index, index + 1)}><FiArrowDown aria-hidden /></Button>
                  <Button size="sm" disabled={busy} aria-label={`Remove ${item.name} from the homepage`} onClick={() => onChange(ids.filter((id) => id !== item.id))}><FiX aria-hidden /></Button>
                </div>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
