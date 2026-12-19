import Link from "next/link";
import { FiArrowLeft, FiFilm, FiPlay, FiTarget } from "react-icons/fi";
import type { ReactNode } from "react";

export const moviesPath = "/personal/movies";
export const trackerPath = `${moviesPath}/tracker`;

export function MovieNav({ tracker = false }: { tracker?: boolean }) {
  return (
    <nav className="movie-nav" aria-label="Movies">
      <Link href={moviesPath} aria-current={tracker ? undefined : "page"}><FiFilm aria-hidden="true" /> Library</Link>
      <Link href={trackerPath} aria-current={tracker ? "page" : undefined}><FiTarget aria-hidden="true" /> Watch tracker</Link>
    </nav>
  );
}

export function MovieBack({ tracker = false }: { tracker?: boolean }) {
  return <Link className="movie-back" href={tracker ? trackerPath : moviesPath}><FiArrowLeft aria-hidden="true" /> {tracker ? "Watch tracker" : "Movie library"}</Link>;
}

export function Progress({ value, max, label }: { value: number; max: number; label: string }) {
  return (
    <div className="movie-progress">
      <span>{label}</span>
      <progress value={Math.min(value, max)} max={Math.max(max, 1)} aria-label={label} />
    </div>
  );
}

export function MovieEmpty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="movie-empty">
      <FiPlay aria-hidden="true" />
      <h2>{title}</h2>
      {children}
    </div>
  );
}

export function MoviePagination({ page, total, limit, href }: { page: number; total: number; limit: number; href: (page: number) => string }) {
  const pages = Math.max(1, Math.ceil(total / limit));
  if (page < 2 && pages < 2) return null;
  return (
    <nav className="movie-pagination" aria-label="Pagination">
      {page > 1 && <Link className="movie-button" href={href(page - 1)}>Previous</Link>}
      <span>Page {page} of {pages}</span>
      {page < pages && <Link className="movie-button" href={href(page + 1)}>Next</Link>}
    </nav>
  );
}

export function pageNumber(input?: string) {
  const number = Number(input);
  return Number.isSafeInteger(number) ? Math.max(1, Math.min(number, 10000)) : 1;
}
