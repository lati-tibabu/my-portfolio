"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { FiSearch, FiBox, FiX } from "react-icons/fi";
import type { MarketplaceItem } from "../data/cms";
import ProductImage from "./ProductImage";

export default function ProductCatalog({
  items,
}: {
  items: MarketplaceItem[];
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All products");
  const [sort, setSort] = useState("featured");
  const categories = [
    "All products",
    ...new Set(items.map((item) => item.category).filter(Boolean)),
  ];
  const filtered = useMemo(() => {
    const results = items.filter(
      (item) =>
        (category === "All products" || category === item.category) &&
        `${item.name} ${item.description} ${item.category}`
          .toLowerCase()
          .includes(query.toLowerCase().trim()),
    );
    if (sort === "name") results.sort((a, b) => a.name.localeCompare(b.name));
    if (sort === "price")
      results.sort(
        (a, b) =>
          (Number(a.price.replace(/[^\d.]/g, "")) || 0) -
          (Number(b.price.replace(/[^\d.]/g, "")) || 0),
      );
    return results;
  }, [items, category, query, sort]);
  return (
    <section aria-label="Product catalog">
      <div className="catalog-bar">
        <div className="catalog-filters">
          {categories.map((name) => (
            <button key={name} type="button" aria-pressed={category === name} onClick={() => setCategory(name)}>
              {name}
            </button>
          ))}
        </div>
        <label className="catalog-search">
          <FiSearch aria-hidden />
          <input
            aria-label="Search products"
            placeholder="Find your next tool…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} aria-label="Clear product search">
              <FiX size={14} />
            </button>
          )}
        </label>
      </div>
      <div className="catalog-meta">
        <p role="status">
          {filtered.length} product{filtered.length === 1 ? "" : "s"}
        </p>
        <label>
          Sort by{" "}
          <select value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="featured">Newest</option>
            <option value="name">Name</option>
            <option value="price">Price: low to high</option>
          </select>
        </label>
      </div>
      <ul className="prod-grid">
        {filtered.map((item) => (
          <li key={item.slug}>
            <Link href={`/marketplace/${item.slug}`} className="prod-card">
              <div className="prod-image">
                <ProductImage src={item.coverImage} name={item.name} />
              </div>
              <div className="prod-copy">
                <span className="home-label">{[item.category, item.price].filter(Boolean).join(" · ")}</span>
                <h2>{item.name}</h2>
                <p>{item.description}</p>
                <span className="prod-arrow" aria-hidden="true">↗</span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
      {filtered.length === 0 && (
        <div className="catalog-empty">
          <FiBox size={32} aria-hidden />
          <h2>{items.length ? "No products found" : "Something useful is on the way"}</h2>
          <p>
            {items.length
              ? "Try another search or browse all categories."
              : "Apps, themes, and tools will appear here as they launch."}
          </p>
          {items.length ? (
            <button
              type="button"
              className="home-button"
              onClick={() => {
                setQuery("");
                setCategory("All products");
              }}
            >
              Clear filters
            </button>
          ) : (
            <Link className="home-button" href="/#contact">
              Discuss a custom solution
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
