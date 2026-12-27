"use client";

import { useEffect, useState, type RefObject } from "react";

const storageLimit = 128 * 1024;
const messageType = "note-local-storage";
type Entries = [string, string][];

function readEntries(key: string): Entries {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw || raw.length > storageLimit) return [];
    const entries: unknown = JSON.parse(raw);
    return Array.isArray(entries) ? entries.filter((entry): entry is [string, string] =>
      Array.isArray(entry) && entry.length === 2 && entry.every((value) => typeof value === "string"),
    ) : [];
  } catch {
    return [];
  }
}

/** Inline the initial snapshot before the author's scripts run. All later writes go through the parent. */
function storageScript(entries: Entries, channel: string, parentOrigin: string) {
  const snapshot = JSON.stringify(entries).replace(/</g, "\\u003c");
  return `<script>(function(){
    const entries = new Map(${snapshot});
    const send = (operation, key, value) => parent.postMessage(
      { type: ${JSON.stringify(messageType)}, channel: ${JSON.stringify(channel)}, operation, key, value },
      ${JSON.stringify(parentOrigin)}
    );
    const api = {
      get length() { return entries.size; },
      key(index) { return Array.from(entries.keys())[Number(index) >>> 0] ?? null; },
      getItem(key) { return entries.get(String(key)) ?? null; },
      setItem(key, value) {
        key = String(key);
        value = String(value);
        const updated = new Map(entries);
        updated.set(key, value);
        if (JSON.stringify(Array.from(updated)).length > ${storageLimit}) {
          throw new DOMException("This note's local storage is full.", "QuotaExceededError");
        }
        entries.set(key, value);
        send("set", key, value);
      },
      removeItem(key) {
        key = String(key);
        entries.delete(key);
        send("remove", key);
      },
      clear() {
        entries.clear();
        send("clear");
      },
    };
    const namedKey = (key) => typeof key === "string" && !Object.hasOwn(api, key);
    const storage = new Proxy(Object.create(null), {
      get(_, key) {
        if (key === Symbol.toStringTag) return "Storage";
        return namedKey(key) ? entries.get(key) : api[key];
      },
      set(_, key, value) {
        if (typeof key !== "string") return false;
        api.setItem(key, value);
        return true;
      },
      deleteProperty(_, key) {
        if (namedKey(key)) api.removeItem(key);
        return true;
      },
      has(_, key) { return Object.hasOwn(api, key) || entries.has(key); },
      ownKeys() { return Array.from(entries.keys()).filter(namedKey); },
      getOwnPropertyDescriptor(_, key) {
        if (!namedKey(key) || !entries.has(key)) return undefined;
        return { configurable: true, enumerable: true, writable: true, value: entries.get(key) };
      },
    });
    Object.defineProperty(window, "localStorage", { configurable: true, value: storage });
  })();</script>`;
}

/** Bind one published note's iframe to its own entry in the site's browser storage. */
export function useNoteFrameStorage(noteId: string | undefined, frameRef: RefObject<HTMLIFrameElement | null>) {
  const [snapshot, setSnapshot] = useState<{ noteId: string; script: string }>();

  useEffect(() => {
    if (!noteId) return;
    const storageKey = `portfolio:published-note-storage:${noteId}`;
    const channel = Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-");

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== "null" || event.source !== frameRef.current?.contentWindow) return;
      const data = event.data;
      if (data?.type !== messageType || data.channel !== channel) return;

      try {
        if (data.operation === "clear") {
          window.localStorage.removeItem(storageKey);
          return;
        }
        if (typeof data.key !== "string" || data.key.length > storageLimit) return;
        const entries = new Map(readEntries(storageKey));
        if (data.operation === "remove") entries.delete(data.key);
        else if (data.operation === "set" && typeof data.value === "string" && data.value.length <= storageLimit) {
          entries.set(data.key, data.value);
        } else return;

        const serialized = JSON.stringify([...entries]);
        if (serialized.length <= storageLimit) window.localStorage.setItem(storageKey, serialized);
      } catch {
        // Storage can be unavailable due to browser settings or its origin quota.
      }
    };

    window.addEventListener("message", onMessage);
    setSnapshot({ noteId, script: storageScript(readEntries(storageKey), channel, window.location.origin) });
    return () => window.removeEventListener("message", onMessage);
  }, [noteId, frameRef]);

  return noteId && snapshot?.noteId === noteId ? snapshot.script : undefined;
}
