import type { Metadata } from "next";
import { IBM_Plex_Mono, Instrument_Serif, Inter } from "next/font/google";
import "../personal/workspace.css";
import "./notes.css";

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
  title: "Notes — Lati Tibabu",
  robots: { index: false, follow: false },
};

export const revalidate = 0;

export default function NotesLayout({ children }: { children: React.ReactNode }) {
  return (
    <div
      className={`personal-space notes-space ${instrumentSerif.variable} ${inter.variable} ${ibmPlexMono.variable}`}
    >
      {children}
    </div>
  );
}
