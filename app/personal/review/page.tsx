import type { Metadata } from "next";
import Link from "next/link";
import { FiCalendar } from "react-icons/fi";
import { requirePersonalAdmin } from "../../lib/personalAuth";
import { addDaysToDate, personalDateSchema, personalToday, weekStartForDate } from "../../lib/personal/model";
import { buildWeeklyReviewContext, listWeeklyReviews } from "../../lib/personal/store";
import { loadWeeklyFinanceSnapshot } from "../../lib/personal/financeUpgradesStore";
import { FinancePrivacyToggleButton, MaskedAmount } from "../components/FinanceGlanceCard";
import PersonalBreadcrumb from "../components/PersonalBreadcrumb";
import WorkspaceForm from "../components/WorkspaceForm";

export const metadata: Metadata = {
  title: "Weekly Review",
  robots: { index: false, follow: false },
};

export const revalidate = 0;
export const dynamic = "force-dynamic";

export default async function PersonalReviewPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string }>;
}) {
  const client = await requirePersonalAdmin();
  const params = await searchParams;
  const parsedWeek = personalDateSchema.safeParse(params.week);
  const selectedWeek = parsedWeek.success
    ? weekStartForDate(parsedWeek.data)
    : weekStartForDate(personalToday());

  const [context, { reviews }, money] = await Promise.all([
    buildWeeklyReviewContext(client, selectedWeek),
    listWeeklyReviews(client, { limit: 12 }),
    loadWeeklyFinanceSnapshot(client, selectedWeek),
  ]);

  const existing = context.existing_review;
  const prevWeek = addDaysToDate(selectedWeek, -7);
  const nextWeek = addDaysToDate(selectedWeek, 7);

  return (
    <div className="pw-shell">
      <PersonalBreadcrumb items={[{ label: "Weekly review" }]} />
      <div className="pw-head">
        <div>
          <p className="pw-kicker">Workspace</p>
          <h1 className="pw-title">Weekly Review</h1>
          <p className="pw-subtitle">
            {context.week_start} to {context.week_end}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/personal/review?week=${prevWeek}`} className="pw-btn pw-btn-sm">
            ← Prev week
          </Link>
          <Link href={`/personal/review?week=${nextWeek}`} className="pw-btn pw-btn-sm">
            Next week →
          </Link>
        </div>
      </div>

      {/* Deterministic stats */}
      <section className="pw-grid-stats mb-6" aria-label="Weekly statistics">
        <div className="pw-card">
          <p className="pw-meta">Tasks completed</p>
          <p className="pw-stat-value mt-1">{context.stats.tasks_completed}</p>
        </div>
        <div className="pw-card">
          <p className="pw-meta">Milestones hit</p>
          <p className="pw-stat-value mt-1">{context.stats.milestones_completed}</p>
        </div>
        <div className="pw-card">
          <p className="pw-meta">Overdue tasks</p>
          <p className="pw-stat-value mt-1">{context.stats.overdue_tasks}</p>
        </div>
        <div className="pw-card">
          <p className="pw-meta">Stalled projects</p>
          <p className="pw-stat-value mt-1">{context.stats.stalled_projects}</p>
        </div>
        <div className="pw-card">
          <p className="pw-meta">Follow-ups closed</p>
          <p className="pw-stat-value mt-1">{context.stats.follow_ups_completed}</p>
        </div>
        <div className="pw-card">
          <p className="pw-meta">Untouched follow-ups</p>
          <p className="pw-stat-value mt-1">{context.stats.untouched_follow_ups}</p>
        </div>
        <div className="pw-card">
          <p className="pw-meta">Inbox triaged / open</p>
          <p className="pw-stat-value mt-1">
            {context.stats.inbox_triaged} / {context.stats.inbox_open}
          </p>
        </div>
        <div className="pw-card">
          <p className="pw-meta">Movies / Notes</p>
          <p className="pw-stat-value mt-1">
            {context.stats.movies_watched} / {context.stats.notes_updated}
          </p>
        </div>
      </section>

      {money.available && (
        <section className="pw-card mb-6" aria-labelledby="weekly-money">
          <div className="pw-section-head">
            <h2 id="weekly-money" className="pw-section-title">Money this week ({money.tx_count} transactions)</h2>
            <div className="flex items-center gap-2">
              <FinancePrivacyToggleButton />
              <Link href="/personal/finance" className="pw-meta hover:underline">Open Finance →</Link>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-5">
            <div>
              <p className="pw-meta">In</p>
              <p className="text-lg font-bold"><MaskedAmount value={money.money_in} currency={money.currency} /></p>
            </div>
            <div>
              <p className="pw-meta">Out</p>
              <p className="text-lg font-bold"><MaskedAmount value={money.money_out} currency={money.currency} /></p>
            </div>
            <div>
              <p className="pw-meta">Net</p>
              <p className="text-lg font-bold"><MaskedAmount value={money.net} currency={money.currency} signed /></p>
            </div>
            <div>
              <p className="pw-meta">Fees</p>
              <p className="text-lg font-bold"><MaskedAmount value={money.fees} currency={money.currency} /></p>
            </div>
            <div>
              <p className="pw-meta">Review · Overdue owed</p>
              <p className="text-lg font-bold">{money.needs_review_count} · {money.overdue_owed_count}</p>
            </div>
          </div>
        </section>
      )}

      <div className="pw-grid-2">
        {/* Snapshot editor */}
        <section className="pw-card">
          <div className="pw-section-head">
            <h2 className="pw-section-title">
              {existing ? "Edit saved snapshot" : "Save weekly snapshot"}
            </h2>
            {existing && <span className="pw-badge pw-badge-solid">Saved</span>}
          </div>
          <WorkspaceForm action="saveWeeklyReview">
            <input type="hidden" name="week_start" value={selectedWeek} />
            <div className="grid gap-3">
              <label className="pw-label">
                Completed summary
                <textarea
                  name="completed_summary"
                  defaultValue={existing?.completed_summary || context.suggested_completed_summary}
                  className="pw-textarea min-h-[7rem]"
                  maxLength={12000}
                />
              </label>
              <label className="pw-label">
                Open / slipping items
                <textarea
                  name="open_slipping_summary"
                  defaultValue={existing?.open_slipping_summary || context.suggested_open_slipping_summary}
                  className="pw-textarea min-h-[7rem]"
                  maxLength={12000}
                />
              </label>
              <div className="grid gap-2">
                <p className="text-xs font-medium text-[var(--color-on-surface-variant)]">
                  Next week&apos;s top 3 priorities
                </p>
                <input
                  name="priority_1"
                  defaultValue={existing?.top_priorities[0] ?? ""}
                  className="pw-input"
                  placeholder="1. Highest leverage outcome"
                  maxLength={200}
                />
                <input
                  name="priority_2"
                  defaultValue={existing?.top_priorities[1] ?? ""}
                  className="pw-input"
                  placeholder="2. Second priority"
                  maxLength={200}
                />
                <input
                  name="priority_3"
                  defaultValue={existing?.top_priorities[2] ?? ""}
                  className="pw-input"
                  placeholder="3. Third priority"
                  maxLength={200}
                />
              </div>
              <label className="pw-label">
                Reflection / notes
                <textarea
                  name="reflection"
                  defaultValue={existing?.reflection ?? ""}
                  className="pw-textarea min-h-[6rem]"
                  placeholder="What worked, what drained energy, what to adjust next week?"
                  maxLength={12000}
                />
              </label>
              <div className="flex justify-end">
                <button type="submit" className="pw-btn pw-btn-primary">
                  <FiCalendar size={14} aria-hidden="true" /> Save snapshot
                </button>
              </div>
            </div>
          </WorkspaceForm>
        </section>

        {/* Project rollup + past snapshots */}
        <div className="flex flex-col gap-4">
          <section className="pw-card">
            <h2 className="pw-section-title mb-3">Active project rollup</h2>
            {context.project_rollup.length ? (
              <ul className="pw-list">
                {context.project_rollup.map((p) => (
                  <li key={p.project_id} className="pw-row">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link href={`/personal/projects/${p.project_id}`} className="font-medium hover:underline">
                          {p.title}
                        </Link>
                        <span className="pw-badge">{p.status}</span>
                        {p.health !== "on_track" && (
                          <span className="pw-badge pw-badge-warn">{p.health.replace("_", " ")}</span>
                        )}
                      </div>
                      <p className="pw-meta mt-1">{p.summary}</p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="pw-meta">No active or waiting projects.</p>
            )}
          </section>

          <section className="pw-card">
            <h2 className="pw-section-title mb-3">Saved snapshots</h2>
            {reviews.length ? (
              <ul className="pw-list">
                {reviews.map((r) => (
                  <li key={r.id} className="pw-row">
                    <div className="min-w-0 flex-1">
                      <Link href={`/personal/review?week=${r.week_start}`} className="font-medium hover:underline">
                        Week of {r.week_start}
                      </Link>
                      {r.top_priorities.length > 0 && (
                        <p className="pw-meta mt-1">
                          Top priorities: {r.top_priorities.join(" · ")}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="pw-meta">No saved weekly reviews yet.</p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
