import type { SupabaseClient } from "@supabase/supabase-js";
import { createMovies } from "../movies/store";
import { movieSchema } from "../movies/model";
import { planMovieSessions } from "../movies/schedule";
import { getMovieProjectQueue, listMovieProjects } from "../movies/store";
import { NOTE_COLUMNS, noteSlugify } from "../notesShared";
import {
  addDaysToDate,
  daysBetweenDates,
  isFollowUpStale,
  personalToday,
  slugifyPersonalKey,
  weekStartForDate,
  type PersonalFollowUp,
  type PersonalInboxItem,
  type PersonalProject,
  type PersonalProjectMilestone,
  type PersonalProjectUpdate,
  type PersonalReadingItem,
  type PersonalTask,
  type PersonalWeeklyReview,
  type inboxDestinations,
} from "./model";

type PageOptions = { limit?: number; offset?: number };

async function ensureUniqueSlug(client: SupabaseClient, table: "personal_projects" | "notes", base: string, excludeId?: string) {
  const clean = (table === "notes" ? noteSlugify(base) : slugifyPersonalKey(base)) || "item";
  let candidate = clean;
  let counter = 1;
  while (true) {
    let query = client.from(table).select("id").eq("slug", candidate).limit(1);
    if (excludeId) query = query.neq("id", excludeId);
    const { data, error } = await query;
    if (error) throw error;
    if (!data?.length) return candidate;
    counter += 1;
    candidate = `${clean}-${counter}`;
  }
}

async function deleteById(client: SupabaseClient, table: string, id: string, label: string) {
  const { data, error } = await client.from(table).delete().eq("id", id).select("id").maybeSingle();
  if (error) throw error;
  if (!data) throw new Error(`${label} not found.`);
}

// ---------------------------------------------------------------------------
// Projects
// ---------------------------------------------------------------------------

export async function listProjects(
  client: SupabaseClient,
  { kind, status, limit = 50, offset = 0 }: PageOptions & { kind?: PersonalProject["kind"]; status?: PersonalProject["status"] } = {},
) {
  let req = client.from("personal_projects").select("*", { count: "exact" });
  if (kind) req = req.eq("kind", kind);
  if (status) req = req.eq("status", status);
  const { data, count, error } = await req
    .order("updated_at", { ascending: false })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  return { projects: (data ?? []) as PersonalProject[], total: count ?? 0 };
}

export async function getProject(client: SupabaseClient, idOrSlug: string) {
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrSlug);
  const { data: project, error } = await client
    .from("personal_projects")
    .select("*")
    .eq(isUuid ? "id" : "slug", idOrSlug)
    .maybeSingle();
  if (error) throw error;
  if (!project) return null;

  const projectId = (project as PersonalProject).id;
  const [milestonesRes, updatesRes, tasksRes, followUpsRes] = await Promise.all([
    client.from("personal_project_milestones").select("*").eq("project_id", projectId)
      .order("position", { ascending: true }).order("created_at", { ascending: true }),
    client.from("personal_project_updates").select("*").eq("project_id", projectId)
      .order("created_at", { ascending: false }).limit(50),
    client.from("personal_tasks").select("*").eq("project_id", projectId)
      .order("status", { ascending: true }).order("due_date", { ascending: true, nullsFirst: false }),
    client.from("personal_follow_ups").select("*").eq("project_id", projectId)
      .order("status", { ascending: true }).order("next_follow_up_date", { ascending: true, nullsFirst: false }),
  ]);

  if (milestonesRes.error) throw milestonesRes.error;
  if (updatesRes.error) throw updatesRes.error;
  if (tasksRes.error) throw tasksRes.error;
  if (followUpsRes.error) throw followUpsRes.error;

  const linkedSlugs = (project as PersonalProject).linked_note_slugs ?? [];
  let linkedNotes: { id: string; slug: string; title: string; updated_at: string }[] = [];
  if (linkedSlugs.length) {
    const notesRes = await client
      .from("notes")
      .select("id,slug,title,updated_at")
      .in("slug", linkedSlugs);
    if (!notesRes.error) linkedNotes = (notesRes.data ?? []) as typeof linkedNotes;
  }

  let readingItems: PersonalReadingItem[] = [];
  const readingRes = await client.from("personal_reading_items").select("*").eq("project_id", projectId)
    .order("updated_at", { ascending: false });
  if (!readingRes.error) readingItems = (readingRes.data ?? []) as PersonalReadingItem[];

  return {
    project: project as PersonalProject,
    milestones: (milestonesRes.data ?? []) as PersonalProjectMilestone[],
    updates: (updatesRes.data ?? []) as PersonalProjectUpdate[],
    tasks: (tasksRes.data ?? []) as PersonalTask[],
    follow_ups: (followUpsRes.data ?? []) as PersonalFollowUp[],
    linked_notes: linkedNotes,
    reading_items: readingItems,
  };
}

