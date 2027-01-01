import Link from "next/link";
import { notFound } from "next/navigation";
import { FiArrowUpRight, FiCalendar, FiCheck, FiClock, FiPlay, FiStar } from "react-icons/fi";
import { requirePersonalAdmin } from "../../../../lib/personalAuth";
import { movieIdSchema } from "../../../../lib/movies/model";
import { describeMovieSchedule, movieToday, planMovieSessions } from "../../../../lib/movies/schedule";
import { getMovieProject, getMovieProjectQueue } from "../../../../lib/movies/store";
import PersonalBreadcrumb from "../../../components/PersonalBreadcrumb";
import ActionForm from "../../components/ActionForm";
import Artwork from "../../components/Artwork";
import { ProjectFields } from "../../components/Fields";
import ProjectDialog from "../../components/ProjectDialog";
import QueueEditor from "../../components/QueueEditor";
import { MoviePagination, moviesPath, pageNumber, Progress, trackerPath } from "../../components/Screen";

const queueLimit = 8;
const displayDay = new Intl.DateTimeFormat("en", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const showtime = (date: string, time: string) => `${displayDay.format(new Date(`${date}T00:00:00Z`))} · ${time}`;

export default async function MovieProjectPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ queue?: string; page?: string }>;
}) {
  const client = await requirePersonalAdmin();
  const { id } = await params;
  if (!movieIdSchema.safeParse(id).success) notFound();
  const [project, queue, query] = await Promise.all([
    getMovieProject(client, id), getMovieProjectQueue(client, id), searchParams,
  ]);
  if (!project) notFound();

  const schedule = describeMovieSchedule(project);
  const plan = planMovieSessions(project, queue);
  const watched = queue.filter((item) => item.viewing_id).length;
  const remaining = queue.length - watched;
  const activeFilter = query.queue === "all" || query.queue === "watched" || query.queue === "remaining"
    ? query.queue : remaining === 0 && watched > 0 ? "watched" : "remaining";
  const entries = queue.map((movie, index) => ({ movie, number: index + 1 })).filter(({ movie }) => (
    activeFilter === "all" || (activeFilter === "watched" ? Boolean(movie.viewing_id) : !movie.viewing_id)
  ));
  const page = Math.min(pageNumber(query.page), Math.max(1, Math.ceil(entries.length / queueLimit)));
  const visible = entries.slice((page - 1) * queueLimit, page * queueLimit);
  const next = !project.archived ? queue.find((movie) => !movie.viewing_id) : undefined;
  const [nextSession, ...laterSessions] = plan.sessions;
  const queueHref = (filter: string, nextPage = 1) => (
    `${trackerPath}/${id}?queue=${filter}${nextPage > 1 ? `&page=${nextPage}` : ""}#watch-queue`
  );
  const filters = [
    { id: "remaining", label: "To watch", count: remaining },
    { id: "watched", label: "Watched", count: watched },
    { id: "all", label: "All", count: queue.length },
  ];

  return (
    <div className="movie-shell movie-project">
      <div className="movie-project-toolbar">
        <PersonalBreadcrumb items={[{ label: "Movies", href: moviesPath }, { label: "Watch tracker", href: trackerPath }, { label: project.title }]} />
        <ProjectDialog mode="settings" title={project.title}>
          <ProjectFields project={project} today={movieToday(project.timezone)} />
          <ActionForm action="deleteProject" className="movie-editor-delete"
            confirm={`Delete “${project.title}” and its queue? Movie records and viewings will stay in your library.`}>
            <input type="hidden" name="id" value={id} />
            <button type="submit" className="movie-button movie-button-danger">Delete project</button>
          </ActionForm>
        </ProjectDialog>
      </div>

      <section className="movie-project-summary" aria-labelledby="movie-project-title">
        <div className="movie-project-intro">
          <h1 id="movie-project-title">{project.title}</h1>
          {project.description && <p>{project.description}</p>}
          <span className="movie-schedule-label">
            <FiCalendar aria-hidden="true" /> {project.archived ? "Archived project" : `${schedule.goal} per ${schedule.period} · ${schedule.days}`}
          </span>
          <Progress label={`${watched} of ${queue.length} watched`} value={watched} max={queue.length} />
        </div>
        {next && (
          <Link href={`${moviesPath}/${next.movie_id}`} className="movie-project-next">
            <Artwork source={next.poster_url} className="movie-project-next-poster" sizes="80px" />
            <div>
              <span>Next up</span>
              <h2>{next.title}</h2>
              {nextSession && <time dateTime={`${nextSession.date}T${nextSession.time}`}>{showtime(nextSession.date, nextSession.time)}</time>}
            </div>
            <FiArrowUpRight size={19} aria-hidden="true" />
          </Link>
        )}
      </section>

      <div className="movie-project-board">
        <section id="watch-queue" className="movie-panel movie-project-queue" aria-labelledby="watch-queue-title">
          <div className="movie-section-head">
            <h2 id="watch-queue-title">Watch queue</h2>
            <ProjectDialog mode="queue" title={project.title}>
              <QueueEditor key={project.queue_revision} projectId={id} revision={project.queue_revision}
                queue={queue.map(({ movie_id, title }) => ({ movie_id, title }))} />
            </ProjectDialog>
          </div>
          {queue.length > 0 && (
            <nav className="movie-queue-filters" aria-label="Filter watch queue">
              {filters.map(({ id: filter, label, count }) => (
                <Link key={filter} href={queueHref(filter)} aria-current={filter === activeFilter ? "page" : undefined}>
                  {label} <span>{count}</span>
                </Link>
              ))}
            </nav>
          )}
          {visible.length > 0 ? (
            <ol className="movie-queue-list">
              {visible.map(({ movie, number }) => (
                <li key={movie.movie_id} value={number}>
                  <span className="movie-queue-position" aria-hidden="true">{String(number).padStart(2, "0")}</span>
                  <Artwork source={movie.poster_url} className="movie-queue-art" sizes="40px" />
                  <div className="movie-queue-title">
                    <Link href={`${moviesPath}/${movie.movie_id}`}>{movie.title}</Link>
                    <div className="movie-queue-meta">
                      {movie.runtime_minutes && <span>{movie.runtime_minutes} min</span>}
                      {movie.viewing_id && (
                        <Link href={`${moviesPath}/${movie.movie_id}#movie-rating`} aria-label={`Rate ${movie.title}`}>
                          <FiStar aria-hidden="true" /> Rate
                        </Link>
                      )}
                    </div>
                  </div>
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
          ) : (
            <p className="movie-queue-empty">{queue.length === 0 ? "Add movies from your library to start the queue." : activeFilter === "watched" ? "No movies watched yet." : "You’ve finished this queue."}</p>
          )}
          <MoviePagination page={page} total={entries.length} limit={queueLimit} href={(nextPage) => queueHref(activeFilter, nextPage)} />
        </section>

        <section className="movie-panel movie-project-agenda" aria-labelledby="project-showtimes">
          <div className="movie-section-head"><h2 id="project-showtimes">Showtimes</h2><FiClock aria-hidden="true" /></div>
          <p className="movie-schedule-label">{schedule.times.join(", ")} · {project.timezone.replaceAll("_", " ")}</p>
          {!project.archived && <Progress label={`${plan.completedThisPeriod} of ${plan.goal} watched this ${plan.period}`} value={plan.completedThisPeriod} max={plan.goal} />}
          {laterSessions.length > 0 && (
            <ol className="movie-timeline">
              {laterSessions.map(({ movie, date, time }) => (
                <li key={movie.movie_id}>
                  <time dateTime={`${date}T${time}`}>{showtime(date, time)}</time>
                  <Link href={`${moviesPath}/${movie.movie_id}`}>{movie.title}</Link>
                </li>
              ))}
            </ol>
          )}
          {!nextSession && <p className="movie-agenda-empty">{project.archived ? "This project is archived." : queue.length ? "You’ve finished this queue." : "Showtimes appear when you add movies."}</p>}
        </section>
      </div>
    </div>
  );
}
