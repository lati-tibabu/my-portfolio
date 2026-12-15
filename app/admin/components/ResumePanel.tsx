"use client";

import { useEffect, useState, type FormEvent } from "react";
import { MAX_RESUME_BYTES, RESUME_DOWNLOAD_PATH, RESUME_FILE_PATH, RESUME_MIME, type ResumeMetadata } from "../../lib/resume/shared";
import { inputClass, labelClass, sectionClass } from "../lib/constants";

type CurrentResume = Omit<ResumeMetadata, "id">;
type Notice = { message: string; error: boolean };

async function uploadRequest<T>(body: object): Promise<T> {
  const response = await fetch("/api/resume/upload", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(result?.error || "The resume upload request failed.");
  return result as T;
}

function uploadPdf(url: string, file: File, onProgress: (value: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("PUT", url);
    request.setRequestHeader("Content-Type", RESUME_MIME);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round(event.loaded / event.total * 100));
    };
    request.timeout = 120_000;
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) resolve();
      else reject(new Error("Supabase could not store the PDF. Please try again."));
    };
    request.onerror = request.ontimeout = () => reject(new Error("The PDF upload was interrupted. Please try again."));
    request.send(file);
  });
}

export default function ResumePanel() {
  const [current, setCurrent] = useState<CurrentResume | null>(null);
  const [loading, setLoading] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const busy = progress !== null;

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch("/api/resume", { cache: "no-store", signal: controller.signal });
        if (response.ok) setCurrent(await response.json());
        else if (response.status !== 404) throw new Error("The current resume could not be loaded.");
      } catch (error) {
        if (!controller.signal.aborted) {
          setNotice({ message: error instanceof Error ? error.message : "The current resume could not be loaded.", error: true });
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();
    return () => controller.abort();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || busy) return;
    const form = event.currentTarget;
    setNotice(null);

    if (!file.size || file.size > MAX_RESUME_BYTES || !/\.pdf$/i.test(file.name) ||
        (file.type && file.type !== RESUME_MIME)) {
      setNotice({ message: "Choose a PDF file up to 10 MB.", error: true });
      return;
    }

    setProgress(0);
    try {
      const { id, uploadUrl } = await uploadRequest<{ id: string; uploadUrl: string }>({
        action: "start", filename: file.name, mimeType: file.type || RESUME_MIME, fileSize: file.size,
      });
      await uploadPdf(uploadUrl, file, setProgress);
      setProgress(100);
      const resume = await uploadRequest<CurrentResume>({ action: "publish", id, filename: file.name });
      setCurrent(resume);
      form.reset();
      setFile(null);
      setNotice({ message: `Published ${resume.filename} as version ${resume.version}.`, error: false });
    } catch (error) {
      setNotice({ message: error instanceof Error ? error.message : "The resume upload failed.", error: true });
    } finally {
      setProgress(null);
    }
  }

  return (
    <section className={`${sectionClass} space-y-5`}>
      <div>
        <h2 className="font-heading text-xl">Resume management</h2>
        <p className="mt-1 text-sm text-[var(--color-on-surface-variant)]">
          Publish the PDF visitors receive from the portfolio.
        </p>
      </div>
      <div className="space-y-3 rounded-xl border border-[var(--color-surface-border)] bg-[var(--color-surface-container-low)] p-4">
        <h3 className="font-semibold">Current resume</h3>
        {loading ? <p>Loading resume…</p> : current ? (
          <>
            <p className="break-all">{current.filename}</p>
            <p className="text-sm text-[var(--color-on-surface-variant)]">
              Version {current.version} · {new Date(current.uploadedAt).toLocaleDateString()} · {new Intl.NumberFormat(undefined, {
                style: "unit", unit: "kilobyte", maximumFractionDigits: 1,
              }).format(current.fileSize / 1024)}
            </p>
            <div className="flex flex-wrap gap-2">
              <a className="portfolio-button" href={RESUME_FILE_PATH} target="_blank" rel="noreferrer">Open PDF</a>
              <a className="portfolio-button" href={RESUME_DOWNLOAD_PATH}>Download PDF</a>
            </div>
          </>
        ) : !notice?.error && <p>No resume has been published.</p>}
      </div>

      <form onSubmit={submit} className="space-y-4">
        <label className={labelClass}>
          <span>PDF file (up to 10 MB)</span>
          <input
            className={inputClass}
            type="file"
            accept=".pdf,application/pdf"
            disabled={busy}
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
        </label>
        {busy && (
          <div className="space-y-1">
            <p role="status" className="text-sm">{progress === 100 ? "Validating and publishing PDF…" : `Uploading PDF… ${progress}%`}</p>
            <progress className="progress w-full" max={100} value={progress} aria-label="PDF upload progress" />
          </div>
        )}
        <button type="submit" disabled={!file || busy || loading} className="portfolio-button portfolio-button-primary disabled:opacity-50">
          {current ? "Replace resume" : "Publish resume"}
        </button>
        {notice && (
          <p role={notice.error ? "alert" : "status"} className={notice.error ? "text-sm text-[var(--color-error)]" : "text-sm text-[var(--color-success-teal)]"}>
            {notice.message}
          </p>
        )}
      </form>
    </section>
  );
}