export async function createProject(
  client: SupabaseClient,
  input: Omit<PersonalProject, "id" | "created_at" | "updated_at" | "slug"> & { slug?: string },
) {
  const slug = await ensureUniqueSlug(client, "personal_projects", input.slug || input.title);
  const { data, error } = await client
    .from("personal_projects")
    .insert({ ...input, slug })
    .select("*")
    .single();
  if (error) throw error;
  return data as PersonalProject;
}

export async function updateProject(
  client: SupabaseClient,
  id: string,
  changes: Partial<Omit<PersonalProject, "id" | "created_at" | "updated_at">>,
) {
  const patch = { ...changes };
  if (patch.slug) patch.slug = await ensureUniqueSlug(client, "personal_projects", patch.slug, id);
  const { data, error } = await client
    .from("personal_projects")
    .update(patch)
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Project not found.");
  return data as PersonalProject;
}

export const deleteProject = (client: SupabaseClient, id: string) =>
  deleteById(client, "personal_projects", id, "Project");

export async function upsertMilestone(
  client: SupabaseClient,
  input: { id?: string; project_id: string; title: string; due_date?: string | null; done?: boolean; position?: number },
) {
  const done = input.done ?? false;
  if (input.id) {
    const patch: Record<string, unknown> = {
      title: input.title,
      due_date: input.due_date ?? null,
      done,
      done_at: done ? new Date().toISOString() : null,
    };
    if (input.position !== undefined) patch.position = input.position;
    const { data, error } = await client
      .from("personal_project_milestones")
      .update(patch)
      .eq("id", input.id)
      .eq("project_id", input.project_id)
      .select("*")
      .maybeSingle();
    if (error) throw error;
    if (!data) throw new Error("Milestone not found.");
    return data as PersonalProjectMilestone;
  }

  let position = input.position;
  if (position === undefined) {
    const { count, error } = await client
      .from("personal_project_milestones")
      .select("id", { count: "exact", head: true })
      .eq("project_id", input.project_id);
    if (error) throw error;
    position = count ?? 0;
  }
  const { data, error } = await client
    .from("personal_project_milestones")
    .insert({
      project_id: input.project_id,
      title: input.title,
      due_date: input.due_date ?? null,
      done,
      done_at: done ? new Date().toISOString() : null,
      position,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data as PersonalProjectMilestone;
}

export async function toggleMilestone(client: SupabaseClient, id: string, done: boolean) {
  const { data, error } = await client
    .from("personal_project_milestones")
    .update({ done, done_at: done ? new Date().toISOString() : null })
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Milestone not found.");
  return data as PersonalProjectMilestone;
}

export const deleteMilestone = (client: SupabaseClient, id: string) =>
  deleteById(client, "personal_project_milestones", id, "Milestone");

export async function addProjectUpdate(
  client: SupabaseClient,
  input: { project_id: string; kind: PersonalProjectUpdate["kind"]; body: string },
) {
  const { data, error } = await client
    .from("personal_project_updates")
    .insert(input)
    .select("*")
    .single();
  if (error) throw error;
  // Bump parent project's updated_at so activity reflects in stalled checks.
  await client.from("personal_projects").update({ updated_at: new Date().toISOString() }).eq("id", input.project_id);
  return data as PersonalProjectUpdate;
}

// ---------------------------------------------------------------------------
// Inbox
// ---------------------------------------------------------------------------

export async function listInboxItems(
  client: SupabaseClient,
  { status, limit = 50, offset = 0 }: PageOptions & { status?: PersonalInboxItem["status"] } = {},
) {
  let req = client.from("personal_inbox_items").select("*", { count: "exact" });
  if (status) req = req.eq("status", status);
  const { data, count, error } = await req
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  return { items: (data ?? []) as PersonalInboxItem[], total: count ?? 0 };
}

export async function getInboxItem(client: SupabaseClient, id: string) {
  const { data, error } = await client.from("personal_inbox_items").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data as PersonalInboxItem | null;
}

export async function captureInboxItem(
  client: SupabaseClient,
  input: { title?: string; raw_text: string; url?: string | null; source?: string },
) {
  const { data, error } = await client
    .from("personal_inbox_items")
    .insert({
      title: input.title ?? "",
      raw_text: input.raw_text,
      url: input.url ?? null,
      source: input.source ?? "manual",
      status: "open",
    })
    .select("*")
    .single();
  if (error) throw error;
  return data as PersonalInboxItem;
}

export async function suggestInboxTriage(
  client: SupabaseClient,
  id: string,
  suggestion: {
    suggested_destination: PersonalInboxItem["suggested_destination"];
    suggested_project_id?: string | null;
    suggested_title?: string | null;
    suggested_next_action?: string | null;
    suggested_due_date?: string | null;
    suggested_draft_reply?: string | null;
    triage_rationale?: string | null;
  },
) {
  const { data, error } = await client
    .from("personal_inbox_items")
    .update({
      suggested_destination: suggestion.suggested_destination,
      ...(suggestion.suggested_project_id !== undefined ? { suggested_project_id: suggestion.suggested_project_id } : {}),
      ...(suggestion.suggested_title !== undefined ? { suggested_title: suggestion.suggested_title } : {}),
      ...(suggestion.suggested_next_action !== undefined ? { suggested_next_action: suggestion.suggested_next_action } : {}),
      ...(suggestion.suggested_due_date !== undefined ? { suggested_due_date: suggestion.suggested_due_date } : {}),
      ...(suggestion.suggested_draft_reply !== undefined ? { suggested_draft_reply: suggestion.suggested_draft_reply } : {}),
      ...(suggestion.triage_rationale !== undefined ? { triage_rationale: suggestion.triage_rationale } : {}),
    })
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Inbox item not found.");
  return data as PersonalInboxItem;
}

export async function setInboxStatus(client: SupabaseClient, id: string, status: PersonalInboxItem["status"]) {
  const { data, error } = await client
    .from("personal_inbox_items")
    .update({ status })
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Inbox item not found.");
  return data as PersonalInboxItem;
}

export async function convertInboxItem(
  client: SupabaseClient,
  id: string,
  options: {
    destination: (typeof inboxDestinations)[number];
    title?: string;
    project_id?: string | null;
    due_date?: string | null;
    next_action?: string;
    contact_name?: string;
    topic?: string;
    waiting_on?: "me" | "them";
    draft_reply?: string;
    priority?: PersonalTask["priority"];
    kind?: string;
    author_source?: string;
  },
) {
  const item = await getInboxItem(client, id);
  if (!item) throw new Error("Inbox item not found.");
  if (item.status === "triaged" && item.converted_url) {
    throw new Error(`Inbox item was already converted to ${item.converted_type ?? "an item"}.`);
  }

  const derivedTitle = (
    options.title ||
    item.suggested_title ||
    item.title ||
    item.raw_text.split(/\r?\n/)[0] ||
    "Untitled"
  ).trim().slice(0, 200);
  const projectId = options.project_id !== undefined ? options.project_id : item.suggested_project_id;
  const dueDate = options.due_date !== undefined ? options.due_date : item.suggested_due_date;
  const draftReply = options.draft_reply ?? item.suggested_draft_reply ?? "";

  let convertedId: string;
  let convertedUrl: string;

  switch (options.destination) {
    case "task": {
      const task = await createTask(client, {
        title: derivedTitle,
        notes: [options.next_action || item.suggested_next_action, item.raw_text, item.url].filter(Boolean).join("\n\n").slice(0, 8000),
        status: "todo",
        priority: options.priority ?? "medium",
        kind: options.kind === "appointment" || options.kind === "reminder" ? options.kind : "task",
        due_date: dueDate ?? null,
        due_time: null,
        snoozed_until: null,
        project_id: projectId ?? null,
        inbox_item_id: item.id,
        note_slug: null,
      });
      convertedId = task.id;
      convertedUrl = `/personal/follow-ups#task-${task.id}`;
      break;
    }
    case "follow_up": {
      const followUp = await createFollowUp(client, {
        contact_name: (options.contact_name || item.title || item.source || "Client").trim().slice(0, 160),
        context: [options.next_action || item.suggested_next_action, item.raw_text].filter(Boolean).join("\n\n").slice(0, 4000),
        topic: (options.topic || "general").trim().slice(0, 80),
        waiting_on: options.waiting_on ?? "me",
        status: options.waiting_on === "them" ? "waiting" : "open",
        next_follow_up_date: dueDate ?? addDaysToDate(personalToday(), 2),
        last_contacted_at: null,
        draft_reply: draftReply.slice(0, 8000),
        related_url: item.url,
        note_slug: null,
        project_id: projectId ?? null,
        inbox_item_id: item.id,
      });
      convertedId = followUp.id;
      convertedUrl = `/personal/follow-ups#follow-up-${followUp.id}`;
      break;
    }
    case "project": {
      const project = await createProject(client, {
        title: derivedTitle.slice(0, 160),
        kind: options.kind === "client" || options.kind === "internal" ? options.kind : "personal",
        client_name: options.contact_name?.trim().slice(0, 120) || null,
        status: "planned",
        health: "on_track",
        priority: options.priority ?? "medium",
        summary: item.raw_text.slice(0, 8000),
        next_action: (options.next_action || item.suggested_next_action || "").slice(0, 500),
        target_date: dueDate ?? null,
        repo_url: null,
        live_url: null,
        docs_url: item.url,
        linked_note_slugs: [],
      });
      convertedId = project.id;
      convertedUrl = `/personal/projects/${project.id}`;
      break;
    }
    case "movie": {
      const parsed = movieSchema.parse({
        title: derivedTitle,
        notes: [item.raw_text, item.url].filter(Boolean).join("\n\n").slice(0, 8000),
      });
      const [movie] = await createMovies(client, [parsed]);
      convertedId = movie.id;
      convertedUrl = `/personal/movies/${movie.id}`;
      break;
    }
    case "book": {
      const kind = options.kind === "article" || options.kind === "doc" ? options.kind : "book";
      const reading = await createReadingItem(client, {
        title: derivedTitle,
        author_source: (options.author_source || item.source || "").slice(0, 160),
        kind,
        url: item.url,
        status: "queued",
        summary: item.raw_text.slice(0, 8000),
        practical_takeaway: (options.next_action || item.suggested_next_action || "").slice(0, 4000),
        project_id: projectId ?? null,
        note_slug: null,
        inbox_item_id: item.id,
      });
      convertedId = reading.id;
      convertedUrl = `/personal/books#reading-${reading.id}`;
      break;
    }
    case "note": {
      const slug = await ensureUniqueSlug(client, "notes", derivedTitle);
      const body = [item.raw_text, item.url ? `\n\nSource: ${item.url}` : ""].join("");
      const { data: note, error } = await client
        .from("notes")
        .insert({
          slug,
          title: derivedTitle,
          content: body,
          tags: ["inbox"],
          is_pinned: false,
        })
        .select(NOTE_COLUMNS)
        .single();
      if (error) throw error;
      convertedId = String(note.id);
      convertedUrl = `/notes/${note.slug}`;
      break;
    }
  }

  const { data: updated, error: updateError } = await client
    .from("personal_inbox_items")
    .update({
      status: "triaged",
      converted_type: options.destination,
      converted_id: convertedId,
      converted_url: convertedUrl,
      triaged_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select("*")
    .single();
  if (updateError) throw updateError;

  return {
    inbox_item: updated as PersonalInboxItem,
    converted_type: options.destination,
    converted_id: convertedId,
    converted_url: convertedUrl,
  };
}

// ---------------------------------------------------------------------------
// Tasks
// ---------------------------------------------------------------------------

export async function listTasks(
  client: SupabaseClient,
  {
    status,
    projectId,
    limit = 100,
    offset = 0,
  }: PageOptions & { status?: PersonalTask["status"]; projectId?: string } = {},
) {
  let req = client.from("personal_tasks").select("*", { count: "exact" });
  if (status) req = req.eq("status", status);
  if (projectId) req = req.eq("project_id", projectId);
  const { data, count, error } = await req
    .order("due_date", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  return { tasks: (data ?? []) as PersonalTask[], total: count ?? 0 };
}

export async function createTask(
  client: SupabaseClient,
  input: Omit<PersonalTask, "id" | "completed_at" | "created_at" | "updated_at">,
) {
  const { data, error } = await client
    .from("personal_tasks")
    .insert({
      ...input,
      completed_at: input.status === "done" ? new Date().toISOString() : null,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data as PersonalTask;
}

export async function updateTask(
  client: SupabaseClient,
  id: string,
  changes: Partial<Omit<PersonalTask, "id" | "completed_at" | "created_at" | "updated_at">>,
) {
  const patch: Record<string, unknown> = { ...changes };
  if (changes.status !== undefined) {
    patch.completed_at = changes.status === "done" ? new Date().toISOString() : null;
  }
  const { data, error } = await client
    .from("personal_tasks")
    .update(patch)
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Task not found.");
  return data as PersonalTask;
}

export const deleteTask = (client: SupabaseClient, id: string) =>
  deleteById(client, "personal_tasks", id, "Task");

// ---------------------------------------------------------------------------
// Client follow-ups
// ---------------------------------------------------------------------------

export async function listFollowUps(
  client: SupabaseClient,
  {
    status,
    waitingOn,
    projectId,
    limit = 100,
    offset = 0,
  }: PageOptions & {
    status?: PersonalFollowUp["status"];
    waitingOn?: PersonalFollowUp["waiting_on"];
    projectId?: string;
  } = {},
) {
  let req = client.from("personal_follow_ups").select("*", { count: "exact" });
  if (status) req = req.eq("status", status);
  if (waitingOn) req = req.eq("waiting_on", waitingOn);
  if (projectId) req = req.eq("project_id", projectId);
  const { data, count, error } = await req
    .order("next_follow_up_date", { ascending: true, nullsFirst: false })
    .order("updated_at", { ascending: false })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  return { follow_ups: (data ?? []) as PersonalFollowUp[], total: count ?? 0 };
}

export async function createFollowUp(
  client: SupabaseClient,
  input: Omit<PersonalFollowUp, "id" | "completed_at" | "created_at" | "updated_at">,
) {
  const { data, error } = await client
    .from("personal_follow_ups")
    .insert({
      ...input,
      completed_at: input.status === "done" ? new Date().toISOString() : null,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data as PersonalFollowUp;
}

export async function updateFollowUp(
  client: SupabaseClient,
  id: string,
  changes: Partial<Omit<PersonalFollowUp, "id" | "completed_at" | "created_at" | "updated_at">>,
) {
  const patch: Record<string, unknown> = { ...changes };
  if (changes.status !== undefined) {
    patch.completed_at = changes.status === "done" ? new Date().toISOString() : null;
  }
  const { data, error } = await client
    .from("personal_follow_ups")
    .update(patch)
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Follow-up not found.");
  return data as PersonalFollowUp;
}

export const deleteFollowUp = (client: SupabaseClient, id: string) =>
  deleteById(client, "personal_follow_ups", id, "Follow-up");

// ---------------------------------------------------------------------------
// Reading items (Phase 2)
// ---------------------------------------------------------------------------

export async function listReadingItems(
  client: SupabaseClient,
  {
    status,
    kind,
    projectId,
    limit = 100,
    offset = 0,
  }: PageOptions & {
    status?: PersonalReadingItem["status"];
    kind?: PersonalReadingItem["kind"];
    projectId?: string;
  } = {},
) {
  let req = client.from("personal_reading_items").select("*", { count: "exact" });
  if (status) req = req.eq("status", status);
  if (kind) req = req.eq("kind", kind);
  if (projectId) req = req.eq("project_id", projectId);
  const { data, count, error } = await req
    .order("updated_at", { ascending: false })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  return { items: (data ?? []) as PersonalReadingItem[], total: count ?? 0 };
}

export async function createReadingItem(
  client: SupabaseClient,
  input: Omit<PersonalReadingItem, "id" | "finished_at" | "created_at" | "updated_at">,
) {
  const { data, error } = await client
    .from("personal_reading_items")
    .insert({
      ...input,
      finished_at: input.status === "finished" ? new Date().toISOString() : null,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data as PersonalReadingItem;
}

export async function updateReadingItem(
  client: SupabaseClient,
  id: string,
  changes: Partial<Omit<PersonalReadingItem, "id" | "finished_at" | "created_at" | "updated_at">>,
) {
  const patch: Record<string, unknown> = { ...changes };
  if (changes.status !== undefined) {
    patch.finished_at = changes.status === "finished" ? new Date().toISOString() : null;
  }
  const { data, error } = await client
    .from("personal_reading_items")
    .update(patch)
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Reading item not found.");
  return data as PersonalReadingItem;
}

export const deleteReadingItem = (client: SupabaseClient, id: string) =>
  deleteById(client, "personal_reading_items", id, "Reading item");

// ---------------------------------------------------------------------------
// Today brief (reuses planMovieSessions from app/lib/movies/schedule.ts)
// ---------------------------------------------------------------------------

export async function buildTodayBrief(client: SupabaseClient, now = new Date()) {
  const today = personalToday(undefined, now);
  const [tasksRes, followUpsRes, projectsRes, inboxRes, movieProjectsRes] = await Promise.all([
    client.from("personal_tasks").select("*").neq("status", "done")
      .order("due_date", { ascending: true, nullsFirst: false }).limit(200),
    client.from("personal_follow_ups").select("*").neq("status", "done")
      .order("next_follow_up_date", { ascending: true, nullsFirst: false }).limit(200),
    client.from("personal_projects").select("*").in("status", ["active", "waiting", "planned"])
      .order("updated_at", { ascending: true }).limit(100),
    client.from("personal_inbox_items").select("*", { count: "exact" }).eq("status", "open")
      .order("created_at", { ascending: false }).limit(12),
    listMovieProjects(client, { archived: false, limit: 10 }).catch(() => ({ projects: [], total: 0 })),
  ]);

  if (tasksRes.error) throw tasksRes.error;
  if (followUpsRes.error) throw followUpsRes.error;
  if (projectsRes.error) throw projectsRes.error;
  if (inboxRes.error) throw inboxRes.error;

  const allTasks = (tasksRes.data ?? []) as PersonalTask[];
  const allFollowUps = (followUpsRes.data ?? []) as PersonalFollowUp[];
  const allProjects = (projectsRes.data ?? []) as PersonalProject[];
  const projectMap = new Map(allProjects.map((p) => [p.id, p]));

  const dueTasks = allTasks.filter((task) => {
    if (task.status === "snoozed" && task.snoozed_until && task.snoozed_until > today) return false;
    return task.due_date !== null && task.due_date <= today;
  });
  const upcomingSlots = allTasks
    .filter((task) => (task.kind === "appointment" || task.kind === "reminder") && task.due_date && task.due_date >= today)
    .sort((a, b) => `${a.due_date}T${a.due_time ?? "23:59"}`.localeCompare(`${b.due_date}T${b.due_time ?? "23:59"}`))
    .slice(0, 5);

  const dueFollowUps = allFollowUps.filter((item) => {
    const isDue = item.next_follow_up_date !== null && item.next_follow_up_date <= today;
    const isStale = isFollowUpStale(item, today);
    return isDue || isStale;
  });

  const projectsNeedingAttention = allProjects.filter((project) => {
    if (project.status === "planned") return false;
    const missingNextAction = !project.next_action.trim();
    const pastTarget = project.target_date !== null && project.target_date < today;
    const atRisk = project.health !== "on_track";
    const stale = daysBetweenDates(project.updated_at.slice(0, 10), today) >= 14;
    return missingNextAction || pastTarget || atRisk || stale;
  });

  const movieSessions: {
    project_id: string;
    project_title: string;
    timezone: string;
    date: string;
    time: string;
    movie_id: string;
    movie_title: string;
    poster_url: string | null;
    runtime_minutes: number | null;
    completed_this_period: number;
    goal: number;
    period: string;
  }[] = [];

  for (const mp of movieProjectsRes.projects) {
    try {
      const queue = await getMovieProjectQueue(client, mp.id);
      const plan = planMovieSessions(mp, queue, now);
      const nextSession = plan.sessions[0];
      if (nextSession) {
        movieSessions.push({
          project_id: mp.id,
          project_title: mp.title,
          timezone: mp.timezone,
          date: nextSession.date,
          time: nextSession.time,
          movie_id: nextSession.movie.movie_id,
          movie_title: nextSession.movie.title,
          poster_url: nextSession.movie.poster_url,
          runtime_minutes: nextSession.movie.runtime_minutes,
          completed_this_period: plan.completedThisPeriod,
          goal: plan.goal,
          period: plan.period,
        });
      }
    } catch {
      // Ignore individual movie project queue errors so Today always renders.
    }
  }
  movieSessions.sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`));

  return {
    today,
    tasks_due: dueTasks.map((t) => ({
      ...t,
      is_overdue: t.due_date !== null && t.due_date < today,
      project_title: t.project_id ? projectMap.get(t.project_id)?.title ?? null : null,
    })),
    follow_ups_due: dueFollowUps.map((f) => ({
      ...f,
      is_overdue: f.next_follow_up_date !== null && f.next_follow_up_date < today,
      is_stale: isFollowUpStale(f, today),
      project_title: f.project_id ? projectMap.get(f.project_id)?.title ?? null : null,
    })),
    projects_needing_attention: projectsNeedingAttention,
    inbox_open_count: inboxRes.count ?? 0,
    inbox_open_items: (inboxRes.data ?? []) as PersonalInboxItem[],
    upcoming_slots: upcomingSlots.map((t) => ({
      ...t,
      project_title: t.project_id ? projectMap.get(t.project_id)?.title ?? null : null,
    })),
    movie_sessions: movieSessions.slice(0, 4),
    all_projects: allProjects.map((p) => ({ id: p.id, title: p.title, status: p.status, kind: p.kind })),
  };
}

// ---------------------------------------------------------------------------
// Weekly review (Phase 2)
// ---------------------------------------------------------------------------

export async function buildWeeklyReviewContext(client: SupabaseClient, weekStartInput?: string, now = new Date()) {
  const today = personalToday(undefined, now);
  const weekStart = weekStartInput || weekStartForDate(today);
  const weekEnd = addDaysToDate(weekStart, 6);
  const startIso = `${weekStart}T00:00:00.000Z`;
  const endIso = `${addDaysToDate(weekEnd, 1)}T00:00:00.000Z`;

  const [
    projectsRes,
    milestonesRes,
    tasksRes,
    followUpsRes,
    inboxRes,
    notesRes,
    viewingsRes,
    existingReviewRes,
  ] = await Promise.all([
    client.from("personal_projects").select("*").order("updated_at", { ascending: false }).limit(100),
    client.from("personal_project_milestones").select("*").gte("done_at", startIso).lt("done_at", endIso),
    client.from("personal_tasks").select("*").limit(300),
    client.from("personal_follow_ups").select("*").limit(300),
    client.from("personal_inbox_items").select("id,status,created_at,triaged_at").limit(300),
    client.from("notes").select("id,slug,title,updated_at").gte("updated_at", startIso).lt("updated_at", endIso).limit(50),
    client.from("movie_viewings").select("id,watched_on,movies(title)").gte("watched_on", weekStart).lte("watched_on", weekEnd).limit(50),
    client.from("personal_weekly_reviews").select("*").eq("week_start", weekStart).maybeSingle(),
  ]);

  if (projectsRes.error) throw projectsRes.error;
  if (milestonesRes.error) throw milestonesRes.error;
  if (tasksRes.error) throw tasksRes.error;
  if (followUpsRes.error) throw followUpsRes.error;
  if (inboxRes.error) throw inboxRes.error;

  const projects = (projectsRes.data ?? []) as PersonalProject[];
  const milestonesDone = (milestonesRes.data ?? []) as PersonalProjectMilestone[];
  const tasks = (tasksRes.data ?? []) as PersonalTask[];
  const followUps = (followUpsRes.data ?? []) as PersonalFollowUp[];
  const inboxItems = (inboxRes.data ?? []) as Pick<PersonalInboxItem, "id" | "status" | "created_at" | "triaged_at">[];
  const notesUpdated = (notesRes.error ? [] : notesRes.data ?? []) as { id: string; slug: string; title: string; updated_at: string }[];
  const moviesWatched = (viewingsRes.error ? [] : viewingsRes.data ?? []) as { id: string; watched_on: string | null; movies?: { title?: string } | { title?: string }[] | null }[];

  const tasksCompleted = tasks.filter((t) => t.completed_at && t.completed_at >= startIso && t.completed_at < endIso);
  const overdueTasks = tasks.filter((t) => t.status !== "done" && t.due_date && t.due_date < today);
  const followUpsCompleted = followUps.filter((f) => f.completed_at && f.completed_at >= startIso && f.completed_at < endIso);
  const untouchedFollowUps = followUps.filter((f) => f.status !== "done" && isFollowUpStale(f, today));
  const activeProjects = projects.filter((p) => p.status === "active" || p.status === "waiting");
  const stalledProjects = activeProjects.filter(
    (p) => !p.next_action.trim() || daysBetweenDates(p.updated_at.slice(0, 10), today) >= 14,
  );
  const inboxCapturedCount = inboxItems.filter((i) => i.created_at >= startIso && i.created_at < endIso).length;
  const inboxTriagedCount = inboxItems.filter((i) => i.triaged_at && i.triaged_at >= startIso && i.triaged_at < endIso).length;
  const inboxOpenCount = inboxItems.filter((i) => i.status === "open").length;

  const stats = {
    week_start: weekStart,
    week_end: weekEnd,
    tasks_completed: tasksCompleted.length,
    milestones_completed: milestonesDone.length,
    follow_ups_completed: followUpsCompleted.length,
    overdue_tasks: overdueTasks.length,
    untouched_follow_ups: untouchedFollowUps.length,
    active_projects: activeProjects.length,
    stalled_projects: stalledProjects.length,
    inbox_captured: inboxCapturedCount,
    inbox_triaged: inboxTriagedCount,
    inbox_open: inboxOpenCount,
    notes_updated: notesUpdated.length,
    movies_watched: moviesWatched.length,
  };

  const projectRollup = activeProjects.map((p) => ({
    project_id: p.id,
    title: p.title,
    status: p.status,
    health: p.health,
    summary: p.next_action || (stalledProjects.some((s) => s.id === p.id) ? "Needs next action or update." : "On track."),
  }));

  const completedLines: string[] = [];
  if (tasksCompleted.length) completedLines.push(`Tasks completed (${tasksCompleted.length}): ${tasksCompleted.slice(0, 10).map((t) => t.title).join(", ")}`);
  if (milestonesDone.length) completedLines.push(`Milestones reached (${milestonesDone.length}): ${milestonesDone.slice(0, 10).map((m) => m.title).join(", ")}`);
  if (followUpsCompleted.length) completedLines.push(`Follow-ups closed (${followUpsCompleted.length}): ${followUpsCompleted.slice(0, 10).map((f) => f.contact_name).join(", ")}`);
  if (moviesWatched.length) {
    const titles = moviesWatched.map((v) => {
      const m = Array.isArray(v.movies) ? v.movies[0] : v.movies;
      return m?.title || "Movie";
    });
    completedLines.push(`Movies watched (${moviesWatched.length}): ${titles.join(", ")}`);
  }
  if (notesUpdated.length) completedLines.push(`Notes updated (${notesUpdated.length}): ${notesUpdated.slice(0, 8).map((n) => n.title).join(", ")}`);

  const slippingLines: string[] = [];
  if (overdueTasks.length) slippingLines.push(`Overdue tasks (${overdueTasks.length}): ${overdueTasks.slice(0, 10).map((t) => t.title).join(", ")}`);
  if (untouchedFollowUps.length) slippingLines.push(`Untouched follow-ups (${untouchedFollowUps.length}): ${untouchedFollowUps.slice(0, 10).map((f) => `${f.contact_name} (${f.topic})`).join(", ")}`);
  if (stalledProjects.length) slippingLines.push(`Stalled projects (${stalledProjects.length}): ${stalledProjects.slice(0, 10).map((p) => p.title).join(", ")}`);
  if (inboxOpenCount) slippingLines.push(`Open inbox items waiting for triage: ${inboxOpenCount}`);

  return {
    week_start: weekStart,
    week_end: weekEnd,
    stats,
    project_rollup: projectRollup,
    suggested_completed_summary: completedLines.join("\n"),
    suggested_open_slipping_summary: slippingLines.join("\n"),
    tasks_completed: tasksCompleted,
    milestones_completed: milestonesDone,
    follow_ups_completed: followUpsCompleted,
    overdue_tasks: overdueTasks,
    untouched_follow_ups: untouchedFollowUps,
    stalled_projects: stalledProjects,
    notes_updated: notesUpdated,
    movies_watched_count: moviesWatched.length,
    existing_review: (existingReviewRes.error ? null : existingReviewRes.data) as PersonalWeeklyReview | null,
  };
}

export async function saveWeeklyReview(
  client: SupabaseClient,
  input: Omit<PersonalWeeklyReview, "id" | "created_at" | "updated_at">,
) {
  const { data, error } = await client
    .from("personal_weekly_reviews")
    .upsert(input, { onConflict: "week_start" })
    .select("*")
    .single();
  if (error) throw error;
  return data as PersonalWeeklyReview;
}

export async function listWeeklyReviews(client: SupabaseClient, { limit = 24, offset = 0 }: PageOptions = {}) {
  const { data, count, error } = await client
    .from("personal_weekly_reviews")
    .select("*", { count: "exact" })
    .order("week_start", { ascending: false })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  return { reviews: (data ?? []) as PersonalWeeklyReview[], total: count ?? 0 };
}
