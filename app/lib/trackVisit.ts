import { hasSupabaseBrowserConfig, supabaseBrowser } from "./supabase/browser";

const visitorStorageKey = "portfolio-visitor-id";
const sessionStorageKey = "portfolio-session-id";

const getId = (storage: Storage, key: string) => {
  let value = storage.getItem(key);
  if (!value) {
    value = crypto.randomUUID();
    storage.setItem(key, value);
  }
  return value;
};

export async function trackVisit(pathname: string, search: string) {
  if (pathname.startsWith("/admin") || pathname.startsWith("/share/folder/")) return;

  if (supabaseBrowser && hasSupabaseBrowserConfig()) {
    try {
      const { data } = await supabaseBrowser.auth.getSession();
      if (data.session?.user) {
        return;
      }
    } catch {
      // Ignore auth error and continue
    }
  }

  const visitorId = getId(localStorage, visitorStorageKey);
  const sessionId = getId(sessionStorage, sessionStorageKey);

  let skipViewIncrement = false;
  const blogMatch = /^\/blog\/([^/?#]+)$/.exec(pathname);
  if (blogMatch?.[1]) {
    try {
      const viewedKey = "portfolio-viewed-blogs";
      const raw = sessionStorage.getItem(viewedKey);
      const viewed = raw ? (JSON.parse(raw) as string[]) : [];
      if (viewed.includes(blogMatch[1])) {
        skipViewIncrement = true;
      } else {
        sessionStorage.setItem(
          viewedKey,
          JSON.stringify([...viewed.slice(-49), blogMatch[1]]),
        );
      }
    } catch {
      // Ignore sessionStorage restrictions
    }
  }

  await fetch("/api/visit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      visitorId,
      sessionId,
      page: pathname,
      query: search,
      skipViewIncrement,
      language: navigator.language,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      colorScheme: window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light",
      screenWidth: screen.width,
      screenHeight: screen.height,
      pixelRatio: window.devicePixelRatio,
    }),
    keepalive: true,
  }).catch(() => {
    // Analytics must never interfere with navigation or rendering.
  });
}
