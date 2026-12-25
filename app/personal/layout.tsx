import type { Metadata } from "next";
import PersonalShell from "./components/PersonalShell";

export const metadata: Metadata = {
  title: {
    default: "Personal",
    template: "%s | Personal",
  },
  robots: { index: false, follow: false },
};

export default function PersonalLayout({ children }: { children: React.ReactNode }) {
  return <PersonalShell>{children}</PersonalShell>;
}
