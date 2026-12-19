import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import {
  defaultMovieTimezone, movieDateSchema, movieIdSchema, moviePatchSchema, movieProjectPatchSchema,
  movieProjectSchema, movieQueueSchema, movieSchema,
} from "../movies/model";
import { describeMovieSchedule, movieToday, planMovieSessions } from "../movies/schedule";
import {
  createMovieProject, createMovies, deleteMovie, deleteMovieProject, deleteMovieViewing,
  getMovie, getMovieProject, getMovieProjectQueue, listMovies, listMovieProjects, listMovieViewings,
  logMovieViewing, replaceMovieProjectQueue, setProjectMovieWatched, updateMovie, updateMovieProject, updateMovieViewing,
} from "../movies/store";

const pagination = {
  limit: z.number().int().min(1).max(100).optional(),
  offset: z.number().int().min(0).optional(),
};
const datedViewing = movieDateSchema.nullable().describe("Local date as YYYY-MM-DD, or null when the original date is unknown.");
const readOnly = { readOnlyHint: true };
const destructive = { destructiveHint: true };
const write = { destructiveHint: false };
const editing = { destructiveHint: true, idempotentHint: true };

export function registerMovieTools(server: McpServer, getClient: () => SupabaseClient, siteUrl: () => string) {
  const url = (path: string) => `${siteUrl()}/personal/movies${path}`;
  const respond = async (operation: (client: SupabaseClient) => Promise<unknown>) => {
    try {
      const result = await operation(getClient());
      return { content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }] };
    } catch (error) {
      const message = error && typeof error === "object" && "message" in error ? error.message : error;
      return { content: [{ type: "text" as const, text: `Error: ${message}` }], isError: true };
    }
  };

  server.registerTool("list_movies", {
    title: "List movies",
    description: "Search your private movie library by title, filter by watched status, or sort by title, rating, or recently added.",
    inputSchema: { ...pagination, query: z.string().trim().max(200).optional(), status: z.enum(["watched", "unwatched"]).optional(), sort: z.enum(["recent", "title", "rating"]).optional() },
    annotations: readOnly,
  }, (input) => respond(async (client) => {
    const { movies, total } = await listMovies(client, input);
    return { total, movies: movies.map((movie) => ({ ...movie, url: url(`/${movie.id}`) })) };
  }));

  server.registerTool("get_movie", {
    title: "Get movie",
    description: "Read movie details, including its description (synopsis), top_cast, poster, banner, trailer, rating, notes, and viewing totals by movie ID.",
    inputSchema: { id: movieIdSchema }, annotations: readOnly,
  }, ({ id }) => respond(async (client) => {
    const movie = await getMovie(client, id);
    if (!movie) throw new Error("Movie not found.");
    return { ...movie, url: url(`/${id}`) };
  }));

  server.registerTool("create_movie", {
    title: "Create movie",
    description: "Add a movie with optional description (synopsis) and top_cast. Poster, banner, and trailer can be public HTTPS URLs. Use rating from 1 to 10.",
    inputSchema: movieSchema, annotations: write,
  }, (input) => respond(async (client) => {
    const [movie] = await createMovies(client, [input]);
    return { ...movie, url: url(`/${movie.id}`) };
  }));

  server.registerTool("import_movies", {
    title: "Import movies",
    description: "Create up to 50 library records with optional descriptions and cast. Existing titles are allowed, so check the library first when importing into an existing collection.",
    inputSchema: { movies: z.array(movieSchema).min(1).max(50) }, annotations: write,
  }, ({ movies }) => respond(async (client) => ({ movies: await createMovies(client, movies) })));

  server.registerTool("update_movie", {
    title: "Update movie",
    description: "Edit selected movie fields, including synopsis and top_cast. Omitted fields are preserved. Use an empty description or cast list to clear that field. Set a nullable media or rating field to null to clear it.",
    inputSchema: { id: movieIdSchema, changes: moviePatchSchema.refine((value) => Object.keys(value).length > 0, "Provide at least one change.") },
    annotations: editing,
  }, ({ id, changes }) => respond((client) => updateMovie(client, id, changes)));

  server.registerTool("delete_movie", {
    title: "Delete movie",
    description: "Permanently delete a movie and remove its viewings and project queue entries.",
    inputSchema: { id: movieIdSchema }, annotations: destructive,
  }, ({ id }) => respond(async (client) => {
    await deleteMovie(client, id);
    return { deleted: id };
  }));

  server.registerTool("list_movie_viewings", {
    title: "List movie viewings",
    description: "Read a movie’s watch and rewatch history. A project ID indicates a viewing that contributes to a watch project.",
    inputSchema: { movie_id: movieIdSchema, ...pagination }, annotations: readOnly,
  }, ({ movie_id, ...options }) => respond((client) => listMovieViewings(client, movie_id, options)));

  server.registerTool("log_movie_viewing", {
    title: "Log movie viewing",
    description: "Log a standalone viewing or rewatch. With no date, use today in Addis Ababa. Pass null to record an unknown date. Supply a stable viewing ID to avoid duplicate logs on retry.",
    inputSchema: { movie_id: movieIdSchema, watched_on: datedViewing.optional(), viewing_id: movieIdSchema.optional() },
    annotations: write,
  }, ({ movie_id, watched_on, viewing_id }) => respond((client) =>
    logMovieViewing(client, movie_id, watched_on === undefined ? movieToday(defaultMovieTimezone) : watched_on, viewing_id)));

  server.registerTool("update_movie_viewing", {
    title: "Update viewing date",
    description: "Correct a saved viewing date, including a project viewing.",
    inputSchema: { viewing_id: movieIdSchema, watched_on: datedViewing }, annotations: editing,
  }, ({ viewing_id, watched_on }) => respond((client) => updateMovieViewing(client, viewing_id, watched_on)));

  server.registerTool("delete_movie_viewing", {
    title: "Delete movie viewing",
    description: "Remove a viewing. If it belongs to a project, its movie becomes unwatched in that project.",
    inputSchema: { viewing_id: movieIdSchema }, annotations: destructive,
  }, ({ viewing_id }) => respond(async (client) => {
    await deleteMovieViewing(client, viewing_id);
    return { deleted: viewing_id };
  }));

  server.registerTool("list_movie_projects", {
    title: "List watch projects",
    description: "List active or archived watch projects with progress and schedules.",
    inputSchema: { ...pagination, archived: z.boolean().optional() }, annotations: readOnly,
  }, (input) => respond(async (client) => {
    const { projects, total } = await listMovieProjects(client, input);
    return { total, projects: projects.map((project) => ({ ...project, schedule: describeMovieSchedule(project), url: url(`/tracker/${project.id}`) })) };
  }));

  server.registerTool("get_movie_project", {
    title: "Get watch project",
    description: "Read project settings, ordered queue, watched progress, and upcoming showtimes. Use queue_revision when changing the queue.",
    inputSchema: { id: movieIdSchema }, annotations: readOnly,
  }, ({ id }) => respond(async (client) => {
    const project = await getMovieProject(client, id);
    if (!project) throw new Error("Watch project not found.");
    const queue = await getMovieProjectQueue(client, id);
    return { ...project, queue, plan: planMovieSessions(project, queue), url: url(`/tracker/${id}`) };
  }));

  server.registerTool("create_movie_project", {
    title: "Create watch project",
    description: "Create an empty watch project. For daily scheduling, set any weekday as it is ignored. For weekly scheduling, use weekdays 0 (Sun) through 6 (Sat). Each HH:mm showtime adds a session on each selected day. Then use replace_movie_project_queue to add movies.",
    inputSchema: movieProjectSchema, annotations: write,
  }, (input) => respond(async (client) => {
    const project = await createMovieProject(client, input);
    return { ...project, queue_revision: 0, url: url(`/tracker/${project.id}`) };
  }));

  server.registerTool("update_movie_project", {
    title: "Update watch project",
    description: "Update selected project settings, including daily or weekly frequency, start date, weekdays, showtimes, time zone, and archive state.",
    inputSchema: { id: movieIdSchema, changes: movieProjectPatchSchema.refine((value) => Object.keys(value).length > 0, "Provide at least one change.") },
    annotations: editing,
  }, ({ id, changes }) => respond((client) => updateMovieProject(client, id, changes)));

  server.registerTool("delete_movie_project", {
    title: "Delete watch project",
    description: "Permanently delete a project and its queue. Movie records and viewing history stay in the library.",
    inputSchema: { id: movieIdSchema }, annotations: destructive,
  }, ({ id }) => respond(async (client) => {
    await deleteMovieProject(client, id);
    return { deleted: id };
  }));

  server.registerTool("replace_movie_project_queue", {
    title: "Edit watch project queue",
    description: "Set the full list of movie IDs in watch order. Add, reorder, or remove entries using the latest queue_revision from get_movie_project. Existing viewings are preserved; removed entries detach their viewing from the project.",
    inputSchema: { id: movieIdSchema, queue_revision: z.number().int().nonnegative(), movie_ids: movieQueueSchema },
    annotations: destructive,
  }, ({ id, queue_revision, movie_ids }) => respond((client) => replaceMovieProjectQueue(client, id, queue_revision, movie_ids)));

  server.registerTool("set_project_movie_watched", {
    title: "Set project movie watched status",
    description: "Mark or unmark a queued movie. Marking without a date uses today in the project’s timezone. Pass null for an imported viewing with an unknown date. Unmarking removes the project’s viewing; standalone logs are unaffected.",
    inputSchema: { project_id: movieIdSchema, movie_id: movieIdSchema, watched: z.boolean(), watched_on: datedViewing.optional() },
    annotations: editing,
  }, ({ project_id, movie_id, watched, watched_on }) => respond(async (client) => {
    const project = await getMovieProject(client, project_id);
    if (!project) throw new Error("Watch project not found.");
    return setProjectMovieWatched(client, project_id, movie_id, watched, watched_on === undefined ? movieToday(project.timezone) : watched_on);
  }));
}
