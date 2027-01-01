import { z } from "zod";

export const movieIdSchema = z.uuid();
export const movieDateSchema = z.iso.date();
export const defaultMovieTimezone = "Africa/Addis_Ababa";
export const queueSearchLimit = 12;
export const movieWeekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

function isHttpsUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

const mediaUrl = z.string().trim().max(2048).refine(isHttpsUrl, "Enter an HTTPS URL.").nullable();
const title = z.string().trim().min(1, "Enter a title.").max(200);
export const movieRatingSchema = z.number().int().min(1).max(10).nullable();

const movieFields = {
  title,
  release_year: z.number().int().min(1888).max(2200).nullable(),
  runtime_minutes: z.number().int().min(1).max(1440).nullable(),
  genres: z.array(z.string().trim().min(1).max(40)).max(12),
  synopsis: z.string().trim().max(8000).describe("Optional movie description or plot summary."),
  top_cast: z.array(z.string().trim().min(1).max(120)).max(20).describe("Optional performer names in billing order. Use an empty array to clear the cast."),
  notes: z.string().trim().max(8000),
  rating: movieRatingSchema,
  poster_url: mediaUrl,
  banner_url: mediaUrl,
  trailer_url: mediaUrl,
};

export const moviePatchSchema = z.object(movieFields).partial();
export const movieSchema = z.object({
  ...movieFields,
  release_year: movieFields.release_year.default(null),
  runtime_minutes: movieFields.runtime_minutes.default(null),
  genres: movieFields.genres.default([]),
  synopsis: movieFields.synopsis.default(""),
  top_cast: movieFields.top_cast.default([]),
  notes: movieFields.notes.default(""),
  rating: movieFields.rating.default(null),
  poster_url: mediaUrl.default(null),
  banner_url: mediaUrl.default(null),
  trailer_url: mediaUrl.default(null),
});

const movieProjectFields = {
  title,
  description: z.string().trim().max(4000),
  starts_on: movieDateSchema,
  cadence: z.enum(["daily", "weekly"]),
  weekdays: z.array(z.number().int().min(0).max(6)).min(1).max(7)
    .transform((days) => [...new Set(days)].sort()),
  watch_times: z.array(z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/, "Use 24-hour times like 20:00."))
    .min(1).max(12).transform((times) => [...new Set(times)].sort()),
  timezone: z.string().trim().min(1).max(80).refine((zone) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: zone });
      return true;
    } catch {
      return false;
    }
  }, "Enter an IANA time zone such as Africa/Addis_Ababa."),
  archived: z.boolean(),
};

export const movieProjectPatchSchema = z.object(movieProjectFields).partial();
export const movieProjectSchema = z.object({
  ...movieProjectFields,
  description: movieProjectFields.description.default(""),
  archived: movieProjectFields.archived.default(false),
});

export const movieQueueSchema = z.array(movieIdSchema).max(500)
  .refine((ids) => new Set(ids).size === ids.length, "A movie can only appear once in a project.");

export type MovieInput = z.output<typeof movieSchema>;
export type MovieProjectInput = z.output<typeof movieProjectSchema>;
export type Movie = MovieInput & {
  id: string;
  created_at: string;
  watch_count: number;
  last_watched_on: string | null;
};
export type MovieProject = MovieProjectInput & {
  id: string;
  created_at: string;
  queue_revision: number;
  movie_count: number;
  watched_count: number;
};
export type MovieQueueItem = Pick<Movie, "title" | "poster_url" | "runtime_minutes" | "rating"> & {
  movie_id: string;
  position: number;
  viewing_id: string | null;
  watched_on: string | null;
};
export type MovieViewing = {
  id: string;
  project_id: string | null;
  movie_id: string;
  watched_on: string | null;
};

export function getTrailerEmbed(source: string) {
  if (!isHttpsUrl(source)) return null;
  const url = new URL(source);
  let id: string | null = null;
  if (["www.youtube.com", "youtube.com", "m.youtube.com", "www.youtube-nocookie.com"].includes(url.hostname)) {
    id = url.searchParams.get("v") ?? url.pathname.match(/^\/(?:embed|shorts)\/([^/]+)$/)?.[1] ?? null;
  }
  if (url.hostname === "youtu.be") id = url.pathname.slice(1);
  if (id && /^[\w-]{11}$/.test(id)) return `https://www.youtube-nocookie.com/embed/${id}`;
  if (["vimeo.com", "www.vimeo.com", "player.vimeo.com"].includes(url.hostname)) {
    const video = url.pathname.match(/^\/(?:video\/)?(\d+)\/?$/)?.[1];
    if (video) return `https://player.vimeo.com/video/${video}`;
  }
  return null;
}
