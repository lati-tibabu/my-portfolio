"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requirePersonalAdmin } from "../lib/personalAuth";
import {
  addDaysToDate,
  inboxCaptureSchema,
  inboxConvertSchema,
  inboxStatuses,
  milestoneSchema,
  personalDateSchema,
  personalFollowUpSchema,
  personalIdSchema,
  personalProjectPatchSchema,
  personalProjectSchema,
  personalReadingSchema,
  personalTaskSchema,
  personalToday,
  projectStatuses,
  projectUpdateSchema,
  taskStatuses,
  weeklyReviewSchema,
} from "../lib/personal/model";
import {
  addProjectUpdate,
  buildWeeklyReviewContext,
  captureInboxItem,
  convertInboxItem,
  createFollowUp,
  createProject,
  createReadingItem,
  createTask,
  deleteFollowUp,
  deleteMilestone,
  deleteProject,
  deleteReadingItem,
  deleteTask,
  saveWeeklyReview,
  setInboxStatus,
  toggleMilestone,
  updateFollowUp,
  updateProject,
  updateReadingItem,
  updateTask,
  upsertMilestone,
} from "../lib/personal/store";

export type PersonalActionState = { error?: string; message?: string };

export type PersonalActionName =
  | "captureInbox"
  | "convertInbox"
  | "setInboxStatus"
  | "createProject"
  | "updateProject"
  | "deleteProject"
  | "addMilestone"
  | "toggleMilestone"
  | "deleteMilestone"
  | "addProjectUpdate"
  | "createTask"
  | "setTaskStatus"
  | "snoozeTask"
  | "deleteTask"
  | "createFollowUp"
  | "setFollowUpStatus"
  | "markFollowUpContacted"
  | "snoozeFollowUp"
  | "deleteFollowUp"
  | "createReading"
  | "setReadingStatus"
  | "deleteReading"
  | "saveWeeklyReview";

const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const optText = (form: FormData, key: string) => {
  const val = text(form, key);
  return val ? val : null;
};

