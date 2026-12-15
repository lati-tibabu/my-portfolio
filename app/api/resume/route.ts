import { getServiceRoleClient } from "../../admin/lib/server";
import { createResumeService, resumeMetadata } from "../../lib/resume/service";
import { RESUME_FILE_PATH } from "../../lib/resume/shared";

export const dynamic = "force-dynamic";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    const row = await createResumeService(getServiceRoleClient()).current();
    if (!row) return Response.json({ error: "No resume has been published." }, { status: 404, headers });
    const { filename, fileSize, mimeType, uploadedAt, version, active } = resumeMetadata(row);
    return Response.json({ filename, fileSize, mimeType, uploadedAt, version, active, publicUrl: RESUME_FILE_PATH }, { headers });
  } catch {
    return Response.json({ error: "Resume information is unavailable." }, { status: 503, headers });
  }
}
