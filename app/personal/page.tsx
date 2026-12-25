import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { FiArrowUpRight, FiCheck, FiClock } from "react-icons/fi";
import { requirePersonalAdmin } from "../lib/personalAuth";
import { formatDay, loadDashboard, type ChartPoint } from "../lib/personal/dashboard";
import { personalTimezone } from "../lib/personal/model";
import { BarChart, LineChart } from "./components/Charts";
import Flower from "./components/Flower";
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
    <div className="pw-shell pa-dashboard">
      <Flower className="pa-hero-flower pa-hero-flower-peach" />
      <Flower className="pa-hero-flower pa-hero-flower-teal" />

      <header className="pa-greeting">
        <h1 className="pw-title">{greeting()}, Lati</h1>
        <p className="pw-subtitle">
          {brief.tasks_due.length || brief.follow_ups_due.length
            ? `${plural(brief.tasks_due.length, "task")} and ${plural(brief.follow_ups_due.length, "follow-up")} need you today.`
            : "Nothing is due today. The day is yours."}
        </p>
      </header>

      <section className="pa-stats" aria-label="At a glance">
        <Stat href="/personal/today" label="Due today" value={brief.tasks_due.length} note={overdue ? `${overdue} overdue` : "Nothing overdue"} />
        <Stat href="/personal/follow-ups" label="Follow-ups" value={brief.follow_ups_due.length} note={`${waitingOnMe} waiting on me`} />
        <Stat href="/personal/projects?status=active" label="Active projects" value={data.activeProjects} note={`${brief.projects_needing_attention.length} need attention`} />
        <div className="pa-stat pa-stat-week">
          <div>
            <p className="pa-stat-label">Done this week</p>
            <p className="pa-stat-value">
              {data.doneTotal}
              {change !== 0 && <span className={`pa-delta ${change < 0 ? "pa-delta-down" : ""}`}>{change > 0 ? `+${change}` : `−${-change}`}</span>}
            </p>
            <p className="pa-stat-note">{data.doneLastWeek} last week</p>
          </div>
          <BarChart mini points={data.doneThisWeek} highlight={data.todayIndex} title="Tasks done each day this week" unit="done" />
        </div>
      </section>

      <div className="pa-row pa-row-top">
        <section>
          <SectionHead title="Quick overview" aside={<span className="pw-meta">Last 8 weeks</span>} />
          <div className="pa-tiles">
            <Tile tone="mint" href="/personal/follow-ups" value={total(data.tasksByWeek)} label="Tasks done">
              <LineChart variant="area" points={data.tasksByWeek} title="Tasks done per week" unit="done" />
            </Tile>
            <Tile tone="lime" href="/notes" value={total(data.notesByWeek)} label="Notes edited">
              <LineChart variant="line" points={data.notesByWeek} title="Notes last edited per week" unit="notes" />
            </Tile>
            <Tile tone="peach" href="/personal/movies" value={total(data.moviesByWeek)} label="Movies watched">
              <BarChart points={data.moviesByWeek} title="Movies watched per week" unit="watched" />
            </Tile>
          </div>
        </section>
        <section>
          <SectionHead title="Up next" aside={<Link href="/personal/today" className="pa-more">See today</Link>} />
          <UpNext brief={brief} />
        </section>
      </div>

      <div className="pa-row pa-row-bottom">
        <section>
          <SectionHead title="Follow-ups due" aside={<Link href="/personal/follow-ups" className="pa-more">View all</Link>} />
          <FollowUps items={brief.follow_ups_due.slice(0, 3)} />
        </section>
        <section>
          <SectionHead title="Last 30 days" aside={<Link href="/personal/review" className="pa-more">Weekly review</Link>} />
          <div className="pa-activity">
            <p className="pa-activity-value">{total(data.activity)}</p>
            <p className="pw-meta">things done, captured, edited or watched</p>
            <LineChart variant="activity" points={data.activity} title="Activity per day, last 30 days" unit="in total" />
          </div>
        </section>
      </div>
    </div>
  );
}

function SectionHead({ title, aside }: { title: string; aside: ReactNode }) {
  return <div className="pa-section-head"><h2>{title}</h2>{aside}</div>;
}

function Stat({ href, label, value, note }: { href: string; label: string; value: number; note: string }) {
  return (
    <Link href={href} className="pa-stat">
      <p className="pa-stat-label">{label}</p>
      <p className="pa-stat-value">{value}</p>
      <p className="pa-stat-note">{note}</p>
    </Link>
  );
}

function Tile({ tone, href, value, label, children }: { tone: string; href: string; value: number; label: string; children: ReactNode }) {
  return (
    <div className="pa-tile" data-tone={tone}>
      <div className="pa-tile-head">
        <div><p className="pa-tile-value">{value}</p><h3>{label}</h3></div>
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
  return (
    <div className="pa-next">
      <div className="pa-next-card">
        <Flower veins className="pa-next-flower" />
        <Flower veins className="pa-next-flower pa-next-flower-small" />
        {next ? (
          <>
            <div className="pa-next-top">
              <span className="pa-next-kind">{next.kind}</span>
              {next.taskId && (
                <WorkspaceForm action="setTaskStatus" quiet>
                  <input type="hidden" name="id" value={next.taskId} />
                  <input type="hidden" name="status" value="done" />
                  <button type="submit" className="pa-next-done"><FiCheck size={15} aria-hidden="true" /> Done</button>
                </WorkspaceForm>
              )}
            </div>
            <Link href={next.href} className="pa-next-title">{next.title}</Link>
            <dl>
              {[next.left, next.right].map(([term, detail]) => <div key={term}><dt>{term}</dt><dd>{detail}</dd></div>)}
            </dl>
          </>
        ) : (
          <>
            <span className="pa-next-kind">All clear</span>
            <p className="pa-next-title">Nothing lined up. Plan something good.</p>
            <Link href="/personal/follow-ups" className="pa-next-done">Add a task</Link>
          </>
        )}
      </div>
    </div>
  );
}

function FollowUps({ items }: { items: Dashboard["brief"]["follow_ups_due"] }) {
  if (!items.length) return <div className="pw-empty">Nobody is waiting on a reply.</div>;
  return (
    <ul className="pa-people">
      {items.map((item) => (
        <li key={item.id} className="pa-person">
          <div className="pa-person-face">
            <span className="pa-avatar" aria-hidden="true">
              {item.contact_name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}
            </span>
            <Link href={`/personal/follow-ups#follow-up-${item.id}`} className="min-w-0 flex-1">
              <strong className="truncate">{item.contact_name}</strong>
              <small className="truncate">
                {item.is_overdue && item.next_follow_up_date ? `Due ${formatDay(item.next_follow_up_date)}` : item.waiting_on === "me" ? "Waiting on me" : "Waiting on them"} · {item.topic}
              </small>
            </Link>
          </div>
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
