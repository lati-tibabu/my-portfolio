import { z } from "zod";
import { defaultMovieTimezone } from "../movies/model";

export const personalTimezone = defaultMovieTimezone;
export const personalIdSchema = z.uuid();
export const personalDateSchema = z.iso.date();
export const personalTimeSchema = z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$/, "Use 24-hour time like 14:30.");

export function isSafeHttpUrl(value: string) {
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function isSafeHttpsUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

const optionalUrl = z.string().trim().max(2048).refine(isSafeHttpUrl, "Enter an http(s) URL without credentials.").nullable();
const optionalNoteSlug = z.string().trim().min(1).max(160).regex(/^[a-z0-9][a-z0-9-]*$/, "Use a kebab-case note slug.").nullable();
const optionalText = (max: number) => z.string().trim().max(max).nullable();

export function slugifyPersonalKey(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80) || "project";
}

export function personalToday(timezone = personalTimezone, now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (name: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === name)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function addDaysToDate(date: string, days: number) {
  const result = new Date(`${date}T00:00:00Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

export function weekStartForDate(date: string) {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  // Monday as start of week.
  const diff = (day + 6) % 7;
  return addDaysToDate(date, -diff);
}

export function daysBetweenDates(earlier: string, later: string) {
  const a = Date.parse(`${earlier}T00:00:00Z`);
  const b = Date.parse(`${later}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

// ---------------------------------------------------------------------------
// Projects
// ---------------------------------------------------------------------------

export const projectKinds = ["client", "personal", "internal"] as const;
export const projectStatuses = ["planned", "active", "waiting", "on_hold", "completed", "archived"] as const;
export const projectHealths = ["on_track", "at_risk", "blocked"] as const;
export const priorityLevels = ["low", "medium", "high", "urgent"] as const;
export const projectUpdateKinds = ["update", "decision", "risk", "milestone", "client"] as const;

const projectFields = {
  title: z.string().trim().min(1, "Enter a project title.").max(160),
  slug: z.string().trim().min(1).max(80).regex(/^[a-z0-9][a-z0-9-]*$/, "Use lowercase letters, numbers, and hyphens."),
  kind: z.enum(projectKinds),
  client_name: optionalText(120),
  status: z.enum(projectStatuses),
  health: z.enum(projectHealths),
  priority: z.enum(priorityLevels),
  summary: z.string().trim().max(8000),
  next_action: z.string().trim().max(500),
  target_date: personalDateSchema.nullable(),
  repo_url: optionalUrl,
  live_url: optionalUrl,
  docs_url: optionalUrl,
  linked_note_slugs: z.array(z.string().trim().min(1).max(160)).max(30)
    .transform((slugs) => [...new Set(slugs)]),
};

export const personalProjectPatchSchema = z.object(projectFields).partial();
export const personalProjectSchema = z.object({
  ...projectFields,
  slug: projectFields.slug.optional(),
  kind: projectFields.kind.default("personal"),
  client_name: projectFields.client_name.default(null),
  status: projectFields.status.default("active"),
  health: projectFields.health.default("on_track"),
  priority: projectFields.priority.default("medium"),
  summary: projectFields.summary.default(""),
  next_action: projectFields.next_action.default(""),
  target_date: projectFields.target_date.default(null),
  repo_url: projectFields.repo_url.default(null),
  live_url: projectFields.live_url.default(null),
  docs_url: projectFields.docs_url.default(null),
  linked_note_slugs: projectFields.linked_note_slugs.default([]),
});

export const milestoneSchema = z.object({
  project_id: personalIdSchema,
  title: z.string().trim().min(1, "Enter a milestone title.").max(200),
  due_date: personalDateSchema.nullable().default(null),
  done: z.boolean().default(false),
  position: z.number().int().min(0).max(500).optional(),
});

export const projectUpdateSchema = z.object({
  project_id: personalIdSchema,
  kind: z.enum(projectUpdateKinds).default("update"),
  body: z.string().trim().min(1, "Write an update note.").max(4000),
});

export type PersonalProject = z.output<typeof personalProjectSchema> & {
  id: string;
  slug: string;
  created_at: string;
  updated_at: string;
};

export type PersonalProjectMilestone = {
  id: string;
  project_id: string;
  title: string;
  due_date: string | null;
  done: boolean;
  done_at: string | null;
  position: number;
  created_at: string;
  updated_at: string;
};

export type PersonalProjectUpdate = {
  id: string;
  project_id: string;
  kind: (typeof projectUpdateKinds)[number];
  body: string;
  created_at: string;
};

// ---------------------------------------------------------------------------
// Inbox
// ---------------------------------------------------------------------------

export const inboxStatuses = ["open", "triaged", "archived"] as const;
export const inboxDestinations = ["task", "follow_up", "project", "movie", "book", "note"] as const;

export const inboxCaptureSchema = z.object({
  title: z.string().trim().max(200).default(""),
  raw_text: z.string().trim().min(1, "Paste a thought, message, or note.").max(12000),
  url: optionalUrl.default(null),
  source: z.string().trim().min(1).max(80).default("manual"),
});

export const inboxTriageSuggestionSchema = z.object({
  suggested_destination: z.enum(inboxDestinations).nullable(),
  suggested_project_id: personalIdSchema.nullable().optional(),
  suggested_title: optionalText(200).optional(),
  suggested_next_action: optionalText(500).optional(),
  suggested_due_date: personalDateSchema.nullable().optional(),
  suggested_draft_reply: optionalText(8000).optional(),
  triage_rationale: optionalText(2000).optional(),
});

export const inboxConvertSchema = z.object({
  destination: z.enum(inboxDestinations),
  title: z.string().trim().max(200).optional(),
  project_id: personalIdSchema.nullable().optional(),
  due_date: personalDateSchema.nullable().optional(),
  next_action: z.string().trim().max(500).optional(),
  contact_name: z.string().trim().max(160).optional(),
  topic: z.string().trim().max(80).optional(),
  waiting_on: z.enum(["me", "them"]).optional(),
  draft_reply: z.string().trim().max(8000).optional(),
  priority: z.enum(priorityLevels).optional(),
  kind: z.string().trim().max(40).optional(),
  author_source: z.string().trim().max(160).optional(),
});

export type PersonalInboxItem = {
  id: string;
  title: string;
  raw_text: string;
  url: string | null;
  source: string;
  status: (typeof inboxStatuses)[number];
  suggested_destination: (typeof inboxDestinations)[number] | null;
  suggested_project_id: string | null;
  suggested_title: string | null;
  suggested_next_action: string | null;
  suggested_due_date: string | null;
  suggested_draft_reply: string | null;
  triage_rationale: string | null;
  converted_type: (typeof inboxDestinations)[number] | null;
  converted_id: string | null;
  converted_url: string | null;
  triaged_at: string | null;
  created_at: string;
  updated_at: string;
};

// ---------------------------------------------------------------------------
// Tasks
// ---------------------------------------------------------------------------

export const taskStatuses = ["todo", "doing", "done", "snoozed"] as const;
export const taskKinds = ["task", "appointment", "reminder"] as const;

const taskFields = {
  title: z.string().trim().min(1, "Enter a task title.").max(200),
  notes: z.string().trim().max(8000),
  status: z.enum(taskStatuses),
  priority: z.enum(priorityLevels),
  kind: z.enum(taskKinds),
  due_date: personalDateSchema.nullable(),
  due_time: personalTimeSchema.nullable(),
  snoozed_until: personalDateSchema.nullable(),
  project_id: personalIdSchema.nullable(),
  inbox_item_id: personalIdSchema.nullable(),
  note_slug: optionalNoteSlug,
};

export const personalTaskPatchSchema = z.object(taskFields).partial();
export const personalTaskSchema = z.object({
  ...taskFields,
  notes: taskFields.notes.default(""),
  status: taskFields.status.default("todo"),
  priority: taskFields.priority.default("medium"),
  kind: taskFields.kind.default("task"),
  due_date: taskFields.due_date.default(null),
  due_time: taskFields.due_time.default(null),
  snoozed_until: taskFields.snoozed_until.default(null),
  project_id: taskFields.project_id.default(null),
  inbox_item_id: taskFields.inbox_item_id.default(null),
  note_slug: taskFields.note_slug.default(null),
});

export type PersonalTask = z.output<typeof personalTaskSchema> & {
  id: string;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
};

// ---------------------------------------------------------------------------
// Client follow-ups
// ---------------------------------------------------------------------------

export const followUpWaitingOn = ["me", "them"] as const;
export const followUpStatuses = ["open", "waiting", "done"] as const;

const followUpFields = {
  contact_name: z.string().trim().min(1, "Enter a client or contact name.").max(160),
  context: z.string().trim().min(1, "Describe the follow-up context.").max(4000),
  topic: z.string().trim().min(1).max(80),
  waiting_on: z.enum(followUpWaitingOn),
  status: z.enum(followUpStatuses),
  next_follow_up_date: personalDateSchema.nullable(),
  last_contacted_at: z.iso.datetime({ offset: true }).nullable(),
  draft_reply: z.string().trim().max(8000),
  related_url: optionalUrl,
  note_slug: optionalNoteSlug,
  project_id: personalIdSchema.nullable(),
  inbox_item_id: personalIdSchema.nullable(),
};

export const personalFollowUpPatchSchema = z.object(followUpFields).partial();
export const personalFollowUpSchema = z.object({
  ...followUpFields,
  topic: followUpFields.topic.default("general"),
  waiting_on: followUpFields.waiting_on.default("me"),
  status: followUpFields.status.default("open"),
  next_follow_up_date: followUpFields.next_follow_up_date.default(null),
  last_contacted_at: followUpFields.last_contacted_at.default(null),
  draft_reply: followUpFields.draft_reply.default(""),
  related_url: followUpFields.related_url.default(null),
  note_slug: followUpFields.note_slug.default(null),
  project_id: followUpFields.project_id.default(null),
  inbox_item_id: followUpFields.inbox_item_id.default(null),
});

export type PersonalFollowUp = z.output<typeof personalFollowUpSchema> & {
  id: string;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
};

export function isFollowUpStale(item: Pick<PersonalFollowUp, "status" | "topic" | "last_contacted_at" | "updated_at" | "created_at" | "next_follow_up_date">, today: string) {
  if (item.status === "done") return false;
  const referenceIso = item.last_contacted_at ?? item.updated_at ?? item.created_at;
  const referenceDate = referenceIso.slice(0, 10);
  const ageDays = daysBetweenDates(referenceDate, today);
  const topic = item.topic.toLowerCase();
  const threshold = topic.includes("invoice") || topic.includes("proposal") || topic.includes("question") ? 5 : 7;
  return ageDays >= threshold;
}

// ---------------------------------------------------------------------------
// Reading items (Phase 2)
// ---------------------------------------------------------------------------

export const readingKinds = ["book", "article", "doc"] as const;
export const readingStatuses = ["queued", "reading", "finished", "archived"] as const;

const readingFields = {
  title: z.string().trim().min(1, "Enter a title.").max(200),
  author_source: z.string().trim().max(160),
  kind: z.enum(readingKinds),
  url: optionalUrl,
  status: z.enum(readingStatuses),
  summary: z.string().trim().max(8000),
  practical_takeaway: z.string().trim().max(4000),
  project_id: personalIdSchema.nullable(),
  note_slug: optionalNoteSlug,
  inbox_item_id: personalIdSchema.nullable(),
};

export const personalReadingPatchSchema = z.object(readingFields).partial();
export const personalReadingSchema = z.object({
  ...readingFields,
  author_source: readingFields.author_source.default(""),
  kind: readingFields.kind.default("book"),
  url: readingFields.url.default(null),
  status: readingFields.status.default("queued"),
  summary: readingFields.summary.default(""),
  practical_takeaway: readingFields.practical_takeaway.default(""),
  project_id: readingFields.project_id.default(null),
  note_slug: readingFields.note_slug.default(null),
  inbox_item_id: readingFields.inbox_item_id.default(null),
});

export type PersonalReadingItem = z.output<typeof personalReadingSchema> & {
  id: string;
  finished_at: string | null;
  created_at: string;
  updated_at: string;
};

// ---------------------------------------------------------------------------
// Weekly reviews (Phase 2)
// ---------------------------------------------------------------------------

export const weeklyReviewProjectRollupItemSchema = z.object({
  project_id: personalIdSchema,
  title: z.string().trim().max(160),
  status: z.enum(projectStatuses),
  health: z.enum(projectHealths),
  summary: z.string().trim().max(1000).default(""),
});

export const weeklyReviewSchema = z.object({
  week_start: personalDateSchema,
  completed_summary: z.string().trim().max(12000).default(""),
  open_slipping_summary: z.string().trim().max(12000).default(""),
  project_rollup: z.array(weeklyReviewProjectRollupItemSchema).max(50).default([]),
  top_priorities: z.array(z.string().trim().min(1).max(200)).max(5).default([]),
  reflection: z.string().trim().max(12000).default(""),
  stats: z.record(z.string(), z.unknown()).default({}),
});

export type PersonalWeeklyReview = z.output<typeof weeklyReviewSchema> & {
  id: string;
  created_at: string;
  updated_at: string;
};
