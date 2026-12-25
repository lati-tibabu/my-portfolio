import NoteEditor from "../../../components/NoteEditor";
import { loadNoteBySlug } from "../../../lib/notes";

export const dynamic = "force-dynamic";

export default async function EditNotePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const note = await loadNoteBySlug(slug);
  return (
    <div className="pw-shell">
      <h1 className="pw-title mb-6">Edit note</h1>
      <NoteEditor note={note} />
    </div>
  );
}
