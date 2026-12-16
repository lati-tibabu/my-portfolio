import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createClient } from "@supabase/supabase-js";
import { jsPDF } from "jspdf";
import { GET as getResume } from "../app/api/resume/route";
import { GET as getPdf } from "../app/api/resume/file/route";
import { POST as startUpload } from "../app/api/resume/upload/route";
import { POST as postMcp } from "../app/api/mcp/route";
import { createPortfolioMcpServer } from "../app/lib/mcp/portfolioServer";
import { createResumeService, storagePathForUpload } from "../app/lib/resume/service";
import { MAX_RESUME_BYTES, RESUME_MIME } from "../app/lib/resume/shared";

type Row = {
  id: string;
  filename: string;
  version: number;
  mime_type: string;
  storage_path: string;
  file_size: number;
  uploaded_at: string;
  active: boolean;
};

test("resume upload, public delivery, replacement, history and restore over MCP", async (t) => {
  const supabaseUrl = "https://test.supabase.co";
  const attachmentUrl = "https://files.oaiusercontent.com/test.pdf?token=example";
  const rows: Row[] = [];
  const objects = new Map<string, Buffer>();
  const doc = new jsPDF();
  doc.text("Resume fixture", 20, 20);
  const pdf = Buffer.from(doc.output("arraybuffer"));
  let attachment = () => new Response(new Uint8Array(pdf), { headers: { "Content-Type": RESUME_MIME } });
  let failStorage = false;

  const env = {
    NEXT_PUBLIC_SUPABASE_URL: supabaseUrl,
    SUPABASE_SERVICE_ROLE_KEY: "test-service-key",
    NEXT_PUBLIC_SITE_URL: "https://portfolio.example",
    MCP_API_KEY: "test-mcp-key",
  };
  for (const [name, value] of Object.entries(env)) {
    const previous = process.env[name];
    process.env[name] = value;
    t.after(() => {
      if (previous === undefined) delete process.env[name];
      else process.env[name] = previous;
    });
  }

  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (url.href === attachmentUrl) return attachment();

    const objectPrefix = "/storage/v1/object/portfolio-resumes/";
    const signedPrefix = "/storage/v1/object/sign/portfolio-resumes/";
    if (url.pathname.startsWith(objectPrefix) && init?.method === "POST") {
      if (failStorage) return Response.json({ message: "storage unavailable" }, { status: 503 });
      const key = url.pathname.slice(objectPrefix.length);
      objects.set(key, Buffer.from(init.body as Uint8Array));
      return Response.json({ Key: key });
    }
    const uploadPrefix = "/storage/v1/object/upload/sign/portfolio-resumes/";
    if (url.pathname.startsWith(uploadPrefix)) {
      return Response.json({ url: `/object/upload/sign/portfolio-resumes/${url.pathname.slice(uploadPrefix.length)}?token=staging` });
    }
    if (url.pathname === "/storage/v1/object/portfolio-resumes" && init?.method === "DELETE") {
      for (const key of JSON.parse(init.body as string).prefixes) objects.delete(key);
      return Response.json([]);
    }
    if (url.pathname.startsWith(objectPrefix) && (!init?.method || init.method === "GET")) {
      const key = url.pathname.slice(objectPrefix.length);
      const bytes = objects.get(key);
      if (!bytes) return Response.json({ statusCode: "404", message: "Not found" }, { status: 404 });
      return new Response(new Uint8Array(bytes), { headers: { "Content-Type": RESUME_MIME } });
    }
    if (url.pathname.startsWith(signedPrefix)) {
      const key = url.pathname.slice(signedPrefix.length);
      if (init?.method === "POST") return Response.json({ signedURL: `/object/sign/portfolio-resumes/${key}?token=private` });
      return new Response(new Uint8Array(objects.get(key)!), { headers: { "Content-Type": RESUME_MIME } });
    }
    if (url.pathname === "/rest/v1/resume_versions") {
      const versionId = url.searchParams.get("id");
      if (versionId) return Response.json(rows.filter((row) => `eq.${row.id}` === versionId));
      if (url.searchParams.has("active")) return Response.json(rows.filter((row) => row.active));
      return Response.json([...rows].reverse());
    }
    if (url.pathname === "/rest/v1/rpc/activate_resume_version") {
      const { p_id, p_storage_path, p_filename, p_file_size } = JSON.parse(init!.body as string);
      let row = rows.find((version) => version.id === p_id);
      if (p_storage_path && !row) {
        assert.equal(objects.get(p_storage_path)?.byteLength, p_file_size);
        row = { id: p_id, version: rows.length + 1, filename: p_filename, file_size: p_file_size,
          mime_type: RESUME_MIME, storage_path: p_storage_path, uploaded_at: "2026-12-15T00:00:00Z", active: false };
        rows.push(row);
      }
      if (!row) return Response.json({ code: "P0002", message: "Resume version not found." }, { status: 404 });
      for (const version of rows) version.active = version === row;
      return Response.json(row);
    }
    throw new Error(`Unexpected request to ${url.href}`);
  });

  const server = createPortfolioMcpServer({ transport: "http" });
  const client = new Client({ name: "resume-test", version: "1.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  t.after(async () => { await client.close(); await server.close(); });

  const call = async (name: string, args = {}) => {
    const result = await client.callTool({ name, arguments: args });
    const content = result.content as { type: "text"; text: string }[];
    return { isError: result.isError, text: content[0].text };
  };
  const upload = (name: string, url = attachmentUrl) => call("upload_resume", {
    file: { file_id: "file_example", file_name: name, download_url: url },
  });

  const { tools } = await client.listTools();
  const uploadTool = tools.find((tool) => tool.name === "upload_resume");
  assert.deepEqual(uploadTool?._meta?.["openai/fileParams"], ["file"]);
  assert.equal(uploadTool?.inputSchema.required, undefined);

  assert.equal((await getResume()).status, 404);
  assert.equal((await getPdf(new Request("https://portfolio.example/api/resume/file"))).status, 404);
  assert.equal((await startUpload(new Request("https://portfolio.example/api/resume/upload", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
  }))).status, 401);
  assert.equal((await postMcp(new Request("https://portfolio.example/api/mcp", {
    method: "POST", body: "{}",
  }))).status, 401);

  const first = JSON.parse((await upload("original.pdf")).text);
  assert.equal(first.version, 1);
  assert.equal(first.filename, "original.pdf");
  assert.equal(first.publicUrl, "https://portfolio.example/api/resume/file");

  const publicPdf = await getPdf(new Request(`${first.publicUrl}?download=1`));
  assert.equal(publicPdf.headers.get("cache-control"), "no-store");
  assert.match(publicPdf.headers.get("content-disposition")!, /attachment.*original.pdf/);
  assert.deepEqual(Buffer.from(await publicPdf.arrayBuffer()), pdf);

  await t.test("rejects invalid filenames, MIME types and actual PDF signatures", async () => {
    assert.match((await upload("../bad.pdf")).text, /valid filename/);
    assert.match((await upload("bad.txt")).text, /valid filename/);
    attachment = () => new Response("not a PDF", { headers: { "Content-Type": "text/html" } });
    assert.match((await upload("bad.pdf")).text, /MIME type/);
    attachment = () => new Response("%PDF-1.7\nnot complete", { headers: { "Content-Type": RESUME_MIME } });
    assert.match((await upload("bad.pdf")).text, /PDF signature/);
  });

  await t.test("rejects oversized attachment streams and unsupported file hosts", async () => {
    attachment = () => new Response(new Uint8Array(MAX_RESUME_BYTES + 1), { headers: { "Content-Type": RESUME_MIME } });
    const oversized = await upload("oversized.pdf");
    assert.equal(oversized.isError, true);
    assert.match(oversized.text, /10 MB/);
    assert.match((await upload("bad.pdf", "https://127.0.0.1/bad.pdf")).text, /not an IP address/);
    assert.match((await upload("bad.pdf", "http://files.oaiusercontent.com/bad.pdf")).text, /plain https/);
    assert.match((await upload("bad.pdf", "https://localhost/bad.pdf")).text, /not a public host/);
  });

  attachment = () => new Response(new Uint8Array(pdf), { headers: { "Content-Type": RESUME_MIME } });
  failStorage = true;
  assert.equal((await upload("failed.pdf")).isError, true);
  assert.equal((await (await getResume()).json()).filename, "original.pdf");
  failStorage = false;

  const replacement = JSON.parse((await upload("latest.pdf")).text);
  assert.equal(replacement.version, 2);
  const current = await (await getResume()).json();
  assert.equal(current.filename, "latest.pdf");
  assert.equal(current.active, true);
  assert.equal(current.fileSize, pdf.byteLength);
  assert.equal(current.storage_path, undefined);
  assert.equal(JSON.parse((await call("get_current_resume")).text).resume.id, replacement.id);

  const history = JSON.parse((await call("list_resume_versions")).text).versions;
  assert.deepEqual(history.map(({ version, active }: Row) => [version, active]), [[2, true], [1, false]]);
  assert.equal(history[1].publicUrl, undefined);
  assert.equal(history[1].storage_path, undefined);
  assert.equal((await call("restore_resume_version", { versionId: randomUUID() })).isError, true);

  const restored = JSON.parse((await call("restore_resume_version", { versionId: first.id })).text);
  assert.equal(restored.version, 1);
  assert.equal((await (await getResume()).json()).filename, "original.pdf");
  assert.equal(objects.size, 2);

  await t.test("validates staged browser uploads before publishing and safely retries finalization", async () => {
    const service = createResumeService(createClient(supabaseUrl, "test-service-key", {
      auth: { persistSession: false },
    }));
    const userId = randomUUID();
    const invalid = await service.startUpload(userId);
    assert.match(invalid.uploadUrl, /staging.*token=staging/);
    const invalidPath = storagePathForUpload(userId, invalid.id);
    objects.set(invalidPath, Buffer.from("not a PDF"));
    await assert.rejects(service.finishUpload(userId, invalid.id, "malformed.pdf"), /PDF signature/);
    assert.equal(objects.has(invalidPath), false);
    assert.equal((await (await getResume()).json()).filename, "original.pdf");

    const pending = await service.startUpload(userId);
    const pendingPath = storagePathForUpload(userId, pending.id);
    objects.set(pendingPath, pdf);
    const published = await service.finishUpload(userId, pending.id, "dashboard.pdf");
    assert.equal(published.version, 3);
    assert.equal(published.active, true);
    assert.equal(objects.has(pendingPath), false);
    assert.deepEqual(await service.finishUpload(userId, pending.id, "dashboard.pdf"), published);
    assert.equal((await (await getResume()).json()).filename, "dashboard.pdf");
  });

  await t.test("accepts base64 content and rejects ambiguous or incomplete sources", async () => {
    assert.match((await call("upload_resume", {})).text, /exactly one/);
    assert.match((await call("upload_resume", { contentBase64: pdf.toString("base64") })).text, /filename is required/);
    assert.match((await call("upload_resume", { contentBase64: "bm90IGEgcGRm", filename: "bad.pdf" })).text, /PDF signature/);
    const viaBase64 = JSON.parse((await call("upload_resume", { contentBase64: pdf.toString("base64"), filename: "inline.pdf" })).text);
    assert.equal(viaBase64.filename, "inline.pdf");
    assert.equal(viaBase64.active, true);
    assert.equal((await (await getResume()).json()).filename, "inline.pdf");
  });
});
