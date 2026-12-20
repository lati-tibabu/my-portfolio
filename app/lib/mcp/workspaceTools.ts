import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import {
  followUpStatuses,
  followUpWaitingOn,
  inboxCaptureSchema,
  inboxConvertSchema,
  inboxStatuses,
  inboxTriageSuggestionSchema,
  milestoneSchema,
  personalFollowUpPatchSchema,
  personalFollowUpSchema,
  personalIdSchema,
  personalProjectPatchSchema,
  personalProjectSchema,
  personalTaskPatchSchema,
  personalTaskSchema,
  projectKinds,
  projectStatuses,
  projectUpdateSchema,
  taskStatuses,
} from "../personal/model";
import {
  addProjectUpdate,
  buildTodayBrief,
  captureInboxItem,
  convertInboxItem,
  createFollowUp,
  createProject,
  createTask,
  deleteFollowUp,
  deleteProject,
  deleteTask,
  getProject,
  listFollowUps,
  listInboxItems,
  listProjects,
  listTasks,
  setInboxStatus,
  suggestInboxTriage,
  updateFollowUp,
  updateProject,
  updateTask,
  upsertMilestone,
} from "../personal/store";

const pagination = {
  limit: z.number().int().min(1).max(100).optional(),
  offset: z.number().int().min(0).optional(),
};
const readOnly = { readOnlyHint: true };
const write = { destructiveHint: false };
const editing = { destructiveHint: true, idempotentHint: true };
const destructive = { destructiveHint: true };

