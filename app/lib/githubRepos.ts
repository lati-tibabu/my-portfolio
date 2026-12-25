import type { DevJourneyItem } from "../data/cms";

/** "owner/repo" for the first GitHub repository linked from a project. */
export const findRepo = (project: DevJourneyItem) => {
  for (const { url } of project.links) {
    const match = url.match(/^https?:\/\/(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+)/i);
    if (match) return `${match[1]}/${match[2].replace(/\.git$/, "")}`;
  }
  return null;
};

/**
 * Private repositories only get a generic GitHub logo as their preview image,
 * so find out which ones are public. Cached for an hour to stay within
 * GitHub's unauthenticated rate limit.
 */
export async function loadPublicRepos(projects: DevJourneyItem[]) {
  const repos = [...new Set(projects.map(findRepo).filter((repo): repo is string => repo !== null))];
  const results = await Promise.all(
    repos.map(async (repo) => {
      try {
        const response = await fetch(`https://api.github.com/repos/${repo}`, {
          next: { revalidate: 3600 },
          signal: AbortSignal.timeout(4000),
        });
        return response.ok ? repo : null;
      } catch {
        return null;
      }
    }),
  );
  return results.filter((repo): repo is string => repo !== null);
}
