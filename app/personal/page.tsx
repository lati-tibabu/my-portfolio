import type { Metadata } from "next";
import {
  FiBookOpen,
  FiCalendar,
  FiCheckSquare,
  FiFileText,
  FiFilm,
  FiFolder,
  FiInbox,
  FiMusic,
  FiStar,
  FiSun,
} from "react-icons/fi";
import { requirePersonalAdmin } from "../lib/personalAuth";
import PersonalHubLink from "./components/PersonalHubLink";

export const metadata: Metadata = {
  title: "Personal",
  robots: { index: false, follow: false },
};

export const revalidate = 0;

const personalSections = [
  { title: "Today", href: "/personal/today", description: "Daily brief and quick actions", Icon: FiSun },
  { title: "Inbox", href: "/personal/inbox", description: "Fast capture and triage", Icon: FiInbox },
  { title: "Projects", href: "/personal/projects", description: "Client and personal builds", Icon: FiFolder },
  { title: "Follow-ups", href: "/personal/follow-ups", description: "Tasks and client waiting list", Icon: FiCheckSquare },
  { title: "Notes", href: "/notes", description: "Private notes", Icon: FiFileText },
  { title: "Movies", href: "/personal/movies", description: "Library and watch tracker", Icon: FiFilm },
  { title: "Playlists", href: "/personal/playlists", description: "YouTube music collections", Icon: FiMusic },
  { title: "Books", href: "/personal/books", description: "Reading and learning queue", Icon: FiBookOpen },
  { title: "Weekly review", href: "/personal/review", description: "Snapshots and top priorities", Icon: FiCalendar },
];

const upcomingSections = [{ title: "Hobbies", Icon: FiStar }];

export default async function PersonalPage() {
  await requirePersonalAdmin();

  return (
    <>
      <section className="pw-hub-intro">
        <p className="pw-hub-eyebrow">Private Dossier</p>
        <h1 className="pw-hub-title">Personal</h1>
        <p className="pw-hub-subtitle">
          Projects, inbox triage, client follow-ups, reading queue, notes, and cinema log in one quiet room.
        </p>
      </section>

      <div className="pw-hub-grid-wrap">
        <ul className="pw-hub-grid">
          {personalSections.map(({ title, href, description, Icon }) => (
            <li key={href}>
              <PersonalHubLink href={href}>
                <span className="pw-hub-icon">
                  <Icon size={20} aria-hidden="true" />
                </span>
                <h2 className="pw-hub-tile-title">{title}</h2>
                <p className="pw-hub-tile-desc">{description}</p>
              </PersonalHubLink>
            </li>
          ))}
          {upcomingSections.map(({ title, Icon }) => (
            <li key={title}>
              <div className="pw-hub-tile pw-hub-tile-muted">
                <span className="pw-hub-icon">
                  <Icon size={20} aria-hidden="true" />
                </span>
                <h2 className="pw-hub-tile-title">{title}</h2>
                <p className="pw-hub-tile-desc">Coming soon</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
