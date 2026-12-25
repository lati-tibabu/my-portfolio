import Link from "next/link";
import { FiArrowUpRight, FiCheck, FiPlus, FiStar } from "react-icons/fi";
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
  const hasFilters = Boolean(query || status || sort !== "recent");
  const featured = page === 1 && !hasFilters ? movies.find((movie) => movie.banner_url) : undefined;

  const resultsHref = (next: number) => {
    const search = new URLSearchParams({ page: String(next) });
    if (query) search.set("q", query);
    if (status) search.set("status", status);
    if (sort !== "recent") search.set("sort", sort);
    return `${moviesPath}?${search}`;
  };

  return (
    <div className="movie-shell movie-library">
      <header className="pw-head movie-library-heading">
        <div>
          <p className="pw-kicker">Library</p>
          <h1 className="pw-title">Movies</h1>
        </div>
        <Link href={`${moviesPath}/new`} className="pw-btn pw-btn-primary">
          <FiPlus aria-hidden="true" /> Add movie
        </Link>
      </header>
      <MovieNav />

      {featured && (
        <Link href={`${moviesPath}/${featured.id}`} className="movie-library-feature">
          <Artwork source={featured.banner_url} className="movie-library-feature-art" priority />
          <div className="movie-library-feature-caption">
            <div>
              {featured.release_year && <p>{featured.release_year}</p>}
              <span className="font-heading">{featured.title}</span>
            </div>
            <FiArrowUpRight aria-hidden="true" />
          </div>
        </Link>
      )}

      <section className="movie-section" aria-labelledby="movie-library">
        <div className="movie-section-head">
          <h2 id="movie-library">{hasFilters ? "Results" : "All movies"}</h2>
          <div className="movie-library-results">
            <span>{total} {total === 1 ? "movie" : "movies"}</span>
            {hasFilters && <Link href={moviesPath}>Reset filters</Link>}
          </div>
        </div>
        <form key={`${sort}:${status ?? ""}:${query}`} action={moviesPath} className="movie-filter movie-library-filter">
          <label className="movie-field movie-library-search">
            Search titles
            <input name="q" type="search" defaultValue={query} placeholder="Movie title" maxLength={200} />
          </label>
          <label className="movie-field">
            Watch status
            <select name="status" defaultValue={status ?? ""}>
              <option value="">Any status</option>
              <option value="watched">Watched</option>
              <option value="unwatched">Unwatched</option>
            </select>
          </label>
          <label className="movie-field">
            Sort by
            <select name="sort" defaultValue={sort}>
              <option value="recent">Recently added</option>
              <option value="title">Title A–Z</option>
              <option value="rating">Highest rated</option>
            </select>
          </label>
          <button className="movie-button" type="submit">Apply filters</button>
        </form>
        {movies.length ? (
          <ul className="movie-grid">
            {movies.map((movie) => (
              <li key={movie.id}>
                <Link className="movie-poster-card" href={`${moviesPath}/${movie.id}`}>
                  <div className="movie-card-media">
                    <Artwork source={movie.poster_url} className="movie-poster" />
                    {movie.watch_count > 0 && <span className="movie-watched-tag"><FiCheck aria-hidden="true" /> Watched</span>}
                  </div>
                  <div className="movie-card-copy">
                    <h3>{movie.title}</h3>
                    {(movie.release_year || movie.rating) && (
                      <p className="movie-card-meta">
                        {movie.release_year && <span>{movie.release_year}</span>}
                        {movie.rating && <span><FiStar aria-hidden="true" /> {movie.rating}/10</span>}
                      </p>
                    )}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <MovieEmpty title={query || status ? "No movies match" : page > 1 ? "No movies on this page" : "Your library is empty"}>
            {!hasFilters && page === 1 && (
              <Link href={`${moviesPath}/new`} className="movie-button movie-button-primary">Add your first movie</Link>
            )}
          </MovieEmpty>
        )}
        <MoviePagination page={page} total={total} limit={limit} href={resultsHref} />
      </section>
    </div>
  );
}
