import Link from "next/link";
import { FiArrowUpRight, FiBarChart2, FiBox, FiEdit3, FiImage, FiMessageSquare } from "react-icons/fi";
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
    { tab: "blog", label: "Blog posts", count: posts.length, Icon: FiEdit3 },
    { tab: "marketplace", label: "Products", count: products, Icon: FiBox },
    { tab: "graphics", label: "Graphics", count: graphics, Icon: FiImage },
    { tab: "testimonials", label: "Testimonials", count: testimonials, Icon: FiMessageSquare },
  ] as const;

  return (
    <>
      <section className="pa-panel" aria-labelledby="studio-collections">
        <h2 id="studio-collections" className="pw-kicker">Portfolio content</h2>
        <div className="pa-stats">
          {collections.map(({ tab, label, count, Icon }) => (
            <button type="button" key={tab} onClick={() => onOpen(tab)} className="pa-stat text-left">
              <Icon size={18} aria-hidden />
              <span className="pa-stat-value block">{loaded ? count : "—"}</span>
              <span className="pa-stat-label">{label}</span>
            </button>
          ))}
        </div>
      </section>

      <div className={isAdmin ? "pa-row pa-row-top" : "pa-row"}>
        <section aria-labelledby="studio-drafts-title">
          <div className="pa-section-head">
            <h2 id="studio-drafts-title">Blog drafts</h2>
            <button type="button" onClick={() => onOpen("blog")} className="pa-more">Open blog manager</button>
          </div>
          <div className="pa-card">
            {drafts.length > 0 ? (
              <ul>
                {drafts.slice(0, 4).map((draft) => (
                  <li key={draft.id} className="pa-person">
                    <button type="button" onClick={() => onEditDraft(draft)} className="studio-draft-row">
                      <span className="pa-avatar"><FiEdit3 size={16} aria-hidden /></span>
                      <span className="min-w-0 flex-1">
                        <strong className="break-words">{draft.title}</strong>
                        <small>Resume editing</small>
                      </span>
                      <FiArrowUpRight size={16} aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="pa-people-empty">
                {loaded ? "You’re all caught up. New drafts will appear here." : busy ? "Loading drafts…" : "Drafts are unavailable."}
              </p>
            )}
          </div>
        </section>
        {isAdmin && (
          <section aria-labelledby="studio-traffic-title">
            <div className="pa-section-head">
              <h2 id="studio-traffic-title">Site traffic</h2>
            </div>
            <div className="pw-card flex flex-col items-start gap-4">
              <span className="pa-avatar"><FiBarChart2 size={18} aria-hidden /></span>
              <p className="pw-meta">See where readers come from and which pages they visit.</p>
              <Link href="/admin/analytics" className="pw-btn pw-btn-sm">Open analytics <FiArrowUpRight aria-hidden /></Link>
            </div>
          </section>
        )}
      </div>
    </>
  );
}
