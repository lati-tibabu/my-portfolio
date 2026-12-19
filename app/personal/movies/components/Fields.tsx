"use client";

import { useState, type ReactNode } from "react";
import { defaultMovieTimezone, movieWeekdays, type Movie, type MovieProject } from "../../../lib/movies/model";
import ActionForm from "./ActionForm";

export function Field({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return <label className={wide ? "movie-field movie-field-wide" : "movie-field"}><span>{label}</span>{children}</label>;
}

export function MovieFields({ movie }: { movie?: Movie }) {
  return (
    <ActionForm action="saveMovie">
      {movie && <input type="hidden" name="id" value={movie.id} />}
      <div className="movie-fields">
        <Field label="Title" wide><input name="title" defaultValue={movie?.title} required maxLength={200} /></Field>
        <Field label="Release year"><input name="release_year" type="number" min={1888} max={2200} defaultValue={movie?.release_year ?? ""} /></Field>
        <Field label="Runtime in minutes"><input name="runtime_minutes" type="number" min={1} max={1440} defaultValue={movie?.runtime_minutes ?? ""} /></Field>
        <Field label="Genres (comma separated)"><input name="genres" defaultValue={movie?.genres.join(", ")} placeholder="Action, Adventure" /></Field>
        <Field label="Your rating out of 10"><input name="rating" type="number" min={1} max={10} defaultValue={movie?.rating ?? ""} /></Field>
        <Field label="Poster URL"><input name="poster_url" type="url" defaultValue={movie?.poster_url ?? ""} placeholder="https://…" /></Field>
        <Field label="Banner URL"><input name="banner_url" type="url" defaultValue={movie?.banner_url ?? ""} placeholder="https://…" /></Field>
        <Field label="Trailer URL" wide><input name="trailer_url" type="url" defaultValue={movie?.trailer_url ?? ""} placeholder="https://…" /></Field>
        <Field label="Movie description (optional)" wide><textarea name="synopsis" rows={4} maxLength={8000} defaultValue={movie?.synopsis} /></Field>
        <Field label="Top cast (optional, one name per line)" wide><textarea name="top_cast" rows={3} maxLength={2420} defaultValue={movie?.top_cast?.join("\n")} /></Field>
        <Field label="Personal notes" wide><textarea name="notes" rows={3} maxLength={8000} defaultValue={movie?.notes} /></Field>
      </div>
      <button className="movie-button movie-button-primary" type="submit">{movie ? "Save movie" : "Add to library"}</button>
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
