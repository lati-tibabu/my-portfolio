import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import ReadableSharedNote from "../../components/ReadableSharedNote";
import SharedNoteReader from "../../components/SharedNoteReader";
import { getServiceRoleClient } from "../../admin/lib/server";
import { detectNoteFormat, NOTE_COLUMNS, noteExcerpt, noteFromRow } from "../../lib/notesShared";
import { noteShareUrl, shareLinkColumn } from "../../lib/noteLinks";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ view?: string | string[] }>;
};

const loadShared = cache(async (token: string) => {
  const value = token.toLowerCase();
  const column = shareLinkColumn(value);
  if (!column) notFound();
  const { data, error } = await getServiceRoleClient()
    .from("notes")
    .select(NOTE_COLUMNS)
    .eq(column, value)
    .not("share_token", "is", null)
    .maybeSingle();
  if (error || !data) notFound();
  return noteFromRow(data);
});

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
  const { token } = await params;
  const note = await loadShared(token);
  const title = note.title;
  const url = noteShareUrl(token, note.shareName);
  const interactive = (await searchParams).view === "interactive" && detectNoteFormat(note.content) === "html";
  const discoverable = note.shareReaderOptions.allowDiscovery;
  const description = discoverable
    ? noteExcerpt(note.content, { title }) || "A note shared by Lati Tibabu."
    : "A note shared by Lati Tibabu.";
  const images = note.coverImageUrl ? [{ url: note.coverImageUrl, alt: title }] : [];
  return {
    title,
    description,
    alternates: { canonical: url },
    robots: { index: discoverable && !interactive, follow: discoverable },
    openGraph: { type: "article", siteName: "Lati Tibabu", title, description, url, images },
    twitter: { card: images.length ? "summary_large_image" : "summary", title, description, images },
  };
}

export default async function SharedNotePage({ params, searchParams }: PageProps) {
  const { token } = await params;
  const note = await loadShared(token);
  if (!note.shareReaderOptions.allowDiscovery || detectNoteFormat(note.content) !== "html") {
    return <SharedNoteReader note={note} />;
  }

  const url = noteShareUrl(token, note.shareName);
  if ((await searchParams).view === "interactive") {
    return <SharedNoteReader note={note} back={
      <a className="m-3 inline-block w-fit rounded-lg border border-[var(--color-surface-border)] bg-[var(--color-surface)] px-3 py-2 text-sm underline" href={url}>
        Readable version
      </a>
    } />;
  }
  return <ReadableSharedNote note={note} interactiveUrl={`${url}?view=interactive`} />;
}
