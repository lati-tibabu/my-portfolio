import Link from "next/link";
import { FiArrowUpRight, FiCalendar, FiPlus } from "react-icons/fi";
import { requirePersonalAdmin } from "../../../lib/personalAuth";
import { defaultMovieTimezone } from "../../../lib/movies/model";
import { describeMovieSchedule, movieToday } from "../../../lib/movies/schedule";
import { listMovieProjects } from "../../../lib/movies/store";
import { ProjectFields } from "../components/Fields";
import { MovieEmpty, MovieNav, MoviePagination, pageNumber, Progress, trackerPath } from "../components/Screen";

const limit = 18;

export default async function MovieTrackerPage({ searchParams }: {
  searchParams: Promise<{ archived?: string; page?: string; create?: string }>;
}) {
  const client = await requirePersonalAdmin();
  const params = await searchParams;
  const archived = params.archived === "1";
  const page = pageNumber(params.page);
  const { projects, total } = await listMovieProjects(client, { archived, limit, offset: (page - 1) * limit });

  return (
    <div className="movie-shell">
      <MovieNav tracker />
      <section className="movie-hero movie-tracker-hero">
        <div className="movie-hero-copy">
          <h1>Watch tracker</h1>
          <p>Set a watch order, pick your showtimes, and see your marathon take shape.</p>
          <Link className="movie-button movie-button-primary" href={`${trackerPath}?create=1#new-project`}><FiPlus aria-hidden="true" /> New project</Link>
        </div>
      </section>
      {params.create === "1" && (
        <section id="new-project" className="movie-section movie-panel">
          <h2>New watch project</h2>
          <ProjectFields today={movieToday(defaultMovieTimezone)} />
        </section>
      )}
      <section className="movie-section">
        <div className="movie-section-head">
          <h2>{archived ? "Archived projects" : "Watch projects"}</h2>
          <Link className="movie-button" href={archived ? trackerPath : `${trackerPath}?archived=1`}>{archived ? "Active projects" : "View archive"}</Link>
        </div>
        {projects.length > 0 ? (
          <ul className="movie-project-grid">
            {projects.map((project) => {
              const schedule = describeMovieSchedule(project);
              return (
                <li key={project.id}>
                  <Link href={`${trackerPath}/${project.id}`} className="movie-panel movie-project-card">
                    <div className="movie-section-head"><h3>{project.title}</h3><FiArrowUpRight aria-hidden="true" /></div>
                    {project.description && <p>{project.description}</p>}
                    <span className="movie-schedule-label"><FiCalendar aria-hidden="true" /> {schedule.goal} / {schedule.period} · {schedule.days}</span>
                    <Progress label={`${project.watched_count} of ${project.movie_count} watched`} value={project.watched_count} max={project.movie_count} />
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : <MovieEmpty title={archived ? "No archived projects" : "Ready for a marathon?"} />}
        <MoviePagination page={page} total={total} limit={limit} href={(next) => `${trackerPath}?page=${next}${archived ? "&archived=1" : ""}`} />
      </section>
    </div>
  );
}
