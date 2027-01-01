import Link from "next/link";
import { FiArrowUpRight, FiCalendar, FiFilm, FiPlus } from "react-icons/fi";
import { requirePersonalAdmin } from "../../../lib/personalAuth";
import { defaultMovieTimezone } from "../../../lib/movies/model";
import { describeMovieSchedule, movieToday } from "../../../lib/movies/schedule";
import { listMovieProjects } from "../../../lib/movies/store";
import PersonalBreadcrumb from "../../components/PersonalBreadcrumb";
import { ProjectFields } from "../components/Fields";
import { MovieEmpty, MovieNav, MoviePagination, moviesPath, pageNumber, Progress, trackerPath } from "../components/Screen";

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
    <div className="movie-shell movie-tracker">
      <PersonalBreadcrumb items={[{ label: "Movies", href: moviesPath }, { label: "Watch tracker" }]} />
      <header className="movie-page-heading">
        <h1 className="pw-title">Watch tracker</h1>
        <Link className="pw-btn pw-btn-primary" href={`${trackerPath}?${archived ? "archived=1&" : ""}create=1#new-project`}>
          <FiPlus aria-hidden="true" /> New project
        </Link>
      </header>
      <MovieNav tracker />
      {params.create === "1" && (
        <section id="new-project" className="movie-section movie-panel">
          <h2>New watch project</h2>
          <ProjectFields today={movieToday(defaultMovieTimezone)} />
        </section>
      )}
      <section className="movie-section" aria-label="Watch projects">
        <div className="movie-collection-bar">
          <nav className="movie-view-tabs" aria-label="Project status">
            <Link href={trackerPath} aria-current={archived ? undefined : "page"}>Active projects</Link>
            <Link href={`${trackerPath}?archived=1`} aria-current={archived ? "page" : undefined}>Archived</Link>
          </nav>
          <span>{total} {total === 1 ? "project" : "projects"}</span>
        </div>
        {projects.length > 0 ? (
          <ul className="movie-project-grid">
            {projects.map((project) => {
              const schedule = describeMovieSchedule(project);
              return (
                <li key={project.id}>
                  <Link href={`${trackerPath}/${project.id}`} className="movie-panel movie-project-card">
                    <div className="movie-project-card-top">
                      <span className="movie-history-icon"><FiFilm aria-hidden="true" /></span>
                      <FiArrowUpRight aria-hidden="true" />
                    </div>
                    <h3>{project.title}</h3>
                    {project.description && <p>{project.description}</p>}
                    <div className="movie-project-card-footer">
                      <span className="movie-schedule-label"><FiCalendar aria-hidden="true" /> {schedule.goal} per {schedule.period} · {schedule.days}</span>
                      <Progress label={`${project.watched_count} of ${project.movie_count} watched`} value={project.watched_count} max={project.movie_count} />
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : <MovieEmpty title={archived ? "No archived projects" : "No active projects"} />}
        <MoviePagination page={page} total={total} limit={limit} href={(next) => `${trackerPath}?page=${next}${archived ? "&archived=1" : ""}`} />
      </section>
    </div>
  );
}
