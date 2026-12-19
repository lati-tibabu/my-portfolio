"use client";

import { useState, type ReactNode } from "react";
import { FiFilm, FiImage, FiAlignLeft, FiCheck } from "react-icons/fi";
import { defaultMovieTimezone, movieWeekdays, type Movie, type MovieProject } from "../../../lib/movies/model";
import ActionForm from "./ActionForm";

export function Field({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return <label className={wide ? "movie-field movie-field-wide" : "movie-field"}><span>{label}</span>{children}</label>;
}

function MovieFieldGroup({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <fieldset className="movie-field-group">
      <legend><span>{icon}</span>{title}</legend>
      <div className="movie-fields">{children}</div>
    </fieldset>
  );
}

export function MovieFields({ movie, onCancel, onSaved }: { movie?: Movie; onCancel?: () => void; onSaved?: () => void }) {
  return (
    <ActionForm action="saveMovie" className="movie-editor-form" onSaved={onSaved}>
      {movie && <input type="hidden" name="id" value={movie.id} />}
      <div className="movie-editor-groups">
        <MovieFieldGroup title="Movie details" icon={<FiFilm aria-hidden="true" />}>
          <Field label="Title" wide><input name="title" defaultValue={movie?.title} required maxLength={200} /></Field>
          <Field label="Release year"><input name="release_year" type="number" min={1888} max={2200} defaultValue={movie?.release_year ?? ""} /></Field>
          <Field label="Runtime in minutes"><input name="runtime_minutes" type="number" min={1} max={1440} defaultValue={movie?.runtime_minutes ?? ""} /></Field>
          <Field label="Genres (comma separated)"><input name="genres" defaultValue={movie?.genres.join(", ")} placeholder="Action, Adventure" /></Field>
          <Field label="Your rating out of 10"><input name="rating" type="number" min={1} max={10} defaultValue={movie?.rating ?? ""} /></Field>
        </MovieFieldGroup>
        <MovieFieldGroup title="Artwork and trailer" icon={<FiImage aria-hidden="true" />}>
          <Field label="Poster URL"><input name="poster_url" type="url" defaultValue={movie?.poster_url ?? ""} placeholder="https://…" /></Field>
          <Field label="Banner URL"><input name="banner_url" type="url" defaultValue={movie?.banner_url ?? ""} placeholder="https://…" /></Field>
          <Field label="Trailer URL" wide><input name="trailer_url" type="url" defaultValue={movie?.trailer_url ?? ""} placeholder="https://…" /></Field>
        </MovieFieldGroup>
        <MovieFieldGroup title="Story and cast" icon={<FiAlignLeft aria-hidden="true" />}>
          <Field label="Movie description" wide><textarea name="synopsis" rows={4} maxLength={8000} defaultValue={movie?.synopsis} /></Field>
          <Field label="Top cast"><textarea name="top_cast" rows={3} maxLength={2420} placeholder="One name per line" defaultValue={movie?.top_cast?.join("\n")} /></Field>
          <Field label="Personal notes"><textarea name="notes" rows={3} maxLength={8000} defaultValue={movie?.notes} /></Field>
        </MovieFieldGroup>
      </div>
      <div className="movie-editor-actions">
        {onCancel && <button className="movie-button" type="button" onClick={onCancel}>Cancel</button>}
        <button className="movie-button movie-button-primary" type="submit"><FiCheck aria-hidden="true" />{movie ? "Save changes" : "Add to library"}</button>
      </div>
    </ActionForm>
  );
}

export function ProjectFields({ project, today }: { project?: MovieProject; today: string }) {
  const [cadence, setCadence] = useState(project?.cadence ?? "weekly");

  return (
    <ActionForm action="saveProject">
      {project && <input type="hidden" name="id" value={project.id} />}
      <div className="movie-fields">
        <Field label="Project name" wide><input name="title" defaultValue={project?.title} placeholder="Marvel marathon" required maxLength={200} /></Field>
        <Field label="Description" wide><textarea name="description" defaultValue={project?.description} rows={2} maxLength={4000} /></Field>
        <Field label="Start date"><input name="starts_on" type="date" required defaultValue={project?.starts_on ?? today} /></Field>
        <Field label="Frequency">
          <select name="cadence" value={cadence} onChange={(event) => setCadence(event.target.value === "daily" ? "daily" : "weekly")}>
            <option value="daily">Every day</option>
            <option value="weekly">Selected days each week</option>
          </select>
        </Field>
        {cadence === "weekly" && (
          <fieldset className="movie-field-wide movie-weekdays">
            <legend>Watch days</legend>
            <div>{movieWeekdays.map((day, index) => (
              <label key={day}><input type="checkbox" name="weekdays" value={index} defaultChecked={project?.weekdays.includes(index) ?? index === 5} />{day}</label>
            ))}</div>
          </fieldset>
        )}
        <Field label="Showtimes (24-hour, comma separated)">
          <input name="watch_times" required defaultValue={project?.watch_times.map((time) => time.slice(0, 5)).join(", ") ?? "20:00"} placeholder="19:00, 21:30" />
        </Field>
        <Field label="Time zone"><input name="timezone" required defaultValue={project?.timezone ?? defaultMovieTimezone} /></Field>
        {project && <label className="movie-check movie-field-wide"><input name="archived" type="checkbox" defaultChecked={project.archived} /> Archive project</label>}
      </div>
      <button className="movie-button movie-button-primary" type="submit">{project ? "Save schedule" : "Create watch project"}</button>
    </ActionForm>
  );
}
