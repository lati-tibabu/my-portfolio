export function isPersonalPath(pathname: string | null) {
  if (!pathname) return false;

  return (
    pathname === "/personal" ||
    pathname.startsWith("/personal/") ||
    pathname === "/notes" ||
    pathname.startsWith("/notes/")
  );
}
