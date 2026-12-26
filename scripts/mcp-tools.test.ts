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
