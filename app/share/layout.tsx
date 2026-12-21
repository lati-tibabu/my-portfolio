import type { Metadata } from "next";
import { IBM_Plex_Mono, Instrument_Serif, Inter } from "next/font/google";
import "../personal/workspace.css";
import "../notes/notes.css";

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-cinema-display",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-cinema-body",
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-cinema-mono",
});

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function SharedLayout({ children }: { children: React.ReactNode }) {
  return (
    <div
      className={`personal-space notes-space ${instrumentSerif.variable} ${inter.variable} ${ibmPlexMono.variable}`}
      style={{ minHeight: "calc(100dvh - 4rem)" }}
    >
      {children}
    </div>
  );
}
