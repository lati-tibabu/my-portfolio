"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  FiCheck,
  FiCopy,
  FiKey,
  FiRefreshCw,
  FiServer,
  FiTerminal,
  FiZap,
} from "react-icons/fi";
import { sectionClass } from "../lib/constants";
import { Button, FormField, FormSection, PanelHeader, StatusPill } from "./ui";

type EndpointState =
  | { status: "checking" }
  | { status: "configured"; key: boolean; oauth: boolean }
  | { status: "disabled"; message: string }
  | { status: "error"; message: string };

type LiveTestResult = {
  ok: boolean;
  message: string;
  tools?: Array<{ name: string; description?: string }>;
  resources?: Array<{ name: string; uri: string }>;
  prompts?: Array<{ name: string; description?: string }>;
};

const TOOL_GROUPS = [
  {
    group: "Blog & Comments",
    items: [
      { name: "list_blog_posts", desc: "List published or draft posts with view counts" },
      { name: "get_blog_post", desc: "Read full markdown/HTML body by slug or id" },
      { name: "create_blog_post", desc: "Publish or save draft Markdown/HTML post with auto-slug" },
      { name: "update_blog_post", desc: "Update title, slug, content, tags, cover, or draft state" },
      { name: "set_blog_publish_state", desc: "Toggle between published and draft" },
      { name: "delete_blog_post", desc: "Delete a blog post" },
      { name: "get_most_viewed_blogs", desc: "Top published posts ranked by view_count" },
      { name: "list_blog_comments", desc: "Inspect reader comments" },
      { name: "moderate_blog_comment", desc: "Approve, hide, or delete a comment" },
    ],
  },
  {
    group: "Products & Graphics",
    items: [
      { name: "list_marketplace_items", desc: "List Odoo apps, themes, and digital tools" },
      { name: "create_marketplace_item", desc: "Publish a new product listing" },
      { name: "update_marketplace_item", desc: "Update product metadata, price, or HTML details" },
      { name: "delete_marketplace_item", desc: "Delete a product listing" },
      { name: "list_graphics", desc: "List graphics portfolio items" },
      { name: "create_graphic", desc: "Add a new poster, banner, or brand item" },
      { name: "update_graphic", desc: "Edit an existing graphic entry" },
      { name: "delete_graphic", desc: "Remove a graphic entry" },
    ],
  },
  {
    group: "Notes",
    items: [
      { name: "set_note_cover_image", desc: "Set or clear the cover image shown in a note’s shared link preview" },
    ],
  },
  {
    group: "Movies & Watch Tracker",
    items: [
      { name: "list_movies / get_movie / create_movie / import_movies / update_movie / delete_movie", desc: "Manage movie descriptions, cast, posters, banners, trailers, and ratings" },
      { name: "list_movie_viewings / log_movie_viewing / update_movie_viewing / delete_movie_viewing", desc: "Manage watch and rewatch history" },
      { name: "list_movie_projects / get_movie_project / create_movie_project / update_movie_project / delete_movie_project", desc: "Manage watch projects, schedules, and archives" },
      { name: "replace_movie_project_queue / set_project_movie_watched", desc: "Reorder movie queues and track progress" },
    ],
  },
  {
    group: "Resume",
    items: [
      { name: "upload_resume", desc: "Publish a PDF from an attachment, URL, or base64" },
      { name: "get_current_resume", desc: "Get the published resume and public URL" },
      { name: "list_resume_versions", desc: "List saved resume versions and IDs" },
      { name: "restore_resume_version", desc: "Publish a saved resume version by ID" },
    ],
  },
  {
    group: "Site Sections, Media & Analytics",
    items: [
      { name: "get_hero_content / update_hero_content", desc: "Read or update homepage hero & availability" },
      { name: "list_testimonials / create_testimonial / update_testimonial / delete_testimonial", desc: "Manage client testimonials" },
      { name: "list_dev_journey / upsert_dev_journey / delete_dev_journey", desc: "Manage project journey slides" },
      { name: "list_stats / upsert_stat / delete_stat", desc: "Manage homepage numbers panel" },
      { name: "list_certifications / upsert_certification / delete_certification", desc: "Manage About certifications" },
      { name: "upload_media", desc: "Upload an image from an attachment, HTTPS URL, or base64. Local stdio also accepts a file path." },
      { name: "search_portfolio_content", desc: "Search across blogs, products, graphics, and projects" },
      { name: "get_portfolio_analytics", desc: "Visitor traffic summary + top blog posts" },
    ],
  },
];

