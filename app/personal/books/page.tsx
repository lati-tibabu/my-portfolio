import type { Metadata } from "next";
import Link from "next/link";
import { FiArrowUpRight, FiBookOpen, FiCheck, FiTrash2 } from "react-icons/fi";
import { requirePersonalAdmin } from "../../lib/personalAuth";
import { readingKinds, readingStatuses } from "../../lib/personal/model";
import { listProjects, listReadingItems } from "../../lib/personal/store";
import WorkspaceForm from "../components/WorkspaceForm";
import WorkspaceNav from "../components/WorkspaceNav";

export const metadata: Metadata = {
  title: "Books & Learning",
  robots: { index: false, follow: false },
};

export const revalidate = 0;
export const dynamic = "force-dynamic";

export default async function PersonalBooksPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; kind?: string; project?: string }>;
}) {
  const client = await requirePersonalAdmin();
  const params = await searchParams;
  const status =
    params.status && (readingStatuses as readonly string[]).includes(params.status)
      ? (params.status as (typeof readingStatuses)[number])
      : undefined;
  const kind =
    params.kind && (readingKinds as readonly string[]).includes(params.kind)
      ? (params.kind as (typeof readingKinds)[number])
      : undefined;
  const projectId = typeof params.project === "string" && params.project ? params.project : undefined;

  const [{ items, total }, { projects }] = await Promise.all([
    listReadingItems(client, { status, kind, projectId, limit: 100 }),
    listProjects(client, { limit: 100 }),
  ]);
  const projectMap = new Map(projects.map((p) => [p.id, p]));

  return (
    <div className="pw-shell">
      <WorkspaceNav />

      <div className="pw-head">
        <div>
          <h1 className="pw-title">Books & Learning</h1>
          <p className="pw-subtitle">
            Reading queue for books, articles, and technical docs with practical takeaways.
          </p>
        </div>
        <span className="pw-badge">
          <FiBookOpen size={13} aria-hidden="true" /> {total} items
        </span>
      </div>

      <details className="pw-card pw-details mb-6">
        <summary>+ Add book, article, or doc</summary>
        <WorkspaceForm action="createReading" resetOnSuccess>
          <div className="grid gap-3 md:grid-cols-3">
            <label className="pw-label">
              Title
              <input name="title" required className="pw-input" maxLength={200} />
            </label>
            <label className="pw-label">
              Author / source
              <input name="author_source" className="pw-input" maxLength={160} />
            </label>
            <label className="pw-label">
              Kind
              <select name="kind" className="pw-select" defaultValue="book">
                {readingKinds.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </label>
            <label className="pw-label">
              Status
              <select name="status" className="pw-select" defaultValue="queued">
                {readingStatuses.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <label className="pw-label">
              Project (optional)
              <select name="project_id" className="pw-select" defaultValue={projectId ?? ""}>
                <option value="">None</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="pw-label">
              Linked note slug (optional)
              <input name="note_slug" className="pw-input" placeholder="my-reading-notes" />
            </label>
          </div>
          <label className="pw-label mt-3">
            URL (optional)
            <input name="url" type="url" className="pw-input" placeholder="https://..." />
          </label>
          <label className="pw-label mt-3">
            Summary
            <textarea name="summary" className="pw-textarea" maxLength={8000} />
          </label>
          <label className="pw-label mt-3">
            Practical takeaway / experiment to try
            <textarea name="practical_takeaway" className="pw-textarea" maxLength={4000} />
          </label>
          <div className="mt-3 flex justify-end">
            <button type="submit" className="pw-btn pw-btn-primary">
              Save reading item
            </button>
          </div>
        </WorkspaceForm>
      </details>

      <div className="mb-4 flex flex-wrap gap-2">
        <Link href="/personal/books" className={`pw-btn pw-btn-sm ${!status && !kind ? "pw-btn-primary" : ""}`}>
          All
        </Link>
        {readingStatuses.map((s) => (
          <Link
            key={s}
            href={`/personal/books?status=${s}`}
            className={`pw-btn pw-btn-sm ${status === s ? "pw-btn-primary" : ""}`}
          >
            {s}
          </Link>
        ))}
        <span className="mx-1 self-center text-[var(--color-surface-border)]">|</span>
        {readingKinds.map((k) => (
          <Link
            key={k}
            href={`/personal/books?kind=${k}`}
            className={`pw-btn pw-btn-sm ${kind === k ? "pw-btn-primary" : ""}`}
          >
            {k}
          </Link>
        ))}
      </div>

      {items.length ? (
        <ul className="pw-list">
          {items.map((item) => {
            const project = item.project_id ? projectMap.get(item.project_id) : null;
            return (
              <li key={item.id} id={`reading-${item.id}`} className="pw-card">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="pw-badge">{item.kind}</span>
                      <span className={`pw-badge ${item.status === "reading" ? "pw-badge-solid" : ""}`}>
                        {item.status}
                      </span>
                      {project && (
                        <Link href={`/personal/projects/${project.id}`} className="pw-badge">
                          {project.title}
                        </Link>
                      )}
                    </div>
                    <h2 className="mt-2 font-heading text-xl">{item.title}</h2>
                    {item.author_source && <p className="pw-meta">{item.author_source}</p>}
                    {item.summary && (
                      <p className="pw-pre mt-2 text-[var(--color-on-surface-variant)]">{item.summary}</p>
                    )}
                    {item.practical_takeaway && (
                      <div className="pw-card pw-card-muted mt-3">
                        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-on-surface-variant)]">
                          Practical takeaway / experiment
                        </p>
                        <p className="pw-pre mt-1">{item.practical_takeaway}</p>
                      </div>
                    )}
                    <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                      {item.url && (
                        <a href={item.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline">
                          Open source <FiArrowUpRight size={13} aria-hidden="true" />
                        </a>
                      )}
                      {item.note_slug && (
                        <Link href={`/notes/${item.note_slug}`} className="inline-flex items-center gap-1 underline">
                          Linked note <FiArrowUpRight size={13} aria-hidden="true" />
                        </Link>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {item.status !== "reading" && (
                      <WorkspaceForm action="setReadingStatus" quiet>
                        <input type="hidden" name="id" value={item.id} />
                        <input type="hidden" name="status" value="reading" />
                        <button type="submit" className="pw-btn pw-btn-sm">
                          Start reading
                        </button>
                      </WorkspaceForm>
                    )}
                    {item.status !== "finished" && (
                      <WorkspaceForm action="setReadingStatus" quiet>
                        <input type="hidden" name="id" value={item.id} />
                        <input type="hidden" name="status" value="finished" />
                        <button type="submit" className="pw-btn pw-btn-sm">
                          <FiCheck size={12} aria-hidden="true" /> Finish
                        </button>
                      </WorkspaceForm>
                    )}
                    <WorkspaceForm action="deleteReading" quiet confirm="Delete this reading item?">
                      <input type="hidden" name="id" value={item.id} />
                      <button type="submit" className="pw-btn pw-btn-sm" aria-label={`Delete ${item.title}`}>
                        <FiTrash2 size={12} aria-hidden="true" />
                      </button>
                    </WorkspaceForm>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="pw-empty">Your reading queue is empty for this filter.</div>
      )}
    </div>
  );
}
