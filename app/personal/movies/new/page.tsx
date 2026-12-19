import { requirePersonalAdmin } from "../../../lib/personalAuth";
import { MovieFields } from "../components/Fields";
import { MovieBack } from "../components/Screen";

export default async function NewMoviePage() {
  await requirePersonalAdmin();

  return (
    <div className="movie-shell movie-narrow">
      <MovieBack />
      <section className="movie-panel movie-section">
        <h1>Add movie</h1>
        <MovieFields />
      </section>
    </div>
  );
}
