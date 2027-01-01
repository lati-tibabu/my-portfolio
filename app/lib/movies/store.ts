import type { SupabaseClient } from "@supabase/supabase-js";
import type { Movie, MovieInput, MovieProject, MovieProjectInput, MovieQueueItem, MovieViewing } from "./model";
import { queueSearchLimit } from "./model";

type PageOptions = { offset?: number; limit?: number };
type MovieListOptions = PageOptions & { query?: string; status?: "watched" | "unwatched"; sort?: "recent" | "title" | "rating" };

const titleSearch = (query?: string) => query?.replace(/[%_*\\]/g, " ").trim();

function requestMovies(client: SupabaseClient, columns: string, { query, status, sort, limit = 24, offset = 0 }: MovieListOptions) {
  let request = client.from("movie_library").select(columns, { count: "exact" });
  const search = titleSearch(query);
  if (search) request = request.ilike("title", `%${search}%`);
  if (status === "watched") request = request.gt("watch_count", 0);
  if (status === "unwatched") request = request.eq("watch_count", 0);
  if (sort === "title") request = request.order("title");
  else if (sort === "rating") request = request.order("rating", { ascending: false, nullsFirst: false }).order("title");
  else request = request.order("created_at", { ascending: false });
  return request.order("id").range(offset, offset + limit - 1);
}

export async function listMovies(client: SupabaseClient, options: MovieListOptions = {}) {
  const { data, count, error } = await requestMovies(client, "*", options);
  if (error) throw error;
  return { movies: (data ?? []) as unknown as Movie[], total: count ?? 0 };
}

export async function listMovieCards(client: SupabaseClient, options: MovieListOptions) {
  const columns = "id,title,release_year,runtime_minutes,rating,poster_url,banner_url,watch_count";
  type MovieCard = Pick<Movie, "id" | "title" | "release_year" | "runtime_minutes" | "rating" | "poster_url" | "banner_url" | "watch_count">;
  const { data, count, error } = await requestMovies(client, columns, options);
  if (error) throw error;
  return { movies: (data ?? []) as unknown as MovieCard[], total: count ?? 0 };
}

export async function listQueueMovies(client: SupabaseClient, query: string, offset: number) {
  let request = client.from("movies").select("id,title,release_year", { count: "exact" });
  const search = titleSearch(query);
  if (search) request = request.ilike("title", `%${search}%`);
  const { data, count, error } = await request.order("title").order("id").range(offset, offset + queueSearchLimit - 1);
  if (error) throw error;
  return { movies: (data ?? []) as Pick<Movie, "id" | "title" | "release_year">[], total: count ?? 0 };
}

export async function movieHasViewing(client: SupabaseClient, movieId: string) {
  const { data, error } = await client.from("movie_viewings").select("id").eq("movie_id", movieId).limit(1);
  if (error) throw error;
  return Boolean(data.length);
}

export async function getMovie(client: SupabaseClient, id: string) {
  const { data, error } = await client.from("movie_library").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data as Movie | null;
}

export async function createMovies(client: SupabaseClient, movies: MovieInput[]) {
  const { data, error } = await client.from("movies").insert(movies).select("id,title");
  if (error) throw error;
  return data as Pick<Movie, "id" | "title">[];
}

export async function updateMovie(client: SupabaseClient, id: string, changes: Partial<MovieInput>) {
  const { data, error } = await client.from("movies").update(changes).eq("id", id).select("id,title").maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Movie not found.");
  return data as Pick<Movie, "id" | "title">;
}

async function deleteRow(client: SupabaseClient, table: "movies" | "movie_projects" | "movie_viewings", id: string) {
  const { data, error } = await client.from(table).delete().eq("id", id).select("id").maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Record not found.");
}

export const deleteMovie = (client: SupabaseClient, id: string) => deleteRow(client, "movies", id);
export const deleteMovieProject = (client: SupabaseClient, id: string) => deleteRow(client, "movie_projects", id);
export const deleteMovieViewing = (client: SupabaseClient, id: string) => deleteRow(client, "movie_viewings", id);

export async function listMovieViewings(client: SupabaseClient, movieId: string, { limit = 25, offset = 0 }: PageOptions = {}) {
  const { data, count, error } = await client.from("movie_viewings").select("id,movie_id,project_id,watched_on", { count: "exact" })
    .eq("movie_id", movieId).order("watched_on", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false }).order("id").range(offset, offset + limit - 1);
  if (error) throw error;
  return { viewings: (data ?? []) as MovieViewing[], total: count ?? 0 };
}

