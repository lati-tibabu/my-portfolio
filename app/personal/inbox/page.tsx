import type { Metadata } from "next";
import Link from "next/link";
import { FiArchive, FiArrowUpRight, FiCheck, FiInbox, FiRotateCcw } from "react-icons/fi";
import { requirePersonalAdmin } from "../../lib/personalAuth";
import { inboxDestinations, inboxStatuses } from "../../lib/personal/model";
import { listInboxItems, listProjects } from "../../lib/personal/store";
import WorkspaceForm from "../components/WorkspaceForm";
import WorkspaceNav from "../components/WorkspaceNav";

export const metadata: Metadata = {
  title: "Inbox",
  robots: { index: false, follow: false },
};

export const revalidate = 0;
export const dynamic = "force-dynamic";

const destinationLabels: Record<(typeof inboxDestinations)[number], string> = {
  task: "Task",
  follow_up: "Follow-up",
  project: "Project",
  movie: "Movie",
  book: "Book / Doc",
  note: "Note",
};

export default async function PersonalInboxPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const client = await requirePersonalAdmin();
  const params = await searchParams;
  const activeStatus =
    params.status && (inboxStatuses as readonly string[]).includes(params.status)
      ? (params.status as (typeof inboxStatuses)[number])
      : "open";

  const [{ items, total }, { projects }] = await Promise.all([
    listInboxItems(client, { status: activeStatus, limit: 100 }),
    listProjects(client, { limit: 100 }),
  ]);
  const projectMap = new Map(projects.map((p) => [p.id, p]));

  return (
    <div className="pw-shell">
      <WorkspaceNav />

      <div className="pw-head">
        <div>
          <h1 className="pw-title">Inbox</h1>
          <p className="pw-subtitle">
            Capture rough thoughts, links, or pasted client messages. Triage manually or let your agent suggest a destination.
          </p>
        </div>
        <span className="pw-badge">
          <FiInbox size={13} aria-hidden="true" /> {total} {activeStatus}
        </span>
      </div>

      <section className="pw-card mb-6" aria-labelledby="capture-heading">
        <h2 id="capture-heading" className="pw-section-title mb-3">
          Quick capture
        </h2>
        <WorkspaceForm action="captureInbox" resetOnSuccess>
          <div className="grid gap-3 md:grid-cols-3">
            <label className="pw-label">
              Title (optional)
              <input name="title" className="pw-input" placeholder="e.g. Acme Odoo invoice question" maxLength={200} />
            </label>
            <label className="pw-label">
              URL (optional)
              <input name="url" type="url" className="pw-input" placeholder="https://..." maxLength={2048} />
            </label>
            <label className="pw-label">
              Source
              <input name="source" className="pw-input" defaultValue="manual" placeholder="email, whatsapp, telegram..." maxLength={80} />
            </label>
          </div>
          <label className="pw-label mt-3">
            Raw thought or pasted client message
            <textarea
              name="raw_text"
              required
              className="pw-textarea"
              placeholder="Paste the message, link context, or rough idea..."
              maxLength={12000}
            />
          </label>
          <div className="mt-3 flex justify-end">
            <button type="submit" className="pw-btn pw-btn-primary">
              Capture to inbox
            </button>
          </div>
        </WorkspaceForm>
      </section>

      <div className="mb-4 flex flex-wrap gap-2">
        {inboxStatuses.map((status) => (
          <Link
            key={status}
            href={`/personal/inbox?status=${status}`}
            className={`pw-btn pw-btn-sm ${activeStatus === status ? "pw-btn-primary" : ""}`}
          >
            {status.charAt(0).toUpperCase() + status.slice(1)}
          </Link>
        ))}
      </div>

      {items.length ? (
        <ul className="pw-list">
          {items.map((item) => {
            const suggestedProject = item.suggested_project_id
              ? projectMap.get(item.suggested_project_id)
              : null;

            return (
              <li key={item.id} className="pw-card">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="pw-badge">{item.source}</span>
                      <span className="pw-meta">{item.created_at.slice(0, 10)}</span>
                      {item.suggested_destination && (
                        <span className="pw-badge pw-badge-solid">
                          Suggested: {destinationLabels[item.suggested_destination]}
                        </span>
                      )}
                      {suggestedProject && (
                        <Link href={`/personal/projects/${suggestedProject.id}`} className="pw-badge">
                          Project: {suggestedProject.title}
                        </Link>
                      )}
                      {item.suggested_due_date && (
                        <span className="pw-badge">Due: {item.suggested_due_date}</span>
                      )}
                    </div>
                    <h3 className="mt-2 font-heading text-lg">
                      {item.title || item.suggested_title || "Untitled capture"}
                    </h3>
                    <p className="pw-pre mt-1.5 text-[var(--color-on-surface-variant)]">
                      {item.raw_text}
                    </p>
                    {item.url && (
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 inline-flex items-center gap-1 text-sm underline"
                      >
                        {item.url} <FiArrowUpRight size={13} aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </div>

                {(item.suggested_next_action || item.triage_rationale || item.suggested_draft_reply) && (
                  <div className="pw-card pw-card-muted mt-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-on-surface-variant)]">
                      Agent triage suggestion
                    </p>
                    {item.suggested_next_action && (
                      <p className="mt-1 text-sm">
                        <strong>Next action:</strong> {item.suggested_next_action}
                      </p>
                    )}
                    {item.triage_rationale && (
                      <p className="mt-1 text-sm text-[var(--color-on-surface-variant)]">
                        {item.triage_rationale}
                      </p>
                    )}
                    {item.suggested_draft_reply && (
                      <details className="pw-details mt-2">
                        <summary>Draft reply preview</summary>
                        <p className="pw-pre rounded-md border border-[var(--color-surface-border)] bg-[var(--color-surface-container-lowest)] p-3">
                          {item.suggested_draft_reply}
                        </p>
                      </details>
                    )}
                  </div>
                )}

                {item.status === "triaged" && item.converted_url && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="pw-badge pw-badge-solid">
                      <FiCheck size={12} aria-hidden="true" /> Converted to {item.converted_type}
                    </span>
                    <Link href={item.converted_url} className="pw-btn pw-btn-sm">
                      Open created item <FiArrowUpRight size={13} aria-hidden="true" />
                    </Link>
                  </div>
                )}

                {item.status === "open" && (
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--color-surface-border)] pt-3">
                    {item.suggested_destination && (
                      <WorkspaceForm action="convertInbox" quiet>
                        <input type="hidden" name="id" value={item.id} />
                        <input type="hidden" name="destination" value={item.suggested_destination} />
                        <button type="submit" className="pw-btn pw-btn-primary pw-btn-sm">
                          <FiCheck size={13} aria-hidden="true" /> Accept: {destinationLabels[item.suggested_destination]}
                        </button>
                      </WorkspaceForm>
                    )}
                    {inboxDestinations
                      .filter((dest) => dest !== item.suggested_destination)
                      .map((dest) => (
                        <WorkspaceForm key={dest} action="convertInbox" quiet>
                          <input type="hidden" name="id" value={item.id} />
                          <input type="hidden" name="destination" value={dest} />
                          <button type="submit" className="pw-btn pw-btn-sm">
                            → {destinationLabels[dest]}
                          </button>
                        </WorkspaceForm>
                      ))}
                    <WorkspaceForm action="setInboxStatus" quiet className="ml-auto">
                      <input type="hidden" name="id" value={item.id} />
                      <input type="hidden" name="status" value="archived" />
                      <button type="submit" className="pw-btn pw-btn-sm">
                        <FiArchive size={13} aria-hidden="true" /> Archive
                      </button>
                    </WorkspaceForm>
                  </div>
                )}

                {item.status !== "open" && (
                  <div className="mt-3 flex justify-end">
                    <WorkspaceForm action="setInboxStatus" quiet>
                      <input type="hidden" name="id" value={item.id} />
                      <input type="hidden" name="status" value="open" />
                      <button type="submit" className="pw-btn pw-btn-sm">
                        <FiRotateCcw size={13} aria-hidden="true" /> Reopen
                      </button>
                    </WorkspaceForm>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="pw-empty">
          No {activeStatus} inbox items right now.
        </div>
      )}
    </div>
  );
}
