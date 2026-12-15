import { z } from "zod";
import { AdminAccessError, getServiceRoleClient, requireAdminRole } from "../../../admin/lib/server";
import { createResumeService, ResumeError, validateResumeFile } from "../../../lib/resume/service";
import { RESUME_FILE_PATH } from "../../../lib/resume/shared";

const uploadRequest = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start"), filename: z.string().max(255), mimeType: z.string().max(100), fileSize: z.number() }),
  z.object({ action: z.literal("publish"), id: z.uuid(), filename: z.string().max(255) }),
]);

export async function POST(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  const fail = (error: string, status: number) => Response.json({ error }, { status, headers });
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type") ?? "")) {
    return fail("Send a JSON upload request.", 415);
  }
  if (!request.headers.get("cookie")) return fail("Sign in to manage the resume.", 401);

  try {
    const user = await requireAdminRole();
    const body = uploadRequest.safeParse(await request.json().catch(() => null));
    if (!body.success) return fail("Invalid resume upload request.", 400);

    const service = createResumeService(getServiceRoleClient());
    if (body.data.action === "start") {
      validateResumeFile(body.data.filename, body.data.mimeType, body.data.fileSize);
      return Response.json(await service.startUpload(user.id), { headers });
    }

    const resume = await service.finishUpload(user.id, body.data.id, body.data.filename);
    return Response.json({ ...resume, publicUrl: resume.active ? RESUME_FILE_PATH : null }, { status: 201, headers });
  } catch (error) {
    if (error instanceof AdminAccessError) {
      return error.status === 401
        ? fail("Sign in to manage the resume.", 401)
        : fail("Only administrators can manage the resume.", 403);
    }
    if (error instanceof ResumeError) return fail(error.message, error.status);
    console.error("Resume upload failed", error);
    return fail("The resume could not be published. Please try again.", 503);
  }
}
