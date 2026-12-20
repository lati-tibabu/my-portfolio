import type { Metadata } from "next";
import Link from "next/link";
import { FiArrowUpRight, FiCheck, FiClock, FiTrash2 } from "react-icons/fi";
import { requirePersonalAdmin } from "../../lib/personalAuth";
import {
  followUpWaitingOn,
  isFollowUpStale,
  personalToday,
  priorityLevels,
  taskKinds,
} from "../../lib/personal/model";
import { listFollowUps, listProjects, listTasks } from "../../lib/personal/store";
import WorkspaceForm from "../components/WorkspaceForm";
import WorkspaceNav from "../components/WorkspaceNav";

export const metadata: Metadata = {
  title: "Tasks & Follow-ups",
  robots: { index: false, follow: false },
};

export const revalidate = 0;
export const dynamic = "force-dynamic";

export default async function PersonalFollowUpsPage({
  searchParams,
}: {
  searchParams: Promise<{ project?: string; waiting_on?: string; show?: string }>;
}) {
  const client = await requirePersonalAdmin();
  const params = await searchParams;
  const projectFilter = typeof params.project === "string" && params.project ? params.project : undefined;
  const waitingOnFilter =
    params.waiting_on === "me" || params.waiting_on === "them"
      ? params.waiting_on
      : undefined;
  const showDone = params.show === "all";
  const today = personalToday();

  const [{ tasks }, { follow_ups }, { projects }] = await Promise.all([
    listTasks(client, { projectId: projectFilter, limit: 150 }),
    listFollowUps(client, { waitingOn: waitingOnFilter, projectId: projectFilter, limit: 150 }),
    listProjects(client, { limit: 100 }),
  ]);

  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const visibleTasks = showDone ? tasks : tasks.filter((t) => t.status !== "done");
  const visibleFollowUps = showDone ? follow_ups : follow_ups.filter((f) => f.status !== "done");

  return (
    <div className="pw-shell">
      <WorkspaceNav />

      <div className="pw-head">
        <div>
          <h1 className="pw-title">Tasks & Follow-ups</h1>
          <p className="pw-subtitle">
            Track actionable tasks, appointments, and client threads waiting on you or them.
          </p>
        </div>
        <Link
          href={showDone ? "/personal/follow-ups" : "/personal/follow-ups?show=all"}
          className="pw-btn pw-btn-sm"
        >
          {showDone ? "Hide done" : "Show done too"}
        </Link>
      </div>

      {/* Filters */}
      <form action="/personal/follow-ups" className="pw-card mb-6 flex flex-wrap items-end gap-3">
        <label className="pw-label min-w-[180px] flex-1">
          Project
          <select name="project" defaultValue={projectFilter ?? ""} className="pw-select">
            <option value="">All projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </label>
        <label className="pw-label min-w-[160px]">
          Waiting on
          <select name="waiting_on" defaultValue={waitingOnFilter ?? ""} className="pw-select">
            <option value="">Anyone</option>
            {followUpWaitingOn.map((w) => (
              <option key={w} value={w}>
                {w === "me" ? "Me" : "Them"}
              </option>
            ))}
          </select>
        </label>
        {showDone && <input type="hidden" name="show" value="all" />}
        <button type="submit" className="pw-btn pw-btn-primary">
          Apply filters
        </button>
        {(projectFilter || waitingOnFilter) && (
          <Link href="/personal/follow-ups" className="pw-btn">
            Clear
          </Link>
        )}
      </form>

      <div className="pw-grid-2">
        {/* Tasks column */}
        <section className="pw-card" aria-labelledby="tasks-heading">
          <div className="pw-section-head">
            <h2 id="tasks-heading" className="pw-section-title">
              Tasks ({visibleTasks.length})
            </h2>
          </div>

          <details className="pw-details mb-4">
            <summary>+ Add task or reminder</summary>
            <WorkspaceForm action="createTask" resetOnSuccess>
              <div className="grid gap-2.5">
                <label className="pw-label">
                  Title
                  <input name="title" required className="pw-input" maxLength={200} />
                </label>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <label className="pw-label">
                    Type
                    <select name="kind" className="pw-select" defaultValue="task">
                      {taskKinds.map((k) => (
                        <option key={k} value={k}>
                          {k}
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
                    Due date
                    <input name="due_date" type="date" className="pw-input" />
                  </label>
                  <label className="pw-label">
                    Time (optional)
                    <input name="due_time" type="time" className="pw-input" />
                  </label>
                </div>
                <label className="pw-label">
                  Project (optional)
                  <select name="project_id" className="pw-select" defaultValue={projectFilter ?? ""}>
                    <option value="">None</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="pw-label">
                  Notes
                  <textarea name="notes" className="pw-textarea" maxLength={8000} />
                </label>
                <button type="submit" className="pw-btn pw-btn-primary">
                  Save task
                </button>
              </div>
            </WorkspaceForm>
          </details>

          {visibleTasks.length ? (
            <ul className="pw-list">
              {visibleTasks.map((task) => {
                const project = task.project_id ? projectMap.get(task.project_id) : null;
                const overdue = task.status !== "done" && task.due_date !== null && task.due_date < today;
                return (
                  <li key={task.id} id={`task-${task.id}`} className={`pw-row ${overdue ? "pw-row-alert" : ""}`}>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {task.kind !== "task" && <span className="pw-badge">{task.kind}</span>}
                        <span className="pw-badge">{task.priority}</span>
                        {overdue && <span className="pw-badge pw-badge-warn">Overdue</span>}
                        {task.due_date && (
                          <span className="pw-meta">
                            Due {task.due_date}
                            {task.due_time ? ` ${task.due_time.slice(0, 5)}` : ""}
                          </span>
                        )}
                        {project && (
                          <Link href={`/personal/projects/${project.id}`} className="pw-badge">
                            {project.title}
                          </Link>
                        )}
                      </div>
                      <p className={`mt-1.5 font-medium ${task.status === "done" ? "line-through text-[var(--color-on-surface-variant)]" : ""}`}>
                        {task.title}
                      </p>
                      {task.notes && <p className="pw-pre mt-1 text-[var(--color-on-surface-variant)]">{task.notes}</p>}
                      {task.note_slug && (
                        <Link href={`/notes/${task.note_slug}`} className="pw-meta mt-1 inline-flex items-center gap-1 hover:underline">
                          Note: {task.note_slug} <FiArrowUpRight size={12} aria-hidden="true" />
                        </Link>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <WorkspaceForm action="setTaskStatus" quiet>
                        <input type="hidden" name="id" value={task.id} />
                        <input type="hidden" name="status" value={task.status === "done" ? "todo" : "done"} />
                        <button type="submit" className="pw-btn pw-btn-sm">
                          <FiCheck size={12} aria-hidden="true" /> {task.status === "done" ? "Reopen" : "Done"}
                        </button>
                      </WorkspaceForm>
                      {task.status !== "done" && (
                        <WorkspaceForm action="snoozeTask" quiet>
                          <input type="hidden" name="id" value={task.id} />
                          <input type="hidden" name="days" value="1" />
                          <button type="submit" className="pw-btn pw-btn-sm">
                            <FiClock size={12} aria-hidden="true" /> +1d
                          </button>
                        </WorkspaceForm>
                      )}
                      <WorkspaceForm action="deleteTask" quiet confirm="Delete this task?">
                        <input type="hidden" name="id" value={task.id} />
                        <button type="submit" className="pw-btn pw-btn-sm" aria-label={`Delete task ${task.title}`}>
                          <FiTrash2 size={12} aria-hidden="true" />
                        </button>
                      </WorkspaceForm>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="pw-empty">No tasks here.</div>
          )}
        </section>

        {/* Client Follow-ups column */}
        <section className="pw-card" aria-labelledby="followups-heading">
          <div className="pw-section-head">
            <h2 id="followups-heading" className="pw-section-title">
              Client Follow-ups ({visibleFollowUps.length})
            </h2>
          </div>

          <details className="pw-details mb-4">
            <summary>+ Add client follow-up</summary>
            <WorkspaceForm action="createFollowUp" resetOnSuccess>
              <div className="grid gap-2.5">
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <label className="pw-label">
                    Client / contact
                    <input name="contact_name" required className="pw-input" maxLength={160} />
                  </label>
                  <label className="pw-label">
                    Topic
                    <input name="topic" className="pw-input" defaultValue="proposal" placeholder="proposal, invoice, question..." maxLength={80} />
                  </label>
                  <label className="pw-label">
                    Waiting on
                    <select name="waiting_on" className="pw-select" defaultValue="me">
                      <option value="me">Me</option>
                      <option value="them">Them</option>
                    </select>
                  </label>
                  <label className="pw-label">
                    Next follow-up date
                    <input name="next_follow_up_date" type="date" className="pw-input" />
                  </label>
                </div>
                <label className="pw-label">
                  Project (optional)
                  <select name="project_id" className="pw-select" defaultValue={projectFilter ?? ""}>
                    <option value="">None</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="pw-label">
                  Context
                  <textarea name="context" required className="pw-textarea" maxLength={4000} />
                </label>
                <label className="pw-label">
                  Draft reply (optional)
                  <textarea name="draft_reply" className="pw-textarea" maxLength={8000} />
                </label>
                <label className="pw-label">
                  Related URL (optional)
                  <input name="related_url" type="url" className="pw-input" placeholder="https://..." />
                </label>
                <button type="submit" className="pw-btn pw-btn-primary">
                  Save follow-up
                </button>
              </div>
            </WorkspaceForm>
          </details>

          {visibleFollowUps.length ? (
            <ul className="pw-list">
              {visibleFollowUps.map((item) => {
                const project = item.project_id ? projectMap.get(item.project_id) : null;
                const overdue =
                  item.status !== "done" &&
                  item.next_follow_up_date !== null &&
                  item.next_follow_up_date < today;
                const stale = isFollowUpStale(item, today);

                return (
                  <li
                    key={item.id}
                    id={`follow-up-${item.id}`}
                    className={`pw-row ${overdue || stale ? "pw-row-alert" : ""}`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium">{item.contact_name}</span>
                        <span className="pw-badge">{item.topic}</span>
                        <span className={`pw-badge ${item.waiting_on === "me" ? "pw-badge-solid" : ""}`}>
                          Waiting on {item.waiting_on}
                        </span>
                        {overdue && <span className="pw-badge pw-badge-warn">Overdue</span>}
                        {stale && <span className="pw-badge pw-badge-warn">Stale</span>}
                        {project && (
                          <Link href={`/personal/projects/${project.id}`} className="pw-badge">
                            {project.title}
                          </Link>
                        )}
                      </div>
                      <p className="pw-pre mt-1.5 text-[var(--color-on-surface-variant)]">{item.context}</p>
                      <div className="pw-meta mt-1.5 flex flex-wrap gap-3">
                        {item.next_follow_up_date && <span>Next: {item.next_follow_up_date}</span>}
                        {item.last_contacted_at && <span>Last contact: {item.last_contacted_at.slice(0, 10)}</span>}
                        {item.related_url && (
                          <a href={item.related_url} target="_blank" rel="noopener noreferrer" className="underline">
                            Link
                          </a>
                        )}
                      </div>
                      {item.draft_reply && (
                        <details className="pw-details mt-2">
                          <summary>Draft reply preview</summary>
                          <p className="pw-pre rounded-md border border-[var(--color-surface-border)] bg-[var(--color-surface-container-lowest)] p-3">
                            {item.draft_reply}
                          </p>
                        </details>
                      )}
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {item.status !== "done" && (
                          <>
                            <WorkspaceForm action="markFollowUpContacted" quiet>
                              <input type="hidden" name="id" value={item.id} />
                              <input type="hidden" name="next_days" value="3" />
                              <button type="submit" className="pw-btn pw-btn-sm">
                                Sent / pinged (+3d)
                              </button>
                            </WorkspaceForm>
                            <WorkspaceForm action="snoozeFollowUp" quiet>
                              <input type="hidden" name="id" value={item.id} />
                              <input type="hidden" name="days" value="2" />
                              <button type="submit" className="pw-btn pw-btn-sm">
                                +2d
                              </button>
                            </WorkspaceForm>
                          </>
                        )}
                        <WorkspaceForm action="setFollowUpStatus" quiet>
                          <input type="hidden" name="id" value={item.id} />
                          <input type="hidden" name="status" value={item.status === "done" ? "open" : "done"} />
                          <button type="submit" className="pw-btn pw-btn-sm">
                            <FiCheck size={12} aria-hidden="true" /> {item.status === "done" ? "Reopen" : "Done"}
                          </button>
                        </WorkspaceForm>
                        <WorkspaceForm action="deleteFollowUp" quiet confirm="Delete this follow-up?">
                          <input type="hidden" name="id" value={item.id} />
                          <button type="submit" className="pw-btn pw-btn-sm" aria-label={`Delete follow-up for ${item.contact_name}`}>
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
            <div className="pw-empty">No follow-ups here.</div>
          )}
        </section>
      </div>
    </div>
  );
}
