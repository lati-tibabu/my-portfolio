import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { FiArrowLeft, FiArrowUpRight, FiFileText, FiFolder } from "react-icons/fi";
import { z } from "zod";
import { getServiceRoleClient } from "../../../admin/lib/server";
import SharedNoteReader from "../../../components/SharedNoteReader";
import { isNoteFolderShareToken, readFolderShare, sharedFolderPageSize } from "../../../lib/noteFolderShares";
import { noteFolderShareHref } from "../../../lib/noteLinks";
import { noteFromRow } from "../../../lib/notesShared";
import "./shared-folder.css";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ folder?: string; note?: string; page?: string }>;
};

const uuid = z.uuid();

const load = cache(async (token: string, folder: string | null, note: string | null, page: number) => {
  if (!isNoteFolderShareToken(token) || (folder !== null && !uuid.safeParse(folder).success)
    || (note !== null && !uuid.safeParse(note).success)) notFound();
  const result = await readFolderShare(getServiceRoleClient(), token, folder, note, page);
  if (!result || (note && !result.note)) notFound();
  return result;
});

async function getPage({ params, searchParams }: PageProps) {
  const [{ token }, search] = await Promise.all([params, searchParams]);
  const noteId = search.note ?? null;
  const folderId = search.folder ?? null;
  const page = noteId ? 1 : Math.min(10_000, Math.max(1, Number.parseInt(search.page ?? "", 10) || 1));
  return { token, folderId, page, ...await load(token, folderId, noteId, page) };
}

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const { folder, note } = await getPage(props);
  return { title: note?.title ?? folder.name, robots: { index: false, follow: false } };
}

export default async function SharedFolderPage(props: PageProps) {
  const { token, folderId, page, folder, note, entries } = await getPage(props);
  const href = (next: number) => noteFolderShareHref(token, { folderId: folderId ?? undefined, page: next });

  if (note) {
    return (
      <SharedNoteReader note={noteFromRow(note)} back={
        <Link className="shared-folder-back" prefetch={false}
          href={noteFolderShareHref(token, { folderId: folder.parent_id ? folder.id : undefined })}>
          <FiArrowLeft aria-hidden="true" /> {folder.name}
        </Link>
      } />
    );
  }

  return (
    <section className="shared-folder" aria-labelledby="shared-folder-title">
      {folder.parent_id && (
        <Link className="shared-folder-back" prefetch={false} href={noteFolderShareHref(token, { folderId: folder.parent_id })}>
          <FiArrowLeft aria-hidden="true" /> Parent folder
        </Link>
      )}
      <header className="shared-folder-heading">
        <p className="portfolio-eyebrow">Shared folder</p>
        <h1 className="portfolio-title" id="shared-folder-title">{folder.name}</h1>
      </header>
      {entries.length ? (
        <ul className="shared-folder-list">
          {entries.slice(0, sharedFolderPageSize).map(({ id, title, kind }) => {
            const Icon = kind === "folder" ? FiFolder : FiFileText;
            return (
              <li key={`${kind}-${id}`}>
                <Link prefetch={false} aria-label={kind === "folder" ? `Folder: ${title}` : undefined}
                  href={noteFolderShareHref(token, kind === "folder" ? { folderId: id } : { noteId: id })}>
                  <Icon size={18} aria-hidden="true" />
                  <span>{title}</span>
                  <FiArrowUpRight aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : <p className="shared-folder-empty">{page > 1 ? "No items on this page." : "This folder is empty."}</p>}
      {(page > 1 || entries.length > sharedFolderPageSize) && (
        <nav className="shared-folder-pagination" aria-label="Folder pages">
          {page > 1 && <Link prefetch={false} href={href(page - 1)}>Previous</Link>}
          <span>Page {page}</span>
          {page < 10_000 && entries.length > sharedFolderPageSize && <Link prefetch={false} href={href(page + 1)}>Next</Link>}
        </nav>
      )}
    </section>
  );
}
