import Link from "next/link";
import { notFound } from "next/navigation";
import { FiCalendar, FiCheck, FiClock, FiPlay } from "react-icons/fi";
import { requirePersonalAdmin } from "../../../../lib/personalAuth";
import { movieIdSchema } from "../../../../lib/movies/model";
import { describeMovieSchedule, movieToday, planMovieSessions } from "../../../../lib/movies/schedule";
import { getMovieProject, getMovieProjectQueue, listMovies } from "../../../../lib/movies/store";
import ActionForm from "../../components/ActionForm";
import Artwork from "../../components/Artwork";
import { ProjectFields } from "../../components/Fields";
import QueueEditor from "../../components/QueueEditor";
import { MovieBack, moviesPath, Progress } from "../../components/Screen";

const displayDay = new Intl.DateTimeFormat("en", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

export default async function MovieProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const client = await requirePersonalAdmin();
  const { id } = await params;
  if (!movieIdSchema.safeParse(id).success) notFound();
  const project = await getMovieProject(client, id);
  if (!project) notFound();

  const [queue, library] = await Promise.all([
    getMovieProjectQueue(client, id), listMovies(client, { sort: "title", limit: 12 }),
  ]);
  const schedule = describeMovieSchedule(project);
  const plan = planMovieSessions(project, queue);
  const watched = queue.filter((item) => item.viewing_id).length;

  return (
    <div className="movie-shell">
      <MovieBack tracker />
      <section className="movie-hero movie-tracker-hero">
        <div className="movie-hero-copy">
          <h1>{project.title}</h1>
          {project.description && <p>{project.description}</p>}
          <span className="movie-schedule-label"><FiCalendar aria-hidden="true" /> {project.archived ? "Archived project" : `${schedule.goal} per ${schedule.period} · ${schedule.days}`}</span>
          <Progress label={`${watched} of ${queue.length} watched`} value={watched} max={queue.length} />
        </div>
      </section>

      <div className="movie-detail-grid movie-section">
        <section className="movie-panel">
          <div className="movie-section-head"><h2>Watch queue</h2><a className="movie-button" href="#edit-queue">Manage queue</a></div>
          {queue.length ? (
            <ol className="movie-queue-list">
              {queue.map((movie, index) => (
                <li key={movie.movie_id}>
                  <span className="movie-queue-position" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                  <Artwork source={movie.poster_url} className="movie-queue-art" />
                  <Link href={`${moviesPath}/${movie.movie_id}`}>
                    {movie.title}
                    {movie.runtime_minutes && <small>{movie.runtime_minutes} min</small>}
                  </Link>
                  <ActionForm action="setWatched" quiet>
                    <input type="hidden" name="id" value={id} />
                    <input type="hidden" name="movie_id" value={movie.movie_id} />
                    <input type="hidden" name="watched" value={movie.viewing_id ? "no" : "yes"} />
                    <button className={`movie-button ${movie.viewing_id ? "movie-button-watched" : ""}`}
                      type="submit" aria-pressed={Boolean(movie.viewing_id)} aria-label={`Watched: ${movie.title}`}>
                      {movie.viewing_id ? <FiCheck aria-hidden="true" /> : <FiPlay aria-hidden="true" />}
                      <span>{movie.viewing_id ? "Watched" : "Mark watched"}</span>
                    </button>
                  </ActionForm>
                </li>
              ))}
            </ol>
          ) : <p>Add movies in the order you want to watch them.</p>}
        </section>
        <section className="movie-panel">
          <h2>Showtimes</h2>
          <p className="movie-schedule-label"><FiClock aria-hidden="true" /> {schedule.times.join(", ")} · {project.timezone.replaceAll("_", " ")}</p>
          {!project.archived && <Progress label={`${plan.completedThisPeriod} of ${plan.goal} watched this ${plan.period}`} value={plan.completedThisPeriod} max={plan.goal} />}
          {plan.sessions.length > 0 ? (
            <ol className="movie-timeline">
              {plan.sessions.map(({ movie, date, time }, index) => (
                <li key={movie.movie_id}>
                  <span>{index === 0 ? "Next up · " : ""}{displayDay.format(new Date(`${date}T00:00:00Z`))} · {time}</span>
                  <Link href={`${moviesPath}/${movie.movie_id}`}>{movie.title}</Link>
                </li>
              ))}
            </ol>
          ) : <p>{project.archived ? "This project is archived." : queue.length ? "You’ve finished this queue." : "Showtimes appear when you add movies."}</p>}
        </section>
      </div>

      <section id="edit-queue" className="movie-panel movie-section">
        <h2>Manage queue</h2>
        <QueueEditor key={project.queue_revision} projectId={id} revision={project.queue_revision} queue={queue} initial={{
          movies: library.movies.map(({ id: movieId, title, release_year }) => ({ id: movieId, title, release_year })),
          total: library.total,
        }} />
      </section>
      <details className="movie-panel movie-disclosure movie-section">
        <summary>Schedule and project settings</summary>
        <ProjectFields project={project} today={movieToday(project.timezone)} />
        <ActionForm action="deleteProject" confirm={`Delete “${project.title}” and its queue? Movie records and viewings will stay in your library.`}>
          <input type="hidden" name="id" value={id} />
          <button type="submit" className="movie-button movie-button-danger">Delete project</button>
        </ActionForm>
      </details>
    </div>
  );
}
