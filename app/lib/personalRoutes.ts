export function isPersonalPath(pathname: string | null) {
  if (!pathname) return false;

  return (
    pathname === "/personal" ||
    pathname.startsWith("/personal/") ||
    pathname === "/notes" ||
    pathname.startsWith("/notes/")
  );
}

export function isMoviesPath(pathname: string | null) {
  return pathname === "/personal/movies" || pathname?.startsWith("/personal/movies/") === true;
}

export function isAdminPath(pathname: string | null) {
  return pathname === "/admin" || pathname?.startsWith("/admin/") === true;
}
