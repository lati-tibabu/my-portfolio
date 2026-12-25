import NoteEditor from "../../components/NoteEditor";
import { requireNotesAdmin } from "../../lib/notes";

export const dynamic = "force-dynamic";

export default async function NewNotePage() {
  await requireNotesAdmin();
  return (
    <div className="pw-shell">
      <h1 className="pw-title mb-6">New note</h1>
      <NoteEditor />
    </div>
  );
}
