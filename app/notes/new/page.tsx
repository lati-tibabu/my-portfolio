import NoteEditor from "../../components/NoteEditor";
import { listNoteFolders, requireNotesAdmin } from "../../lib/notes";

export const dynamic = "force-dynamic";

export default async function NewNotePage({ searchParams }: { searchParams: Promise<{ folder?: string }> }) {
  await requireNotesAdmin();
  const { folder } = await searchParams;
  const destination = typeof folder === "string" ? (await listNoteFolders())?.find(({ id }) => id === folder) : undefined;
  return (
    <div className="pw-shell">
      <h1 className="pw-title mb-6">New note</h1>
      {destination && <p className="pw-meta mb-4">Folder: {destination.name}</p>}
      <NoteEditor initialFolderId={destination?.id} />
    </div>
  );
}