export default function McpPanel() {
  const [origin, setOrigin] = useState("https://latitibabu.com");
  const [endpointState, setEndpointState] = useState<EndpointState>({
    status: "checking",
  });
  const [generatedKey, setGeneratedKey] = useState("");
  const [testToken, setTestToken] = useState("");
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<LiveTestResult | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined" && window.location.origin) {
      setOrigin(window.location.origin);
    }
  }, []);

  const checkEndpoint = useCallback(async () => {
    setEndpointState({ status: "checking" });
    try {
      const res = await fetch("/api/mcp", { method: "GET" });
      if (!res.ok) throw new Error(`Endpoint returned HTTP ${res.status}.`);
      const status = (await res.json()) as { mcpKeyConfigured?: boolean; oauthConfigured?: boolean; oauthSetupNeeded?: boolean };
      if (typeof status.mcpKeyConfigured !== "boolean") {
        throw new Error("The endpoint returned an invalid status response.");
      }
      setEndpointState(status.mcpKeyConfigured || status.oauthConfigured
        ? { status: "configured", key: status.mcpKeyConfigured, oauth: Boolean(status.oauthConfigured) }
        : {
        status: "disabled",
        message: status.oauthSetupNeeded
          ? "Apply supabase/migrations/20261203_mcp_oauth.sql to the connected Supabase project, then recheck OAuth readiness."
          : "Configure the server's Supabase URL, anon key, and service role key to enable OAuth for Gemini, or set MCP_API_KEY for key-based clients.",
      });
    } catch (error) {
      setEndpointState({
        status: "error",
        message: error instanceof Error ? error.message : "Network error",
      });
    }
  }, []);

  useEffect(() => {
    void checkEndpoint();
  }, [checkEndpoint]);

  const copyText = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setCopiedId(null);
    }
  };

  const generateSecret = () => {
    const bytes = new Uint8Array(32);
    window.crypto.getRandomValues(bytes);
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(
      "",
    );
    setGeneratedKey(hex);
  };

  const runLiveTest = async () => {
    const token = testToken.trim();
    if (!token) {
      setTestResult({
        ok: false,
        message: "Enter your configured MCP_API_KEY first.",
      });
      return;
    }

    setTesting(true);
    setTestResult(null);
    try {
      const [{ Client }, { StreamableHTTPClientTransport }] = await Promise.all([
        import("@modelcontextprotocol/sdk/client/index.js"),
        import("@modelcontextprotocol/sdk/client/streamableHttp.js"),
      ]);
      const client = new Client({ name: "portfolio-mcp-studio", version: "1.0.0" });
      const transport = new StreamableHTTPClientTransport(new URL("/api/mcp", window.location.origin), {
        requestInit: { headers: { Authorization: `Bearer ${token}` } },
      });
      try {
        const options = { timeout: 10_000 };
        await client.connect(transport, options);
        const [tools, resources, prompts] = await Promise.all([
          client.listTools(undefined, options),
          client.listResources(undefined, options),
          client.listPrompts(undefined, options),
        ]);
        setTestResult({
          ok: true,
          message: `Connected · ${tools.tools.length} tools · ${resources.resources.length} resources · ${prompts.prompts.length} prompts`,
          tools: tools.tools,
          resources: resources.resources,
          prompts: prompts.prompts,
        });
      } finally {
        await client.close();
      }
    } catch (error) {
      setTestResult({
        ok: false,
        message: error instanceof Error ? error.message : "Request failed",
      });
    } finally {
      setTesting(false);
    }
  };

  const stdioConfig = useMemo(
    () =>
      JSON.stringify(
        {
          mcpServers: {
            "portfolio-cms": {
              command: "npx",
              args: ["tsx", "scripts/mcp-server.ts"],
              cwd: "/path/to/my-portfolio",
            },
          },
        },
        null,
        2,
      ),
    [],
  );

  const httpConfig = useMemo(
    () =>
      JSON.stringify(
        {
          mcpServers: {
            "portfolio-cms": {
              url: `${origin}/api/mcp`,
              headers: {
                Authorization: `Bearer ${generatedKey || "<YOUR_MCP_API_KEY>"}`,
              },
            },
          },
        },
        null,
        2,
      ),
    [origin, generatedKey],
  );

  return (
    <div className="space-y-5">
      <PanelHeader
        title="MCP & Agents"
        subtitle="Connect Antigravity, Claude, or Cursor to manage blog posts and CMS content"
        count={testResult?.tools?.length}
      />

      {/* Live Endpoint Status + Token Generator */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className={`min-w-0 ${sectionClass}`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--studio-accent-soft)] text-[var(--studio-accent-text)]">
                <FiServer size={18} aria-hidden />
              </span>
              <div>
                <h2 className="font-heading text-lg text-[var(--color-on-surface)]">
                  Remote HTTP endpoint
                </h2>
                <p className="font-mono text-xs text-[var(--color-on-surface-variant)]">
                  {origin}/api/mcp
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {endpointState.status === "checking" && (
                <StatusPill tone="neutral">Checking</StatusPill>
              )}
              {endpointState.status === "configured" && (
                <>
                  {endpointState.oauth && <StatusPill tone="success">OAuth ready</StatusPill>}
                  {endpointState.key && <StatusPill tone="neutral">API key ready</StatusPill>}
                </>
              )}
              {endpointState.status === "disabled" && (
                <StatusPill tone="neutral">Needs MCP_API_KEY</StatusPill>
              )}
              {endpointState.status === "error" && (
                <StatusPill tone="warning">Error</StatusPill>
              )}
              <button
                type="button"
                onClick={() => void checkEndpoint()}
                aria-label="Recheck endpoint status"
                className="rounded-lg border border-[var(--color-surface-border)] p-2 text-[var(--color-on-surface-variant)] transition hover:border-[var(--color-on-surface)] hover:text-[var(--color-on-surface)]"
              >
                <FiRefreshCw size={14} />
              </button>
            </div>
          </div>

          <p className="mt-4 text-sm leading-relaxed text-[var(--color-on-surface-variant)]">
            {endpointState.status === "configured"
              ? endpointState.oauth
                ? "Gemini can connect through OAuth and your existing admin sign-in. API key access remains available for other MCP clients."
                : "MCP_API_KEY is active on this server. Paste your bearer token below to verify the live capabilities."
              : endpointState.status === "disabled"
                ? endpointState.message
                : "Test your Streamable HTTP MCP connection against this deployment."}
          </p>

          {endpointState.status === "configured" && endpointState.oauth && (
            <div className="mt-4 rounded-xl border border-[var(--color-surface-border)] bg-[var(--studio-muted)] p-3">
              <p className="text-sm font-semibold text-[var(--color-on-surface)]">Connect Gemini</p>
              <p className="mt-1 text-xs text-[var(--color-on-surface-variant)]">In Gemini → Settings → Connected Apps → Add a custom app, enter this MCP URL. Gemini will open a secure admin sign-in to authorize access.</p>
              <code className="mt-2 block break-all font-mono text-xs text-[var(--color-on-surface)]">{origin}/api/mcp</code>
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <input
              type="password"
              value={testToken}
              onChange={(e) => {
                setTestToken(e.target.value);
                setTestResult(null);
              }}
              disabled={testing}
              placeholder="Paste MCP_API_KEY to test live..."
              autoComplete="off"
              spellCheck={false}
              aria-label="MCP API Key for live test"
              className="min-w-0 flex-[1_1_12rem] rounded-lg border border-[var(--color-surface-border)] bg-[var(--studio-muted)] px-3 py-2 font-mono text-xs text-[var(--color-on-surface)] outline-none focus:border-[var(--color-electric-blue)]"
            />
            <Button
              variant="primary"
              onClick={() => void runLiveTest()}
              disabled={testing}
            >
              <FiZap size={14} />
              {testing ? "Testing..." : "Test /api/mcp"}
            </Button>
          </div>

          {testResult && (
            <div
              role="status"
              className={`mt-3 rounded-xl border p-3 text-xs ${
                testResult.ok
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
              }`}
            >
              {testResult.message}
            </div>
          )}
        </section>

        <section className={`min-w-0 ${sectionClass}`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--studio-accent-soft)] text-[var(--studio-accent-text)]">
                <FiKey size={18} aria-hidden />
              </span>
              <div>
                <h2 className="font-heading text-lg text-[var(--color-on-surface)]">
                  Generate an API key
                </h2>
                <p className="text-xs text-[var(--color-on-surface-variant)]">
                  Random 256-bit hex secret for .env &amp; Vercel Environment Variables
                </p>
              </div>
            </div>
            <Button variant="secondary" size="sm" onClick={generateSecret}>
              Generate key
            </Button>
          </div>

          <div className="mt-4 rounded-xl border border-[var(--color-surface-border)] bg-[var(--studio-muted)] p-3">
            {generatedKey ? (
              <div className="flex items-center justify-between gap-2">
                <code className="min-w-0 truncate font-mono text-xs text-[var(--color-on-surface)]">
                  MCP_API_KEY={generatedKey}
                </code>
                <button
                  type="button"
                  onClick={() =>
                    void copyText("env-line", `MCP_API_KEY=${generatedKey}`)
                  }
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--color-surface-border)] bg-[var(--color-surface-container-lowest)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-on-surface)] hover:border-[var(--color-electric-blue)]"
                >
                  {copiedId === "env-line" ? (
                    <>
                      <FiCheck size={12} className="text-emerald-500" />
                      Copied
                    </>
                  ) : (
                    <>
                      <FiCopy size={12} />
                      Copy
                    </>
                  )}
                </button>
              </div>
            ) : (
              <p className="text-xs text-[var(--color-on-surface-variant)]">
                Click <strong>Generate key</strong> to create a token locally in
                your browser (never stored or logged), then paste it into{" "}
                <code>.env</code> or Vercel → Settings → Environment Variables.
              </p>
            )}
          </div>

          <p className="mt-3 text-xs leading-relaxed text-[var(--color-on-surface-variant)]">
            Local stdio via <code>npm run mcp</code> uses{" "}
            <code>SUPABASE_SERVICE_ROLE_KEY</code> directly from{" "}
            <code>.env</code> and does not require <code>MCP_API_KEY</code>.
          </p>
        </section>
      </div>

      {/* Client Snippets */}
      <FormSection
        title="Client Configuration Snippets"
        description="Paste into Antigravity, Claude Code (.mcp.json), Claude Desktop, or Cursor."
        columns={2}
      >
        <FormField
          label="Local Stdio Config (Recommended locally)"
          hint="Reads Supabase credentials from .env"
          className="min-w-0"
        >
          <div className="relative">
            <button
              type="button"
              onClick={() => void copyText("stdio", stdioConfig)}
              className="absolute right-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-md border border-[var(--color-surface-border)] bg-[var(--color-surface-container-lowest)] px-2.5 py-1 text-[11px] font-medium text-[var(--color-on-surface)] hover:border-[var(--color-electric-blue)]"
            >
              {copiedId === "stdio" ? (
                <>
                  <FiCheck size={12} className="text-emerald-500" /> Copied
                </>
              ) : (
                <>
                  <FiCopy size={12} /> Copy
                </>
              )}
            </button>
            <pre className="overflow-x-auto rounded-xl border border-[var(--color-surface-border)] bg-[var(--studio-muted)] p-4 pr-20 font-mono text-xs leading-relaxed text-[var(--color-on-surface)]">
              {stdioConfig}
            </pre>
          </div>
        </FormField>

        <FormField
          label="Remote Streamable HTTP Config (Vercel / Production)"
          hint="Uses MCP_API_KEY; Gemini uses the OAuth connection above"
          className="min-w-0"
        >
          <div className="relative">
            <button
              type="button"
              onClick={() => void copyText("http", httpConfig)}
              className="absolute right-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-md border border-[var(--color-surface-border)] bg-[var(--color-surface-container-lowest)] px-2.5 py-1 text-[11px] font-medium text-[var(--color-on-surface)] hover:border-[var(--color-electric-blue)]"
            >
              {copiedId === "http" ? (
                <>
                  <FiCheck size={12} className="text-emerald-500" /> Copied
                </>
              ) : (
                <>
                  <FiCopy size={12} /> Copy
                </>
              )}
            </button>
            <pre className="overflow-x-auto rounded-xl border border-[var(--color-surface-border)] bg-[var(--studio-muted)] p-4 pr-20 font-mono text-xs leading-relaxed text-[var(--color-on-surface)]">
              {httpConfig}
            </pre>
          </div>
        </FormField>
      </FormSection>

      {/* Capabilities Directory */}
      <section className={`min-w-0 ${sectionClass}`}>
        <div className="flex items-center gap-3 border-b border-[var(--color-surface-border)] pb-4">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--studio-accent-soft)] text-[var(--studio-accent-text)]">
            <FiTerminal size={17} aria-hidden />
          </span>
          <div>
            <h2 className="font-heading text-lg text-[var(--color-on-surface)]">
              Capabilities
            </h2>
            <p className="text-xs text-[var(--color-on-surface-variant)]">
              Resources: <code>portfolio://overview</code>,{" "}
              <code>portfolio://blog/index</code>,{" "}
              <code>portfolio://guidelines/blog-markdown</code> · Prompts:{" "}
              <code>write_blog_post</code>, <code>project_to_case_study</code>,{" "}
              <code>audit_blog_post</code>
            </p>
          </div>
        </div>

        {testResult?.ok && (
          <details className="mt-4 rounded-xl border border-[var(--color-surface-border)] p-4 text-sm">
            <summary className="cursor-pointer font-medium">Inspect live capabilities</summary>
            <div className="mt-4 grid gap-4 lg:grid-cols-3">
              {[
                { title: "Tools", names: testResult.tools?.map((tool) => tool.name) },
                { title: "Resources", names: testResult.resources?.map((resource) => resource.uri) },
                { title: "Prompts", names: testResult.prompts?.map((prompt) => prompt.name) },
              ].map(({ title, names }) => (
                <div key={title}>
                  <h3 className="font-medium">{title}</h3>
                  <ul className="mt-2 space-y-1">
                    {names?.map((name) => <li key={name} className="break-all font-mono text-xs">{name}</li>)}
                  </ul>
                </div>
              ))}
            </div>
          </details>
        )}
        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-3">
          {TOOL_GROUPS.map((group) => (
            <div
              key={group.group}
              className="rounded-xl border border-[var(--color-surface-border)] bg-[var(--studio-muted)] p-4"
            >
              <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--color-electric-blue)]">
                {group.group}
              </h3>
              <ul className="mt-3 space-y-2.5">
                {group.items.map((tool) => (
                  <li key={tool.name} className="text-xs">
                    <code className="font-mono font-semibold text-[var(--color-on-surface)]">
                      {tool.name}
                    </code>
                    <p className="mt-0.5 leading-relaxed text-[var(--color-on-surface-variant)]">
                      {tool.desc}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
