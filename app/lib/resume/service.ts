import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { MAX_RESUME_BYTES, RESUME_BUCKET, RESUME_MIME, type ResumeMetadata } from "./shared";

export class ResumeError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

type ResumeRow = {
  id: string;
  version: number;
  filename: string;
  storage_path: string;
  file_size: number;
  mime_type: string;
  uploaded_at: string;
  active: boolean;
};

export function resumeMetadata(row: ResumeRow): ResumeMetadata {
  return {
    id: row.id,
    version: row.version,
    filename: row.filename,
    fileSize: row.file_size,
    mimeType: row.mime_type,
    uploadedAt: row.uploaded_at,
    active: row.active,
  };
}

export function validateResumeFile(filename: string, mimeType: string, size: number) {
  if (!size) throw new ResumeError("The PDF is empty.");
  if (!Number.isSafeInteger(size) || size < 0 || size > MAX_RESUME_BYTES) {
    throw new ResumeError("The PDF must be 10 MB or smaller.", 413);
  }
  // The original name is display metadata. Storage paths are generated independently.
  const cleanName = filename.trim();
  if (cleanName.length < 5 || cleanName.length > 255 || !/\.pdf$/i.test(cleanName) ||
      /[\\/\p{Cc}\p{Cf}\uD800-\uDFFF]/u.test(cleanName)) {
    throw new ResumeError("Provide a valid filename ending in .pdf.");
  }
  if (mimeType.trim().toLowerCase() !== RESUME_MIME) {
    throw new ResumeError("The file MIME type must be application/pdf.", 415);
  }
  return cleanName;
}

function validatePdfSignature(bytes: Buffer) {
  const header = bytes.subarray(0, 10).toString("latin1");
  const trailer = bytes.subarray(-1024).toString("latin1");
  if (!/^%PDF-(?:1\.[0-7]|2\.0)[\r\n]/.test(header) || !/%%EOF[\x00\t\n\f\r ]*$/.test(trailer)) {
    throw new ResumeError("The file does not have a valid PDF signature.", 415);
  }
}

export function storagePathForUpload(userId: string, uploadId: string) {
  return `staging/${userId}/${uploadId}.pdf`;
}

export function createResumeService(client: SupabaseClient) {
  const bucket = client.storage.from(RESUME_BUCKET);

  async function activate(id: string, file?: { path: string; filename: string; size: number }) {
    const { data, error } = await client.rpc("activate_resume_version", {
      p_id: id,
      ...(file && { p_storage_path: file.path, p_filename: file.filename, p_file_size: file.size }),
    });
    if (error?.code === "P0002") throw new ResumeError(error.message, 404);
    if (error) throw error;
    return data as ResumeRow;
  }

  async function publish(filename: string, mimeType: string, bytes: Buffer, id: string = randomUUID()) {
    filename = validateResumeFile(filename, mimeType, bytes.byteLength);
    validatePdfSignature(bytes);
    const path = `versions/${randomUUID()}.pdf`;
    const { error } = await bucket.upload(path, bytes, { contentType: RESUME_MIME, upsert: false });
    if (error) throw error;
    const row = await activate(id, { path, filename, size: bytes.byteLength });
    // A retried finalization can race the original. Only discard the unreferenced copy.
    // An ambiguous RPC failure leaves the private object intact in case the transaction committed.
    if (row.storage_path !== path) await bucket.remove([path]);
    return resumeMetadata(row);
  }

  return {
    publish,
    async current() {
      const { data, error } = await client.from("resume_versions").select("*").eq("active", true).maybeSingle();
      if (error) throw error;
      return data as ResumeRow | null;
    },
    async list() {
      const { data, error } = await client.from("resume_versions").select("*").order("version", { ascending: false });
      if (error) throw error;
      return (data as ResumeRow[]).map(resumeMetadata);
    },
    async restore(id: string) {
      return resumeMetadata(await activate(id));
    },
    async startUpload(userId: string) {
      const id = randomUUID();
      const path = storagePathForUpload(userId, id);
      const { data, error } = await bucket.createSignedUploadUrl(path, { upsert: false });
      if (error) throw error;
      return { id, uploadUrl: data.signedUrl };
    },
    async finishUpload(userId: string, id: string, filename: string) {
      const { data: existing, error: lookupError } = await client.from("resume_versions").select("*").eq("id", id).maybeSingle();
      if (lookupError) throw lookupError;
      if (existing) return resumeMetadata(existing as ResumeRow);

      const path = storagePathForUpload(userId, id);
      const { data, error } = await bucket.download(path);
      if (error) {
        if (error.statusCode === "404") throw new ResumeError("The uploaded PDF could not be found.", 404);
        throw error;
      }
      try {
        validateResumeFile(filename, data.type, data.size);
        return await publish(filename, data.type, Buffer.from(await data.arrayBuffer()), id);
      } finally {
        await bucket.remove([path]);
      }
    },
    async open(path: string, range: string | null) {
      const { data, error } = await bucket.createSignedUrl(path, 60);
      if (error) throw error;
      return fetch(data.signedUrl, {
        cache: "no-store",
        redirect: "error",
        headers: range ? { Range: range } : undefined,
      });
    },
  };
}
