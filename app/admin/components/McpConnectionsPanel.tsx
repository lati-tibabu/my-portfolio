"use client";

import { useEffect, useState } from "react";
import { FiLink, FiRefreshCw } from "react-icons/fi";
import type { McpConnections } from "../../lib/mcp/connections";
import { Button, Pagination, StatusPill } from "./ui";

const connectionsPerPage = 5;

export default function McpConnectionsPanel() {
  const [request, setRequest] = useState(0);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<McpConnections>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    async function load() {
      try {
        const response = await fetch("/api/admin/mcp/connections", { signal: controller.signal });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Could not load MCP connections.");
        if (!controller.signal.aborted) {
          setData(result);
          setPage((current) => Math.min(current, Math.max(1, Math.ceil(result.apps.length / connectionsPerPage))));
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setError(error instanceof Error ? error.message : "Could not load MCP connections.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [request]);

  const pageCount = Math.ceil((data?.apps.length ?? 0) / connectionsPerPage);
  const start = (page - 1) * connectionsPerPage;
  const visibleApps = data?.apps.slice(start, start + connectionsPerPage) ?? [];

  return (
    <section className="pw-card" aria-labelledby="mcp-connections-title">
      <div className="pw-section-head">
        <div className="flex items-center gap-3">
          <span className="pa-avatar"><FiLink size={17} aria-hidden /></span>
          <div>
            <h2 id="mcp-connections-title" className="pw-section-title">Connections</h2>
            <p className="pw-meta mt-1">Apps that have authorized this MCP through OAuth.</p>
          </div>
        </div>
        <Button size="sm" onClick={() => setRequest((current) => current + 1)} disabled={loading}>
          <FiRefreshCw aria-hidden /> Refresh
        </Button>
      </div>

      <p role="status" className="pw-meta mb-3">
        {loading ? "Checking connections…" : data
          ? `${data.authorizedClients} authorized · ${data.clientsWithValidGrants} with a valid grant`
          : ""}
      </p>
      {error && <p role="alert" className="pw-error mb-3">{error}</p>}
      {data && !error && (
        visibleApps.length ? (
          <div className="space-y-3">
            <ul className="studio-mcp-connections">
              {visibleApps.map(({ name, endpoint, authorizedClients, clientsWithValidGrants }) => (
                <li key={JSON.stringify([name, endpoint])}>
                  <div className="min-w-0">
                    <p className="studio-record-title">{name}</p>
                    <p className="studio-record-meta font-mono">{endpoint}</p>
                  </div>
                  <StatusPill tone={clientsWithValidGrants ? "success" : "neutral"}>
                    {authorizedClients === 1
                      ? clientsWithValidGrants ? "Valid grant" : "Previously authorized"
                      : `${clientsWithValidGrants} of ${authorizedClients} valid`}
                  </StatusPill>
                </li>
              ))}
            </ul>
            <Pagination page={page} pageCount={pageCount} onPageChange={setPage} />
          </div>
        ) : (
          <p className="pw-empty">No apps have authorized the MCP through OAuth yet.</p>
        )
      )}
      <p className="pw-meta mt-4">Shared API key and local connections aren’t counted. A valid grant does not mean an app is online.</p>
    </section>
  );
}
