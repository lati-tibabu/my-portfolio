import { requirePersonalAdmin } from "../../../lib/personalAuth";
import PersonalBreadcrumb from "../../components/PersonalBreadcrumb";
import { MovieFields } from "../components/Fields";
import { moviesPath } from "../components/Screen";

export default async function NewMoviePage() {
  await requirePersonalAdmin();

  return (
    <div className="movie-shell movie-narrow">
      <PersonalBreadcrumb items={[{ label: "Movies", href: moviesPath }, { label: "Add movie" }]} />
      <section className="movie-panel movie-section">
        <h1>Add movie</h1>
        <MovieFields />
      </section>
    </div>
  );
}
