import NoteEditor from "../../../components/NoteEditor";
import { loadNoteBySlug } from "../../../lib/notes";

export const dynamic = "force-dynamic";

export default async function EditNotePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const note = await loadNoteBySlug(slug);
  return (
    <div className="mx-auto max-w-[1200px] px-6 pb-20 pt-12">
      <h1 className="mb-6 font-heading text-3xl tracking-[-0.03em]">Edit note</h1>
      <NoteEditor note={note} />
    </div>
  );
}
