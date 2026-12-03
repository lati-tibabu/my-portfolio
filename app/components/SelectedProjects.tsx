import Image from "next/image";
import { FiExternalLink } from "react-icons/fi";
import type { DevJourneyItem } from "../data/cms";

const projectPreviews = [
  {
    match: /^student productivity hub\b/i,
    src: "/sph.png",
    alt: "Student Productivity Hub landing page",
  },
  {
    match: /^schoolstream\b/i,
    src: "/schoolstream.png",
    alt: "SchoolStream landing page",
  },
];

function ProjectLinks({ project }: { project: DevJourneyItem }) {
  if (!project.links.length) return null;

  return (
    <div className="selected-project-links">
      {project.links.map((link) => (
        <a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer">
          {link.label || "View project"}
          <FiExternalLink size={14} aria-hidden />
          <span className="sr-only"> for {project.title} (opens in a new tab)</span>
        </a>
      ))}
    </div>
  );
}

export default function SelectedProjects({ projects }: { projects: DevJourneyItem[] }) {
  if (!projects.length) return null;

  const projectsWithPreviews = projects.map((project) => ({
    project,
    preview: projectPreviews.find(({ match }) => match.test(project.title.trim())),
  }));
  const hasFeaturedSettings = projects.some((project) => typeof project.isFeatured === "boolean");
  const featured = hasFeaturedSettings
    ? projectsWithPreviews.filter(({ project }) => project.isFeatured)
    : projectsWithPreviews.filter(({ preview }) => preview).slice(0, 2);
  const featuredProjects = new Set(featured.map(({ project }) => project));
  const otherProjects = projects.filter((project) => !featuredProjects.has(project));

  return (
    <section id="work" className="selected-projects px-6" aria-labelledby="selected-projects-heading">
      <div className="mx-auto max-w-[1280px]">
        <div className="selected-projects-heading">
          <h2 id="selected-projects-heading" className="home-section-title font-heading">Selected projects</h2>
          {featured.length > 0 && otherProjects.length > 0 && (
            <a href="#more-projects" className="showcase-link">Browse more projects</a>
          )}
        </div>

        {featured.length > 0 && (
          <div className="selected-project-featured">
            {featured.map(({ project, preview }) => (
              <article key={project.id ?? project.title} className="selected-project-feature">
                {preview && (
                  <div className="selected-project-image">
                    <Image
                      src={preview.src}
                      alt={preview.alt}
                      width={1920}
                      height={1080}
                      sizes="(min-width: 1350px) 570px, (min-width: 768px) 45vw, 88vw"
                    />
                  </div>
                )}
                <div className="selected-project-copy">
                  <h3 className="font-heading">{project.title}</h3>
                  <p>{project.description}</p>
                  <ProjectLinks project={project} />
                </div>
              </article>
            ))}
          </div>
        )}

        {otherProjects.length > 0 && (
          <div id="more-projects" className="selected-project-directory">
            {featured.length > 0 && <h3 className="font-heading">More projects</h3>}
            <ul>
              {otherProjects.map((project) => {
                const Title = featured.length > 0 ? "h4" : "h3";
                return (
                  <li key={project.id ?? project.title} className="selected-project-entry">
                    <Title className="font-heading">{project.title}</Title>
                    <p>{project.description}</p>
                    <ProjectLinks project={project} />
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
