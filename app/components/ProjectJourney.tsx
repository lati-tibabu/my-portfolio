"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { FaGithub } from "react-icons/fa";
import type { DevJourneyItem } from "../data/cms";
import { findRepo } from "../lib/githubRepos";
import "./ProjectJourney.css";

/** "Aura Backend Theme" -> "AB"; anything after a dash is a subtitle. */
const initials = (title: string) =>
  title.split(/\s[—–-]\s/)[0].replace(/[()]/g, "").split(/\s+/).slice(0, 2).map((word) => word[0]).join("").toUpperCase();

/** GitHub's social preview for a repo, or generated art when there is none. */
function Cover({ project, publicRepos }: { project: DevJourneyItem; publicRepos: string[] }) {
  const [failed, setFailed] = useState(false);
  const repo = findRepo(project);

  if (repo && publicRepos.includes(repo) && !failed) {
    return (
      <a className="deck-window" href={`https://github.com/${repo}`} target="_blank" rel="noopener noreferrer">
        <span className="deck-bar">
          <i /><i /><i />
          <span>github.com/{repo}</span>
        </span>
        <span className="deck-shot">
          <span aria-hidden="true">Loading preview…</span>
          {/* Loaded straight from GitHub: it can be slower than the Next image optimizer's timeout. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`https://opengraph.githubassets.com/1/${repo}`}
            alt={`GitHub repository preview for ${project.title}`}
            width={1200}
            height={600}
            loading="lazy"
            decoding="async"
            onError={() => setFailed(true)}
          />
        </span>
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    );
  }

  return (
    <div className="deck-art" aria-hidden="true">
      <span className="deck-ring" />
      <span className="deck-ring" />
      <span className="deck-ring" />
      <strong>{initials(project.title)}</strong>
      <small>IDEA → SYSTEM → IMPACT</small>
    </div>
  );
}

export default function ProjectJourney({ projects, publicRepos }: { projects: DevJourneyItem[]; publicRepos: string[] }) {
  const list = useRef<HTMLOListElement>(null);

  // Cards shrink and dim as the next one slides over them.
  useEffect(() => {
    const root = list.current;
    if (!root) return;
    const media = window.matchMedia("(min-width: 900px) and (min-height: 700px) and (prefers-reduced-motion: no-preference)");
    let frame = 0;
    const update = () => {
      frame = 0;
      const items = Array.from(root.children) as HTMLElement[];
      items.forEach((item, index) => {
        const next = items[index + 1];
        let covered = 0;
        if (media.matches && next) {
          const top = parseFloat(getComputedStyle(item).top) || 0;
          covered = Math.max(0, Math.min(1, (top + item.offsetHeight - next.getBoundingClientRect().top) / item.offsetHeight));
        }
        item.style.setProperty("--covered", covered.toFixed(3));
      });
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    schedule();
    media.addEventListener("change", schedule);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      media.removeEventListener("change", schedule);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [projects.length]);

  if (!projects.length) return null;

  return (
    <section id="work" className="deck mono-section" aria-labelledby="deck-heading">
      <div className="deck-frame">
        <div className="deck-head">
          <div>
            <p className="section-kicker">03 / Project journey</p>
            <h2 id="deck-heading">{projects.length} builds, one deck.</h2>
          </div>
          <Link href="/marketplace" className="hover:underline">Explore digital products ↗</Link>
        </div>
        <ol ref={list}>
          {projects.map((project, index) => (
            <li
              key={project.id ?? project.title}
              style={{ "--offset": Math.min(index, 4) } as CSSProperties}
            >
              <article className="deck-card">
                <div className="deck-copy">
                  <p className="deck-count">
                    <b>{String(index + 1).padStart(2, "0")}</b> / {String(projects.length).padStart(2, "0")}
                  </p>
                  <h3>{project.title}</h3>
                  <p className="deck-description">{project.description}</p>
                  {project.links.length > 0 && (
                    <div className="deck-links">
                      {project.links.map((link) => (
                        <a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer">
                          {/github\.com/i.test(link.url) && <FaGithub aria-hidden="true" />}
                          {link.label || "View project"} <span aria-hidden="true">↗</span>
                          <span className="sr-only"> (opens in a new tab)</span>
                        </a>
                      ))}
                    </div>
                  )}
                </div>
                <Cover project={project} publicRepos={publicRepos} />
              </article>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
