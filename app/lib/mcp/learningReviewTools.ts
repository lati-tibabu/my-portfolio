import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import {
  personalDateSchema,
  personalIdSchema,
  personalReadingPatchSchema,
  personalReadingSchema,
  readingKinds,
  readingStatuses,
  weeklyReviewSchema,
} from "../personal/model";
import {
  buildWeeklyReviewContext,
  createReadingItem,
  deleteReadingItem,
  listReadingItems,
  listWeeklyReviews,
  saveWeeklyReview,
  updateReadingItem,
} from "../personal/store";

const pagination = {
  limit: z.number().int().min(1).max(100).optional(),
  offset: z.number().int().min(0).optional(),
};
const readOnly = { readOnlyHint: true };
const write = { destructiveHint: false };
const editing = { destructiveHint: true, idempotentHint: true };
const destructive = { destructiveHint: true };

export function registerLearningReviewTools(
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
  // Books & learning
  // ---------------------------------------------------------------------------

  server.registerTool(
    "list_reading_items",
    {
      title: "List reading items",
      description:
        "List books, articles, and technical docs in the private reading queue, optionally filtered by status, kind, or linked project_id.",
      inputSchema: {
        ...pagination,
        status: z.enum(readingStatuses).optional(),
        kind: z.enum(readingKinds).optional(),
        project_id: personalIdSchema.optional(),
      },
      annotations: readOnly,
    },
    ({ project_id, ...rest }) =>
      respond(async (client) => {
        const result = await listReadingItems(client, { ...rest, projectId: project_id });
        return { ...result, url: `${siteUrl()}/personal/books` };
      }),
  );

  server.registerTool(
    "create_reading_item",
    {
      title: "Create reading item",
      description:
        "Add a book, article, or technical doc to the private reading queue, optionally attaching a practical_takeaway, project_id, or note_slug.",
      inputSchema: personalReadingSchema,
      annotations: write,
    },
    (input) =>
      respond(async (client) => {
        const item = await createReadingItem(client, input);
        return { item, url: `${siteUrl()}/personal/books#reading-${item.id}` };
      }),
  );

  server.registerTool(
    "update_reading_item",
    {
      title: "Update reading item",
      description:
        "Update selected fields on a reading item (status, summary, practical_takeaway, project_id, note_slug, url).",
      inputSchema: {
        id: personalIdSchema,
        changes: personalReadingPatchSchema.refine((v) => Object.keys(v).length > 0, "Provide at least one change."),
      },
      annotations: editing,
    },
    ({ id, changes }) => respond((client) => updateReadingItem(client, id, changes)),
  );

  server.registerTool(
    "delete_reading_item",
    {
      title: "Delete reading item",
      description: "Permanently delete a reading item by ID.",
      inputSchema: { id: personalIdSchema },
      annotations: destructive,
    },
    ({ id }) =>
      respond(async (client) => {
        await deleteReadingItem(client, id);
        return { deleted: id };
      }),
  );

  // ---------------------------------------------------------------------------
  // Weekly review
  // ---------------------------------------------------------------------------

  server.registerTool(
    "get_weekly_review_context",
    {
      title: "Get weekly review context",
      description:
        "Compute the deterministic weekly digest from Supabase (tasks completed, milestones reached, overdue tasks, stalled projects, untouched follow-ups, inbox stats, notes updated, movies watched, and project rollup) for the given week_start (YYYY-MM-DD, defaults to current Monday).",
      inputSchema: {
        week_start: personalDateSchema.optional(),
      },
      annotations: readOnly,
    },
    ({ week_start }) =>
      respond(async (client) => {
        const context = await buildWeeklyReviewContext(client, week_start);
        return { ...context, url: `${siteUrl()}/personal/review?week=${context.week_start}` };
      }),
  );

  server.registerTool(
    "save_weekly_review",
    {
      title: "Save weekly review snapshot",
      description:
        "Save or update a weekly review snapshot (upserted by week_start). Call get_weekly_review_context first so stats and project_rollup reflect live workspace data.",
      inputSchema: weeklyReviewSchema,
      annotations: editing,
    },
    (input) =>
      respond(async (client) => {
        const review = await saveWeeklyReview(client, input);
        return { review, url: `${siteUrl()}/personal/review?week=${review.week_start}` };
      }),
  );

  server.registerTool(
    "list_weekly_reviews",
    {
      title: "List weekly reviews",
      description: "List saved weekly review snapshots ordered newest first.",
      inputSchema: pagination,
      annotations: readOnly,
    },
    (input) =>
      respond(async (client) => {
        const result = await listWeeklyReviews(client, input);
        return { ...result, url: `${siteUrl()}/personal/review` };
      }),
  );
}