export function registerWorkspaceTools(
  server: McpServer,
  getClient: () => SupabaseClient,
  siteUrl: () => string,
) {
  const respond = async (operation: (client: SupabaseClient) => Promise<unknown>) => {
    try {
      const result = await operation(getClient());
      return { content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }] };
    } catch (error) {
      const message = error && typeof error === "object" && "message" in error ? error.message : error;
      return { content: [{ type: "text" as const, text: `Error: ${message}` }], isError: true };
    }
  };

  // ---------------------------------------------------------------------------
  // Inbox
  // ---------------------------------------------------------------------------

  server.registerTool(
    "list_inbox_items",
    {
      title: "List inbox items",
      description:
        "List items in the private Personal Inbox (default open). Review captured client messages, thoughts, and links before suggesting triage or converting them.",
      inputSchema: { ...pagination, status: z.enum(inboxStatuses).optional() },
      annotations: readOnly,
    },
    (input) =>
      respond(async (client) => {
        const { items, total } = await listInboxItems(client, input);
        return { total, items, url: `${siteUrl()}/personal/inbox` };
      }),
  );

  server.registerTool(
    "capture_inbox_item",
    {
      title: "Capture inbox item",
      description:
        "Core workflow step 1: Capture a raw thought, link, or pasted client message into the private Personal Inbox. After capturing a client message, list_projects to match any relevant project, then call suggest_inbox_triage with a suggested destination, project, next action, follow-up date, and draft reply for human review.",
      inputSchema: inboxCaptureSchema,
      annotations: write,
    },
    (input) =>
      respond(async (client) => {
        const item = await captureInboxItem(client, input);
        return { item, url: `${siteUrl()}/personal/inbox` };
      }),
  );

  server.registerTool(
    "suggest_inbox_triage",
    {
      title: "Suggest inbox triage",
      description:
        "Core workflow step 2: Attach an agent triage suggestion to an Inbox item (destination, matching personal project ID, title, next action, due/follow-up date, draft reply, and rationale). Draft replies are saved for human review before sending.",
      inputSchema: {
        id: personalIdSchema,
        suggestion: inboxTriageSuggestionSchema,
      },
      annotations: editing,
    },
    ({ id, suggestion }) =>
      respond(async (client) => {
        const item = await suggestInboxTriage(client, id, suggestion);
        return { item, url: `${siteUrl()}/personal/inbox` };
      }),
  );

  server.registerTool(
    "convert_inbox_item",
    {
      title: "Convert inbox item",
      description:
        "Core workflow step 3: Convert an open Inbox item into a task, follow_up, project, movie, book, or note and mark it triaged with a link to the created record. For client messages, convert to follow_up (with draft_reply for human review before sending) and optionally call add_project_update on the matched project.",
      inputSchema: {
        id: personalIdSchema,
        options: inboxConvertSchema,
      },
      annotations: write,
    },
    ({ id, options }) =>
      respond(async (client) => {
        const result = await convertInboxItem(client, id, options);
        return { ...result, url: `${siteUrl()}${result.converted_url}` };
      }),
  );

  server.registerTool(
    "archive_inbox_item",
    {
      title: "Archive inbox item",
      description: "Archive an Inbox item without converting it (or set status back to open).",
      inputSchema: {
        id: personalIdSchema,
        status: z.enum(["archived", "open"]).optional().default("archived"),
      },
      annotations: editing,
    },
    ({ id, status }) => respond((client) => setInboxStatus(client, id, status)),
  );

  // ---------------------------------------------------------------------------
  // Personal Projects
  // ---------------------------------------------------------------------------

  server.registerTool(
    "list_projects",
    {
      title: "List personal projects",
      description:
        "List private client, personal, and internal projects (distinct from portfolio graphics and movie watch projects). Use this to match incoming client messages or find projects needing a next action.",
      inputSchema: {
        ...pagination,
        kind: z.enum(projectKinds).optional(),
        status: z.enum(projectStatuses).optional(),
      },
      annotations: readOnly,
    },
    (input) =>
      respond(async (client) => {
        const { projects, total } = await listProjects(client, input);
        return {
          total,
          projects: projects.map((p) => ({ ...p, url: `${siteUrl()}/personal/projects/${p.id}` })),
        };
      }),
  );

  server.registerTool(
    "get_project",
    {
      title: "Get personal project",
      description:
        "Fetch a single personal/client project by UUID or slug, including its milestones, recent activity updates, linked tasks, linked client follow-ups, linked notes, and linked reading items.",
      inputSchema: { id_or_slug: z.string().trim().min(1).max(160) },
      annotations: readOnly,
    },
    ({ id_or_slug }) =>
      respond(async (client) => {
        const data = await getProject(client, id_or_slug);
        if (!data) throw new Error("Project not found.");
        return { ...data, url: `${siteUrl()}/personal/projects/${data.project.id}` };
      }),
  );

  server.registerTool(
    "create_project",
    {
      title: "Create personal project",
      description: "Create a lightweight client, personal, or internal project.",
      inputSchema: personalProjectSchema,
      annotations: write,
    },
    (input) =>
      respond(async (client) => {
        const project = await createProject(client, input);
        return { project, url: `${siteUrl()}/personal/projects/${project.id}` };
      }),
  );

  server.registerTool(
    "update_project",
    {
      title: "Update personal project",
      description: "Update selected fields on a personal/client project (status, health, next_action, target_date, links, summary, linked_note_slugs).",
      inputSchema: {
        id: personalIdSchema,
        changes: personalProjectPatchSchema.refine((v) => Object.keys(v).length > 0, "Provide at least one change."),
      },
      annotations: editing,
    },
    ({ id, changes }) => respond((client) => updateProject(client, id, changes)),
  );

  server.registerTool(
    "delete_project",
    {
      title: "Delete personal project",
      description: "Permanently delete a personal project along with its milestones and updates. Linked tasks/follow-ups remain with project_id set to null.",
      inputSchema: { id: personalIdSchema },
      annotations: destructive,
    },
    ({ id }) =>
      respond(async (client) => {
        await deleteProject(client, id);
        return { deleted: id };
      }),
  );

  server.registerTool(
    "upsert_project_milestone",
    {
      title: "Upsert project milestone",
      description: "Create a milestone on a project, or update an existing milestone when milestone id is provided.",
      inputSchema: milestoneSchema.extend({ id: personalIdSchema.optional() }),
      annotations: editing,
    },
    (input) => respond((client) => upsertMilestone(client, input)),
  );

  server.registerTool(
    "add_project_update",
    {
      title: "Add project update",
      description:
        "Log a short activity entry (status update, decision, risk, milestone, or client note) on a personal/client project. Bumps the project's updated_at timestamp.",
      inputSchema: projectUpdateSchema,
      annotations: write,
    },
    (input) => respond((client) => addProjectUpdate(client, input)),
  );

  // ---------------------------------------------------------------------------
  // Tasks
  // ---------------------------------------------------------------------------

  server.registerTool(
    "list_tasks",
    {
      title: "List personal tasks",
      description: "List personal tasks, appointments, and reminders, optionally filtered by status or project_id.",
      inputSchema: {
        ...pagination,
        status: z.enum(taskStatuses).optional(),
        project_id: personalIdSchema.optional(),
      },
      annotations: readOnly,
    },
    ({ project_id, ...rest }) =>
      respond((client) => listTasks(client, { ...rest, projectId: project_id })),
  );

  server.registerTool(
    "create_task",
    {
      title: "Create personal task",
      description: "Create a task, appointment, or reminder, optionally linked to a personal project, inbox item, or note slug.",
      inputSchema: personalTaskSchema,
      annotations: write,
    },
    (input) => respond((client) => createTask(client, input)),
  );

  server.registerTool(
    "update_task",
    {
      title: "Update personal task",
      description: "Update selected fields on a personal task (e.g., mark done, snooze, change due date/time, link project).",
      inputSchema: {
        id: personalIdSchema,
        changes: personalTaskPatchSchema.refine((v) => Object.keys(v).length > 0, "Provide at least one change."),
      },
      annotations: editing,
    },
    ({ id, changes }) => respond((client) => updateTask(client, id, changes)),
  );

  server.registerTool(
    "delete_task",
    {
      title: "Delete personal task",
      description: "Permanently delete a personal task by ID.",
      inputSchema: { id: personalIdSchema },
      annotations: destructive,
    },
    ({ id }) =>
      respond(async (client) => {
        await deleteTask(client, id);
        return { deleted: id };
      }),
  );

  // ---------------------------------------------------------------------------
  // Client Follow-ups
  // ---------------------------------------------------------------------------

  server.registerTool(
    "list_follow_ups",
    {
      title: "List client follow-ups",
      description: "List client follow-ups (proposals, questions, invoices) filtered by status, waiting_on (me/them), or project_id.",
      inputSchema: {
        ...pagination,
        status: z.enum(followUpStatuses).optional(),
        waiting_on: z.enum(followUpWaitingOn).optional(),
        project_id: personalIdSchema.optional(),
      },
      annotations: readOnly,
    },
    ({ waiting_on, project_id, ...rest }) =>
      respond((client) => listFollowUps(client, { ...rest, waitingOn: waiting_on, projectId: project_id })),
  );

  server.registerTool(
    "create_follow_up",
    {
      title: "Create client follow-up",
      description: "Create a client follow-up with waiting_on (me/them), next_follow_up_date, and optional draft_reply for human review before sending.",
      inputSchema: personalFollowUpSchema,
      annotations: write,
    },
    (input) => respond((client) => createFollowUp(client, input)),
  );

  server.registerTool(
    "update_follow_up",
    {
      title: "Update client follow-up",
      description: "Update a client follow-up (status, waiting_on, next_follow_up_date, last_contacted_at, draft_reply, project_id).",
      inputSchema: {
        id: personalIdSchema,
        changes: personalFollowUpPatchSchema.refine((v) => Object.keys(v).length > 0, "Provide at least one change."),
      },
      annotations: editing,
    },
    ({ id, changes }) => respond((client) => updateFollowUp(client, id, changes)),
  );

  server.registerTool(
    "delete_follow_up",
    {
      title: "Delete client follow-up",
      description: "Permanently delete a client follow-up by ID.",
      inputSchema: { id: personalIdSchema },
      annotations: destructive,
    },
    ({ id }) =>
      respond(async (client) => {
        await deleteFollowUp(client, id);
        return { deleted: id };
      }),
  );

  // ---------------------------------------------------------------------------
  // Today Brief
  // ---------------------------------------------------------------------------

  server.registerTool(
    "get_today_brief",
    {
      title: "Get Today brief",
      description:
        "Core workflow step 4: Return the unified daily brief for Today — due/overdue tasks, due/stale client follow-ups, active/waiting projects needing attention, open inbox items, upcoming appointments/reminders, and tonight's/upcoming movie sessions computed from planMovieSessions().",
      annotations: readOnly,
    },
    () =>
      respond(async (client) => {
        const brief = await buildTodayBrief(client);
        return { ...brief, url: `${siteUrl()}/personal/today` };
      }),
  );
}
