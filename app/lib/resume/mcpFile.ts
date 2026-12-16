import dns from "node:dns/promises";
import net from "node:net";
import { z } from "zod";
import { MAX_RESUME_BYTES, RESUME_MIME } from "./shared";
import { ResumeError, validateResumeFile } from "./service";

export const mcpFileSchema = z.strictObject({
  download_url: z.url().max(8192),
  file_id: z.string().min(1).max(256),
  mime_type: z.string().max(100).optional(),
  file_name: z.string().max(255).optional(),
});

function filenameFromDisposition(header: string) {
  const extended = /(?:^|;)\s*filename\*=UTF-8'[^']*'([^;]+)/i.exec(header)?.[1];
  if (extended) {
    try {
      return decodeURIComponent(extended.trim());
    } catch {
      // Use the standard filename parameter if the extended value is malformed.
    }
  }
  return /(?:^|;)\s*filename\s*=\s*(?:"([^"]*)"|([^;]*))/i.exec(header)?.slice(1).find(Boolean)?.trim();
}

const TRUSTED_SUFFIXES = [".oaiusercontent.com", ".openaiusercontent.com"];

const isPrivateAddress = (address: string) => {
  const ip = address.toLowerCase().replace(/^::ffff:/, "");
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19))
    );
  }
  return (
    ip === "::" || ip === "::1" || ip.startsWith("fc") || ip.startsWith("fd") ||
    /^fe[89ab]/.test(ip) || ip.startsWith("ff")
  );
};

const hostMatches = (hostname: string, entry: string) =>
  entry.startsWith("*.") ? hostname.endsWith(entry.slice(1)) : hostname === entry;

/**
 * Provider-neutral: any public https host is accepted. Known file hosts and
 * MCP_RESUME_FILE_HOSTS entries (exact or "*.example.com") skip the DNS check;
 * everything else must resolve only to public addresses (SSRF guard).
 */
async function assertAllowedDownloadUrl(url: URL) {
  const hostname = url.hostname.toLowerCase();
  if (url.protocol !== "https:" || url.port || url.username || url.password) {
    throw new ResumeError("The attachment link must be a plain https URL.");
  }
  if (net.isIP(hostname.replace(/^\[|\]$/g, ""))) {
    throw new ResumeError("The attachment link must use a hostname, not an IP address.");
  }
  const extraHosts = (process.env.MCP_RESUME_FILE_HOSTS ?? "")
    .split(",").map((host) => host.trim().toLowerCase()).filter(Boolean);
  if (TRUSTED_SUFFIXES.some((suffix) => hostname.endsWith(suffix)) ||
      extraHosts.some((entry) => hostMatches(hostname, entry))) {
    return;
  }
  let addresses;
  try {
    addresses = await dns.lookup(hostname, { all: true });
  } catch {
    throw new ResumeError(`Could not resolve the attachment host (${hostname}).`);
  }
  if (!addresses.length || addresses.some(({ address }) => isPrivateAddress(address))) {
    throw new ResumeError(`The attachment host (${hostname}) is not a public host.`);
  }
}

export async function readPdfFromUrl(downloadUrl: string, options: { fileName?: string; mimeType?: string; filenameOverride?: string } = {}) {
  return readMcpPdf(
    { download_url: downloadUrl, file_id: "url", file_name: options.fileName, mime_type: options.mimeType },
    options.filenameOverride,
  );
}

export function readPdfFromBase64(contentBase64: string, filename: string) {
  const cleaned = contentBase64.replace(/^data:[^,]*,/, "").replace(/\s+/g, "");
  if (cleaned.length > Math.ceil((MAX_RESUME_BYTES * 4) / 3) + 8) {
    throw new ResumeError("The PDF must be 10 MB or smaller.", 413);
  }
  const bytes = Buffer.from(cleaned, "base64");
  if (!bytes.length) throw new ResumeError("The PDF content was empty or not valid base64.");
  validateResumeFile(filename, RESUME_MIME, bytes.length);
  return { filename, mimeType: RESUME_MIME, bytes };
}

export async function readMcpPdf(file: z.infer<typeof mcpFileSchema>, filenameOverride?: string) {
  const url = new URL(file.download_url);
  await assertAllowedDownloadUrl(url);

  let response;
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
