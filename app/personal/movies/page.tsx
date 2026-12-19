import Link from "next/link";
import { FiArrowUpRight, FiCheck, FiPlus, FiSearch } from "react-icons/fi";
import { requirePersonalAdmin } from "../../lib/personalAuth";
import { listMovies } from "../../lib/movies/store";
import Artwork from "./components/Artwork";
import { MovieEmpty, MovieNav, MoviePagination, moviesPath, pageNumber } from "./components/Screen";

const limit = 18;

export default async function MoviesPage({ searchParams }: {
  searchParams: Promise<{ q?: string; status?: string; sort?: string; page?: string }>;
}) {
  const client = await requirePersonalAdmin();
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 200) : "";
  const status = params.status === "watched" || params.status === "unwatched" ? params.status : undefined;
  const sort = params.sort === "title" || params.sort === "rating" ? params.sort : "recent";
  const page = pageNumber(params.page);
  const { movies, total } = await listMovies(client, { query, status, sort, limit, offset: (page - 1) * limit });
  const featured = movies.find((movie) => movie.banner_url);

  const resultsHref = (next: number) => {
    const search = new URLSearchParams({ page: String(next) });
    if (query) search.set("q", query);
    if (status) search.set("status", status);
    if (sort !== "recent") search.set("sort", sort);
    return `${moviesPath}?${search}`;
  };

  return (
    <div className="movie-shell">
      <MovieNav />
      <section className="movie-hero">
        {featured && <Artwork source={featured.banner_url} className="movie-hero-art" priority />}
        <div className="movie-hero-copy">
          <h1>Movies</h1>
          <p>Keep your favorites, log rewatches, and plan what plays next.</p>
          <Link href={`${moviesPath}/new`} className="movie-button movie-button-primary"><FiPlus aria-hidden="true" /> Add movie</Link>
        </div>
      </section>

      <section className="movie-section" aria-labelledby="movie-library">
        <div className="movie-section-head">
          <h2 id="movie-library">Library</h2>
          <span>{total} {total === 1 ? "movie" : "movies"}</span>
        </div>
        <form action={moviesPath} className="movie-filter">
          <input name="q" aria-label="Search movie titles" defaultValue={query} placeholder="Search titles" maxLength={200} />
          <select name="status" aria-label="Watch status" defaultValue={status ?? ""}>
            <option value="">All movies</option>
            <option value="watched">Watched</option>
            <option value="unwatched">Unwatched</option>
          </select>
          <select name="sort" aria-label="Sort movies" defaultValue={sort}>
            <option value="recent">Recently added</option>
            <option value="title">Title A–Z</option>
            <option value="rating">Highest rated</option>
          </select>
          <button className="movie-button" type="submit"><FiSearch aria-hidden="true" /> Filter</button>
        </form>
        {movies.length ? (
          <ul className="movie-grid">
            {movies.map((movie) => (
              <li key={movie.id}>
                <Link className="movie-poster-card" href={`${moviesPath}/${movie.id}`}>
                  <Artwork source={movie.poster_url} className="movie-poster" />
                  {movie.watch_count > 0 && <span className="movie-watched-tag"><FiCheck aria-hidden="true" /> Watched</span>}
                  <div className="movie-card-copy">
                    <div><h3>{movie.title}</h3><p>{[movie.release_year, movie.rating && `${movie.rating}/10`].filter(Boolean).join(" · ")}</p></div>
                    <FiArrowUpRight aria-hidden="true" />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        ) : <MovieEmpty title={query || status || page > 1 ? "No movies match" : "Your library starts here"} />}
        <MoviePagination page={page} total={total} limit={limit} href={resultsHref} />
      </section>
    </div>
  );
}
