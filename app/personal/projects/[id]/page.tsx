import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FiArrowLeft, FiArrowUpRight, FiCheck, FiTrash2 } from "react-icons/fi";
import { requirePersonalAdmin } from "../../../lib/personalAuth";
import {
  isFollowUpStale,
  personalToday,
  priorityLevels,
  projectHealths,
  projectKinds,
  projectStatuses,
  projectUpdateKinds,
} from "../../../lib/personal/model";
import { getProject } from "../../../lib/personal/store";
import { loadProjectFinanceSummary } from "../../../lib/personal/financeUpgradesStore";
import { FinancePrivacyToggleButton, MaskedAmount } from "../../components/FinanceGlanceCard";
import WorkspaceForm from "../../components/WorkspaceForm";

export const metadata: Metadata = {
  title: "Project detail",
  robots: { index: false, follow: false },
};

export const revalidate = 0;
export const dynamic = "force-dynamic";

export default async function PersonalProjectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const client = await requirePersonalAdmin();
  const { id } = await params;
  const data = await getProject(client, id);
  if (!data) notFound();

  const { project, milestones, updates, tasks, follow_ups, linked_notes, reading_items } = data;
  const projectFinance = await loadProjectFinanceSummary(client, project.id);
  const today = personalToday();
  const completedMilestones = milestones.filter((m) => m.done).length;

  return (
    <div className="pw-shell">
      <Link href="/personal/projects" className="pw-meta mb-4 inline-flex items-center gap-1.5 hover:underline">
        <FiArrowLeft size={14} aria-hidden="true" /> All projects
      </Link>

      <div className="pw-head">
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            <span className="pw-badge">{project.kind}</span>
            <span className="pw-badge pw-badge-solid">{project.status.replace("_", " ")}</span>
            {project.health !== "on_track" && (
              <span className="pw-badge pw-badge-warn">{project.health.replace("_", " ")}</span>
            )}
            <span className="pw-badge">Priority: {project.priority}</span>
            <span className="pw-badge font-mono">{project.slug}</span>
          </div>
          <h1 className="pw-title">{project.title}</h1>
          {project.client_name && (
            <p className="pw-subtitle">Client: {project.client_name}</p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {project.repo_url && (
            <a href={project.repo_url} target="_blank" rel="noopener noreferrer" className="pw-btn pw-btn-sm">
              Repo <FiArrowUpRight size={13} aria-hidden="true" />
            </a>
          )}
          {project.live_url && (
            <a href={project.live_url} target="_blank" rel="noopener noreferrer" className="pw-btn pw-btn-sm">
              Live <FiArrowUpRight size={13} aria-hidden="true" />
            </a>
          )}
          {project.docs_url && (
            <a href={project.docs_url} target="_blank" rel="noopener noreferrer" className="pw-btn pw-btn-sm">
              Docs <FiArrowUpRight size={13} aria-hidden="true" />
            </a>
          )}
        </div>
      </div>

      {project.next_action && (
        <div className="pw-card pw-card-muted mb-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-on-surface-variant)]">
            Next action
          </p>
          <p className="mt-1 text-base font-medium">{project.next_action}</p>
        </div>
      )}

      <details className="pw-card pw-details mb-6">
        <summary>Edit project status, scope & links</summary>
        <WorkspaceForm action="updateProject">
          <input type="hidden" name="id" value={project.id} />
          <div className="grid gap-3 md:grid-cols-3">
            <label className="pw-label">
              Title
              <input name="title" defaultValue={project.title} required className="pw-input" maxLength={160} />
            </label>
            <label className="pw-label">
              Kind
              <select name="kind" defaultValue={project.kind} className="pw-select">
                {projectKinds.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </label>
            <label className="pw-label">
              Client
              <input name="client_name" defaultValue={project.client_name ?? ""} className="pw-input" maxLength={120} />
            </label>
            <label className="pw-label">
              Status
              <select name="status" defaultValue={project.status} className="pw-select">
                {projectStatuses.map((s) => (
                  <option key={s} value={s}>
                    {s.replace("_", " ")}
                  </option>
                ))}
              </select>
            </label>
            <label className="pw-label">
              Health
              <select name="health" defaultValue={project.health} className="pw-select">
                {projectHealths.map((h) => (
                  <option key={h} value={h}>
                    {h.replace("_", " ")}
                  </option>
                ))}
              </select>
            </label>
            <label className="pw-label">
              Priority
              <select name="priority" defaultValue={project.priority} className="pw-select">
                {priorityLevels.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
            <label className="pw-label">
              Target date
              <input name="target_date" type="date" defaultValue={project.target_date ?? ""} className="pw-input" />
            </label>
            <label className="pw-label md:col-span-2">
              Next action
              <input name="next_action" defaultValue={project.next_action} className="pw-input" maxLength={500} />
            </label>
            <label className="pw-label">
              Repo URL
              <input name="repo_url" type="url" defaultValue={project.repo_url ?? ""} className="pw-input" />
            </label>
            <label className="pw-label">
              Live URL
              <input name="live_url" type="url" defaultValue={project.live_url ?? ""} className="pw-input" />
            </label>
            <label className="pw-label">
              Docs URL
              <input name="docs_url" type="url" defaultValue={project.docs_url ?? ""} className="pw-input" />
            </label>
          </div>
          <label className="pw-label mt-3">
            Linked note slugs (comma-separated)
            <input
              name="linked_note_slugs"
              defaultValue={(project.linked_note_slugs ?? []).join(", ")}
              className="pw-input"
              placeholder="architecture-spec, client-kickoff"
            />
          </label>
          <label className="pw-label mt-3">
            Summary / scope
            <textarea name="summary" defaultValue={project.summary} className="pw-textarea" maxLength={8000} />
          </label>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <button type="submit" className="pw-btn pw-btn-primary">
              Save project
            </button>
          </div>
        </WorkspaceForm>
        <div className="mt-3 border-t border-[var(--color-surface-border)] pt-3">
          <WorkspaceForm action="deleteProject" confirm="Delete this project and its milestones/updates? Linked tasks and follow-ups will remain.">
            <input type="hidden" name="id" value={project.id} />
            <button type="submit" className="pw-btn pw-btn-sm">
              <FiTrash2 size={13} aria-hidden="true" /> Delete project
            </button>
          </WorkspaceForm>
        </div>
      </details>

      {project.summary && (
        <section className="pw-card mb-6">
          <h2 className="pw-section-title mb-2">Summary / Scope</h2>
          <p className="pw-pre text-[var(--color-on-surface-variant)]">{project.summary}</p>
        </section>
      )}

      <div className="pw-grid-2">
        {/* Milestones */}
        <section className="pw-card">
          <div className="pw-section-head">
            <h2 className="pw-section-title">Milestones</h2>
            <span className="pw-meta">
              {completedMilestones}/{milestones.length} done
            </span>
          </div>
          {milestones.length ? (
            <ul className="pw-list mb-4">
              {milestones.map((m) => (
                <li key={m.id} className="pw-row">
                  <div className="min-w-0 flex-1">
                    <p className={`text-sm font-medium ${m.done ? "line-through text-[var(--color-on-surface-variant)]" : ""}`}>
                      {m.title}
                    </p>
                    {m.due_date && <p className="pw-meta">Due {m.due_date}</p>}
                  </div>
                  <div className="flex gap-1.5">
                    <WorkspaceForm action="toggleMilestone" quiet>
                      <input type="hidden" name="id" value={m.id} />
                      <input type="hidden" name="done" value={m.done ? "false" : "true"} />
                      <button type="submit" className="pw-btn pw-btn-sm">
                        <FiCheck size={12} aria-hidden="true" /> {m.done ? "Undo" : "Done"}
                      </button>
                    </WorkspaceForm>
                    <WorkspaceForm action="deleteMilestone" quiet>
                      <input type="hidden" name="id" value={m.id} />
                      <button type="submit" className="pw-btn pw-btn-sm" aria-label={`Delete milestone ${m.title}`}>
                        <FiTrash2 size={12} aria-hidden="true" />
                      </button>
                    </WorkspaceForm>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="pw-meta mb-4">No milestones yet.</p>
          )}
          <WorkspaceForm action="addMilestone" resetOnSuccess>
            <input type="hidden" name="project_id" value={project.id} />
            <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
              <input name="title" required className="pw-input" placeholder="Add milestone..." maxLength={200} />
              <input name="due_date" type="date" className="pw-input" />
              <button type="submit" className="pw-btn pw-btn-primary">
                Add
              </button>
            </div>
          </WorkspaceForm>
        </section>

        {/* Recent updates */}
        <section className="pw-card">
          <div className="pw-section-head">
            <h2 className="pw-section-title">Activity & Updates</h2>
            <span className="pw-meta">{updates.length} entries</span>
          </div>
          <WorkspaceForm action="addProjectUpdate" resetOnSuccess className="mb-4">
            <input type="hidden" name="project_id" value={project.id} />
            <div className="flex flex-col gap-2">
              <div className="flex gap-2">
                <select name="kind" className="pw-select !w-36" defaultValue="update">
                  {projectUpdateKinds.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
                <input name="body" required className="pw-input flex-1" placeholder="Log a status update or decision..." maxLength={4000} />
              </div>
              <div className="flex justify-end">
                <button type="submit" className="pw-btn pw-btn-primary pw-btn-sm">
                  Log update
                </button>
              </div>
            </div>
          </WorkspaceForm>
          {updates.length ? (
            <ul className="pw-list">
              {updates.map((u) => (
                <li key={u.id} className="pw-row">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="pw-badge">{u.kind}</span>
                      <span className="pw-meta">{u.created_at.slice(0, 10)}</span>
                    </div>
                    <p className="pw-pre mt-1.5">{u.body}</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="pw-meta">No activity logged yet.</p>
          )}
        </section>

        {/* Linked tasks */}
        <section className="pw-card">
          <div className="pw-section-head">
            <h2 className="pw-section-title">Tasks</h2>
            <Link href={`/personal/follow-ups?project=${project.id}`} className="pw-meta hover:underline">
              Open full list →
            </Link>
          </div>
          {tasks.length ? (
            <ul className="pw-list mb-4">
              {tasks.map((t) => (
                <li key={t.id} className={`pw-row ${t.status !== "done" && t.due_date && t.due_date < today ? "pw-row-alert" : ""}`}>
                  <div className="min-w-0 flex-1">
                    <p className={`text-sm font-medium ${t.status === "done" ? "line-through text-[var(--color-on-surface-variant)]" : ""}`}>
                      {t.title}
                    </p>
                    <p className="pw-meta">
                      {t.status} {t.due_date ? `· Due ${t.due_date}` : ""}
                    </p>
                  </div>
                  <WorkspaceForm action="setTaskStatus" quiet>
                    <input type="hidden" name="id" value={t.id} />
                    <input type="hidden" name="status" value={t.status === "done" ? "todo" : "done"} />
                    <button type="submit" className="pw-btn pw-btn-sm">
                      {t.status === "done" ? "Reopen" : "Done"}
                    </button>
                  </WorkspaceForm>
                </li>
              ))}
            </ul>
          ) : (
            <p className="pw-meta mb-4">No linked tasks yet.</p>
          )}
          <WorkspaceForm action="createTask" resetOnSuccess>
            <input type="hidden" name="project_id" value={project.id} />
            <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
              <input name="title" required className="pw-input" placeholder="Add task for this project..." maxLength={200} />
              <input name="due_date" type="date" className="pw-input" />
              <button type="submit" className="pw-btn pw-btn-primary">
                Add
              </button>
            </div>
          </WorkspaceForm>
        </section>

        {/* Linked follow-ups */}
        <section className="pw-card">
          <div className="pw-section-head">
            <h2 className="pw-section-title">Client Follow-ups</h2>
            <span className="pw-meta">{follow_ups.length} items</span>
          </div>
          {follow_ups.length ? (
            <ul className="pw-list">
              {follow_ups.map((f) => {
                const stale = isFollowUpStale(f, today);
                return (
                  <li key={f.id} className={`pw-row ${stale ? "pw-row-alert" : ""}`}>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-medium">{f.contact_name}</span>
                        <span className="pw-badge">{f.topic}</span>
                        <span className="pw-badge">Waiting on {f.waiting_on}</span>
                        {stale && <span className="pw-badge pw-badge-warn">Stale</span>}
                      </div>
                      <p className="pw-meta mt-1">{f.context}</p>
                    </div>
                    <WorkspaceForm action="setFollowUpStatus" quiet>
                      <input type="hidden" name="id" value={f.id} />
                      <input type="hidden" name="status" value={f.status === "done" ? "open" : "done"} />
                      <button type="submit" className="pw-btn pw-btn-sm">
                        {f.status === "done" ? "Reopen" : "Done"}
                      </button>
                    </WorkspaceForm>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="pw-meta">No client follow-ups linked to this project.</p>
          )}
        </section>
      </div>

      {(linked_notes.length > 0 || reading_items.length > 0) && (
        <div className="pw-grid-2 mt-4">
          {linked_notes.length > 0 && (
            <section className="pw-card">
              <h2 className="pw-section-title mb-3">Linked Notes</h2>
              <ul className="pw-list">
                {linked_notes.map((n) => (
                  <li key={n.id} className="pw-row">
                    <Link href={`/notes/${n.slug}`} className="text-sm font-medium hover:underline">
                      {n.title}
                    </Link>
                    <span className="pw-meta">{n.updated_at.slice(0, 10)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {reading_items.length > 0 && (
            <section className="pw-card">
              <h2 className="pw-section-title mb-3">Linked Reading</h2>
              <ul className="pw-list">
                {reading_items.map((r) => (
                  <li key={r.id} className="pw-row">
                    <div>
                      <p className="text-sm font-medium">{r.title}</p>
                      <p className="pw-meta">
                        {r.kind} · {r.status}
                      </p>
                    </div>
                    <Link href="/personal/books" className="pw-btn pw-btn-sm">
                      Open
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {projectFinance.available && (projectFinance.transactions.length > 0 || projectFinance.receivables.length > 0) && (
        <section className="pw-card mt-4" aria-labelledby="proj-finance">
          <div className="pw-section-head">
            <h2 id="proj-finance" className="pw-section-title">Linked finances</h2>
            <div className="flex items-center gap-2">
              <FinancePrivacyToggleButton />
              <Link href="/personal/finance" className="pw-meta hover:underline">Open Finance →</Link>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-4 mb-4">
            <div>
              <p className="pw-meta">Received</p>
              <p className="text-lg font-bold"><MaskedAmount value={projectFinance.income_total} currency={projectFinance.currency} /></p>
            </div>
            <div>
              <p className="pw-meta">Expenses</p>
              <p className="text-lg font-bold"><MaskedAmount value={projectFinance.expense_total} currency={projectFinance.currency} /></p>
            </div>
            <div>
              <p className="pw-meta">Net</p>
              <p className="text-lg font-bold"><MaskedAmount value={projectFinance.net} currency={projectFinance.currency} signed /></p>
            </div>
            <div>
              <p className="pw-meta">Open owed</p>
              <p className="text-lg font-bold"><MaskedAmount value={projectFinance.receivable_open_total} currency={projectFinance.currency} /></p>
            </div>
          </div>
          {projectFinance.transactions.length > 0 && (
            <ul className="pw-list">
              {projectFinance.transactions.slice(0, 8).map((tx) => (
                <li key={tx.id} className="pw-row">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate">{tx.counterparty || tx.description || tx.category_slug}</p>
                    <p className="pw-meta">{tx.tx_date} · {tx.category_slug}</p>
                  </div>
                  <p className="text-sm font-semibold">
                    <MaskedAmount value={tx.direction === "in" ? tx.amount : -tx.amount} currency={projectFinance.currency} signed />
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
