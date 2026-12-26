"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { FiArrowDown, FiArrowUp, FiPlus, FiX } from "react-icons/fi";
import { queueSearchLimit, type MovieQueueItem } from "../../../lib/movies/model";
import { searchQueueMovies } from "../actions";
import ActionForm from "./ActionForm";

type SearchResult = Awaited<ReturnType<typeof searchQueueMovies>>;

export default function QueueEditor({ projectId, revision, queue }: {
  projectId: string;
  revision: number;
  queue: Pick<MovieQueueItem, "movie_id" | "title">[];
}) {
  const [draft, setDraft] = useState(() => queue.map((item) => ({ id: item.movie_id, title: item.title })));
  const [results, setResults] = useState<SearchResult | null>(null);
  const [query, setQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const initialSearch = useRef<Promise<SearchResult> | null>(null);
  const dirty = draft.length !== queue.length || draft.some((item, index) => item.id !== queue[index]?.movie_id);

  useEffect(() => {
    let active = true;
    initialSearch.current ??= searchQueueMovies("");
    initialSearch.current.then(
      (result) => { if (active) setResults(result); },
      () => { if (active) setError("The library could not load. Try searching again."); },
    );
    return () => { active = false; };
  }, []);

  const loading = pending || (!results && !error);

  function search(nextQuery: string, nextOffset: number) {
    setError("");
    startTransition(async () => {
      try {
        setResults(await searchQueueMovies(nextQuery, nextOffset));
        setOffset(nextOffset);
        setSubmittedQuery(nextQuery);
      } catch {
        setError("The library search failed. Try again.");
      }
    });
  }

  function onSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    search(query, 0);
  }

  function move(index: number, direction: -1 | 1) {
    setDraft((items) => {
      const destination = index + direction;
      if (destination < 0 || destination >= items.length) return items;
      const next = [...items];
      [next[index], next[destination]] = [next[destination], next[index]];
      return next;
    });
  }

  return (
    <div className="movie-queue-editor">
      <div>
        <h3>Add from your library</h3>
        <form className="movie-filter" onSubmit={onSearch}>
          <input value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Find movies" placeholder="Search titles" maxLength={200} />
          <button className="movie-button" disabled={loading} type="submit">Search</button>
        </form>
        {error && <p role="alert" className="movie-action-error">{error}</p>}
        {loading && <p role="status">{pending ? "Searching…" : "Loading titles…"}</p>}
        <ul className="movie-picker-list movie-picker-scroll" tabIndex={0} aria-label="Library search results">
          {results?.movies.map((movie) => {
            const added = draft.some((item) => item.id === movie.id);
            return <li key={movie.id}>
              <span>{movie.title}{movie.release_year ? ` (${movie.release_year})` : ""}</span>
              <button className="movie-button" type="button" disabled={added || draft.length >= 500}
                onClick={() => setDraft((items) => [...items, movie])}
                aria-label={added ? `${movie.title} is in the queue` : `Add ${movie.title} to the queue`}>
                {added ? "Added" : <FiPlus aria-hidden="true" />}
              </button>
            </li>;
          })}
        </ul>
        {results?.total === 0 && <p>No matching movies in your library.</p>}
        <div className="movie-pagination">
          {offset > 0 && <button type="button" className="movie-button" disabled={loading} onClick={() => search(submittedQuery, offset - queueSearchLimit)}>Previous</button>}
          {results && offset + queueSearchLimit < results.total && <button type="button" className="movie-button" disabled={loading} onClick={() => search(submittedQuery, offset + queueSearchLimit)}>Next</button>}
        </div>
      </div>
      <div>
        <h3>Queue order <span>{draft.length}</span></h3>
        <ActionForm action="replaceQueue">
          <input type="hidden" name="id" value={projectId} />
          <input type="hidden" name="queue_revision" value={revision} />
          <ol className="movie-picker-list movie-picker-scroll" tabIndex={0} aria-label="Current watch order">
            {draft.map((item, index) => (
              <li key={item.id}>
                <input type="hidden" name="movie_ids" value={item.id} />
                <span>{index + 1}. {item.title}</span>
                <div className="movie-row-actions">
                  <button type="button" aria-label={`Move ${item.title} up`} disabled={index === 0} onClick={() => move(index, -1)}><FiArrowUp aria-hidden="true" /></button>
                  <button type="button" aria-label={`Move ${item.title} down`} disabled={index === draft.length - 1} onClick={() => move(index, 1)}><FiArrowDown aria-hidden="true" /></button>
                  <button type="button" aria-label={`Remove ${item.title} from the queue`} onClick={() => setDraft((items) => items.filter(({ id }) => id !== item.id))}><FiX aria-hidden="true" /></button>
                </div>
              </li>
            ))}
          </ol>
          {draft.length === 0 && <p>Add a movie to start the queue.</p>}
          <div className="movie-queue-save"><button className="movie-button movie-button-primary" type="submit" disabled={!dirty}>Save queue</button></div>
        </ActionForm>
      </div>
    </div>
  );
}
