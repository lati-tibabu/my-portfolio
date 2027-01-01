import assert from "node:assert/strict";
import { test } from "node:test";
import { getTrailerEmbed, moviePatchSchema, movieProjectSchema, movieSchema, type MovieQueueItem } from "../app/lib/movies/model";
import { planMovieSessions } from "../app/lib/movies/schedule";

const weeklyProject = movieProjectSchema.parse({
  title: "Marathon",
  timezone: "Africa/Addis_Ababa",
  starts_on: "2026-12-18",
  cadence: "weekly",
  weekdays: [5, 1],
  watch_times: ["21:00", "18:00", "18:00"],
});

function queueItem(title: string, watchedOn?: string | null): MovieQueueItem {
  return {
    title,
    movie_id: title,
    position: 0,
    poster_url: null,
    runtime_minutes: null,
    rating: null,
    viewing_id: watchedOn === undefined ? null : title,
    watched_on: watchedOn ?? null,
  };
}

test("weekly showtimes consume completed slots and keep the remaining queue order", () => {
  const queue = [queueItem("Imported", null), queueItem("Today", "2026-12-18"), queueItem("Next"), queueItem("Then")];
  const plan = planMovieSessions(weeklyProject, queue, new Date("2026-12-18T12:00:00Z"));
  assert.equal(plan.goal, 4);
  assert.equal(plan.completedThisPeriod, 1);
  assert.deepEqual(plan.sessions.map(({ date, time, movie }) => [date, time, movie.title]), [
    ["2026-12-18", "21:00", "Next"],
    ["2026-12-21", "18:00", "Then"],
  ]);
});

test("daily schedules respect local dates, start dates, and archived state", () => {
  const project = { ...weeklyProject, cadence: "daily" as const, starts_on: "2026-12-19", watch_times: ["00:30", "20:00"] };
  const queue = [queueItem("Next"), queueItem("Then")];
  const now = new Date("2026-12-18T22:00:00Z");
  const plan = planMovieSessions(project, queue, now);
  assert.equal(plan.goal, 2);
  assert.deepEqual(plan.sessions.map(({ date, time }) => [date, time]), [["2026-12-19", "20:00"], ["2026-12-20", "00:30"]]);
  assert.deepEqual(planMovieSessions({ ...project, archived: true }, queue, now).sessions, []);
});

test("movie edits preserve omitted fields and trailer embeds use approved providers", () => {
  assert.deepEqual(moviePatchSchema.parse({ rating: 8 }), { rating: 8 });
  assert.deepEqual(moviePatchSchema.parse({ banner_url: null }), { banner_url: null });
  assert.equal(getTrailerEmbed("https://youtu.be/dQw4w9WgXcQ"), "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  assert.equal(getTrailerEmbed("https://vimeo.com/12345678"), "https://player.vimeo.com/video/12345678");
  assert.equal(getTrailerEmbed("https://youtube.com.example.com/watch?v=dQw4w9WgXcQ"), null);
  assert.equal(moviePatchSchema.safeParse({ poster_url: "javascript:alert(1)" }).success, false);
});

test("movie descriptions and cast are optional and cast order is preserved", () => {
  const movie = movieSchema.parse({ title: "Example" });
  assert.equal(movie.synopsis, "");
  assert.deepEqual(movie.top_cast, []);
  assert.deepEqual(moviePatchSchema.parse({ synopsis: "A short description", top_cast: [" First actor ", "Second actor"] }), {
    synopsis: "A short description", top_cast: ["First actor", "Second actor"],
  });
  assert.deepEqual(moviePatchSchema.parse({ top_cast: [] }), { top_cast: [] });
});
