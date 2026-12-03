import Link from "next/link";
import { FiArrowUpRight, FiEdit3, FiImage, FiBox, FiMessageSquare, FiBarChart2 } from "react-icons/fi";
import type { BlogRecord, TabKey } from "../lib/types";

export default function StudioOverview({
  posts,
  products,
  graphics,
  testimonials,
  busy,
  loaded,
  isAdmin,
  onOpen,
  onEditDraft,
}: {
  posts: BlogRecord[];
  products: number;
  graphics: number;
  testimonials: number;
  busy: boolean;
  loaded: boolean;
  isAdmin: boolean;
  onOpen: (tab: TabKey) => void;
  onEditDraft: (draft: BlogRecord) => void;
}) {
  const drafts = posts.filter((post) => post.is_draft);
  const collections = [
    { tab: "blog", label: "Writing", count: posts.length, description: "Posts", icon: FiEdit3 },
    { tab: "marketplace", label: "Products", count: products, description: "Listings", icon: FiBox },
    { tab: "graphics", label: "Graphics", count: graphics, description: "Designs", icon: FiImage },
    { tab: "testimonials", label: "Testimonials", count: testimonials, description: "Entries", icon: FiMessageSquare },
  ] as const;

  return (
    <section aria-labelledby="studio-overview-title" className="studio-overview">
      <div className="studio-overview-intro">
        <div>
          <h2 id="studio-overview-title" className="font-heading">Portfolio overview</h2>
          <p>Manage your published work and pick up where you left off.</p>
        </div>
        <Link href="/">View portfolio <FiArrowUpRight aria-hidden /></Link>
      </div>
      <div className="studio-collections">
        {collections.map(({ tab, label, count, description, icon: Icon }) => (
          <button type="button" key={tab} onClick={() => onOpen(tab)} className="studio-collection">
            <span><Icon aria-hidden /> {label}</span>
            <strong>{loaded ? count : "—"}</strong>
            <small>{description}</small>
          </button>
        ))}
      </div>
      <div className="studio-overview-bottom">
        <section className="studio-drafts" aria-labelledby="studio-drafts-title">
          <div className="studio-drafts-heading">
            <h3 id="studio-drafts-title" className="font-heading">Blog drafts</h3>
            {loaded && <span>{drafts.length} {drafts.length === 1 ? "draft" : "drafts"}</span>}
          </div>
          {drafts.length > 0 ? (
            <ul>
              {drafts.slice(0, 4).map((draft) => (
                <li key={draft.id}>
                  <button type="button" onClick={() => onEditDraft(draft)}>
                    <FiEdit3 aria-hidden />
                    <span>{draft.title}</span>
                    <span className="studio-resume">Resume editing</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="studio-drafts-message">
              {loaded ? "You’re all caught up. New drafts will appear here." : busy ? "Loading drafts…" : "Drafts are unavailable."}
            </p>
          )}
          <button type="button" onClick={() => onOpen("blog")} className="studio-overview-link">Open blog manager</button>
        </section>
        {isAdmin && (
          <section className="studio-drafts studio-traffic">
            <FiBarChart2 size={24} aria-hidden />
            <h3 className="font-heading">Site traffic</h3>
            <p>See where readers come from and which pages they visit.</p>
            <Link href="/admin/analytics" className="studio-overview-link">Open analytics</Link>
          </section>
        )}
      </div>
    </section>
  );
}
