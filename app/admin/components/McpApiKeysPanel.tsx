"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { FiCheck, FiCopy, FiKey, FiPlus, FiRefreshCw, FiTrash2, FiX } from "react-icons/fi";
import type { McpApiKeyRecord } from "../../lib/mcp/apiKeys";
import { sectionClass } from "../lib/constants";
import { Button, ConfirmDialog, StatusPill } from "./ui";

type McpApiKeysPanelProps = {
  origin: string;
  onKeysChange?: () => void | Promise<void>;
};

type CreatedSecret = {
  name: string;
  rawKey: string;
};

type PendingAction =
  | { kind: "revoke"; key: McpApiKeyRecord }
  | { kind: "delete"; key: McpApiKeyRecord };

const expiryOptions = [
  { value: "", label: "Never expires" },
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
  { value: "365", label: "1 year" },
] as const;

function formatDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getKeyStatus(key: McpApiKeyRecord): { label: string; tone: "success" | "warning" | "neutral" } {
  if (key.revoked_at) return { label: "Revoked", tone: "neutral" };
  if (key.expires_at && new Date(key.expires_at).getTime() <= Date.now()) {
    return { label: "Expired", tone: "warning" };
  }
  return { label: "Active", tone: "success" };
}

export default function McpApiKeysPanel({ origin, onKeysChange }: McpApiKeysPanelProps) {
  const [keys, setKeys] = useState<McpApiKeyRecord[]>([]);
  const [storageReady, setStorageReady] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [expiresInDays, setExpiresInDays] = useState("");
  const [creating, setCreating] = useState(false);
  const [createdSecret, setCreatedSecret] = useState<CreatedSecret | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const loadKeys = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/mcp/keys", { signal, cache: "no-store" });
      const result = (await response.json().catch(() => ({}))) as {
        keys?: McpApiKeyRecord[];
        storageReady?: boolean;
        error?: string;
      };
      if (!response.ok) {
        throw new Error(result.error ?? "Could not load MCP API keys.");
      }
      if (!signal?.aborted) {
        setKeys(Array.isArray(result.keys) ? result.keys : []);
        setStorageReady(Boolean(result.storageReady));
      }
    } catch (loadError) {
      if (!signal?.aborted) {
        setError(loadError instanceof Error ? loadError.message : "Could not load MCP API keys.");
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadKeys(controller.signal);
    return () => controller.abort();
  }, [loadKeys]);

  const copyText = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((current) => (current === id ? null : current)), 1800);
    } catch {
      setCopiedId(null);
    }
  };

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Enter a name for this API key (for example: Cursor, Laptop, or Claude Desktop).");
      return;
    }

    setCreating(true);
    setError("");
    try {
      const response = await fetch("/api/admin/mcp/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmed,
          expiresInDays: expiresInDays ? Number(expiresInDays) : null,
        }),
      });
      const result = (await response.json().catch(() => ({}))) as {
        key?: McpApiKeyRecord;
        rawKey?: string;
        error?: string;
      };
      if (!response.ok || !result.key || !result.rawKey) {
        throw new Error(result.error ?? "Could not create MCP API key.");
      }
      setKeys((current) => [result.key!, ...current]);
      setStorageReady(true);
      setCreatedSecret({ name: result.key.name, rawKey: result.rawKey });
      setName("");
      setExpiresInDays("");
      void onKeysChange?.();
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Could not create MCP API key.");
    } finally {
      setCreating(false);
    }
  };

  const confirmAction = async () => {
    if (!pendingAction) return;
    setActionBusy(true);
    setError("");
    try {
      const { kind, key } = pendingAction;
      const url = kind === "delete"
        ? `/api/admin/mcp/keys/${key.id}?permanent=true`
        : `/api/admin/mcp/keys/${key.id}`;
      const response = await fetch(url, { method: "DELETE" });
      const result = (await response.json().catch(() => ({}))) as {
        key?: McpApiKeyRecord;
        deleted?: boolean;
        error?: string;
      };
      if (!response.ok) {
        throw new Error(result.error ?? `Could not ${kind} API key.`);
      }
      if (kind === "delete") {
        setKeys((current) => current.filter((item) => item.id !== key.id));
      } else if (result.key) {
        setKeys((current) => current.map((item) => (item.id === key.id ? result.key! : item)));
      }
      setPendingAction(null);
      void onKeysChange?.();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "Could not update API key.");
    } finally {
      setActionBusy(false);
    }
  };

  const createdSnippet = useMemo(() => {
    if (!createdSecret) return "";
    return JSON.stringify(
      {
        mcpServers: {
          "portfolio-cms": {
            url: `${origin}/api/mcp`,
            headers: {
              Authorization: `Bearer ${createdSecret.rawKey}`,
            },
          },
        },
      },
      null,
      2,
    );
  }, [createdSecret, origin]);

  const activeCount = useMemo(
    () =>
      keys.filter(
        (key) => !key.revoked_at && (!key.expires_at || new Date(key.expires_at).getTime() > Date.now()),
      ).length,
    [keys],
  );

  return (
    <section className={`min-w-0 ${sectionClass}`} aria-labelledby="mcp-api-keys-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--studio-accent-soft)] text-[var(--studio-accent-text)]">
            <FiKey size={18} aria-hidden />
          </span>
          <div>
            <h2 id="mcp-api-keys-title" className="font-heading text-lg text-[var(--color-on-surface)]">
              API keys
            </h2>
            <p className="text-xs text-[var(--color-on-surface-variant)]">
              Create named keys for Cursor, Claude Desktop, or other MCP clients and revoke any key instantly. No Vercel redeploy needed.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {storageReady && (
            <StatusPill tone={activeCount > 0 ? "success" : "neutral"}>
              {activeCount} active
            </StatusPill>
          )}
          <Button
            size="sm"
            onClick={() => void loadKeys()}
            disabled={loading}
            aria-label="Refresh API keys"
          >
            <FiRefreshCw size={13} aria-hidden /> Refresh
          </Button>
        </div>
      </div>

      {storageReady === false && (
        <div
          role="status"
          className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-800 dark:text-amber-200"
        >
          Apply <code>supabase/migrations/20270109_mcp_api_keys.sql</code> to your connected Supabase project, then click <strong>Refresh</strong> to start creating and revoking API keys here.
        </div>
      )}

      {error && (
        <p role="alert" className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </p>
      )}

      <form onSubmit={handleCreate} className="mt-4 flex flex-wrap items-end gap-2.5">
        <label className="flex min-w-0 flex-[1_1_14rem] flex-col gap-1 text-xs font-medium text-[var(--color-on-surface)]">
          Key name
          <input
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={80}
            disabled={creating || storageReady === false}
            placeholder="e.g. Cursor, Claude Desktop, Laptop"
            className="rounded-lg border border-[var(--color-surface-border)] bg-[var(--studio-muted)] px-3 py-2 text-xs font-normal text-[var(--color-on-surface)] outline-none focus:border-[var(--color-electric-blue)]"
          />
        </label>
        <label className="flex flex-[0_1_10rem] flex-col gap-1 text-xs font-medium text-[var(--color-on-surface)]">
          Expiration
          <select
            value={expiresInDays}
            onChange={(event) => setExpiresInDays(event.target.value)}
            disabled={creating || storageReady === false}
            className="rounded-lg border border-[var(--color-surface-border)] bg-[var(--studio-muted)] px-3 py-2 text-xs font-normal text-[var(--color-on-surface)] outline-none focus:border-[var(--color-electric-blue)]"
          >
            {expiryOptions.map((option) => (
              <option key={option.label} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" variant="primary" disabled={creating || storageReady === false}>
          <FiPlus size={14} aria-hidden />
          {creating ? "Creating..." : "Create key"}
        </Button>
      </form>

      {createdSecret && (
        <div
          role="status"
          className="mt-4 space-y-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-[var(--color-on-surface)]">
                Copy your new key for &ldquo;{createdSecret.name}&rdquo;
              </p>
              <p className="mt-0.5 text-xs text-[var(--color-on-surface-variant)]">
                For security, only a SHA-256 hash is stored. This is the only time the full key will be shown.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCreatedSecret(null)}
              aria-label="Dismiss new API key"
              className="rounded-lg border border-[var(--color-surface-border)] bg-[var(--color-surface-container-lowest)] p-1.5 text-[var(--color-on-surface-variant)] hover:text-[var(--color-on-surface)]"
            >
              <FiX size={14} />
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--color-surface-border)] bg-[var(--color-surface-container-lowest)] p-2.5">
            <code className="min-w-0 break-all font-mono text-xs text-[var(--color-on-surface)]">
              {createdSecret.rawKey}
            </code>
            <button
              type="button"
              onClick={() => void copyText("new-raw-key", createdSecret.rawKey)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-[var(--color-surface-border)] px-2.5 py-1 text-[11px] font-medium text-[var(--color-on-surface)] hover:border-[var(--color-electric-blue)]"
            >
              {copiedId === "new-raw-key" ? (
                <>
                  <FiCheck size={12} className="text-emerald-500" /> Copied
                </>
              ) : (
                <>
                  <FiCopy size={12} /> Copy key
                </>
              )}
            </button>
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => void copyText("new-key-snippet", createdSnippet)}
              className="absolute right-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-md border border-[var(--color-surface-border)] bg-[var(--color-surface-container-lowest)] px-2.5 py-1 text-[11px] font-medium text-[var(--color-on-surface)] hover:border-[var(--color-electric-blue)]"
            >
              {copiedId === "new-key-snippet" ? (
                <>
                  <FiCheck size={12} className="text-emerald-500" /> Copied
                </>
              ) : (
                <>
                  <FiCopy size={12} /> Copy JSON
                </>
              )}
            </button>
            <pre className="overflow-x-auto rounded-lg border border-[var(--color-surface-border)] bg-[var(--color-surface-container-lowest)] p-3 pr-24 font-mono text-xs leading-relaxed text-[var(--color-on-surface)]">
              {createdSnippet}
            </pre>
          </div>
        </div>
      )}

      <div className="mt-4">
        {loading ? (
          <p className="pw-meta">Loading API keys...</p>
        ) : keys.length === 0 ? (
          <p className="pw-empty">
            {storageReady === false
              ? "API key storage isn’t set up yet."
              : "No API keys yet. Create one above to connect an MCP client."}
          </p>
        ) : (
          <ul className="studio-mcp-connections">
            {keys.map((item) => {
              const status = getKeyStatus(item);
              return (
                <li key={item.id}>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="studio-record-title">{item.name}</p>
                      <StatusPill tone={status.tone}>{status.label}</StatusPill>
                    </div>
                    <p className="studio-record-meta font-mono">
                      {item.key_prefix}… · Created {formatDate(item.created_at)} · Last used {formatDate(item.last_used_at)}
                      {item.expires_at ? ` · Expires ${formatDate(item.expires_at)}` : " · Never expires"}
                      {item.revoked_at ? ` · Revoked ${formatDate(item.revoked_at)}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {item.revoked_at ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setPendingAction({ kind: "delete", key: item })}
                      >
                        <FiTrash2 size={13} aria-hidden /> Remove
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => setPendingAction({ kind: "revoke", key: item })}
                      >
                        Revoke
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <p className="mt-3 text-xs leading-relaxed text-[var(--color-on-surface-variant)]">
        Local stdio via <code>npm run mcp</code> uses <code>SUPABASE_SERVICE_ROLE_KEY</code> from <code>.env</code> and doesn’t need an API key. An optional <code>MCP_API_KEY</code> env var also continues to work as a fallback.
      </p>

      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={pendingAction?.kind === "delete" ? "Remove revoked key?" : "Revoke API key?"}
        message={
          pendingAction?.kind === "delete"
            ? `Remove the revoked record for "${pendingAction.key.name}" (${pendingAction.key.key_prefix}…)?`
            : pendingAction
              ? `Any MCP client using "${pendingAction.key.name}" (${pendingAction.key.key_prefix}…) will immediately lose access.`
              : undefined
        }
        confirmLabel={pendingAction?.kind === "delete" ? "Remove" : "Revoke key"}
        busy={actionBusy}
        onCancel={() => {
          if (!actionBusy) setPendingAction(null);
        }}
        onConfirm={() => void confirmAction()}
      />
    </section>
  );
}
