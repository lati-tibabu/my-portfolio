"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requirePersonalAdmin } from "../../lib/personalAuth";
import { defaultMovieTimezone, movieDateSchema, movieIdSchema, movieProjectSchema, movieQueueSchema, movieRatingSchema, movieSchema } from "../../lib/movies/model";
import { movieToday } from "../../lib/movies/schedule";
import {
  createMovieProject, createMovies, deleteMovie, deleteMovieProject, deleteMovieViewing,
  getMovieProject, listQueueMovies, logMovieViewing, replaceMovieProjectQueue, setProjectMovieWatched,
  updateMovie, updateMovieProject, updateMovieViewing,
} from "../../lib/movies/store";

const moviesPath = "/personal/movies";
const trackerPath = `${moviesPath}/tracker`;

type MovieAction = "saveMovie" | "rateMovie" | "deleteMovie" | "logViewing" | "deleteViewing" | "updateViewing" |
  "saveProject" | "deleteProject" | "replaceQueue" | "setWatched";

export type MovieActionState = { error?: string; message?: string };

const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
const optionalNumber = (form: FormData, name: string) => text(form, name) ? Number(text(form, name)) : null;
const movieDetailsSchema = movieSchema.omit({ rating: true });

function readMovie(form: FormData) {
  return movieDetailsSchema.parse({
    title: text(form, "title"),
    release_year: optionalNumber(form, "release_year"),
    runtime_minutes: optionalNumber(form, "runtime_minutes"),
    genres: text(form, "genres").split(",").map((name) => name.trim()).filter(Boolean),
    synopsis: text(form, "synopsis"),
    top_cast: text(form, "top_cast").split(/\r?\n/).map((name) => name.trim()).filter(Boolean),
    notes: text(form, "notes"),
    poster_url: text(form, "poster_url") || null,
    banner_url: text(form, "banner_url") || null,
    trailer_url: text(form, "trailer_url") || null,
  });
}

function readProject(form: FormData) {
  const cadence = text(form, "cadence");
  return movieProjectSchema.parse({
    title: text(form, "title"),
    description: text(form, "description"),
    starts_on: text(form, "starts_on"),
    cadence,
    weekdays: cadence === "daily" ? [0, 1, 2, 3, 4, 5, 6] : form.getAll("weekdays").map(Number),
    watch_times: text(form, "watch_times").split(",").map((time) => time.trim()).filter(Boolean),
    timezone: text(form, "timezone"),
    archived: form.has("archived"),
  });
}

export async function runMovieAction(action: MovieAction, _state: MovieActionState, form: FormData): Promise<MovieActionState> {
  const client = await requirePersonalAdmin();
  let destination: string | undefined;

  try {
    const formId = text(form, "id");
    const id = () => movieIdSchema.parse(formId);

    switch (action) {
      case "saveMovie": {
        const movie = readMovie(form);
        if (formId) await updateMovie(client, id(), movie);
        else destination = `${moviesPath}/${(await createMovies(client, [{ ...movie, rating: null }]))[0].id}`;
        break;
      }
      case "rateMovie": {
        const movieId = id();
        const rating = movieRatingSchema.parse(optionalNumber(form, "rating"));
        await updateMovie(client, movieId, { rating });
        break;
      }
      case "deleteMovie":
        await deleteMovie(client, id());
        destination = moviesPath;
        break;
      case "logViewing":
      case "updateViewing": {
        const dateInput = text(form, "watched_on");
        const watchedOn = dateInput ? movieDateSchema.parse(dateInput) : null;
        if (action === "logViewing") await logMovieViewing(client, id(), watchedOn);
        else await updateMovieViewing(client, id(), watchedOn);
        break;
      }
      case "deleteViewing":
        await deleteMovieViewing(client, id());
        break;
      case "saveProject": {
        const project = readProject(form);
        if (formId) await updateMovieProject(client, id(), project);
        else destination = `${trackerPath}/${(await createMovieProject(client, project)).id}`;
        break;
      }
      case "deleteProject":
        await deleteMovieProject(client, id());
        destination = trackerPath;
        break;
      case "replaceQueue": {
        const revision = z.coerce.number().int().nonnegative().parse(text(form, "queue_revision"));
        const movieIds = movieQueueSchema.parse(form.getAll("movie_ids"));
        await replaceMovieProjectQueue(client, id(), revision, movieIds);
        break;
      }
      case "setWatched": {
        const projectId = id();
        const movieId = movieIdSchema.parse(text(form, "movie_id"));
        const watched = z.enum(["yes", "no"]).parse(text(form, "watched")) === "yes";
        const project = await getMovieProject(client, projectId);
        if (!project) throw new Error("Watch project not found.");
        await setProjectMovieWatched(client, projectId, movieId, watched, movieToday(project.timezone || defaultMovieTimezone));
        break;
      }
      default:
        throw new Error("Unknown movie operation.");
    }
  } catch (error) {
    if (error instanceof z.ZodError) {
      const issue = error.issues[0];
      const field = issue.path[0]?.toString().replaceAll("_", " ");
      return { error: field ? `${field}: ${issue.message}` : issue.message };
    }
    const message = error && typeof error === "object" && "message" in error ? String(error.message) : "The change could not be saved.";
    return { error: message };
  }

  revalidatePath(moviesPath, "layout");
  if (destination) redirect(destination);
  return { message: "Saved." };
}

export async function setMovieRating(movieId: string, rating: number | null): Promise<MovieActionState> {
  const client = await requirePersonalAdmin();
  try {
    const id = movieIdSchema.parse(movieId);
    const parsed = movieRatingSchema.parse(rating);
    await updateMovie(client, id, { rating: parsed });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return { error: error.issues[0]?.message ?? "Invalid rating." };
    }
    const message = error && typeof error === "object" && "message" in error ? String(error.message) : "Rating could not be saved.";
    return { error: message };
  }
  revalidatePath(moviesPath, "layout");
  return { message: "Saved." };
}

export async function searchQueueMovies(query: string, offset = 0) {
  const client = await requirePersonalAdmin();
  const filters = z.object({
    query: z.string().trim().max(200),
    offset: z.number().int().min(0).max(200000),
  }).parse({ query, offset });
  return listQueueMovies(client, filters.query, filters.offset);
}
