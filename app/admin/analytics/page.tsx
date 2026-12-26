import type { Metadata } from "next";
import { formatWorkspaceDate } from "../../components/WorkspaceWindow";
import { personalTimezone } from "../../lib/personal/model";
import AdminAnalyticsConsole from "./AdminAnalyticsConsole";

export const metadata: Metadata = {
  title: "Analytics — Lati Tibabu",
  description: "Portfolio visitor analytics.",
};

export default function AdminAnalyticsPage() {
  return <AdminAnalyticsConsole date={formatWorkspaceDate(personalTimezone)} />;
}
