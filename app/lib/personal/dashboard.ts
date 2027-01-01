import type { SupabaseClient } from "@supabase/supabase-js";
import { addDaysToDate, daysBetweenDates, personalToday, weekStartForDate, type PersonalProject } from "./model";
import { buildTodayBrief } from "./store";
import { loadFinanceCrossWorkspaceSnapshot } from "./financeUpgradesStore";

const WEEKS = 8;
const ACTIVITY_DAYS = 30;

export type ChartPoint = { label: string; value: number; detail?: string };

type Rows = { data: unknown[] | null; error: { message: string } | null };

/** One failed list should not take the whole dashboard down. */
async function rows<T>(name: string, request: PromiseLike<Rows>): Promise<T[]> {
  const { data, error } = await request;
  if (error) console.error(`Personal dashboard: could not load ${name}: ${error.message}`);
  return (data ?? []) as T[];
}

const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const weekday = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" });
const asUtc = (date: string) => new Date(`${date}T00:00:00Z`);
export const formatDay = (date: string) => shortDate.format(asUtc(date));

/** What the sidebar shows next to its links. */
export async function loadSidebar(client: SupabaseClient) {
  const today = personalToday();
  const [projects, inbox, tasks] = await Promise.all([
    rows<Pick<PersonalProject, "id" | "title" | "health">>("projects", client
      .from("personal_projects").select("id,title,health").eq("status", "active")
      .order("updated_at", { ascending: false }).limit(4)),
    client.from("personal_inbox_items").select("id", { count: "exact", head: true }).eq("status", "open"),
    client.from("personal_tasks").select("id", { count: "exact", head: true })
      .neq("status", "done").lte("due_date", today),
  ]);
  return { projects, inboxCount: inbox.count ?? 0, tasksDueCount: tasks.count ?? 0 };
}

export async function loadDashboard(client: SupabaseClient, now = new Date()) {
  const today = personalToday(undefined, now);
  const thisWeek = weekStartForDate(today);
  const firstWeek = addDaysToDate(thisWeek, -7 * (WEEKS - 1));
  // A day early, because timestamps are UTC and the days below are local.
  const since = `${addDaysToDate(firstWeek, -1)}T00:00:00Z`;

  const [brief, finance, tasks, milestones, followUps, captures, notes, viewings, activeProjects] = await Promise.all([
    buildTodayBrief(client, now),
    loadFinanceCrossWorkspaceSnapshot(client, now),
    rows<{ completed_at: string }>("tasks", client.from("personal_tasks").select("completed_at").gte("completed_at", since)),
    rows<{ done_at: string }>("milestones", client.from("personal_project_milestones").select("done_at").gte("done_at", since)),
    rows<{ completed_at: string }>("follow-ups", client.from("personal_follow_ups").select("completed_at").gte("completed_at", since)),
    rows<{ created_at: string }>("inbox", client.from("personal_inbox_items").select("created_at").gte("created_at", since)),
    rows<{ updated_at: string }>("notes", client.from("notes").select("updated_at").gte("updated_at", since)),
    rows<{ watched_on: string }>("movies", client.from("movie_viewings").select("watched_on").gte("watched_on", firstWeek)),
    client.from("personal_projects").select("id", { count: "exact", head: true }).eq("status", "active"),
  ]);

  const localDay = (iso: string) => personalToday(undefined, new Date(iso));
  const taskDays = tasks.map((row) => localDay(row.completed_at));
  const noteDays = notes.map((row) => localDay(row.updated_at));
  const movieDays = viewings.map((row) => row.watched_on);
  const sources = [
    { one: "task done", many: "tasks done", days: taskDays },
    { one: "milestone", many: "milestones", days: milestones.map((row) => localDay(row.done_at)) },
    { one: "follow-up closed", many: "follow-ups closed", days: followUps.map((row) => localDay(row.completed_at)) },
    { one: "capture", many: "captures", days: captures.map((row) => localDay(row.created_at)) },
    { one: "note edited", many: "notes edited", days: noteDays },
    { one: "movie", many: "movies", days: movieDays },
  ];

  const byWeek = (days: string[]): ChartPoint[] => {
    const values = Array<number>(WEEKS).fill(0);
    for (const day of days) {
      const index = Math.floor(daysBetweenDates(firstWeek, day) / 7);
      if (index >= 0 && index < WEEKS) values[index] += 1;
    }
    return values.map((value, index) => ({ label: `Week of ${formatDay(addDaysToDate(firstWeek, index * 7))}`, value }));
  };

  const activity: ChartPoint[] = Array.from({ length: ACTIVITY_DAYS }, (_, index) => {
    const date = addDaysToDate(today, index - ACTIVITY_DAYS + 1);
    const counts = sources.map(({ one, many, days }) => {
      const count = days.filter((day) => day === date).length;
      return { count, text: `${count} ${count === 1 ? one : many}` };
    }).filter(({ count }) => count > 0);
    return {
      label: formatDay(date),
      value: counts.reduce((sum, { count }) => sum + count, 0),
      detail: counts.map(({ text }) => text).join(" · "),
    };
  });

  const doneThisWeek: ChartPoint[] = Array.from({ length: 7 }, (_, index) => {
    const date = addDaysToDate(thisWeek, index);
    return { label: weekday.format(asUtc(date)), value: taskDays.filter((day) => day === date).length };
  });
  const tasksByWeek = byWeek(taskDays);

  return {
    today,
    todayIndex: daysBetweenDates(thisWeek, today),
    brief,
    finance,
    activeProjects: activeProjects.count ?? 0,
    doneThisWeek,
    doneTotal: tasksByWeek[WEEKS - 1].value,
    doneLastWeek: tasksByWeek[WEEKS - 2].value,
    tasksByWeek,
    notesByWeek: byWeek(noteDays),
    moviesByWeek: byWeek(movieDays),
    activity,
  };
}
