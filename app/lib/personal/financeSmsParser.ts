/**
 * Client- & server-safe SMS parsing engine for Ethiopian banks & wallets:
 *   - Telebirr (English & Afaan Oromo)
 *   - Commercial Bank of Ethiopia (CBE — Mobile Banking, Core/Branch, ATM)
 *   - Siinqee Bank (Core account alerts + SIINQEE Plus companion deduplication)
 *
 * Accepts either exported conversation transcripts (`[Dec 1, 2026, 9:28 AM] Sender: ...`)
 * or raw pasted SMS text separated by blank lines / message boundaries.
 */

import { DEFAULT_SMS_PATTERNS, type SmsPattern } from "./financeSmsPatterns";

export type SmsProvider = "telebirr" | "cbe" | "siinqee";
export type SmsProviderHint = SmsProvider | "auto";

export type ParsedSmsTransaction = {
  /** Stable key used in the preview UI */
  key: string;
  provider: SmsProvider;
  /** Deterministic reference for DB deduplication */
  external_ref: string;
  tx_date: string; // YYYY-MM-DD
  tx_time: string | null; // HH:MM
  direction: "in" | "out";
  amount: number;
  fee: number;
  fee_estimated: boolean;
  reported_balance: number | null;
  category_slug: string;
  counterparty: string;
  description: string;
  is_internal_transfer: boolean;
  transfer_target_provider?: SmsProvider | null;
  needs_review: boolean;
  is_atm_cashout: boolean;
  tags: string[];
  raw_message: string;
  template: string;
  /** Populated when matching against other parsed rows (e.g. CBE debit <-> Telebirr receive) */
  matched_transfer_key?: string | null;
};

export type SkippedSmsMessage = {
  provider: SmsProvider | "unknown";
  reason: string;
  preview: string;
  raw_message: string;
};

export type SmsParseResult = {
  transactions: ParsedSmsTransaction[];
  skipped: SkippedSmsMessage[];
  merged_companions: number;
  internal_transfer_pairs: number;
  providers_detected: SmsProvider[];
};

type RawSmsChunk = {
  headerDate: string | null; // YYYY-MM-DD
  headerTime: string | null; // HH:MM
  sender: string | null;
  body: string;
  raw: string;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

function parseMoney(raw: string | undefined | null): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[,\s]/g, "");
  const n = Number(cleaned);
  return Number.isFinite(n) ? round2(n) : null;
}

const MONTH_MAP: Record<string, string> = {
  jan: "01",
  feb: "02",
  mar: "03",
  apr: "04",
  may: "05",
  jun: "06",
  jul: "07",
  aug: "08",
  sep: "09",
  oct: "10",
  nov: "11",
  dec: "12",
};

function parseBracketTimestamp(raw: string): { date: string; time: string } | null {
  // e.g. "Dec 1, 2026, 9:28 AM"
  const m = raw.match(/([A-Za-z]{3})\s+(\d{1,2}),\s*(\d{4}),\s*(\d{1,2}):(\d{2})\s*([AP]M)/i);
  if (!m) return null;
  const mon = MONTH_MAP[m[1].toLowerCase()];
  if (!mon) return null;
  const day = m[2].padStart(2, "0");
  const year = m[3];
  let hour = Number(m[4]);
  const minute = m[5];
  const ampm = m[6].toUpperCase();
  if (ampm === "PM" && hour < 12) hour += 12;
  if (ampm === "AM" && hour === 12) hour = 0;
  return {
    date: `${year}-${mon}-${day}`,
    time: `${String(hour).padStart(2, "0")}:${minute}`,
  };
}

function parseDmyDateTime(raw: string): { date: string; time: string | null } | null {
  // DD/MM/YYYY HH:MM:SS or DD/MM/YYYY
  const m = raw.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::\d{2})?)?/);
  if (!m) return null;
  const date = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  const time = m[4] && m[5] ? `${m[4].padStart(2, "0")}:${m[5]}` : null;
  return { date, time };
}

function parseIsoDateTime(raw: string): { date: string; time: string | null } | null {
  const m = raw.match(/(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{2}):(\d{2})(?::\d{2})?)?/);
  if (!m) return null;
  return { date: `${m[1]}-${m[2]}-${m[3]}`, time: m[4] && m[5] ? `${m[4]}:${m[5]}` : null };
}

