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

test("single-HTML product image upload and publishing over MCP", async (t) => {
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

  const productId = "00000000-0000-4000-8000-000000000099";
  let uploadedPath = "";
  const createdPayloads: Record<string, unknown>[] = [];
  const updatedPayloads: Record<string, unknown>[] = [];
  const linkedAssets: Record<string, unknown>[] = [];
  const linkedFiles: Record<string, unknown>[] = [];
  const removedStoragePaths: string[] = [];
  const removedProductFilePaths: string[] = [];
  let existingRow: Record<string, unknown> | null = null;

  t.mock.method(globalThis, "fetch", async (input: string | URL, init?: RequestInit) => {
    const url = new URL(input);
    if (url.pathname.includes("/storage/v1/object/portfolio-media/")) {
      uploadedPath = url.pathname.split("/portfolio-media/")[1];
      return Response.json({ Key: `portfolio-media/${uploadedPath}` });
    }
    if (url.pathname.includes("/storage/v1/object/product-files/")) {
      const filePath = url.pathname.split("/product-files/")[1];
      return Response.json({ Key: `product-files/${filePath}` });
    }
    if (url.pathname.endsWith("/storage/v1/object/portfolio-media") && init?.method === "DELETE") {
      const body = JSON.parse(String(init.body)) as { prefixes?: string[] };
      removedStoragePaths.push(...(body.prefixes ?? []));
      return Response.json((body.prefixes ?? []).map((name) => ({ name })));
    }
    if (url.pathname.endsWith("/storage/v1/object/product-files") && init?.method === "DELETE") {
      const body = JSON.parse(String(init.body)) as { prefixes?: string[] };
      removedProductFilePaths.push(...(body.prefixes ?? []));
      return Response.json((body.prefixes ?? []).map((name) => ({ name })));
    }
    if (url.pathname.endsWith("/product_assets")) {
      if (init?.method === "POST") {
        const body = JSON.parse(String(init.body)) as Record<string, unknown>;
        const asset = {
          id: `00000000-0000-4000-8000-00000000010${linkedAssets.length + 1}`,
          created_at: "2027-01-02T05:00:00Z",
          ...body,
        };
        linkedAssets.push(asset);
        return Response.json(asset);
      }
      if (init?.method === "DELETE") {
        const idEq = url.searchParams.get("id")?.replace(/^eq\./, "");
        const idx = linkedAssets.findIndex((a) => a.id === idEq);
        if (idx >= 0) linkedAssets.splice(idx, 1);
        return new Response(null, { status: 204 });
      }
      const idEq = url.searchParams.get("id")?.replace(/^eq\./, "");
      if (idEq) {
        return Response.json(linkedAssets.filter((a) => a.id === idEq));
      }
      return Response.json(linkedAssets);
    }
    if (url.pathname.endsWith("/product_files")) {
      if (init?.method === "POST") {
        const body = JSON.parse(String(init.body)) as Record<string, unknown>;
        const row = {
          id: `00000000-0000-4000-8000-00000000020${linkedFiles.length + 1}`,
          created_at: "2027-01-02T05:00:00Z",
          ...body,
        };
        linkedFiles.push(row);
        return Response.json(row);
      }
      if (init?.method === "DELETE") {
        const idEq = url.searchParams.get("id")?.replace(/^eq\./, "");
        const idx = linkedFiles.findIndex((f) => f.id === idEq);
        if (idx >= 0) linkedFiles.splice(idx, 1);
        return new Response(null, { status: 204 });
      }
      const idEq = url.searchParams.get("id")?.replace(/^eq\./, "");
      if (idEq) {
        return Response.json(linkedFiles.filter((f) => f.id === idEq));
      }
      return Response.json(linkedFiles);
    }
    if (url.pathname.endsWith("/marketplace_items")) {
      if (init?.method === "POST") {
        const body = JSON.parse(String(init.body)) as Record<string, unknown>;
        createdPayloads.push(body);
        existingRow = { id: productId, ...body };
        return Response.json(existingRow);
      }
      if (init?.method === "PATCH") {
        const body = JSON.parse(String(init.body)) as Record<string, unknown>;
        updatedPayloads.push(body);
        existingRow = { ...(existingRow ?? { id: productId, slug: "demo-app" }), ...body };
        return Response.json(existingRow);
      }
      if (init?.method === "DELETE") {
        existingRow = null;
        return new Response(null, { status: 204 });
      }
      if (url.searchParams.get("slug") === "eq.demo-app" || url.searchParams.get("id") === `eq.${productId}`) {
        return Response.json(existingRow ? [existingRow] : []);
      }
      return Response.json(existingRow ? [existingRow] : []);
    }
    throw new Error(`Unexpected fetch to ${url.href}`);
  });

  const server = createPortfolioMcpServer({ transport: "http" });
  const client = new Client({ name: "mcp-product-html-test", version: "1.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  t.after(async () => { await client.close(); await server.close(); });

  async function call(name: string, args: Record<string, unknown>) {
    const result = await client.callTool({ name, arguments: args });
    const content = result.content as { type: "text"; text: string }[];
    return { isError: result.isError, text: content[0].text };
  }

  // 1x1 transparent PNG
  const pngBase64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

  // Uploading before saving a draft must fail.
  const preDraftUpload = await call("upload_product_image", {
    base64Data: pngBase64,
  });
  assert.equal(preDraftUpload.isError, true);
  assert.match(preDraftUpload.text, /Save the product as a draft first/);

  // Save draft without HTML first.
  const draftResult = await call("publish_product_html", {
    name: "Demo App",
    slug: "demo-app",
    isDraft: true,
  });
  assert.equal(draftResult.isError, undefined);
  const draft = JSON.parse(draftResult.text) as { action: string; isDraft: boolean; url: string };
  assert.equal(draft.action, "created");
  assert.equal(draft.isDraft, true);
  assert.equal(createdPayloads[0]?.is_draft, true);
  assert.equal(createdPayloads[0]?.page_mode, "html");
  assert.equal(createdPayloads[0]?.custom_html, "");

  // Now upload an image linked to the draft, preserving original filename.
  const uploadResult = await call("upload_product_image", {
    productSlug: "demo-app",
    filename: "Hero Banner.PNG",
    alt: "Hero shot",
    base64Data: pngBase64,
  });
  assert.equal(uploadResult.isError, undefined);
  const uploaded = JSON.parse(uploadResult.text) as { id: string; productId: string; filename: string; imageUrl: string; imagePath: string; htmlTag: string; contentType: string };
  assert.equal(uploaded.productId, productId);
  assert.equal(uploaded.filename, "Hero Banner.png");
  assert.match(uploaded.imagePath, /^products\/demo-app\/hero-banner-[a-f0-9]{8}\.png$/);
  assert.equal(uploaded.contentType, "image/png");
  assert.equal(uploaded.htmlTag, `<img src="${uploaded.imageUrl}" alt="Hero shot" />`);
  assert.equal(linkedAssets.length, 1);
  assert.equal(linkedAssets[0]?.product_id, productId);
  assert.equal(linkedAssets[0]?.original_filename, "Hero Banner.png");

  // Publish the HTML page with isDraft: false and hide site header/footer.
  const html = `<!DOCTYPE html><html><body><img src="${uploaded.imageUrl}" alt="Hero shot" /></body></html>`;
  const publishUpdate = await call("publish_product_html", {
    slug: "demo-app",
    description: "Standalone HTML product showcase.",
    html,
    showSiteChrome: false,
    isDraft: false,
  });
  assert.equal(publishUpdate.isError, undefined);
  const published = JSON.parse(publishUpdate.text) as { action: string; isDraft: boolean; showSiteChrome: boolean; url: string };
  assert.equal(published.action, "updated");
  assert.equal(published.isDraft, false);
  assert.equal(published.showSiteChrome, false);
  assert.equal(published.url, "https://portfolio.example/marketplace/demo-app");
  assert.equal(updatedPayloads[0]?.page_mode, "html");
  assert.equal(updatedPayloads[0]?.is_draft, false);
  assert.equal(updatedPayloads[0]?.show_site_chrome, false);
  assert.equal(updatedPayloads[0]?.custom_html, html);

  const badUpload = await call("upload_product_image", {
    productId,
    base64Data: Buffer.from("not-an-image").toString("base64"),
  });
  assert.equal(badUpload.isError, true);
  assert.match(badUpload.text, /PNG, JPEG, GIF, WebP, or AVIF/);

  const batchResult = await call("upload_product_images", {
    productSlug: "demo-app",
    images: [
      { alt: "One", base64Data: pngBase64 },
      { alt: "Two", base64Data: Buffer.from("not-an-image").toString("base64") },
      { alt: "Three", base64Data: pngBase64 },
    ],
  });
  assert.equal(batchResult.isError, undefined);
  const batch = JSON.parse(batchResult.text) as {
    count: number;
    productId: string;
    images: Array<{ id: string; productId: string; imageUrl: string; imagePath: string; htmlTag: string }>;
    errors: Array<{ index: number; error: string }>;
  };
  assert.equal(batch.productId, productId);
  assert.equal(batch.count, 2);
  assert.equal(batch.images.length, 2);
  assert.equal(batch.errors.length, 1);
  assert.equal(batch.errors[0].index, 1);
  assert.match(batch.errors[0].error, /PNG, JPEG, GIF, WebP, or AVIF/);
  assert.equal(linkedAssets.length, 3);

  // Upload a downloadable product file linked to the product.
  const fileResult = await call("upload_product_file", {
    productSlug: "demo-app",
    filename: "Call Ledger v1.2.apk",
    contentType: "application/vnd.android.package-archive",
    base64Data: Buffer.from("fake-apk-bytes").toString("base64"),
  });
  assert.equal(fileResult.isError, undefined);
  const uploadedFile = JSON.parse(fileResult.text) as {
    id: string;
    filename: string;
    filePath: string;
    downloadUrl: string;
    htmlTag: string;
  };
  assert.equal(uploadedFile.filename, "Call Ledger v1.2.apk");
  assert.match(uploadedFile.filePath, /^products\/demo-app\/call-ledger-v1\.2-[a-f0-9]{8}\.apk$/);
  assert.match(uploadedFile.downloadUrl, /download=Call(\+|%20)Ledger(\+|%20)v1\.2\.apk/);
  assert.match(uploadedFile.htmlTag, /download="Call Ledger v1\.2\.apk"/);
  assert.equal(linkedFiles.length, 1);

  // Delete one linked image via MCP (removes from storage + DB).
  const oneAssetId = String(linkedAssets[2]?.id);
  const delImgResult = await call("delete_product_image", { assetId: oneAssetId });
  assert.equal(delImgResult.isError, undefined);
  assert.equal(JSON.parse(delImgResult.text).deleted, true);
  assert.equal(linkedAssets.length, 2);
  assert.equal(removedStoragePaths.length, 1);

  // Deleting the product must remove all remaining linked objects from both image and file storage.
  const deleteResult = await call("delete_marketplace_item", { slug: "demo-app" });
  assert.equal(deleteResult.isError, undefined);
  const deleted = JSON.parse(deleteResult.text) as { deleted: boolean; deletedAssets: number; deletedFiles: number };
  assert.equal(deleted.deleted, true);
  assert.equal(deleted.deletedAssets, 2);
  assert.equal(deleted.deletedFiles, 1);
  assert.equal(removedStoragePaths.length, 3);
  assert.equal(removedProductFilePaths.length, 1);
  assert.ok(removedStoragePaths.includes(uploaded.imagePath));
  assert.ok(removedProductFilePaths.includes(uploadedFile.filePath));
});
