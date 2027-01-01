import type { Metadata } from "next";
import Link from "next/link";
import { FiArrowUpRight, FiCheck, FiClock, FiFilm } from "react-icons/fi";
import { requirePersonalAdmin } from "../../lib/personalAuth";
import { buildTodayBrief } from "../../lib/personal/store";
import { loadFinanceCrossWorkspaceSnapshot } from "../../lib/personal/financeUpgradesStore";
import { FinancePrivacyToggleButton, MaskedAmount } from "../components/FinanceGlanceCard";
import PersonalBreadcrumb from "../components/PersonalBreadcrumb";
import WorkspaceForm from "../components/WorkspaceForm";

export const metadata: Metadata = {
  title: "Today",
  robots: { index: false, follow: false },
};

export const revalidate = 0;
export const dynamic = "force-dynamic";

export default async function PersonalTodayPage() {
  const client = await requirePersonalAdmin();
  const [brief, finance] = await Promise.all([
    buildTodayBrief(client),
    loadFinanceCrossWorkspaceSnapshot(client),
  ]);

  return (
    <div className="pw-shell">
      <PersonalBreadcrumb items={[{ label: "Today" }]} />
      <div className="pw-head">
        <div>
          <p className="pw-kicker">Workspace</p>
          <h1 className="pw-title">Today</h1>
          <p className="pw-subtitle">{brief.today} · Addis Ababa</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="pw-badge">{brief.tasks_due.length} tasks due</span>
          <span className="pw-badge">{brief.follow_ups_due.length} follow-ups</span>
          <span className="pw-badge">{brief.inbox_open_count} inbox open</span>
        </div>
      </div>

      {/* Quick capture right at the top */}
      <section className="pw-card mb-6" aria-labelledby="today-capture">
        <div className="pw-section-head">
          <h2 id="today-capture" className="pw-section-title">
            Quick capture
          </h2>
          <Link href="/personal/inbox" className="pw-meta hover:underline">
            Open inbox ({brief.inbox_open_count}) →
          </Link>
        </div>
        <WorkspaceForm action="captureInbox" resetOnSuccess>
          <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
            <input
              name="raw_text"
              required
              className="pw-input"
              placeholder="Dump a rough thought, link, or client message into Inbox..."
              maxLength={12000}
            />
            <button type="submit" className="pw-btn pw-btn-primary">
              Capture
            </button>
          </div>
        </WorkspaceForm>
      </section>

      <div className="pw-grid-2">
        {/* Tasks due / overdue */}
        <section className="pw-card">
          <div className="pw-section-head">
            <h2 className="pw-section-title">Tasks due & overdue</h2>
            <Link href="/personal/follow-ups" className="pw-meta hover:underline">
              All tasks →
            </Link>
          </div>
          {brief.tasks_due.length ? (
            <ul className="pw-list">
              {brief.tasks_due.map((task) => (
                <li key={task.id} className={`pw-row ${task.is_overdue ? "pw-row-alert" : ""}`}>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {task.is_overdue && <span className="pw-badge pw-badge-warn">Overdue</span>}
                      <span className="pw-badge">{task.priority}</span>
                      {task.project_title && task.project_id && (
                        <Link href={`/personal/projects/${task.project_id}`} className="pw-badge">
                          {task.project_title}
                        </Link>
                      )}
                    </div>
                    <p className="mt-1 font-medium">{task.title}</p>
                    {task.due_date && (
                      <p className="pw-meta">
                        Due {task.due_date}
                        {task.due_time ? ` · ${task.due_time.slice(0, 5)}` : ""}
                      </p>
                    )}
                  </div>
                  <div className="flex gap-1.5">
                    <WorkspaceForm action="setTaskStatus" quiet>
                      <input type="hidden" name="id" value={task.id} />
                      <input type="hidden" name="status" value="done" />
                      <button type="submit" className="pw-btn pw-btn-sm">
                        <FiCheck size={12} aria-hidden="true" /> Done
                      </button>
                    </WorkspaceForm>
                    <WorkspaceForm action="snoozeTask" quiet>
                      <input type="hidden" name="id" value={task.id} />
                      <input type="hidden" name="days" value="1" />
                      <button type="submit" className="pw-btn pw-btn-sm">
                        <FiClock size={12} aria-hidden="true" /> +1d
                      </button>
                    </WorkspaceForm>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="pw-empty">Nothing overdue or due today.</div>
          )}
        </section>

        {/* Client follow-ups */}
        <section className="pw-card">
          <div className="pw-section-head">
            <h2 className="pw-section-title">Client follow-ups</h2>
            <Link href="/personal/follow-ups" className="pw-meta hover:underline">
              Manage →
            </Link>
          </div>
          {brief.follow_ups_due.length ? (
            <ul className="pw-list">
              {brief.follow_ups_due.map((f) => (
                <li key={f.id} className={`pw-row ${f.is_overdue || f.is_stale ? "pw-row-alert" : ""}`}>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-medium">{f.contact_name}</span>
                      <span className={`pw-badge ${f.waiting_on === "me" ? "pw-badge-solid" : ""}`}>
                        Waiting on {f.waiting_on}
                      </span>
                      {f.is_overdue && <span className="pw-badge pw-badge-warn">Overdue</span>}
                      {f.is_stale && <span className="pw-badge pw-badge-warn">Stale</span>}
                      {f.project_title && f.project_id && (
                        <Link href={`/personal/projects/${f.project_id}`} className="pw-badge">
                          {f.project_title}
                        </Link>
                      )}
                    </div>
                    <p className="pw-meta mt-1">{f.context}</p>
                    {f.draft_reply && (
                      <details className="pw-details mt-2">
                        <summary>Draft reply</summary>
                        <p className="pw-pre rounded-md border border-[var(--color-surface-border)] bg-[var(--color-surface-container-lowest)] p-2.5">
                          {f.draft_reply}
                        </p>
                      </details>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="pw-empty">No follow-ups need action today.</div>
          )}
        </section>

        {/* Projects needing attention */}
        <section className="pw-card">
          <div className="pw-section-head">
            <h2 className="pw-section-title">Projects needing attention</h2>
            <Link href="/personal/projects" className="pw-meta hover:underline">
              All projects →
            </Link>
          </div>
          {brief.projects_needing_attention.length ? (
            <ul className="pw-list">
              {brief.projects_needing_attention.map((project) => {
                const pastTarget = project.target_date !== null && project.target_date < brief.today;
                return (
                  <li key={project.id} className="pw-row pw-row-alert">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link href={`/personal/projects/${project.id}`} className="font-medium hover:underline">
                          {project.title}
                        </Link>
                        <span className="pw-badge">{project.status}</span>
                        {pastTarget && <span className="pw-badge pw-badge-warn">Past target</span>}
                        {!project.next_action.trim() && (
                          <span className="pw-badge pw-badge-warn">No next action</span>
                        )}
                      </div>
                      {project.next_action && <p className="pw-meta mt-1">Next: {project.next_action}</p>}
                    </div>
                    <Link href={`/personal/projects/${project.id}`} className="pw-btn pw-btn-sm">
                      Open <FiArrowUpRight size={12} aria-hidden="true" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="pw-empty">All active projects have clear next actions.</div>
          )}
        </section>

        {/* Open inbox items */}
        <section className="pw-card">
          <div className="pw-section-head">
            <h2 className="pw-section-title">Inbox waiting for triage</h2>
            <Link href="/personal/inbox" className="pw-meta hover:underline">
              Triage all ({brief.inbox_open_count}) →
            </Link>
          </div>
          {brief.inbox_open_items.length ? (
            <ul className="pw-list">
              {brief.inbox_open_items.slice(0, 5).map((item) => (
                <li key={item.id} className="pw-row">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="pw-badge">{item.source}</span>
                      {item.suggested_destination && (
                        <span className="pw-badge pw-badge-solid">
                          Suggested: {item.suggested_destination}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-sm font-medium truncate">
                      {item.title || item.suggested_title || item.raw_text.slice(0, 90)}
                    </p>
                  </div>
                  <Link href="/personal/inbox" className="pw-btn pw-btn-sm">
                    Review
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="pw-empty">Inbox zero.</div>
          )}
        </section>

        {/* Tonight's / upcoming movie sessions */}
        <section className="pw-card">
          <div className="pw-section-head">
            <h2 className="pw-section-title flex items-center gap-2">
              <FiFilm size={16} aria-hidden="true" /> Movie schedule
            </h2>
            <Link href="/personal/movies/tracker" className="pw-meta hover:underline">
              Tracker →
            </Link>
          </div>
          {brief.movie_sessions.length ? (
            <ul className="pw-list">
              {brief.movie_sessions.map((session) => (
                <li key={`${session.project_id}-${session.movie_id}`} className="pw-row">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="pw-badge">
                        {session.date === brief.today ? "Tonight" : session.date} · {session.time}
                      </span>
                      <span className="pw-meta">
                        {session.completed_this_period}/{session.goal} this {session.period}
                      </span>
                    </div>
                    <Link
                      href={`/personal/movies/${session.movie_id}`}
                      className="mt-1 block font-medium hover:underline"
                    >
                      {session.movie_title}
                    </Link>
                    <p className="pw-meta">{session.project_title}</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="pw-empty">No upcoming movie sessions scheduled.</div>
          )}
        </section>

        {/* Upcoming appointments / reminders */}
        <section className="pw-card">
          <div className="pw-section-head">
            <h2 className="pw-section-title">Upcoming appointments & reminders</h2>
          </div>
          {brief.upcoming_slots.length ? (
            <ul className="pw-list">
              {brief.upcoming_slots.map((slot) => (
                <li key={slot.id} className="pw-row">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="pw-badge">{slot.kind}</span>
                      <span className="pw-meta">
                        {slot.due_date}
                        {slot.due_time ? ` · ${slot.due_time.slice(0, 5)}` : ""}
                      </span>
                      {slot.project_title && <span className="pw-badge">{slot.project_title}</span>}
                    </div>
                    <p className="mt-1 font-medium">{slot.title}</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="pw-empty">No upcoming appointments or reminders.</div>
          )}
        </section>
      </div>

      {finance.available && (
        <section className="pw-card mt-6" aria-labelledby="today-finance">
          <div className="pw-section-head">
            <h2 id="today-finance" className="pw-section-title">Money due today &amp; overdue</h2>
            <div className="flex items-center gap-2">
              <FinancePrivacyToggleButton />
              <Link href="/personal/finance" className="pw-meta hover:underline">
                Open Finance →
              </Link>
            </div>
          </div>

          {finance.due_today_or_overdue.length === 0 &&
          finance.overdue_receivables.length === 0 &&
          finance.overdue_payables.length === 0 ? (
            <div className="pw-empty">No bills, plans, or debts overdue today.</div>
          ) : (
            <ul className="pw-list">
              {finance.due_today_or_overdue.map((ev) => (
                <li key={ev.key} className="pw-row pw-row-alert">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="pw-badge pw-badge-warn">{ev.daysAway < 0 ? `${Math.abs(ev.daysAway)}d overdue` : "Due today"}</span>
                      <span className="pw-badge">{ev.kind}</span>
                    </div>
                    <p className="mt-1 font-medium">{ev.title}</p>
                  </div>
                  <p className="font-semibold">
                    <MaskedAmount value={ev.amount} currency={finance.currency} />
                  </p>
                </li>
              ))}
              {finance.overdue_receivables.map((r) => (
                <li key={r.id} className="pw-row">
                  <div className="min-w-0 flex-1">
                    <span className="pw-badge pw-badge-warn">Owed to me · overdue</span>
                    <p className="mt-1 font-medium">{r.person}{r.reason ? ` — ${r.reason}` : ""}</p>
                  </div>
                  <p className="font-semibold">
                    <MaskedAmount value={r.remaining} currency={r.currency} />
                  </p>
                </li>
              ))}
              {finance.overdue_payables.map((p) => (
                <li key={p.id} className="pw-row pw-row-alert">
                  <div className="min-w-0 flex-1">
                    <span className="pw-badge pw-badge-warn">I owe · overdue</span>
                    <p className="mt-1 font-medium">{p.person}{p.reason ? ` — ${p.reason}` : ""}</p>
                  </div>
                  <p className="font-semibold">
                    <MaskedAmount value={p.remaining} currency={p.currency} />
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
