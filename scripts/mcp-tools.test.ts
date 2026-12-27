import assert from "node:assert/strict";
import test from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createPortfolioMcpServer } from "../app/lib/mcp/portfolioServer";
import { TOOL_GROUPS } from "../app/lib/mcp/toolDirectory";

test("the admin directory matches the tool list on both transports", async () => {
  const directory = TOOL_GROUPS.flatMap(({ items }) => items.flatMap(({ name }) => name.split(" / "))).sort();
  for (const transport of ["http", "stdio"] as const) {
    const server = createPortfolioMcpServer({ transport });
    const client = new Client({ name: "mcp-directory-test", version: "1.0.0" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    try {
      const { tools } = await client.listTools();
      assert.deepEqual(directory, tools.map(({ name }) => name).sort(), transport);
    } finally {
      await client.close();
      await server.close();
    }
  }
});

test("catalog lookups and ordered homepage selection over MCP", async (t) => {
  const env = {
    NEXT_PUBLIC_SUPABASE_URL: "https://fixture.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "fixture-service-key",
    NEXT_PUBLIC_SITE_URL: "https://portfolio.example",
  };
  for (const [key, value] of Object.entries(env)) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
  }

  const id = "00000000-0000-4000-8000-000000000001";
  const product = { id, slug: "fixture-product", is_featured: true, featured_order: 1 };
  const graphic = { id, slug: "fixture-graphic", details_html: "<p>Details</p>" };
  let missingMigration = false;
  const requests: URL[] = [];
  t.mock.method(globalThis, "fetch", async (input: string | URL, init?: RequestInit) => {
    const url = new URL(input);
    requests.push(url);
    if (url.pathname.endsWith("/graphics_items")) {
      return Response.json(url.searchParams.get("id") === `eq.${id}` ? [graphic] : []);
    }
    if (url.pathname.endsWith("/marketplace_items")) {
      return Response.json([product]);
    }
    if (url.pathname.endsWith("/rpc/set_featured_marketplace_items")) {
      if (missingMigration) return Response.json({ code: "PGRST202" }, { status: 404 });
      const { p_ids } = JSON.parse(String(init?.body));
      assert.deepEqual(p_ids, p_ids.length ? [id] : []);
      return Response.json(p_ids.length ? [product] : []);
    }
    throw new Error(`Unexpected fetch to ${url.href}`);
  });

  const server = createPortfolioMcpServer({ transport: "http" });
  const client = new Client({ name: "mcp-catalog-test", version: "1.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  t.after(async () => { await client.close(); await server.close(); });

  async function call(name: string, args: Record<string, unknown>) {
    const result = await client.callTool({ name, arguments: args });
    const content = result.content as { type: "text"; text: string }[];
    return { isError: result.isError, text: content[0].text };
  }

  const productResult = await call("get_marketplace_item", { slug: product.slug });
  assert.equal(JSON.parse(productResult.text).url, "https://portfolio.example/marketplace/fixture-product");
  assert.equal(requests.at(-1)?.searchParams.get("slug"), "eq.fixture-product");
  assert.deepEqual(JSON.parse((await call("get_graphic", { id })).text), {
    item: graphic,
    galleryUrl: "https://portfolio.example/graphics",
  });
  assert.match((await call("get_graphic", { slug: "missing" })).text, /Item not found/);

  const requestCount = requests.length;
  assert.match((await call("get_graphic", {})).text, /exactly one/);
  assert.match((await call("get_graphic", { id, slug: graphic.slug })).text, /exactly one/);
  assert.match((await call("set_featured_marketplace_items", { ids: [id, id] })).text, /distinct/);
  assert.equal(requests.length, requestCount);

  await call("list_marketplace_items", { featuredOnly: true });
  assert.equal(requests.at(-1)?.searchParams.get("is_featured"), "eq.true");
  assert.match(requests.at(-1)?.searchParams.get("order") ?? "", /^featured_order\.asc/);
  await call("list_marketplace_items", {});
  assert.equal(requests.at(-1)?.searchParams.has("is_featured"), false);

  assert.deepEqual(JSON.parse((await call("set_featured_marketplace_items", { ids: [id] })).text).items, [product]);
  assert.equal(JSON.parse((await call("set_featured_marketplace_items", { ids: [] })).text).usesNewestFallback, true);
  missingMigration = true;
  assert.match((await call("set_featured_marketplace_items", { ids: [] })).text, /Apply 20261226_set_featured_marketplace_items.sql/);
});

test("note folders can be listed, created, and assigned over MCP", async (t) => {
  const environment = {
    NEXT_PUBLIC_SUPABASE_URL: "https://fixture.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "fixture-service-key",
  };
  for (const [key, value] of Object.entries(environment)) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
  }

  const folder = { id: "00000000-0000-4000-8000-000000000001", name: "Coursework", parent_id: null };
  const subfolder = { id: "00000000-0000-4000-8000-000000000003", name: "Exams", parent_id: folder.id };
  const note = { id: "00000000-0000-4000-8000-000000000002", slug: "study-notes", title: "Study notes", folder_id: null as string | null };
  let foldersAvailable = true;
  let folderShareToken: string | null = null;
  let writes = 0;
  t.mock.method(globalThis, "fetch", async (input: string | URL, init?: RequestInit) => {
    const url = new URL(input);
    if (url.pathname.endsWith("/note_folders")) {
      if (!foldersAvailable) return Response.json({ code: "PGRST205" }, { status: 404 });
      if (init?.method === "PATCH") {
        assert.equal(url.searchParams.get("id"), `eq.${folder.id}`);
        if (url.searchParams.get("share_token") === "is.null" && folderShareToken) return Response.json([]);
        folderShareToken = JSON.parse(String(init.body)).share_token;
        return Response.json([{ share_token: folderShareToken }]);
      }
      if (url.searchParams.get("select") === "share_token") return Response.json([{ share_token: folderShareToken }]);
      if (init?.method === "POST") {
        const input = JSON.parse(String(init.body));
        if (input.parent_id) {
          assert.deepEqual(input, { name: subfolder.name, parent_id: folder.id });
          return Response.json(subfolder);
        }
        assert.deepEqual(input, { name: folder.name });
        return Response.json(folder);
      }
      return Response.json([folder, subfolder]);
    }
    if (url.pathname.endsWith("/notes")) {
      if (init?.method === "PATCH") {
        assert.equal(url.searchParams.get("id"), `eq.${note.id}`);
        note.folder_id = JSON.parse(String(init.body)).folder_id;
        writes++;
      }
      if (url.searchParams.get("folder_id") === "is.null" && note.folder_id) return Response.json([]);
      return Response.json([note]);
    }
    throw new Error(`Unexpected request: ${url.pathname}`);
  });

  const server = createPortfolioMcpServer({ transport: "http" });
  const client = new Client({ name: "mcp-note-folder-test", version: "1.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  t.after(async () => { await client.close(); await server.close(); });

  async function call(name: string, args: Record<string, unknown> = {}) {
    const result = await client.callTool({ name, arguments: args });
    const content = result.content as { text: string }[];
    return { isError: result.isError, text: content[0].text };
  }

  assert.deepEqual(JSON.parse((await call("list_note_folders")).text).folders, [folder, subfolder]);
  assert.deepEqual(JSON.parse((await call("create_note_folder", { name: " Coursework " })).text).folder, folder);
  assert.deepEqual(JSON.parse((await call("create_note_folder", { name: "Exams", parentId: folder.id })).text).folder, subfolder);
  const sharing = await call("set_note_folder_sharing", { id: folder.id, enabled: true });
  assert.match(JSON.parse(sharing.text).shareUrl, /\/share\/folder\/[a-f0-9]{36}$/);
  assert.equal((await call("set_note_folder_sharing", { id: folder.id, enabled: true })).text, sharing.text);
  assert.equal(JSON.parse((await call("set_note_folder_sharing", { id: folder.id, enabled: false })).text).shareUrl, null);
  assert.equal((await call("move_note_to_folder", { id: note.id, slug: note.slug, folderId: folder.id })).isError, true);
  assert.equal(JSON.parse((await call("move_note_to_folder", { slug: note.slug, folderId: folder.id })).text).note.folder_id, folder.id);
  assert.equal((await call("move_note_to_folder", { id: note.id, folderId: folder.id })).isError, undefined);
  assert.equal(writes, 1);
  assert.deepEqual(JSON.parse((await call("list_notes", { folderId: null })).text).notes, []);
  assert.equal(JSON.parse((await call("move_note_to_folder", { id: note.id, folderId: null })).text).note.folder_id, null);
  foldersAvailable = false;
  assert.match((await call("list_note_folders")).text, /20261227_note_folders\.sql/);
});
