import Link from "next/link";
import { redirect } from "next/navigation";
import { loadActiveResume } from "../lib/resume/public";
import { RESUME_FILE_PATH } from "../lib/resume/shared";

export const revalidate = 0;

export default async function CVPage() {
  if (await loadActiveResume()) redirect(RESUME_FILE_PATH);

  return (
    <section className="portfolio-intro mx-auto max-w-3xl px-6 py-20">
      <h1 className="font-heading text-3xl">Resume</h1>
      <p className="my-4 text-[var(--color-on-surface-variant)]">The resume is currently unavailable.</p>
      <Link href="/" className="portfolio-button">Back to portfolio</Link>
    </section>
  );
}
