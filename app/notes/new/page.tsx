import { Suspense } from "react";
import NoteEditor from "../../components/NoteEditor";
import { listNoteFolders, requireNotesAdmin } from "../../lib/notes";
import PersonalBreadcrumb from "../../personal/components/PersonalBreadcrumb";
import { NotePageSkeleton } from "../NotesSkeleton";

export const dynamic = "force-dynamic";

type PageProps = { searchParams: Promise<{ folder?: string }> };

export default function NewNotePage({ searchParams }: PageProps) {
  return <Suspense fallback={<NotePageSkeleton editor />}><NewNote searchParams={searchParams} /></Suspense>;
}

async function NewNote({ searchParams }: PageProps) {
  await requireNotesAdmin();
  const { folder } = await searchParams;
  const destination = typeof folder === "string" ? (await listNoteFolders())?.find(({ id }) => id === folder) : undefined;
  return (
    <div className="pw-shell">
      <PersonalBreadcrumb
        items={[
          { label: "Notes", href: "/notes" },
          ...(destination ? [{ label: destination.name, href: `/notes?folder=${destination.id}` }] : []),
          { label: "New note" },
        ]}
      />
      <h1 className="pw-title mb-6">New note</h1>
      {destination && <p className="pw-meta mb-4">Folder: {destination.name}</p>}
      <NoteEditor initialFolderId={destination?.id} />
    </div>
  );
}
