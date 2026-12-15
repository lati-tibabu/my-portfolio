export const RESUME_BUCKET = "portfolio-resumes";
export const MAX_RESUME_BYTES = 10 * 1024 * 1024;
export const RESUME_MIME = "application/pdf";
export const RESUME_FILE_PATH = "/api/resume/file";
export const RESUME_DOWNLOAD_PATH = `${RESUME_FILE_PATH}?download=1`;

export type ResumeMetadata = {
  id: string;
  version: number;
  filename: string;
  fileSize: number;
  mimeType: string;
  uploadedAt: string;
  active: boolean;
};