export async function runPersonalAction(
  action: PersonalActionName,
  _state: PersonalActionState,
  form: FormData,
): Promise<PersonalActionState> {
  const client = await requirePersonalAdmin();
  let destination: string | undefined;

  try {
    switch (action) {
      case "captureInbox": {
        const input = inboxCaptureSchema.parse({
          title: text(form, "title"),
          raw_text: text(form, "raw_text"),
          url: optText(form, "url"),
          source: text(form, "source") || "manual",
        });
        await captureInboxItem(client, input);
        break;
      }
      case "convertInbox": {
        const id = personalIdSchema.parse(text(form, "id"));
        const options = inboxConvertSchema.parse({
          destination: text(form, "destination"),
          title: text(form, "title") || undefined,
          project_id: optText(form, "project_id"),
          due_date: optText(form, "due_date"),
          next_action: text(form, "next_action") || undefined,
          contact_name: text(form, "contact_name") || undefined,
          topic: text(form, "topic") || undefined,
          waiting_on: (text(form, "waiting_on") || undefined) as "me" | "them" | undefined,
          draft_reply: text(form, "draft_reply") || undefined,
          kind: text(form, "kind") || undefined,
          author_source: text(form, "author_source") || undefined,
        });
        await convertInboxItem(client, id, options);
        break;
      }
      case "setInboxStatus": {
        const id = personalIdSchema.parse(text(form, "id"));
        const status = z.enum(inboxStatuses).parse(text(form, "status"));
        await setInboxStatus(client, id, status);
        break;
      }
      case "createProject": {
        const rawSlugs = text(form, "linked_note_slugs");
        const input = personalProjectSchema.parse({
          title: text(form, "title"),
          slug: text(form, "slug") || undefined,
          kind: text(form, "kind") || "personal",
          client_name: optText(form, "client_name"),
          status: text(form, "status") || "active",
          health: text(form, "health") || "on_track",
          priority: text(form, "priority") || "medium",
          summary: text(form, "summary"),
          next_action: text(form, "next_action"),
          target_date: optText(form, "target_date"),
          repo_url: optText(form, "repo_url"),
          live_url: optText(form, "live_url"),
          docs_url: optText(form, "docs_url"),
          linked_note_slugs: rawSlugs ? rawSlugs.split(",").map((s) => s.trim()).filter(Boolean) : [],
        });
        const created = await createProject(client, input);
        destination = `/personal/projects/${created.id}`;
        break;
      }
      case "updateProject": {
        const id = personalIdSchema.parse(text(form, "id"));
        const rawSlugs = form.has("linked_note_slugs") ? text(form, "linked_note_slugs") : undefined;
        const changes = personalProjectPatchSchema.parse({
          ...(form.has("title") ? { title: text(form, "title") } : {}),
          ...(form.has("kind") ? { kind: text(form, "kind") } : {}),
          ...(form.has("client_name") ? { client_name: optText(form, "client_name") } : {}),
          ...(form.has("status") ? { status: z.enum(projectStatuses).parse(text(form, "status")) } : {}),
          ...(form.has("health") ? { health: text(form, "health") } : {}),
          ...(form.has("priority") ? { priority: text(form, "priority") } : {}),
          ...(form.has("summary") ? { summary: text(form, "summary") } : {}),
          ...(form.has("next_action") ? { next_action: text(form, "next_action") } : {}),
          ...(form.has("target_date") ? { target_date: optText(form, "target_date") } : {}),
          ...(form.has("repo_url") ? { repo_url: optText(form, "repo_url") } : {}),
          ...(form.has("live_url") ? { live_url: optText(form, "live_url") } : {}),
          ...(form.has("docs_url") ? { docs_url: optText(form, "docs_url") } : {}),
          ...(rawSlugs !== undefined
            ? { linked_note_slugs: rawSlugs ? rawSlugs.split(",").map((s) => s.trim()).filter(Boolean) : [] }
            : {}),
        });
        await updateProject(client, id, changes);
        break;
      }
      case "deleteProject": {
        const id = personalIdSchema.parse(text(form, "id"));
        await deleteProject(client, id);
        destination = "/personal/projects";
        break;
      }
      case "addMilestone": {
        const input = milestoneSchema.parse({
          project_id: text(form, "project_id"),
          title: text(form, "title"),
          due_date: optText(form, "due_date"),
        });
        await upsertMilestone(client, input);
        break;
      }
      case "toggleMilestone": {
        const id = personalIdSchema.parse(text(form, "id"));
        const done = text(form, "done") === "true";
        await toggleMilestone(client, id, done);
        break;
      }
      case "deleteMilestone": {
        const id = personalIdSchema.parse(text(form, "id"));
        await deleteMilestone(client, id);
        break;
      }
      case "addProjectUpdate": {
        const input = projectUpdateSchema.parse({
          project_id: text(form, "project_id"),
          kind: text(form, "kind") || "update",
          body: text(form, "body"),
        });
        await addProjectUpdate(client, input);
        break;
      }
      case "createTask": {
        const input = personalTaskSchema.parse({
          title: text(form, "title"),
          notes: text(form, "notes"),
          status: text(form, "status") || "todo",
          priority: text(form, "priority") || "medium",
          kind: text(form, "kind") || "task",
          due_date: optText(form, "due_date"),
          due_time: optText(form, "due_time"),
          project_id: optText(form, "project_id"),
          note_slug: optText(form, "note_slug"),
        });
        await createTask(client, input);
        break;
      }
      case "setTaskStatus": {
        const id = personalIdSchema.parse(text(form, "id"));
        const status = z.enum(taskStatuses).parse(text(form, "status"));
        await updateTask(client, id, { status, ...(status !== "snoozed" ? { snoozed_until: null } : {}) });
        break;
      }
      case "snoozeTask": {
        const id = personalIdSchema.parse(text(form, "id"));
        const days = z.coerce.number().int().min(1).max(30).default(1).parse(text(form, "days") || "1");
        const nextDate = addDaysToDate(personalToday(), days);
        await updateTask(client, id, { status: "snoozed", snoozed_until: nextDate, due_date: nextDate });
        break;
      }
      case "deleteTask": {
        await deleteTask(client, personalIdSchema.parse(text(form, "id")));
        break;
      }
      case "createFollowUp": {
        const input = personalFollowUpSchema.parse({
          contact_name: text(form, "contact_name"),
          context: text(form, "context"),
          topic: text(form, "topic") || "general",
          waiting_on: text(form, "waiting_on") || "me",
          status: text(form, "waiting_on") === "them" ? "waiting" : "open",
          next_follow_up_date: optText(form, "next_follow_up_date"),
          draft_reply: text(form, "draft_reply"),
          related_url: optText(form, "related_url"),
          note_slug: optText(form, "note_slug"),
          project_id: optText(form, "project_id"),
        });
        await createFollowUp(client, input);
        break;
      }
      case "setFollowUpStatus": {
        const id = personalIdSchema.parse(text(form, "id"));
        const status = z.enum(["open", "waiting", "done"]).parse(text(form, "status"));
        const waiting_on = form.has("waiting_on")
          ? z.enum(["me", "them"]).parse(text(form, "waiting_on"))
          : undefined;
        await updateFollowUp(client, id, { status, ...(waiting_on ? { waiting_on } : {}) });
        break;
      }
      case "markFollowUpContacted": {
        const id = personalIdSchema.parse(text(form, "id"));
        const days = z.coerce.number().int().min(1).max(60).default(3).parse(text(form, "next_days") || "3");
        await updateFollowUp(client, id, {
          last_contacted_at: new Date().toISOString(),
          waiting_on: "them",
          status: "waiting",
          next_follow_up_date: addDaysToDate(personalToday(), days),
        });
        break;
      }
      case "snoozeFollowUp": {
        const id = personalIdSchema.parse(text(form, "id"));
        const days = z.coerce.number().int().min(1).max(60).default(2).parse(text(form, "days") || "2");
        await updateFollowUp(client, id, {
          next_follow_up_date: addDaysToDate(personalToday(), days),
        });
        break;
      }
      case "deleteFollowUp": {
        await deleteFollowUp(client, personalIdSchema.parse(text(form, "id")));
        break;
      }
      case "createReading": {
        const input = personalReadingSchema.parse({
          title: text(form, "title"),
          author_source: text(form, "author_source"),
          kind: text(form, "kind") || "book",
          url: optText(form, "url"),
          status: text(form, "status") || "queued",
          summary: text(form, "summary"),
          practical_takeaway: text(form, "practical_takeaway"),
          project_id: optText(form, "project_id"),
          note_slug: optText(form, "note_slug"),
        });
        await createReadingItem(client, input);
        break;
      }
      case "setReadingStatus": {
        const id = personalIdSchema.parse(text(form, "id"));
        const status = z.enum(["queued", "reading", "finished", "archived"]).parse(text(form, "status"));
        await updateReadingItem(client, id, { status });
        break;
      }
      case "deleteReading": {
        await deleteReadingItem(client, personalIdSchema.parse(text(form, "id")));
        break;
      }
      case "saveWeeklyReview": {
        const weekStart = personalDateSchema.parse(text(form, "week_start"));
        const context = await buildWeeklyReviewContext(client, weekStart);
        const priorities = [text(form, "priority_1"), text(form, "priority_2"), text(form, "priority_3")].filter(Boolean);
        const input = weeklyReviewSchema.parse({
          week_start: weekStart,
          completed_summary: text(form, "completed_summary"),
          open_slipping_summary: text(form, "open_slipping_summary"),
          project_rollup: context.project_rollup,
          top_priorities: priorities,
          reflection: text(form, "reflection"),
          stats: context.stats,
        });
        await saveWeeklyReview(client, input);
        break;
      }
      default:
        throw new Error("Unknown personal workspace action.");
    }
  } catch (error) {
    if (error instanceof z.ZodError) {
      const issue = error.issues[0];
      const field = issue.path[0]?.toString().replaceAll("_", " ");
      return { error: field ? `${field}: ${issue.message}` : issue.message };
    }
    const message = error && typeof error === "object" && "message" in error ? String(error.message) : "Could not save change.";
    return { error: message };
  }

  revalidatePath("/personal", "layout");
  revalidatePath("/notes", "layout");
  if (destination) redirect(destination);
  return { message: "Saved." };
}
