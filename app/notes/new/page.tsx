import NoteEditor from "../../components/NoteEditor";
import { requireNotesAdmin } from "../../lib/notes";

export const dynamic = "force-dynamic";

export default async function NewNotePage() {
  await requireNotesAdmin();
  return (
    <div className="mx-auto max-w-[1200px] px-6 pb-20 pt-12">
      <h1 className="mb-6 font-heading text-3xl tracking-[-0.03em]">New note</h1>
      <NoteEditor />
    </div>
  );
}
