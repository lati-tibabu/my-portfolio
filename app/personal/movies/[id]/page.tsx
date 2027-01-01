import { notFound } from "next/navigation";
import { FiClock, FiStar, FiUser } from "react-icons/fi";
import { requirePersonalAdmin } from "../../../lib/personalAuth";
import { movieIdSchema } from "../../../lib/movies/model";
import { getMovie, listMovieViewings } from "../../../lib/movies/store";
import PersonalBreadcrumb from "../../components/PersonalBreadcrumb";
import Artwork from "../components/Artwork";
import MovieEditor from "../components/MovieEditor";
import PosterViewer from "../components/PosterViewer";
import { moviesPath, pageNumber } from "../components/Screen";
import Trailer from "../components/Trailer";
import WatchHistory from "../components/WatchHistory";

const limit = 15;

export default async function MovieDetailPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ page?: string }>;
}) {
  const client = await requirePersonalAdmin();
  const { id } = await params;
  if (!movieIdSchema.safeParse(id).success) notFound();
  const page = pageNumber((await searchParams).page);
  const [movie, { viewings, total }] = await Promise.all([
    getMovie(client, id), listMovieViewings(client, id, { limit, offset: (page - 1) * limit }),
  ]);
  if (!movie) notFound();

  const backdrop = movie.banner_url || movie.poster_url;
  const cast = movie.top_cast ?? [];

  return (
    <div className="movie-detail-scene">
      <div className="movie-shell">
        <PersonalBreadcrumb items={[{ label: "Movies", href: moviesPath }, { label: movie.title }]} />
        <section className="movie-detail-hero" aria-labelledby="movie-title">
          {backdrop && <Artwork className="movie-detail-art" source={backdrop} priority sizes="(max-width: 680px) 100vw, 45vw" />}
          <div className="movie-detail-heading">
            {(movie.release_year || movie.genres.length > 0) && (
              <div className="movie-detail-kicker">
                {movie.release_year && <span className="movie-detail-year">{movie.release_year}</span>}
                {movie.release_year && movie.genres.length > 0 && <span className="movie-detail-slash" aria-hidden="true">/</span>}
                {movie.genres.length > 0 && (
                  <ul className="movie-detail-genres" aria-label="Genres">
                    {movie.genres.map((genre, index) => <li key={`${genre}-${index}`}>{genre}</li>)}
                  </ul>
                )}
              </div>
            )}
            <h1 id="movie-title">{movie.title}</h1>
            {(movie.runtime_minutes || movie.rating) && (
              <ul className="movie-meta">
                {movie.runtime_minutes && <li><FiClock aria-hidden="true" /> {movie.runtime_minutes} min</li>}
                {movie.rating && <li><FiStar aria-hidden="true" /> {movie.rating}/10</li>}
              </ul>
            )}
          </div>
          {movie.poster_url && <PosterViewer source={movie.poster_url} title={movie.title} />}
          <MovieEditor movie={movie} />
        </section>
        <div className="movie-detail-grid movie-section">
          <div className="movie-stack">
            {(movie.synopsis || cast.length > 0) && (
              <section className="movie-panel movie-overview">
                {movie.synopsis && (
                  <div>
                    <h2>Description</h2>
                    <p className="movie-prose">{movie.synopsis}</p>
                  </div>
                )}
                {cast.length > 0 && (
                  <div>
                    <h2>Top cast</h2>
                    <ul className="movie-cast-list">
                      {cast.map((name, index) => (
                        <li key={`${name}-${index}`}><FiUser aria-hidden="true" />{name}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            )}
            {movie.trailer_url && <section className="movie-panel"><h2>Trailer</h2><Trailer url={movie.trailer_url} title={movie.title} /></section>}
            {movie.notes && <section className="movie-panel"><h2>Personal notes</h2><p className="movie-prose">{movie.notes}</p></section>}
          </div>
          <WatchHistory movieId={id} title={movie.title} viewings={viewings} lastWatchedOn={movie.last_watched_on} rating={movie.rating} page={page} total={total} limit={limit} />
        </div>
      </div>
    </div>
  );
}
