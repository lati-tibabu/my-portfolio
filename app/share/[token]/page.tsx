import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import SharedNoteReader from "../../components/SharedNoteReader";
import { getServiceRoleClient } from "../../admin/lib/server";
import { NOTE_COLUMNS, noteFromRow } from "../../lib/notesShared";
import { noteShareUrl, shareLinkColumn } from "../../lib/noteLinks";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ token: string }> };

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

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { token } = await params;
  const note = await loadShared(token);
  const title = note.title;
  const description = "A note shared by Lati Tibabu.";
  const url = noteShareUrl(token, note.shareName);
  const images = note.coverImageUrl ? [{ url: note.coverImageUrl, alt: title }] : [];
  return {
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: { type: "article", siteName: "Lati Tibabu", title, description, url, images },
    twitter: { card: images.length ? "summary_large_image" : "summary", title, description, images },
  };
}

export default async function SharedNotePage({ params }: PageProps) {
  const { token } = await params;
  const note = await loadShared(token);
  return <SharedNoteReader note={note} />;
}
