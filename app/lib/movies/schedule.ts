import { movieWeekdays, type MovieProjectInput, type MovieQueueItem } from "./model";

function localClock(now: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(now);
  const part = (name: Intl.DateTimeFormatPartTypes) => parts.find(({ type }) => type === name)?.value;
  return {
    date: `${part("year")}-${part("month")}-${part("day")}`,
    time: `${part("hour")}:${part("minute")}`,
  };
}

export function movieToday(timezone: string, now = new Date()) {
  return localClock(now, timezone).date;
}

function addDays(date: string, days: number) {
  const result = new Date(`${date}T00:00:00Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

function weekday(date: string) {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

export function describeMovieSchedule(project: MovieProjectInput) {
  const times = [...new Set(project.watch_times.map((time) => time.slice(0, 5)))].sort();
  const days = [...new Set(project.weekdays)].sort();
  const goal = project.cadence === "daily" ? times.length : times.length * days.length;
  return {
    days: project.cadence === "daily" ? "Every day" : days.map((day) => movieWeekdays[day]).join(", "),
    times,
    goal,
    period: project.cadence === "daily" ? "day" : "week",
  };
}

export function planMovieSessions(project: MovieProjectInput, queue: MovieQueueItem[], now = new Date()) {
  const clock = localClock(now, project.timezone);
  const { times, goal, period } = describeMovieSchedule(project);
  const periodStart = project.cadence === "daily" ? clock.date : addDays(clock.date, -((weekday(clock.date) + 6) % 7));
  const watchesByDate = new Map<string, number>();
  let completedThisPeriod = 0;
  for (const { watched_on } of queue) {
    if (!watched_on || watched_on < project.starts_on || watched_on > clock.date) continue;
    watchesByDate.set(watched_on, (watchesByDate.get(watched_on) ?? 0) + 1);
    if (watched_on >= periodStart) completedThisPeriod += 1;
  }
  const remaining = queue.filter(({ viewing_id }) => !viewing_id).slice(0, 6);
  const sessions: { date: string; time: string; movie: MovieQueueItem }[] = [];
  const firstDay = clock.date > project.starts_on ? clock.date : project.starts_on;

  if (!project.archived) {
    for (let offset = 0; offset < 42 && sessions.length < remaining.length; offset += 1) {
      const date = addDays(firstDay, offset);
      if (project.cadence === "weekly" && !project.weekdays.includes(weekday(date))) continue;
      for (const time of times.slice(watchesByDate.get(date) ?? 0)) {
        if (date === clock.date && time < clock.time) continue;
        const movie = remaining[sessions.length];
        if (!movie) break;
        sessions.push({ date, time, movie });
      }
    }
  }

  return { sessions, completedThisPeriod, goal, period };
}
