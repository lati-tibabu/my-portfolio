import type { Metadata } from "next";
import Link from "next/link";
import { FiArrowRight, FiBookOpen, FiFileText, FiFilm, FiStar } from "react-icons/fi";
import { requirePersonalAdmin } from "../lib/personalAuth";

export const metadata: Metadata = {
  title: "Personal",
  robots: { index: false, follow: false },
};

const personalSections = [
  { title: "Notes", href: "/notes", description: "Private notes", Icon: FiFileText },
  { title: "Movies", href: "/personal/movies", description: "Library and watch tracker", Icon: FiFilm },
];

const upcomingSections = [
  { title: "Books", Icon: FiBookOpen },
  { title: "Hobbies", Icon: FiStar },
];

const tileClass = "portfolio-card flex h-full flex-col rounded-xl border border-[var(--color-surface-border)] bg-[var(--color-surface-container-lowest)] p-5 sm:p-6";
const iconClass = "mb-6 flex size-11 items-center justify-center rounded-lg bg-[var(--color-surface-container-low)]";

export default async function PersonalPage() {
  await requirePersonalAdmin();

  return (
    <>
      <section className="portfolio-intro px-6 py-12 md:py-16">
        <div className="portfolio-frame mx-auto max-w-[1120px]">
          <h1 className="portfolio-title font-heading text-5xl tracking-tight md:text-6xl">Personal</h1>
        </div>
      </section>

      <div className="px-6 pb-16 pt-8 md:pt-10">
        <ul className="portfolio-frame mx-auto grid max-w-[1120px] grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {personalSections.map(({ title, href, description, Icon }) => (
            <li key={href}>
              <Link
                href={href}
                className={`${tileClass} transition-colors hover:border-[var(--color-electric-blue)] hover:bg-[var(--color-surface-container-low)]`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className={iconClass}><Icon size={22} aria-hidden="true" /></span>
                  <FiArrowRight size={18} className="mt-3 shrink-0" aria-hidden="true" />
                </div>
                <h2 className="font-heading text-lg sm:text-xl">{title}</h2>
                <p className="mt-1 text-sm text-[var(--color-on-surface-variant)]">{description}</p>
              </Link>
            </li>
          ))}
          {upcomingSections.map(({ title, Icon }) => (
            <li key={title}>
              <div className={tileClass}>
                <span className={`${iconClass} text-[var(--color-on-surface-variant)]`}>
                  <Icon size={22} aria-hidden="true" />
                </span>
                <h2 className="font-heading text-lg sm:text-xl">{title}</h2>
                <p className="mt-1 text-sm text-[var(--color-on-surface-variant)]">Coming soon</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
