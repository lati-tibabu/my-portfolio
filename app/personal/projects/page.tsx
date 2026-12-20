import type { Metadata } from "next";
import Link from "next/link";
import { FiArrowUpRight, FiFolder } from "react-icons/fi";
import { requirePersonalAdmin } from "../../lib/personalAuth";
import {
  personalToday,
  priorityLevels,
  projectHealths,
  projectKinds,
  projectStatuses,
} from "../../lib/personal/model";
import { listProjects } from "../../lib/personal/store";
import WorkspaceForm from "../components/WorkspaceForm";
import WorkspaceNav from "../components/WorkspaceNav";

export const metadata: Metadata = {
  title: "Projects",
  robots: { index: false, follow: false },
};

export const revalidate = 0;
export const dynamic = "force-dynamic";

export default async function PersonalProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string; status?: string }>;
}) {
  const client = await requirePersonalAdmin();
  const params = await searchParams;
  const kind =
    params.kind && (projectKinds as readonly string[]).includes(params.kind)
      ? (params.kind as (typeof projectKinds)[number])
      : undefined;
  const status =
    params.status && (projectStatuses as readonly string[]).includes(params.status)
      ? (params.status as (typeof projectStatuses)[number])
      : undefined;

  const { projects, total } = await listProjects(client, { kind, status, limit: 100 });
  const today = personalToday();

  return (
    <div className="pw-shell">
      <WorkspaceNav />

      <div className="pw-head">
        <div>
          <h1 className="pw-title">Projects</h1>
          <p className="pw-subtitle">
            Lightweight tracking for client work, personal builds, and internal systems.
          </p>
        </div>
        <span className="pw-badge">
          <FiFolder size={13} aria-hidden="true" /> {total} projects
        </span>
      </div>

      <details className="pw-card pw-details mb-6">
        <summary>+ New project</summary>
        <WorkspaceForm action="createProject">
          <div className="grid gap-3 md:grid-cols-3">
            <label className="pw-label">
              Title
              <input name="title" required className="pw-input" placeholder="e.g. Acme Odoo 18 Migration" maxLength={160} />
            </label>
            <label className="pw-label">
              Kind
              <select name="kind" className="pw-select" defaultValue="client">
                {projectKinds.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </label>
            <label className="pw-label">
              Client name (optional)
              <input name="client_name" className="pw-input" placeholder="Acme Corp" maxLength={120} />
            </label>
            <label className="pw-label">
              Status
              <select name="status" className="pw-select" defaultValue="active">
                {projectStatuses.map((s) => (
                  <option key={s} value={s}>
                    {s.replace("_", " ")}
                  </option>
                ))}
              </select>
            </label>
            <label className="pw-label">
              Health
              <select name="health" className="pw-select" defaultValue="on_track">
                {projectHealths.map((h) => (
                  <option key={h} value={h}>
                    {h.replace("_", " ")}
                  </option>
                ))}
              </select>
            </label>
            <label className="pw-label">
              Priority
              <select name="priority" className="pw-select" defaultValue="medium">
                {priorityLevels.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
            <label className="pw-label">
              Target date
              <input name="target_date" type="date" className="pw-input" />
            </label>
            <label className="pw-label md:col-span-2">
              Next action
              <input name="next_action" className="pw-input" placeholder="One concrete next step" maxLength={500} />
            </label>
          </div>
          <label className="pw-label mt-3">
            Summary / scope
            <textarea name="summary" className="pw-textarea" maxLength={8000} />
          </label>
          <div className="mt-3 flex justify-end">
            <button type="submit" className="pw-btn pw-btn-primary">
              Create project
            </button>
          </div>
        </WorkspaceForm>
      </details>

      <div className="mb-4 flex flex-wrap gap-2">
        <Link href="/personal/projects" className={`pw-btn pw-btn-sm ${!kind && !status ? "pw-btn-primary" : ""}`}>
          All
        </Link>
        {projectKinds.map((k) => (
          <Link
            key={k}
            href={`/personal/projects?kind=${k}`}
            className={`pw-btn pw-btn-sm ${kind === k ? "pw-btn-primary" : ""}`}
          >
            {k}
          </Link>
        ))}
        <span className="mx-1 self-center text-[var(--color-surface-border)]">|</span>
        {projectStatuses.map((s) => (
          <Link
            key={s}
            href={`/personal/projects?status=${s}`}
            className={`pw-btn pw-btn-sm ${status === s ? "pw-btn-primary" : ""}`}
          >
            {s.replace("_", " ")}
          </Link>
        ))}
      </div>

      {projects.length ? (
        <div className="pw-grid-2">
          {projects.map((project) => {
            const pastTarget =
              project.target_date !== null &&
              project.target_date < today &&
              project.status !== "completed" &&
              project.status !== "archived";
            const missingAction =
              !project.next_action.trim() &&
              (project.status === "active" || project.status === "waiting");

            return (
              <Link
                key={project.id}
                href={`/personal/projects/${project.id}`}
                className={`pw-card block transition-colors hover:border-[var(--color-electric-blue)] ${
                  pastTarget || project.health !== "on_track" ? "pw-row-alert" : ""
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="pw-badge">{project.kind}</span>
                      <span className="pw-badge">{project.status.replace("_", " ")}</span>
                      {project.health !== "on_track" && (
                        <span className="pw-badge pw-badge-warn">{project.health.replace("_", " ")}</span>
                      )}
                      {pastTarget && <span className="pw-badge pw-badge-warn">Past target</span>}
                    </div>
                    <h2 className="mt-2 font-heading text-xl">{project.title}</h2>
                    {project.client_name && (
                      <p className="pw-meta mt-0.5">{project.client_name}</p>
                    )}
                  </div>
                  <FiArrowUpRight size={18} className="shrink-0" aria-hidden="true" />
                </div>

                {project.next_action ? (
                  <p className="mt-3 text-sm">
                    <strong>Next:</strong> {project.next_action}
                  </p>
                ) : missingAction ? (
                  <p className="mt-3 text-sm text-[var(--color-on-surface-variant)]">
                    No next action set yet.
                  </p>
                ) : null}

                <div className="pw-meta mt-3 flex flex-wrap gap-3">
                  <span>Priority: {project.priority}</span>
                  {project.target_date && <span>Target: {project.target_date}</span>}
                  <span>Updated: {project.updated_at.slice(0, 10)}</span>
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="pw-empty">No projects match this filter.</div>
      )}
    </div>
  );
}
