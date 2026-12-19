import { notFound } from "next/navigation";
import { FiClock, FiStar, FiUser } from "react-icons/fi";
import { requirePersonalAdmin } from "../../../lib/personalAuth";
import { movieIdSchema } from "../../../lib/movies/model";
import { getMovie, listMovieViewings } from "../../../lib/movies/store";
import Artwork from "../components/Artwork";
import MovieEditor from "../components/MovieEditor";
import { MovieBack, pageNumber } from "../components/Screen";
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
      {backdrop && (
        <div className="movie-detail-backdrop" aria-hidden="true">
          <Artwork source={backdrop} />
        </div>
      )}
      <div className="movie-shell">
        <MovieBack />
        <section className="movie-hero movie-detail-hero">
          {movie.banner_url && <Artwork className="movie-hero-art" source={movie.banner_url} priority />}
          <div className="movie-hero-copy">
            {movie.poster_url && <Artwork className="movie-detail-poster" source={movie.poster_url} />}
            <div>
              <h1>{movie.title}</h1>
              <ul className="movie-meta">
                {movie.release_year && <li>{movie.release_year}</li>}
                {movie.runtime_minutes && <li><FiClock aria-hidden="true" /> {movie.runtime_minutes} min</li>}
                {movie.rating && <li><FiStar aria-hidden="true" /> {movie.rating}/10</li>}
                {movie.genres.map((genre, index) => <li key={`${genre}-${index}`}>{genre}</li>)}
              </ul>
            </div>
          </div>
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
          <WatchHistory movieId={id} viewings={viewings} lastWatchedOn={movie.last_watched_on} page={page} total={total} limit={limit} />
        </div>
      </div>
    </div>
  );
}
