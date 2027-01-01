import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { FiArrowUpRight, FiCheck, FiClock } from "react-icons/fi";
import { requirePersonalAdmin } from "../lib/personalAuth";
import { formatDay, loadDashboard, type ChartPoint } from "../lib/personal/dashboard";
import { personalTimezone } from "../lib/personal/model";
import { BarChart, LineChart } from "./components/Charts";
import { FinanceGlanceCard } from "./components/FinanceGlanceCard";
import WorkspaceForm from "./components/WorkspaceForm";

export const metadata: Metadata = {
  title: "Dashboard",
  robots: { index: false, follow: false },
};

export const revalidate = 0;

type Dashboard = Awaited<ReturnType<typeof loadDashboard>>;

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const total = (points: ChartPoint[]) => points.reduce((sum, { value }) => sum + value, 0);

function greeting() {
  const hour = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone: personalTimezone }).format(new Date()));
  if (hour < 5 || hour >= 18) return "Good evening";
  return hour < 12 ? "Good morning" : "Good afternoon";
}

export default async function PersonalPage() {
  const client = await requirePersonalAdmin();
  const data = await loadDashboard(client);
  const { brief } = data;
  const change = data.doneTotal - data.doneLastWeek;
  const overdue = brief.tasks_due.filter((task) => task.is_overdue).length;
  const waitingOnMe = brief.follow_ups_due.filter((item) => item.waiting_on === "me").length;

  return (
    <div className="pw-shell">
      <header className="pw-head">
        <div>
          <p className="pw-kicker">Dashboard</p>
          <h1 className="pw-title">{greeting()}, Lati</h1>
          <p className="pw-subtitle">
            {brief.tasks_due.length || brief.follow_ups_due.length
              ? `${plural(brief.tasks_due.length, "task")} and ${plural(brief.follow_ups_due.length, "follow-up")} need you today.`
              : "Nothing is due today. The day is yours."}
          </p>
        </div>
      </header>

      <section className="pa-panel" aria-labelledby="glance">
        <h2 id="glance" className="pw-kicker">Right now, in numbers</h2>
        <div className="pa-stats">
          <Stat index={1} href="/personal/today" label="Due today" value={brief.tasks_due.length} note={overdue ? `${overdue} overdue` : "Nothing overdue"} />
          <Stat index={2} href="/personal/follow-ups" label="Follow-ups" value={brief.follow_ups_due.length} note={`${waitingOnMe} waiting on me`} />
          <Stat index={3} href="/personal/projects?status=active" label="Active projects" value={data.activeProjects} note={`${plural(brief.projects_needing_attention.length, "needs", "need")} attention`} />
          <div className="pa-stat">
            <p className="pw-kicker">/04</p>
            <div className="pa-stat-week">
              <p className="pa-stat-value">{data.doneTotal}</p>
              <BarChart mini points={data.doneThisWeek} highlight={data.todayIndex} title="Tasks done each day this week" unit="done" />
            </div>
            <p className="pa-stat-label">Done this week</p>
            <p className="pa-stat-note">
              {change === 0 ? "Same as last week" : `${Math.abs(change)} ${change > 0 ? "more" : "fewer"} than last week`}
            </p>
          </div>
        </div>
      </section>

      <div className="pa-row pa-row-top">
        <section>
          <SectionHead index={1} kicker="Last 8 weeks" title="Overview" />
          <div className="pa-tiles">
            <Tile href="/personal/follow-ups" value={total(data.tasksByWeek)} label="Tasks done">
              <LineChart variant="area" points={data.tasksByWeek} title="Tasks done per week" unit="done" />
            </Tile>
            <Tile href="/notes" value={total(data.notesByWeek)} label="Notes edited">
              <LineChart variant="line" points={data.notesByWeek} title="Notes last edited per week" unit="notes" />
            </Tile>
            <Tile href="/personal/movies" value={total(data.moviesByWeek)} label="Movies watched">
              <BarChart points={data.moviesByWeek} title="Movies watched per week" unit="watched" />
            </Tile>
          </div>
        </section>
        <section>
          <SectionHead index={2} kicker="Focus" title="Up next" href="/personal/today" link="See today" />
          <UpNext brief={brief} />
        </section>
      </div>

      <div className="pa-row pa-row-bottom">
        <section>
          <SectionHead index={3} kicker="People" title="Follow-ups due" href="/personal/follow-ups" link="View all" />
          <FollowUps items={brief.follow_ups_due.slice(0, 4)} />
        </section>
        <section>
          <SectionHead index={4} kicker="Last 30 days" title="Activity" href="/personal/review" link="Weekly review" />
          <div className="pa-card pa-activity">
            <p><span className="pa-figure">{total(data.activity)}</span> things done, captured, edited or watched</p>
            <LineChart variant="activity" points={data.activity} title="Activity per day, last 30 days" unit="in total" />
          </div>
        </section>
      </div>

      {data.finance.available && (
        <FinanceGlanceCard
          currency={data.finance.currency}
          safeToSpend={data.finance.safe_to_spend}
          netWorth={data.finance.net_worth}
          dueSoonCount={data.finance.due_soon_count}
          overdueOwedCount={data.finance.overdue_receivables.length + data.finance.overdue_payables.length}
          needsReviewCount={data.finance.needs_review_count}
        />
      )}
    </div>
  );
}

