import { Suspense } from "react";
import NoteEditor from "../../../components/NoteEditor";
import { loadNoteBySlug } from "../../../lib/notes";
import PersonalBreadcrumb from "../../../personal/components/PersonalBreadcrumb";
import { NotePageSkeleton } from "../../NotesSkeleton";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ slug: string }> };

export default function EditNotePage({ params }: PageProps) {
  return <Suspense fallback={<NotePageSkeleton editor />}><EditNote params={params} /></Suspense>;
}

async function EditNote({ params }: PageProps) {
  const { slug } = await params;
  const note = await loadNoteBySlug(slug);
  return (
    <div className="pw-shell">
      <PersonalBreadcrumb
        items={[
          { label: "Notes", href: "/notes" },
          { label: note.title, href: `/notes/${note.slug}` },
          { label: "Edit" },
        ]}
      />
      <h1 className="pw-title mb-6">Edit note</h1>
      <NoteEditor note={note} />
    </div>
  );
}
