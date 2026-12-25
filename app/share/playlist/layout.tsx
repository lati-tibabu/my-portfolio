import type { Metadata } from "next";
import "../../personal/workspace.css";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function SharedPlaylistLayout({ children }: { children: React.ReactNode }) {
  return <div className="personal-space shared-playlist" style={{ minHeight: "calc(100dvh - 4rem)" }}>{children}</div>;
}
