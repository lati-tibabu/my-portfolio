import { FiClock, FiMoreHorizontal, FiPlus, FiStar } from "react-icons/fi";
import { defaultMovieTimezone, type MovieViewing } from "../../../lib/movies/model";
import { movieToday } from "../../../lib/movies/schedule";
import ActionForm from "./ActionForm";
import { Field } from "./Fields";
import { MoviePagination, moviesPath } from "./Screen";

const watchDate = new Intl.DateTimeFormat("en", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });
const formatWatchDate = (date: string) => watchDate.format(new Date(`${date}T00:00:00Z`));

const scores = Array.from({ length: 10 }, (_, index) => index + 1);

export default function WatchHistory({ movieId, viewings, lastWatchedOn, rating, page, total, limit }: {
  movieId: string;
  viewings: MovieViewing[];
  lastWatchedOn: string | null;
  rating: number | null;
  page: number;
  total: number;
  limit: number;
}) {
  return (
    <section className="movie-panel movie-history" aria-labelledby="movie-watch-history">
      <div className="movie-history-head">
        <span className="movie-history-icon"><FiClock size={21} aria-hidden="true" /></span>
        <h2 id="movie-watch-history">Watch history</h2>
      </div>
      <div className="movie-watch-ticket">
        <div className="movie-ticket-stats">
          <div className="movie-ticket-count">
            <strong>{total}</strong>
            <span>{total === 1 ? "Viewing" : "Viewings"}</span>
          </div>
          {lastWatchedOn && (
            <div className="movie-ticket-last">
              <span>Last watched</span>
              <time dateTime={lastWatchedOn}>{formatWatchDate(lastWatchedOn)}</time>
            </div>
          )}
        </div>
        <ActionForm action="logViewing" className="movie-ticket-log">
          <input type="hidden" name="id" value={movieId} />
          <div className="movie-inline-fields">
            <Field label="Watch date"><input type="date" name="watched_on" defaultValue={movieToday(defaultMovieTimezone)} /></Field>
            <button type="submit" className="movie-button movie-button-primary"><FiPlus aria-hidden="true" /> Log watch</button>
          </div>
        </ActionForm>
      </div>
      <section id="movie-rating" className="movie-rating" aria-labelledby="movie-rating-title">
        <div className="movie-rating-heading">
          <h3 id="movie-rating-title"><FiStar aria-hidden="true" /> Your rating</h3>
          {rating !== null && <strong>{rating}<small>/10</small></strong>}
        </div>
        {total > 0 ? (
          <ActionForm action="rateMovie">
            <input type="hidden" name="id" value={movieId} />
            <div className="movie-rating-fields">
              <select key={rating ?? "unrated"} name="rating" aria-label="Your rating out of 10" defaultValue={rating ?? ""}>
                <option value="">Unrated</option>
                {scores.map((score) => (
                  <option key={score} value={score}>{score} / 10</option>
                ))}
              </select>
              <button type="submit" className="movie-button">Save rating</button>
            </div>
          </ActionForm>
        ) : (
          <>
            <p>Log a watch to rate this movie.</p>
            {rating !== null && (
              <ActionForm action="rateMovie">
                <input type="hidden" name="id" value={movieId} />
                <input type="hidden" name="rating" value="" />
                <button type="submit" className="movie-button movie-button-danger">Clear rating</button>
              </ActionForm>
            )}
          </>
        )}
      </section>
      {viewings.length > 0 && (
        <ul className="movie-history-list">
          {viewings.map((viewing) => (
            <li key={viewing.id}>
              <details className="movie-disclosure movie-viewing">
                <summary>
                  <span className="movie-viewing-marker" aria-hidden="true" />
                  <span className="movie-viewing-meta">
                    {viewing.watched_on ? <time dateTime={viewing.watched_on}>{formatWatchDate(viewing.watched_on)}</time> : <span>Date unknown</span>}
                    {viewing.project_id && <small>Watch project</small>}
                  </span>
                  <span className="movie-icon-button" aria-hidden="true"><FiMoreHorizontal size={18} /></span>
                </summary>
                <div className="movie-viewing-actions">
                  <ActionForm action="updateViewing">
                    <input type="hidden" name="id" value={viewing.id} />
                    <div className="movie-inline-fields">
                      <Field label="Watch date"><input type="date" name="watched_on" defaultValue={viewing.watched_on ?? ""} /></Field>
                      <button type="submit" className="movie-button">Save date</button>
                    </div>
                  </ActionForm>
                  <ActionForm action="deleteViewing" confirm="Remove this viewing from your history and any linked project progress?">
                    <input type="hidden" name="id" value={viewing.id} />
                    <button type="submit" className="movie-button movie-button-danger">Remove viewing</button>
                  </ActionForm>
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
      <MoviePagination page={page} total={total} limit={limit} href={(next) => `${moviesPath}/${movieId}?page=${next}`} />
    </section>
  );
}