function parseDdMonYyyy(raw: string): { date: string; time: string | null } | null {
  // 01-DEC-2026 08:12:03
  const m = raw.match(/(\d{1,2})-([A-Za-z]{3})-(\d{4})(?:\s+(\d{2}):(\d{2})(?::\d{2})?)?/);
  if (!m) return null;
  const mon = MONTH_MAP[m[2].toLowerCase()];
  if (!mon) return null;
  return {
    date: `${m[3]}-${mon}-${m[1].padStart(2, "0")}`,
    time: m[4] && m[5] ? `${m[4]}:${m[5]}` : null,
  };
}

/** Simple deterministic FNV-1a hex hash (works in both browser and Node without crypto). */
function shortHash(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function toMinutes(time: string | null): number | null {
  if (!time) return null;
  const [h, m] = time.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
}

function normalizePhoneText(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

function detectProviderFromChunk(chunk: RawSmsChunk, hint: SmsProviderHint): SmsProvider | null {
  if (hint !== "auto") return hint;
  const s = (chunk.sender ?? "").toLowerCase();
  const b = chunk.body.toLowerCase();
  if (s.includes("telebirr") || b.includes("telebirr") || b.includes("teeleebirrii") || b.includes("itiyoo telekoom") || b.includes("ethio telecom")) {
    // Make sure Siinqee Plus messages sending TO Telebirr are classified as Siinqee!
    if (s.includes("siinqee") || b.includes("siinqee plus") || b.includes("mmreceipt.siinqeebank")) {
      return "siinqee";
    }
    return "telebirr";
  }
  if (s.includes("siinqee") || b.includes("siinqee bank") || b.includes("siinqeebank") || b.includes("siinqee plus") || b.includes("ሲንቄ ባንክ") || b.includes("baankiin siinqee")) {
    return "siinqee";
  }
  if (s.includes("cbe") || b.includes("banking with cbe") || b.includes("mbreciept.cbe.com.et") || b.includes("apps.cbe.com.et") || b.includes("feedback.cbe.com.et") || b.includes("ኢትዮጵያ ንግድ ባንክ")) {
    return "cbe";
  }
  return null;
}

function splitIntoChunks(rawText: string): RawSmsChunk[] {
  const normalized = rawText.replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
  if (!normalized) return [];

  // Exported conversation format: `[Dec 1, 2026, 9:28 AM] Sender: Body`
  const headerRe = /^\[([A-Za-z]{3}\s+\d{1,2},\s*\d{4},\s*\d{1,2}:\d{2}\s*[AP]M)\]\s*([^:\n]+):\s*/m;
  if (headerRe.test(normalized)) {
    const parts = normalized.split(/(?=^\[[A-Za-z]{3}\s+\d{1,2},\s*\d{4},\s*\d{1,2}:\d{2}\s*[AP]M\]\s*[^:\n]+:)/gm);
    const chunks: RawSmsChunk[] = [];
    for (const part of parts) {
      const trimmed = part.trim();
      if (!trimmed.startsWith("[")) continue;
      const m = trimmed.match(/^\[([^\]]+)\]\s*([^:\n]+):\s*([\s\S]*)$/);
      if (!m) continue;
      const ts = parseBracketTimestamp(m[1]);
      chunks.push({
        headerDate: ts?.date ?? null,
        headerTime: ts?.time ?? null,
        sender: m[2].trim(),
        body: m[3].trim(),
        raw: trimmed,
      });
    }
    if (chunks.length > 0) return chunks;
  }

  // Raw pasted SMS messages: split on common greetings or double blank lines
  const linesCleaned = normalized.replace(/^Conversation with [^\n]+\n*/i, "").trim();
  const blocks = linesCleaned
    .split(/\n{2,}|(?=^(?:Dear |Kabajamoo |ውድ ደንበኛችን|Ergaa Of-eeggannoo|የጥንቃቄ መልዕክት|Dhiifama,))/gm)
    .map((b) => b.trim())
    .filter(Boolean);

  // Re-attach orphaned URL lines (like Siinqee receipt URLs after a blank line) to the previous message
  const merged: string[] = [];
  for (const block of blocks) {
    if (merged.length > 0 && /^https?:\/\/\S+$/i.test(block)) {
      merged[merged.length - 1] = `${merged[merged.length - 1]}\n${block}`;
    } else if (
      merged.length > 0 &&
      /^(?:Thank you for|teeleebirrii waan|telebirr waan|Itiyoo telekoom|Ethio telecom|Siinqee Bank|ሲንቄ ባንክ|Baankii Siinqee|የኢትዮጵያ ንግድ ባንክ)/i.test(block)
    ) {
      merged[merged.length - 1] = `${merged[merged.length - 1]}\n${block}`;
    } else {
      merged.push(block);
    }
  }

  return merged.map((body) => ({
    headerDate: null,
    headerTime: null,
    sender: null,
    body,
    raw: body,
  }));
}

function classifyBankName(name: string): { isOwnBank: boolean; provider: SmsProvider | null; cleanName: string } {
  const clean = name.replace(/\s+/g, " ").trim();
  if (/siinqee/i.test(clean)) return { isOwnBank: true, provider: "siinqee", cleanName: "Siinqee Bank" };
  if (/commercial bank of ethiopia|\bcbe\b/i.test(clean)) return { isOwnBank: true, provider: "cbe", cleanName: "CBE" };
  if (/telebirr/i.test(clean)) return { isOwnBank: true, provider: "telebirr", cleanName: "telebirr" };
  return { isOwnBank: false, provider: null, cleanName: clean };
}

type CompiledPattern = SmsPattern & { regex: RegExp };

type Companion = { amount: number; to: string; ref: string; date: string; time: string | null };

type Applied = { tx?: ParsedSmsTransaction; companion?: Companion; skip?: string };

const PROVIDER_LABEL: Record<SmsProvider, string> = { telebirr: "Telebirr", siinqee: "Siinqee", cbe: "CBE" };
const REF_PREFIX: Record<SmsProvider, string> = { telebirr: "tb", siinqee: "sq", cbe: "cbe" };


const parseAnyDate = (raw: string) => parseDmyDateTime(raw) ?? parseIsoDateTime(raw) ?? parseDdMonYyyy(raw);

function safeRegex(source: string): RegExp | null {
  try {
    return new RegExp(source, "i");
  } catch {
    return null;
  }
}

const fill = (template: string, values: Record<string, string>) =>
  template.replace(/\{(\w+)\}/g, (_, name) => values[name] ?? "");

function applyPattern(pattern: CompiledPattern, chunk: RawSmsChunk, body: string, key: string): Applied | null {
  const m = pattern.regex.exec(body);
  if (!m) return null;
  const opts = pattern.options;

  if (pattern.action === "ignore") {
    if (opts.unless && safeRegex(opts.unless)?.test(body)) return null;
    return { skip: opts.reason || pattern.name };
  }

  const g = m.groups ?? {};
  const total = parseMoney(g.amount) ?? 0;
  const bodyDate = g.date ? parseAnyDate(g.date) : null;
  const today = new Date().toISOString().slice(0, 10);

  if (pattern.action === "companion") {
    return {
      companion: {
        amount: total,
        to: (g.counterparty ?? "").trim(),
        ref: (g.ref ?? "").trim(),
        date: bodyDate?.date ?? chunk.headerDate ?? today,
        time: chunk.headerTime ?? bodyDate?.time ?? null,
      },
    };
  }

  const direction = pattern.direction ?? "out";
  const fee = round2((parseMoney(g.fee) ?? 0) + (parseMoney(g.fee2) ?? 0) + (parseMoney(g.fee3) ?? 0));
  const amount = opts.amount_includes_fee && fee > 0 && fee < total ? round2(total - fee) : total;
  const balance = parseMoney(g.balance);
  // Some banks print a broken time in the body, so the SMS timestamp can win.
  const date =
    (opts.prefer_header_time ? chunk.headerDate ?? bodyDate?.date : bodyDate?.date ?? chunk.headerDate) ?? today;
  const time =
    (opts.prefer_header_time ? chunk.headerTime ?? bodyDate?.time : bodyDate?.time ?? chunk.headerTime) ?? null;

  let ref = g.ref?.trim() || "";
  for (const source of opts.ref_patterns ?? []) {
    if (ref) break;
    ref = safeRegex(source)?.exec(body)?.[1] ?? "";
  }
  ref ||= shortHash(opts.ref_hash === "values" ? `${date}:${time}:${total}:${balance}` : body);

  let name = normalizePhoneText(g.counterparty ?? "");
  const strip = opts.counterparty_strip ? safeRegex(opts.counterparty_strip) : null;
  if (strip) name = normalizePhoneText(name.replace(strip, ""));

  let category = pattern.category_slug;
  let internal = false;
  let target: SmsProvider | null | undefined;
  let needsReview = Boolean(opts.needs_review);

  if (opts.bank) {
    const bank = classifyBankName(name);
    name = bank.cleanName;
    internal = bank.isOwnBank;
    target = bank.provider;
    if (internal) category = opts.own_bank_category || "internal-transfer";
  }
  if (opts.small_max !== undefined && opts.small_category && amount <= opts.small_max) category = opts.small_category;
  if (opts.category_when && safeRegex(opts.category_when.match)?.test(name)) category = opts.category_when.category;

  const account = g.account ?? "";
  const values: Record<string, string> = { ...g, counterparty: name, ref, account, last4: account.slice(-4), phone: (g.phone ?? "").trim() };
  let counterparty = opts.counterparty ? fill(opts.counterparty, values) : name;

  if (opts.ref_transfer) {
    const own = safeRegex(opts.ref_transfer.match)?.test(ref) ?? false;
    internal = own;
    target = own ? opts.ref_transfer.provider : null;
    if (own) {
      counterparty = opts.ref_transfer.provider;
      needsReview = false;
      if (direction === "out") category = "internal-transfer";
    }
  }

  return {
    tx: {
      key,
      provider: pattern.provider,
      external_ref: `${REF_PREFIX[pattern.provider]}:${ref}`,
      tx_date: date,
      tx_time: time,
      direction,
      amount,
      fee,
      fee_estimated: false,
      reported_balance: balance,
      category_slug: category,
      counterparty,
      description: fill(opts.description || (direction === "in" ? "Received ({ref})" : "Payment ({ref})"), values),
      is_internal_transfer: internal,
      ...(target !== undefined ? { transfer_target_provider: target } : {}),
      needs_review: needsReview,
      is_atm_cashout: false,
      tags: ["sms", pattern.provider, ...(opts.tags ?? [])],
      raw_message: chunk.raw,
      template: pattern.key,
    },
  };
}

function compilePatterns(patterns: SmsPattern[]): CompiledPattern[] {
  return patterns
    .filter((p) => p.is_active !== false)
    .sort((a, b) => a.priority - b.priority || a.key.localeCompare(b.key))
    .flatMap((p) => {
      const regex = safeRegex(p.pattern);
      return regex ? [{ ...p, regex }] : [];
    });
}

function parseMessage(patterns: CompiledPattern[], provider: SmsProvider, chunk: RawSmsChunk, idx: number): Applied {
  const raw = provider === "cbe" ? chunk.body.replace(/\u00fd/g, " ").replace(/\uf8fd/g, " ") : chunk.body;
  const body = raw.replace(/\s+/g, " ").trim();
  const key = `${REF_PREFIX[provider]}-${idx}-${shortHash(body)}`;
  for (const pattern of patterns) {
    if (pattern.provider !== provider) continue;
    const result = applyPattern(pattern, chunk, body, key);
    if (result) return result;
  }
  return { skip: `Unrecognized ${PROVIDER_LABEL[provider]} message` };
}

/**
 * Parse one or more SMS exports/snippets across Telebirr, CBE, and Siinqee.
 * Can be called multiple times (e.g. one file per bank) or with combined text.
 */
export function parseFinanceSms(
  rawText: string,
  providerHint: SmsProviderHint = "auto",
  patterns: SmsPattern[] = DEFAULT_SMS_PATTERNS,
): SmsParseResult {
  const compiled = compilePatterns(patterns);
  const chunks = splitIntoChunks(rawText);
  const transactions: ParsedSmsTransaction[] = [];
  const skipped: SkippedSmsMessage[] = [];
  const providersSet = new Set<SmsProvider>();
  let mergedCompanions = 0;

  for (let i = 0; i < chunks.length; i += 1) {
    const chunk = chunks[i];
    const provider = detectProviderFromChunk(chunk, providerHint);
    if (!provider) {
      skipped.push({
        provider: "unknown",
        reason: "Could not detect bank/wallet",
        preview: chunk.body.slice(0, 90),
        raw_message: chunk.raw,
      });
      continue;
    }

    const res = parseMessage(compiled, provider, chunk, i);
    if (res.companion) {
        const comp = res.companion;
        // Merge into the nearest preceding Siinqee debit on the same date with amount >= companion amount
        const matchIdx = [...transactions]
          .reverse()
          .findIndex((tx) => {
            if (tx.provider !== "siinqee" || tx.direction !== "out") return false;
            if (tx.tx_date !== comp.date) return false;
            if (tx.amount < comp.amount) return false;
            if (tx.fee > 0) return false; // already merged
            const t1 = toMinutes(tx.tx_time);
            const t2 = toMinutes(comp.time);
            return t1 === null || t2 === null || Math.abs(t1 - t2) <= 10;
          });
        if (matchIdx >= 0) {
          const target = transactions[transactions.length - 1 - matchIdx];
          const computedFee = round2(target.amount - comp.amount);
          target.amount = comp.amount;
          target.fee = computedFee >= 0 ? computedFee : 0;
          target.counterparty = comp.to;
          const isToTelebirr = /telebirr/i.test(comp.to);
          if (isToTelebirr) {
            target.is_internal_transfer = true;
            target.transfer_target_provider = "telebirr";
            target.category_slug = "internal-transfer";
            target.needs_review = false;
          }
          target.description = `Sent to ${comp.to} (${comp.ref})`;
          mergedCompanions += 1;
        } else {
          skipped.push({
            provider: "siinqee",
            reason: "SIINQEE Plus companion notice (no matching debit in batch)",
            preview: chunk.body.replace(/\s+/g, " ").slice(0, 90),
            raw_message: chunk.raw,
          });
        }
    } else if (res.tx) {
      providersSet.add(provider);
      transactions.push(res.tx);
    } else {
      skipped.push({
        provider,
        reason: res.skip ?? "Skipped",
        preview: chunk.body.replace(/\s+/g, " ").slice(0, 90),
        raw_message: chunk.raw,
      });
    }
  }

  // Sort chronologically
  transactions.sort((a, b) => {
    const d = a.tx_date.localeCompare(b.tx_date);
    if (d !== 0) return d;
    return (a.tx_time ?? "00:00").localeCompare(b.tx_time ?? "00:00");
  });

  // Detect cross-account internal transfer pairs across the parsed batch
  // e.g. CBE debit 1,000.00 @ 11:06 <-> Telebirr receive 1,000.00 from CBE @ 11:06
  let pairs = 0;
  for (const incoming of transactions) {
    if (incoming.direction !== "in" || !incoming.is_internal_transfer || !incoming.transfer_target_provider) {
      continue;
    }
    if (incoming.matched_transfer_key) continue;

    const match = transactions.find((out) => {
      if (out.direction !== "out" || out.provider !== incoming.transfer_target_provider) return false;
      if (out.matched_transfer_key) return false;
      if (out.tx_date !== incoming.tx_date) return false;
      if (Math.abs(out.amount - incoming.amount) > 0.01) return false;
      const t1 = toMinutes(out.tx_time);
      const t2 = toMinutes(incoming.tx_time);
      return t1 === null || t2 === null || Math.abs(t1 - t2) <= 15;
    });

    if (match) {
      incoming.matched_transfer_key = match.key;
      match.matched_transfer_key = incoming.key;
      match.is_internal_transfer = true;
      match.transfer_target_provider = incoming.provider;
      match.category_slug = "internal-transfer";
      match.counterparty = incoming.provider === "telebirr" ? "telebirr" : incoming.provider;
      match.needs_review = false;
      pairs += 1;
    }
  }

  return {
    transactions,
    skipped,
    merged_companions: mergedCompanions,
    internal_transfer_pairs: pairs,
    providers_detected: [...providersSet],
  };
}
