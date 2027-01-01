import Link from "next/link";
import { FiArrowUpRight, FiCheck, FiClock, FiPlus, FiSearch } from "react-icons/fi";
import { requirePersonalAdmin } from "../../lib/personalAuth";
import { listMovieCards } from "../../lib/movies/store";
import PersonalBreadcrumb from "../components/PersonalBreadcrumb";
import Artwork from "./components/Artwork";
import QuickRating from "./components/QuickRating";
import { MovieEmpty, MovieNav, MoviePagination, moviesPath, pageNumber } from "./components/Screen";

const limit = 18;
const statuses = [
  { label: "All movies", value: undefined },
  { label: "To watch", value: "unwatched" },
  { label: "Watched", value: "watched" },
] as const;

export default async function MoviesPage({ searchParams }: {
  searchParams: Promise<{ q?: string; status?: string; sort?: string; page?: string }>;
}) {
  const client = await requirePersonalAdmin();
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 200) : "";
  const status = params.status === "watched" || params.status === "unwatched" ? params.status : undefined;
  const sort = params.sort === "title" || params.sort === "rating" ? params.sort : "recent";
  const page = pageNumber(params.page);
  const { movies, total } = await listMovieCards(client, { query, status, sort, limit, offset: (page - 1) * limit });
  const hasFilters = Boolean(query || status || sort !== "recent");
  const featured = page === 1 && !hasFilters ? movies.find((movie) => movie.banner_url) : undefined;

  const resultsHref = (next: number, nextStatus: typeof status) => {
    const search = new URLSearchParams();
    if (next > 1) search.set("page", String(next));
    if (query) search.set("q", query);
    if (nextStatus) search.set("status", nextStatus);
    if (sort !== "recent") search.set("sort", sort);
    return search.size ? `${moviesPath}?${search}` : moviesPath;
  };

  return (
    <div className="movie-shell movie-library">
      <PersonalBreadcrumb items={[{ label: "Movies" }]} />
      <header className="movie-page-heading">
        <h1 className="pw-title">Movies</h1>
        <Link href={`${moviesPath}/new`} className="pw-btn pw-btn-primary">
          <FiPlus aria-hidden="true" /> Add movie
        </Link>
      </header>
      <MovieNav />

      {featured && (
        <Link href={`${moviesPath}/${featured.id}`} className="movie-library-feature">
          <Artwork source={featured.banner_url} className="movie-library-feature-art" priority sizes="(max-width: 680px) 100vw, 65vw" />
          <div className="movie-library-feature-caption">
            <div>
              <span className="font-heading">{featured.title}</span>
              {featured.release_year && <p>{featured.release_year}</p>}
            </div>
            <FiArrowUpRight aria-hidden="true" />
          </div>
        </Link>
      )}

      <section className="movie-section" aria-label="Movie library">
        <div className="movie-collection-bar">
          <nav className="movie-view-tabs" aria-label="Watch status">
            {statuses.map(({ label, value }) => (
              <Link key={label} href={resultsHref(1, value)} aria-current={status === value ? "page" : undefined}>{label}</Link>
            ))}
          </nav>
          <div className="movie-library-results">
            <span>{total} {total === 1 ? "movie" : "movies"}</span>
            {hasFilters && <Link href={moviesPath}>Reset filters</Link>}
          </div>
        </div>
        <form key={`${sort}:${status ?? ""}:${query}`} action={moviesPath} className="movie-filter movie-library-filter">
          {status && <input type="hidden" name="status" value={status} />}
          <label className="movie-field movie-library-search">
            Search titles
            <span className="movie-search-input">
              <FiSearch aria-hidden="true" />
              <input name="q" type="search" defaultValue={query} placeholder="Find a movie" maxLength={200} />
            </span>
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
        {movies.length > 0 ? (
          <ul className="movie-grid">
            {movies.map((movie) => (
              <li key={movie.id}>
                <article className="movie-poster-card">
                  <div className="movie-card-media">
                    <Link className="movie-card-art-link" href={`${moviesPath}/${movie.id}`} aria-label={movie.title}>
                      <Artwork source={movie.poster_url} className="movie-poster" />
                    </Link>
                    {movie.watch_count > 0 && <span className="movie-watched-tag"><FiCheck aria-hidden="true" /> Watched</span>}
                    <QuickRating movieId={movie.id} title={movie.title} initialRating={movie.rating} variant="badge" />
                  </div>
                  <Link className="movie-card-copy" href={`${moviesPath}/${movie.id}`}>
                    <h3>{movie.title}</h3>
                    {(movie.release_year || movie.runtime_minutes) && (
                      <p className="movie-card-meta">
                        {movie.release_year && <span>{movie.release_year}</span>}
                        {movie.runtime_minutes && <span><FiClock aria-hidden="true" /> {movie.runtime_minutes} min</span>}
                      </p>
                    )}
                  </Link>
                </article>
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
        <MoviePagination page={page} total={total} limit={limit} href={(next) => resultsHref(next, status)} />
      </section>
    </div>
  );
}
