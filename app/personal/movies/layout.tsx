import type { Metadata } from "next";
import "./movies.css";

export const metadata: Metadata = {
  title: "Movies",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default function MoviesLayout({ children }: { children: React.ReactNode }) {
  return <div className="movie-space">{children}</div>;
}
