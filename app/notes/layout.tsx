import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Notes — Lati Tibabu",
  robots: { index: false, follow: false },
};

export const revalidate = 0;

export default function NotesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
