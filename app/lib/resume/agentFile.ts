import { z } from "zod";
import { MAX_RESUME_BYTES, RESUME_MIME } from "./shared";
import { ResumeError, validateResumeFile } from "./service";

/**
 * Provider-neutral attachment descriptor.
 * Agents pass a temporary HTTPS download URL and file metadata; the server
 * fetches the bytes itself and never accepts arbitrary local filesystem paths.
 */
export const agentFileSchema = z.strictObject({
  download_url: z.url().max(8192),
  file_id: z.string().min(1).max(256),
  mime_type: z.string().max(100).optional(),
  file_name: z.string().max(255).optional(),
});

function filenameFromDisposition(header: string) {
  const extended = /(?:^|;)\\s*filename\\*=UTF-8'[^']*'([^;]+)/i.exec(header)?.[1];
  if (extended) {
    try { return decodeURIComponent(extended.trim()); }
    catch { /* Fall back to the standard filename parameter. */ }
  }
  return /(?:^|;)\\s*filename\\s*=\\s*(?:"([^"]*)"|([^;]*))/i.exec(header)?.slice(1).find(Boolean)?.trim();
}

function isAllowedAgentHost(hostname: string, configuredHosts: string[]) {
  // No provider is trusted implicitly. Operators explicitly allow the domains
  // used by their agent runtimes through MCP_AGENT_FILE_HOSTS.
  return configuredHosts.includes(hostname);
}

export async function readAgentPdf(file: z.infer<typeof agentFileSchema>, filenameOverride?: string) {
  const url = new URL(file.download_url);
  const allowedHosts = (process.env.MCP_AGENT_FILE_HOSTS ?? "")
    .split(",").map((host) => host.trim().toLowerCase()).filter(Boolean);
  if (url.protocol !== "https:" || url.port || url.username || url.password ||
      !isAllowedAgentHost(url.hostname.toLowerCase(), allowedHosts)) {
    throw new ResumeError("The agent attachment host is not allowed. Configure its exact hostname in MCP_AGENT_FILE_HOSTS.");
  }

  let response: Response;
  try {
    response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(20_000) });
  } catch {
    throw new ResumeError("The attachment could not be downloaded. Attach the PDF again and retry.");
  }
  if (!response.ok || !response.body) {
    await response.body?.cancel().catch(() => undefined);
    throw new ResumeError("The attachment could not be downloaded. Attach the PDF again and retry.");
  }

  const reader = response.body.getReader();
  try {
    const filename = file.file_name || filenameOverride ||
      filenameFromDisposition(response.headers.get("content-disposition") ?? "");
    if (!filename) throw new ResumeError("The attachment did not include a filename. Supply the original PDF filename.");
    const sourceType = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    if (sourceType && sourceType !== RESUME_MIME && sourceType !== "application/octet-stream") {
      throw new ResumeError("The attachment must have an application/pdf MIME type.", 415);
    }
    const attachmentType = file.mime_type?.trim().toLowerCase();
    const mimeType = attachmentType && attachmentType !== "application/octet-stream" ? attachmentType : sourceType || "";
    const declaredSize = Number(response.headers.get("content-length"));
    if (declaredSize > MAX_RESUME_BYTES) throw new ResumeError("The PDF must be 10 MB or smaller.", 413);
    validateResumeFile(filename, mimeType, declaredSize || 1);

    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) return { filename, mimeType, bytes: Buffer.concat(chunks, size) };
      size += value.byteLength;
      if (size > MAX_RESUME_BYTES) throw new ResumeError("The PDF must be 10 MB or smaller.", 413);
      chunks.push(value);
    }
  } catch (error) {
    if (error instanceof ResumeError) throw error;
    throw new ResumeError("The attachment could not be downloaded. Attach the PDF again and retry.");
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}