export async function logMovieViewing(client: SupabaseClient, movieId: string, watchedOn: string | null, id?: string) {
  const row = { movie_id: movieId, watched_on: watchedOn, project_id: null };
  const table = client.from("movie_viewings");
  const request = id ? table.upsert({ ...row, id }, { onConflict: "id", ignoreDuplicates: true }) : table.insert(row);
  const { data, error } = await request.select("id,movie_id,project_id,watched_on");
  if (error) throw error;
  if (data[0]) return data[0] as MovieViewing;
  if (!id) throw new Error("Viewing could not be saved.");
  const { data: existing, error: lookupError } = await client.from("movie_viewings")
    .select("id,movie_id,project_id,watched_on").eq("id", id).eq("movie_id", movieId).maybeSingle();
  if (lookupError) throw lookupError;
  if (!existing) throw new Error("Viewing ID is already in use.");
  return existing as MovieViewing;
}

export async function updateMovieViewing(client: SupabaseClient, id: string, watchedOn: string | null) {
  const { data, error } = await client.from("movie_viewings").update({ watched_on: watchedOn })
    .eq("id", id).select("id,movie_id,project_id,watched_on").maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Viewing not found.");
  return data as MovieViewing;
}

export async function listMovieProjects(client: SupabaseClient, { archived = false, limit = 24, offset = 0 }: PageOptions & { archived?: boolean } = {}) {
  const { data, count, error } = await client.from("movie_project_progress").select("*", { count: "exact" })
    .eq("archived", archived).order("created_at", { ascending: false }).order("id").range(offset, offset + limit - 1);
  if (error) throw error;
  return { projects: (data ?? []) as MovieProject[], total: count ?? 0 };
}

export async function getMovieProject(client: SupabaseClient, id: string) {
  const { data, error } = await client.from("movie_project_progress").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data as MovieProject | null;
}

export async function createMovieProject(client: SupabaseClient, project: MovieProjectInput) {
  const { data, error } = await client.from("movie_projects").insert(project).select("id,title").single();
  if (error) throw error;
  return data as Pick<MovieProject, "id" | "title">;
}

export async function updateMovieProject(client: SupabaseClient, id: string, changes: Partial<MovieProjectInput>) {
  const { data, error } = await client.from("movie_projects").update(changes).eq("id", id).select("id,title").maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Watch project not found.");
  return data as Pick<MovieProject, "id" | "title">;
}

export async function getMovieProjectQueue(client: SupabaseClient, id: string) {
  const { data, error } = await client.from("movie_project_queue")
    .select("movie_id,position,title,poster_url,runtime_minutes,viewing_id,watched_on")
    .eq("project_id", id).order("position").order("movie_id").limit(500);
  if (error) throw error;
  const items = (data ?? []) as Omit<MovieQueueItem, "rating">[];
  if (!items.length) return [];

  // Load ratings in small chunks so long queues never hit PostgREST URL limits.
  const ids = items.map((item) => item.movie_id);
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += 100) chunks.push(ids.slice(i, i + 100));
  const ratingMap = new Map<string, number | null>();
  const responses = await Promise.all(
    chunks.map((chunk) => client.from("movies").select("id,rating").in("id", chunk)),
  );
  for (const response of responses) {
    if (response.error) throw response.error;
    for (const row of response.data ?? []) {
      ratingMap.set(row.id as string, (row.rating as number | null) ?? null);
    }
  }
  return items.map((item) => ({ ...item, rating: ratingMap.get(item.movie_id) ?? null }));
}

export async function replaceMovieProjectQueue(client: SupabaseClient, id: string, revision: number, movieIds: string[]) {
  const { data, error } = await client.rpc("replace_movie_project_queue", {
    p_project_id: id, p_movie_ids: movieIds, p_revision: revision,
  });
  if (error) throw error;
  return { queue_revision: data as number };
}

export async function setProjectMovieWatched(client: SupabaseClient, projectId: string, movieId: string, watched: boolean, watchedOn: string | null) {
  if (watched) {
    const { error } = await client.from("movie_viewings").upsert({
      project_id: projectId, movie_id: movieId, watched_on: watchedOn,
    }, { onConflict: "project_id,movie_id", ignoreDuplicates: true });
    if (error) throw error;
  } else {
    const { error } = await client.from("movie_viewings").delete().eq("project_id", projectId).eq("movie_id", movieId);
    if (error) throw error;
  }
  return { project_id: projectId, movie_id: movieId, watched };
}