function SectionHead({ index, kicker, title, href, link }: { index: number; kicker: string; title: string; href?: string; link?: string }) {
  return (
    <div className="pa-section-head">
      <div><p className="pw-kicker">0{index} / {kicker}</p><h2>{title}</h2></div>
      {href && <Link href={href} className="pa-more">{link} <span aria-hidden="true">↗</span></Link>}
    </div>
  );
}

function Stat({ index, href, label, value, note }: { index: number; href: string; label: string; value: number; note: string }) {
  return (
    <Link href={href} className="pa-stat">
      <p className="pw-kicker">/0{index}</p>
      <p className="pa-stat-value">{value}</p>
      <p className="pa-stat-label">{label}</p>
      <p className="pa-stat-note">{note}</p>
    </Link>
  );
}

function Tile({ href, value, label, children }: { href: string; value: number; label: string; children: ReactNode }) {
  return (
    <div className="pa-tile">
      <div className="pa-tile-head">
        <div><p className="pa-figure">{value}</p><h3>{label}</h3></div>
        <Link href={href} className="pa-arrow" aria-label={`Open ${label.split(" ")[0].toLowerCase()}`}><FiArrowUpRight size={17} aria-hidden="true" /></Link>
      </div>
      {children}
    </div>
  );
}

/** The most pressing thing: a due task, then the next appointment, then a planned movie. */
function pickNext(brief: Dashboard["brief"]) {
  const task = brief.tasks_due[0] ?? brief.upcoming_slots[0];
  if (task) {
    const day = !task.due_date || task.due_date === brief.today ? "Today" : formatDay(task.due_date);
    return {
      taskId: task.id,
      href: "/personal/follow-ups",
      kind: task.due_date && task.due_date < brief.today ? `Overdue ${task.kind}` : task.kind,
      title: task.title,
      left: ["Project", task.project_title ?? "None"],
      right: ["Due", task.due_time ? `${day}, ${task.due_time.slice(0, 5)}` : day],
    };
  }
  const movie = brief.movie_sessions[0];
  if (!movie) return null;
  return {
    href: `/personal/movies/${movie.movie_id}`,
    kind: "movie",
    title: movie.movie_title,
    left: ["Playing in", movie.project_title],
    right: ["Showtime", `${movie.date === brief.today ? "Today" : formatDay(movie.date)}, ${movie.time}`],
  };
}

function UpNext({ brief }: { brief: Dashboard["brief"] }) {
  const next = pickNext(brief);
  if (!next) {
    return (
      <div className="pa-card pa-next">
        <p className="pw-kicker">All clear</p>
        <p className="pa-next-title">Nothing lined up. Plan something good.</p>
        <Link href="/personal/follow-ups" className="pw-btn pw-btn-primary">Add a task</Link>
      </div>
    );
  }
  return (
    <div className="pa-card pa-next">
      <p className="pw-kicker">{next.kind}</p>
      <Link href={next.href} className="pa-next-title">{next.title}</Link>
      <dl>
        {[next.left, next.right].map(([term, detail]) => <div key={term}><dt>{term}</dt><dd>{detail}</dd></div>)}
      </dl>
      {next.taskId ? (
        <WorkspaceForm action="setTaskStatus" quiet>
          <input type="hidden" name="id" value={next.taskId} />
          <input type="hidden" name="status" value="done" />
          <button type="submit" className="pw-btn pw-btn-primary w-full"><FiCheck size={15} aria-hidden="true" /> Mark done</button>
        </WorkspaceForm>
      ) : (
        <Link href={next.href} className="pw-btn pw-btn-primary">Open movie <FiArrowUpRight size={15} aria-hidden="true" /></Link>
      )}
    </div>
  );
}

function FollowUps({ items }: { items: Dashboard["brief"]["follow_ups_due"] }) {
  if (!items.length) {
    return (
      <div className="pa-card pa-people-empty">
        <p>Nobody is waiting on a reply.</p>
        <Link href="/personal/follow-ups" className="pw-btn pw-btn-sm">Add a follow-up</Link>
      </div>
    );
  }
  return (
    <ul className="pa-card pa-people">
      {items.map((item) => (
        <li key={item.id} className="pa-person">
            <span className="pa-avatar" aria-hidden="true">
              {item.contact_name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}
            </span>
            <Link href={`/personal/follow-ups#follow-up-${item.id}`} className="min-w-0 flex-1">
              <strong className="truncate">{item.contact_name}</strong>
              <small className="truncate">
                {item.is_overdue && item.next_follow_up_date ? `Due ${formatDay(item.next_follow_up_date)}` : item.waiting_on === "me" ? "Waiting on me" : "Waiting on them"} · {item.topic}
              </small>
            </Link>
          <div className="pa-person-actions">
            <WorkspaceForm action="snoozeFollowUp" quiet>
              <input type="hidden" name="id" value={item.id} />
              <input type="hidden" name="days" value="2" />
              <button type="submit" title="Remind me in 2 days" aria-label={`Remind me about ${item.contact_name} in 2 days`}><FiClock size={18} aria-hidden="true" /></button>
            </WorkspaceForm>
            <WorkspaceForm action="setFollowUpStatus" quiet>
              <input type="hidden" name="id" value={item.id} />
              <input type="hidden" name="status" value="done" />
              <button type="submit" title="Mark done" aria-label={`Mark ${item.contact_name} done`}><FiCheck size={19} aria-hidden="true" /></button>
            </WorkspaceForm>
          </div>
        </li>
      ))}
    </ul>
  );
}
