import { getServiceRoleClient } from "../../../admin/lib/server";
import { createResumeService } from "../../../lib/resume/service";
import { RESUME_MIME } from "../../../lib/resume/shared";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const headers = new Headers({ "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  try {
    const service = createResumeService(getServiceRoleClient());
    const row = await service.current();
    if (!row) return new Response("No resume has been published.", { status: 404, headers });
    const upstream = await service.open(row.storage_path, request.headers.get("range"));
    if ((!upstream.ok && upstream.status !== 416) || !upstream.body) {
      await upstream.body?.cancel();
      return new Response("The resume is temporarily unavailable.", { status: 503, headers });
    }

    const disposition = new URL(request.url).searchParams.get("download") === "1" ? "attachment" : "inline";
    const filename = encodeURIComponent(row.filename).replace(/['()*]/g, (char) =>
      `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
    );
    headers.set("Content-Type", RESUME_MIME);
    headers.set("Content-Disposition", `${disposition}; filename="resume.pdf"; filename*=UTF-8''${filename}`);
    for (const header of ["Accept-Ranges", "Content-Range"]) {
      const value = upstream.headers.get(header);
      if (value) headers.set(header, value);
    }
    return new Response(upstream.body, { status: upstream.status, headers });
  } catch {
    return new Response("The resume is temporarily unavailable.", { status: 503, headers });
  }
}
