/**
 * Client- & server-safe SMS parsing engine for Ethiopian banks & wallets:
 *   - Telebirr (English & Afaan Oromo)
 *   - Commercial Bank of Ethiopia (CBE — Mobile Banking, Core/Branch, ATM)
 *   - Siinqee Bank (Core account alerts + SIINQEE Plus companion deduplication)
 *
 * Accepts either exported conversation transcripts (`[Dec 1, 2026, 9:28 AM] Sender: ...`)
 * or raw pasted SMS text separated by blank lines / message boundaries.
 */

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

function parseTelebirrMessage(chunk: RawSmsChunk, idx: number): { tx?: ParsedSmsTransaction; skip?: string } {
  const body = chunk.body.replace(/\s+/g, " ").trim();
  const baseKey = `tb-${idx}-${shortHash(body)}`;

  // Known non-transaction alerts
  if (/Dhiifama,\s*lakkoofsi iccitii|card number is created|wrong pin|incorrect pin/i.test(body)) {
    return { skip: "Telebirr system/error notice" };
  }

  const fallbackDate = chunk.headerDate ?? new Date().toISOString().slice(0, 10);
  const fallbackTime = chunk.headerTime ?? null;

  // 1. Bank -> Telebirr receive (EN)
  {
    const m = body.match(
      /received\s+(?:ETB|Qarshii)\s*([\d,]+\.\d{2})\s+by transaction number\s+([A-Z0-9]+)\s+on\s+(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2})\s+from\s+(.+?)\s+to your telebirr Account[\s\S]*?(?:current\s+(?:E-Money Account\s+)?balance\s+is|balance\s+is)\s*(?:ETB|Qarshii)\s*([\d,]+\.\d{2})/i,
    );
    if (m) {
      const amount = parseMoney(m[1]) ?? 0;
      const ref = m[2].trim();
      const dt = parseIsoDateTime(m[3]);
      const bank = classifyBankName(m[4]);
      const balance = parseMoney(m[5]);
      return {
        tx: {
          key: baseKey,
          provider: "telebirr",
          external_ref: `tb:${ref}`,
          tx_date: dt?.date ?? fallbackDate,
          tx_time: dt?.time ?? fallbackTime,
          direction: "in",
          amount,
          fee: 0,
          fee_estimated: false,
          reported_balance: balance,
          category_slug: bank.isOwnBank ? "internal-transfer" : "received-from-people",
          counterparty: bank.cleanName,
          description: `From ${bank.cleanName} (${ref})`,
          is_internal_transfer: bank.isOwnBank,
          transfer_target_provider: bank.provider,
          needs_review: false,
          is_atm_cashout: false,
          tags: ["sms", "telebirr"],
          raw_message: chunk.raw,
          template: "tb_bank_in_en",
        },
      };
    }
  }

  // 2. Bank -> Telebirr receive (OM)
  {
    const m = body.match(
      /Lakkoofsa daddabarsa\s+([A-Z0-9]+)\s+tin\s+gaafa\s+(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}),?\s*(?:Qarshii|ETB)\s*([\d,]+\.\d{2})\s+(.+?)\s+irraa gara lakkoofsa herreega telebirr[\s\S]*?(?:Herregni amma telebirr keessaa qabdan|Hafteen herregaa amma qabdan)\s*(?:Qarshii|ETB)\s*([\d,]+\.\d{2})/i,
    );
    if (m) {
      const ref = m[1].trim();
      const dt = parseIsoDateTime(m[2]);
      const amount = parseMoney(m[3]) ?? 0;
      const bank = classifyBankName(m[4]);
      const balance = parseMoney(m[5]);
      return {
        tx: {
          key: baseKey,
          provider: "telebirr",
          external_ref: `tb:${ref}`,
          tx_date: dt?.date ?? fallbackDate,
          tx_time: dt?.time ?? fallbackTime,
          direction: "in",
          amount,
          fee: 0,
          fee_estimated: false,
          reported_balance: balance,
          category_slug: bank.isOwnBank ? "internal-transfer" : "received-from-people",
          counterparty: bank.cleanName,
          description: `From ${bank.cleanName} (${ref})`,
          is_internal_transfer: bank.isOwnBank,
          transfer_target_provider: bank.provider,
          needs_review: false,
          is_atm_cashout: false,
          tags: ["sms", "telebirr"],
          raw_message: chunk.raw,
          template: "tb_bank_in_om",
        },
      };
    }
  }

  // 3. Telebirr -> Bank transfer (EN)
  {
    const m = body.match(
      /transferred\s+(?:ETB|Qarshii)\s*([\d,]+\.\d{2})\s+successfully\s+from your telebirr account\s+\d+\s+to\s+(.+?)\s+account number\s+([0-9*]+)\s+on\s+(\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}:\d{2})\.[\s\S]*?telebirr transaction number is\s+([A-Z0-9]+)[\s\S]*?service fee is\s+(?:ETB|Qarshii)\s*([\d,]+\.\d{2})\s+and\s+15% VAT[^.]*?(?:ETB|Qarshii)\s*([\d,]+\.\d{2})[\s\S]*?current(?:\s+E-Money Account)?\s+balance is\s+(?:ETB|Qarshii)\s*([\d,]+\.\d{2})/i,
    );
    if (m) {
      const amount = parseMoney(m[1]) ?? 0;
      const bank = classifyBankName(m[2]);
      const acctNo = m[3];
      const dt = parseDmyDateTime(m[4]);
      const ref = m[5].trim();
      const fee = round2((parseMoney(m[6]) ?? 0) + (parseMoney(m[7]) ?? 0));
      const balance = parseMoney(m[8]);
      return {
        tx: {
          key: baseKey,
          provider: "telebirr",
          external_ref: `tb:${ref}`,
          tx_date: dt?.date ?? fallbackDate,
          tx_time: dt?.time ?? fallbackTime,
          direction: "out",
          amount,
          fee,
          fee_estimated: false,
          reported_balance: balance,
          category_slug: bank.isOwnBank ? "internal-transfer" : "bank-transfers-people",
          counterparty: `${bank.cleanName} (${acctNo.slice(-4)})`,
          description: `To ${bank.cleanName} ${acctNo} (${ref})`,
          is_internal_transfer: bank.isOwnBank,
          transfer_target_provider: bank.provider,
          needs_review: false,
          is_atm_cashout: false,
          tags: ["sms", "telebirr"],
          raw_message: chunk.raw,
          template: "tb_bank_out_en",
        },
      };
    }
  }

  // 4. Telebirr -> Bank transfer (OM)
  {
    const m = body.match(
      /(?:Qarshii|ETB)\s*([\d,]+\.\d{2})\s+herrega telebirr keessan\s+\d+\s+irraa gara herrega\s+(.+?)\s+lakkoofsa herrega\s+([0-9*]+)\s+gaafa\s+(\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}:\d{2})\s+ergitanii jirtu\.[\s\S]*?Lakkoofsi daddabarsa telebirr keessanii\s+([A-Z0-9]+)[\s\S]*?Kaffaltiin tajaajilla\s+(?:Qarshii|ETB)\s*([\d,]+\.\d{2})\s+dha\.\s*Kaffaltiin tajaajilla\s*\(VAT 15% dabalatee\)\s+(?:Qarshii|ETB)\s*([\d,]+\.\d{2})\s+dha\.[\s\S]*?Hafteen herregaa amma qabdan\s+(?:Qarshii|ETB)\s*([\d,]+\.\d{2})/i,
    );
    if (m) {
      const amount = parseMoney(m[1]) ?? 0;
      const bank = classifyBankName(m[2]);
      const acctNo = m[3];
      const dt = parseDmyDateTime(m[4]);
      const ref = m[5].trim();
      // NOTE: In Ethio telecom's Oromo bank-transfer template, the first figure is base fee and the second is 15% VAT.
      const fee = round2((parseMoney(m[6]) ?? 0) + (parseMoney(m[7]) ?? 0));
      const balance = parseMoney(m[8]);
      return {
        tx: {
          key: baseKey,
          provider: "telebirr",
          external_ref: `tb:${ref}`,
          tx_date: dt?.date ?? fallbackDate,
          tx_time: dt?.time ?? fallbackTime,
          direction: "out",
          amount,
          fee,
          fee_estimated: false,
          reported_balance: balance,
          category_slug: bank.isOwnBank ? "internal-transfer" : "bank-transfers-people",
          counterparty: `${bank.cleanName} (${acctNo.slice(-4)})`,
          description: `To ${bank.cleanName} ${acctNo} (${ref})`,
          is_internal_transfer: bank.isOwnBank,
          transfer_target_provider: bank.provider,
          needs_review: false,
          is_atm_cashout: false,
          tags: ["sms", "telebirr"],
          raw_message: chunk.raw,
          template: "tb_bank_out_om",
        },
      };
    }
  }

  // 5. Card Issuance Fee (EN)
  {
    const m = body.match(
      /paid one-time fee of\s+(?:Qarshii|ETB)\s*([\d,]+\.\d{2})\s+for\s+(.+?)\s+to\s+(.+?)\s+on\s+(\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}:\d{2})\.[\s\S]*?transaction number is\s+([A-Z0-9]+)[\s\S]*?current balance is\s+(?:Qarshii|ETB)\s*([\d,]+\.\d{2})/i,
    );
    if (m) {
      const amount = parseMoney(m[1]) ?? 0;
      const desc = m[2].trim();
      const merchant = m[3].trim();
      const dt = parseDmyDateTime(m[4]);
      const ref = m[5].trim();
      const balance = parseMoney(m[6]);
      return {
        tx: {
          key: baseKey,
          provider: "telebirr",
          external_ref: `tb:${ref}`,
          tx_date: dt?.date ?? fallbackDate,
          tx_time: dt?.time ?? fallbackTime,
          direction: "out",
          amount,
          fee: 0,
          fee_estimated: false,
          reported_balance: balance,
          category_slug: "card-issuance-fee",
          counterparty: merchant,
          description: `${desc} (${ref})`,
          is_internal_transfer: false,
          needs_review: false,
          is_atm_cashout: false,
          tags: ["sms", "telebirr", "fee"],
          raw_message: chunk.raw,
          template: "tb_card_fee_en",
        },
      };
    }
  }

  // 6. Service Fee Payment (EN)
  {
    const m = body.match(
      /paid\s+(?:ETB|Qarshii)\s*([\d,]+\.\d{2})\s+for service fee to\s+(.+?)\s+on\s+(\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}:\d{2})\.[\s\S]*?service fee is\s+(?:ETB|Qarshii)\s*([\d,]+\.\d{2})\s+and\s+15% VAT[^.]*?(?:ETB|Qarshii)\s*([\d,]+\.\d{2})\.[\s\S]*?transaction number is\s+([A-Z0-9]+)[\s\S]*?balance is\s+(?:ETB|Qarshii)\s*([\d,]+\.\d{2})/i,
    );
    if (m) {
      const amount = parseMoney(m[1]) ?? 0;
      const merchant = normalizePhoneText(m[2]);
      const dt = parseDmyDateTime(m[3]);
      const fee = round2((parseMoney(m[4]) ?? 0) + (parseMoney(m[5]) ?? 0));
      const ref = m[6].trim();
      const balance = parseMoney(m[7]);
      return {
        tx: {
          key: baseKey,
          provider: "telebirr",
          external_ref: `tb:${ref}`,
          tx_date: dt?.date ?? fallbackDate,
          tx_time: dt?.time ?? fallbackTime,
          direction: "out",
          amount,
          fee,
          fee_estimated: false,
          reported_balance: balance,
          category_slug: "service-fee",
          counterparty: merchant,
          description: `Service fee to ${merchant} (${ref})`,
          is_internal_transfer: false,
          needs_review: false,
          is_atm_cashout: false,
          tags: ["sms", "telebirr"],
          raw_message: chunk.raw,
          template: "tb_service_fee_en",
        },
      };
    }
  }

  // 7. Service Fee Payment (OM)
  {
    const m = body.match(
      /(?:Kabajamoo\s+\S+\s+)?(.+?)\s+waliin gaafa guyyaa\s+(\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}:\d{2})\s+Kaffaltii Tajaajila\s+(?:Qarshii|ETB)\s*([\d,]+\.\d{2})\s+kafaltanii jirtu\.[\s\S]*?Kafaltiin tajaajilaa\s+(?:Qarshii|ETB)\s*([\d,]+\.\d{2})\s+and\s+VAT 15%[^.]*?(?:Qarshii|ETB)\s*([\d,]+\.\d{2})[\s\S]*?Lakkoofsi sochii herregaa keessan\s+([A-Z0-9]+)[\s\S]*?Hafteen herregaa amma qabdan\s+(?:Qarshii|ETB)\s*([\d,]+\.\d{2})/i,
    );
    if (m) {
      const merchant = normalizePhoneText(m[1].replace(/^Kabajamoo\s+[^0-9]+/i, ""));
      const dt = parseDmyDateTime(m[2]);
      const amount = parseMoney(m[3]) ?? 0;
      const fee = round2((parseMoney(m[4]) ?? 0) + (parseMoney(m[5]) ?? 0));
      const ref = m[6].trim();
      const balance = parseMoney(m[7]);
      return {
        tx: {
          key: baseKey,
          provider: "telebirr",
          external_ref: `tb:${ref}`,
          tx_date: dt?.date ?? fallbackDate,
          tx_time: dt?.time ?? fallbackTime,
          direction: "out",
          amount,
          fee,
          fee_estimated: false,
          reported_balance: balance,
          category_slug: "service-fee",
          counterparty: merchant,
          description: `Service fee to ${merchant} (${ref})`,
          is_internal_transfer: false,
          needs_review: false,
          is_atm_cashout: false,
          tags: ["sms", "telebirr"],
          raw_message: chunk.raw,
          template: "tb_service_fee_om",
        },
      };
    }
  }

  // 8. Package / Airtime Purchase (OM)
  {
    const m = body.match(
      /Gaafa\s+(\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}:\d{2})\.?\s*kuufama\s+(.+?)\s+Lakkoofsa\s+(\d+)\s*f\s+bitaaniif\s+(?:Qarshii|ETB)\s*([\d,]+\.\d{2})\s+kaffaltanii jirtu\.[\s\S]*?Lakkoofsi sochii maallaqaa keessan\s+([A-Z0-9]+)[\s\S]*?Hafteen herregaa amma qabdan\s+(?:Qarshii|ETB)\s*([\d,]+\.\d{2})/i,
    );
    if (m) {
      const dt = parseDmyDateTime(m[1]);
      const pkg = normalizePhoneText(m[2]);
      const phone = m[3];
      const amount = parseMoney(m[4]) ?? 0;
      const ref = m[5].trim();
      const balance = parseMoney(m[6]);
      return {
        tx: {
          key: baseKey,
          provider: "telebirr",
          external_ref: `tb:${ref}`,
          tx_date: dt?.date ?? fallbackDate,
          tx_time: dt?.time ?? fallbackTime,
          direction: "out",
          amount,
          fee: 0,
          fee_estimated: false,
          reported_balance: balance,
          category_slug: /airtime/i.test(pkg) ? "airtime-data" : "packages",
          counterparty: pkg,
          description: `${pkg} for ${phone} (${ref})`,
          is_internal_transfer: false,
          needs_review: false,
          is_atm_cashout: false,
          tags: ["sms", "telebirr"],
          raw_message: chunk.raw,
          template: "tb_package_om",
        },
      };
    }
  }

  // 9. Merchant / Shop Payment (OM)
  {
    const m = body.match(
      /gaafa guyyaa\s+(\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}:\d{2})\s+Daldala\s+(.+?)\s+waliin raawwattaniif\s+(?:Qarshii|ETB)\s*([\d,]+\.\d{2})\s+kaffaltanii jirtu\.[\s\S]*?Lakkoofsi sochii herregaa keessan\s+([A-Z0-9]+)[\s\S]*?Hafteen herregaa amma qabdan\s+(?:Qarshii|ETB)\s*([\d,]+\.\d{2})/i,
    );
    if (m) {
      const dt = parseDmyDateTime(m[1]);
      const merchant = normalizePhoneText(m[2]);
      const amount = parseMoney(m[3]) ?? 0;
      const ref = m[4].trim();
      const balance = parseMoney(m[5]);
      return {
        tx: {
          key: baseKey,
          provider: "telebirr",
          external_ref: `tb:${ref}`,
          tx_date: dt?.date ?? fallbackDate,
          tx_time: dt?.time ?? fallbackTime,
          direction: "out",
          amount,
          fee: 0,
          fee_estimated: false,
          reported_balance: balance,
          category_slug: "shop-payment",
          counterparty: merchant,
          description: `Merchant payment: ${merchant} (${ref})`,
          is_internal_transfer: false,
          needs_review: false,
          is_atm_cashout: false,
          tags: ["sms", "telebirr"],
          raw_message: chunk.raw,
          template: "tb_merchant_om",
        },
      };
    }
  }

  // 10. Agent Cash-Out (OM)
  {
    const m = body.match(
      /gaafa guyyaa\s+(\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}:\d{2})\s+karaa bakka bu['’]aa teeleebirrii\s+([0-9]+)\s+tiin\s+(?:Qarshii|ETB)\s*([\d,]+\.\d{2})\s+baasii gootanii jirtu\.[\s\S]*?Kafaltiin tajaajilaa\s+(?:Qarshii|ETB)\s*([\d,]+\.\d{2})[\s\S]*?VAT 15%[^.]*?(?:Qarshii|ETB)\s*([\d,]+\.\d{2})\s+dha\.[\s\S]*?Hafteen herregaa amma qabdan\s+(?:Qarshii|ETB)\s*([\d,]+\.\d{2})(?:[\s\S]*?receipt\/([A-Z0-9]+))?/i,
    );
    if (m) {
      const dt = parseDmyDateTime(m[1]);
      const agent = m[2];
      const amount = parseMoney(m[3]) ?? 0;
      const fee = round2((parseMoney(m[4]) ?? 0) + (parseMoney(m[5]) ?? 0));
      const balance = parseMoney(m[6]);
      const ref = m[7]?.trim() || shortHash(body);
      return {
        tx: {
          key: baseKey,
          provider: "telebirr",
          external_ref: `tb:${ref}`,
          tx_date: dt?.date ?? fallbackDate,
          tx_time: dt?.time ?? fallbackTime,
          direction: "out",
          amount,
          fee,
          fee_estimated: false,
          reported_balance: balance,
          category_slug: "cash-out-agent",
          counterparty: `Agent ${agent}`,
          description: `Agent cash-out ${agent} (${ref})`,
          is_internal_transfer: false,
          needs_review: false,
          is_atm_cashout: false,
          tags: ["sms", "telebirr", "cashout"],
          raw_message: chunk.raw,
          template: "tb_cashout_om",
        },
      };
    }
  }

  // 11. P2P Send (EN)
  {
    const m = body.match(
      /transferred\s+(?:ETB|Qarshii)\s*([\d,]+\.\d{2})\s+to\s+(.+?)\s*\(([^)]+)\)\s+on\s+(\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}:\d{2})\.[\s\S]*?transaction number is\s+([A-Z0-9]+)[\s\S]*?service fee is\s+(?:ETB|Qarshii)\s*([\d,]+\.\d{2})\s+and\s+15% VAT[^.]*?(?:ETB|Qarshii)\s*([\d,]+\.\d{2})[\s\S]*?balance is\s+(?:ETB|Qarshii)\s*([\d,]+\.\d{2})/i,
    );
    if (m) {
      const amount = parseMoney(m[1]) ?? 0;
      const person = normalizePhoneText(m[2]);
      const phone = m[3].trim();
      const dt = parseDmyDateTime(m[4]);
      const ref = m[5].trim();
      const fee = round2((parseMoney(m[6]) ?? 0) + (parseMoney(m[7]) ?? 0));
      const balance = parseMoney(m[8]);
      return {
        tx: {
          key: baseKey,
          provider: "telebirr",
          external_ref: `tb:${ref}`,
          tx_date: dt?.date ?? fallbackDate,
          tx_time: dt?.time ?? fallbackTime,
          direction: "out",
          amount,
          fee,
          fee_estimated: false,
          reported_balance: balance,
          category_slug: amount <= 150 ? "small-sends" : "larger-sends",
          counterparty: person,
          description: `Sent to ${person} (${phone}) · ${ref}`,
          is_internal_transfer: false,
          needs_review: false,
          is_atm_cashout: false,
          tags: ["sms", "telebirr"],
          raw_message: chunk.raw,
          template: "tb_p2p_out_en",
        },
      };
    }
  }

  // 12. P2P Send (OM)
  {
    const m = body.match(
      /Gara\s+(.+?)\s*\(([^)]+)\)tti\s+(?:Qarshii|ETB)\s*([\d,]+\.\d{2})\s+gaafa guyyaa\s+(\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}:\d{2})\s+ergitanii jirtu\.[\s\S]*?Lakkoofsi sochii maallaqaa keessan\s+([A-Z0-9]+)[\s\S]*?Kaffaltiin tajaajilla\s*\(VAT 15% dabalatee\)\s+(?:Qarshii|ETB)\s*([\d,]+\.\d{2})\s+dha\.[\s\S]*?Hafteen herregaa amma qabdan\s+(?:Qarshii|ETB)\s*([\d,]+\.\d{2})/i,
    );
    if (m) {
      const person = normalizePhoneText(m[1]);
      const phone = m[2].trim();
      const amount = parseMoney(m[3]) ?? 0;
      const dt = parseDmyDateTime(m[4]);
      const ref = m[5].trim();
      const fee = parseMoney(m[6]) ?? 0;
      const balance = parseMoney(m[7]);
      return {
        tx: {
          key: baseKey,
          provider: "telebirr",
          external_ref: `tb:${ref}`,
          tx_date: dt?.date ?? fallbackDate,
          tx_time: dt?.time ?? fallbackTime,
          direction: "out",
          amount,
          fee,
          fee_estimated: false,
          reported_balance: balance,
          category_slug: amount <= 150 ? "small-sends" : "larger-sends",
          counterparty: person,
          description: `Sent to ${person} (${phone}) · ${ref}`,
          is_internal_transfer: false,
          needs_review: false,
          is_atm_cashout: false,
          tags: ["sms", "telebirr"],
          raw_message: chunk.raw,
          template: "tb_p2p_out_om",
        },
      };
    }
  }

  // 13. P2P Receive (OM)
  {
    const m = body.match(
      /(?:Kabajamoo\s+\S+\s+)?(.+?)\s+irraa\s+(?:Qarshii|ETB)\s*([\d,]+\.\d{2})\s+gaafa guyyaa\s+(\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}:\d{2})\s+isiniif ergamee jira\.[\s\S]*?Lakkoofsi sochii maallaqaa keessan\s+([A-Z0-9]+)[\s\S]*?Hafteen herregaa amma qabdan\s+(?:Qarshii|ETB)\s*([\d,]+\.\d{2})/i,
    );
    if (m) {
      const person = normalizePhoneText(m[1].replace(/^Kabajamoo\s+\S+\s+/i, ""));
      const amount = parseMoney(m[2]) ?? 0;
      const dt = parseDmyDateTime(m[3]);
      const ref = m[4].trim();
      const balance = parseMoney(m[5]);
      return {
        tx: {
          key: baseKey,
          provider: "telebirr",
          external_ref: `tb:${ref}`,
          tx_date: dt?.date ?? fallbackDate,
          tx_time: dt?.time ?? fallbackTime,
          direction: "in",
          amount,
          fee: 0,
          fee_estimated: false,
          reported_balance: balance,
          category_slug: "received-from-people",
          counterparty: person,
          description: `Received from ${person} (${ref})`,
          is_internal_transfer: false,
          needs_review: false,
          is_atm_cashout: false,
          tags: ["sms", "telebirr"],
          raw_message: chunk.raw,
          template: "tb_p2p_in_om",
        },
      };
    }
  }

  // 14. P2P Receive (EN fallback)
  {
    const m = body.match(
      /received\s+(?:ETB|Qarshii)\s*([\d,]+\.\d{2})\s+from\s+(.+?)(?:\s*\([^)]*\))?\s+on\s+(\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}:\d{2})[\s\S]*?transaction number(?:\s+is)?\s+([A-Z0-9]+)[\s\S]*?balance is\s+(?:ETB|Qarshii)\s*([\d,]+\.\d{2})/i,
    );
    if (m) {
      const amount = parseMoney(m[1]) ?? 0;
      const person = normalizePhoneText(m[2]);
      const dt = parseDmyDateTime(m[3]);
      const ref = m[4].trim();
      const balance = parseMoney(m[5]);
      return {
        tx: {
          key: baseKey,
          provider: "telebirr",
          external_ref: `tb:${ref}`,
          tx_date: dt?.date ?? fallbackDate,
          tx_time: dt?.time ?? fallbackTime,
          direction: "in",
          amount,
          fee: 0,
          fee_estimated: false,
          reported_balance: balance,
          category_slug: "received-from-people",
          counterparty: person,
          description: `Received from ${person} (${ref})`,
          is_internal_transfer: false,
          needs_review: false,
          is_atm_cashout: false,
          tags: ["sms", "telebirr"],
          raw_message: chunk.raw,
          template: "tb_p2p_in_en",
        },
      };
    }
  }

  return { skip: "Unrecognized Telebirr message" };
}

function parseSiinqeeMessage(chunk: RawSmsChunk, idx: number): {
  tx?: ParsedSmsTransaction;
  companion?: { amount: number; to: string; ref: string; date: string; time: string | null };
  skip?: string;
} {
  const body = chunk.body.replace(/\s+/g, " ").trim();
  const baseKey = `sq-${idx}-${shortHash(body)}`;

  // Non-transaction notices (Amharic/Oromo security alerts, ATM card reminder)
  if (/የጥንቃቄ መልዕክት|Ergaa Of-eeggannoo|ATM Card is still awaiting/i.test(body)) {
    return { skip: "Siinqee security/reminder notice" };
  }

  // Companion SIINQEE Plus message (merge into preceding account debit!)
  {
    const m = body.match(
      /You have sent\s+([\d,]+\.\d{2})\s+ETB\s+to\s+(\S+)\s+on\s+(\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}:\d{2})\s+with a transaction number\s+([A-Z0-9]+)/i,
    );
    if (m) {
      const dt = parseDmyDateTime(m[3]);
      return {
        companion: {
          amount: parseMoney(m[1]) ?? 0,
          to: m[2].trim(),
          ref: m[4].trim(),
          date: dt?.date ?? chunk.headerDate ?? new Date().toISOString().slice(0, 10),
          time: chunk.headerTime ?? dt?.time ?? null,
        },
      };
    }
  }

  // Standard account credit / debit
  const m = body.match(
    /account\s+(\S+)\s+has been\s+(credited|debited)\s+with\s+ETB\s*([\d,]+(?:\.\d{1,2})?)(?:\s+Ref:\s*([A-Z0-9]+))?\s+on\s+(\d{1,2}-[A-Za-z]{3}-\d{4}\s+\d{2}:\d{2}:\d{2})\.\s*Available Balance is\s+ETB\s*([\d,]+(?:\.\d{1,2})?)/i,
  );
  if (m) {
    const dir = m[2].toLowerCase() === "credited" ? "in" : "out";
    const amount = parseMoney(m[3]) ?? 0;
    const refInline = m[4]?.trim() || null;
    const receiptMatch = body.match(/generate\/([A-Za-z0-9]+)/i);
    const ref = refInline || receiptMatch?.[1] || shortHash(body);
    const bodyDt = parseDdMonYyyy(m[5]);
    // Siinqee's body timestamp puts the month (e.g. 12) in the minute field; prefer the SMS header time when present.
    const txDate = chunk.headerDate ?? bodyDt?.date ?? new Date().toISOString().slice(0, 10);
    const txTime = chunk.headerTime ?? bodyDt?.time ?? null;
    const balance = parseMoney(m[6]);
    const isU2tb = /U2TB/i.test(ref);

    return {
      tx: {
        key: baseKey,
        provider: "siinqee",
        external_ref: `sq:${ref}`,
        tx_date: txDate,
        tx_time: txTime,
        direction: dir,
        amount,
        fee: 0,
        fee_estimated: false,
        reported_balance: balance,
        category_slug: dir === "in" ? "deposit-unknown-sender" : isU2tb ? "internal-transfer" : "debit-unknown-recipient",
        counterparty: isU2tb ? "telebirr" : "",
        description: `${dir === "in" ? "Credit" : "Debit"} (${ref})`,
        is_internal_transfer: isU2tb,
        transfer_target_provider: isU2tb ? "telebirr" : null,
        needs_review: !isU2tb,
        is_atm_cashout: false,
        tags: ["sms", "siinqee"],
        raw_message: chunk.raw,
        template: dir === "in" ? "sq_credit" : "sq_debit",
      },
    };
  }

  return { skip: "Unrecognized Siinqee message" };
}

function parseCbeMessage(chunk: RawSmsChunk, idx: number): { tx?: ParsedSmsTransaction; skip?: string } {
  const body = chunk.body.replace(/\u00fd/g, " ").replace(//g, " ").replace(/\s+/g, " ").trim();
  const baseKey = `cbe-${idx}-${shortHash(body)}`;

  if (/ውድ ደንበኛችን|feedback\.cbe\.com\.et/i.test(body) && !/credited|debited|transferred|received/i.test(body)) {
    return { skip: "CBE feedback survey" };
  }

  const txDate = chunk.headerDate ?? new Date().toISOString().slice(0, 10);
  const txTime = chunk.headerTime ?? null;
  const mbRef = body.match(/mbreciept\.cbe\.com\.et\/([A-Za-z0-9_-]+)/i)?.[1];
  const ftRef = body.match(/(?:BranchReceipt\/|\?id=)(FT[A-Z0-9]+)/i)?.[1];

  // 1. Mobile Banking Transfer out
  {
    const m = body.match(
      /transferred\s+ETB\s*([\d,]+(?:\.\d{1,2})?)\s+from account\s+(\S+)\s+to account\s+(\S+)\s*\(([^)]+)\)\.\s*Service charge of ETB\s*([\d,.]+)\s+and VAT\(15%\) of ETB\s*([\d,.]+)\s+and Disaster Recovery\(5%\) of\s*([\d,.]+)[\s\S]*?current balance is\s+ETB\s*([\d,]+(?:\.\d{1,2})?)/i,
    );
    if (m) {
      const amount = parseMoney(m[1]) ?? 0;
      const toAcct = m[3];
      const person = normalizePhoneText(m[4]);
      const fee = round2((parseMoney(m[5]) ?? 0) + (parseMoney(m[6]) ?? 0) + (parseMoney(m[7]) ?? 0));
      const balance = parseMoney(m[8]);
      const ref = mbRef || ftRef || shortHash(body);
      return {
        tx: {
          key: baseKey,
          provider: "cbe",
          external_ref: `cbe:${ref}`,
          tx_date: txDate,
          tx_time: txTime,
          direction: "out",
          amount,
          fee,
          fee_estimated: false,
          reported_balance: balance,
          category_slug: "bank-transfers-people",
          counterparty: person,
          description: `Transfer to ${person} (${toAcct.slice(-4)}) · ${ref}`,
          is_internal_transfer: false,
          needs_review: false,
          is_atm_cashout: false,
          tags: ["sms", "cbe"],
          raw_message: chunk.raw,
          template: "cbe_transfer_out",
        },
      };
    }
  }

  // 2. Mobile Banking Receive in
  {
    const m = body.match(
      /received\s+ETB\s*([\d,]+(?:\.\d{1,2})?)\s+from account\s+(\S+)\s*\(([^)]+)\)\s+to your account[\s\S]*?current balance is\s+ETB\s*([\d,]+(?:\.\d{1,2})?)/i,
    );
    if (m) {
      const amount = parseMoney(m[1]) ?? 0;
      const fromAcct = m[2];
      const person = normalizePhoneText(m[3]);
      const balance = parseMoney(m[4]);
      const ref = mbRef || ftRef || shortHash(body);
      return {
        tx: {
          key: baseKey,
          provider: "cbe",
          external_ref: `cbe:${ref}`,
          tx_date: txDate,
          tx_time: txTime,
          direction: "in",
          amount,
          fee: 0,
          fee_estimated: false,
          reported_balance: balance,
          category_slug: "received-from-people",
          counterparty: person,
          description: `From ${person} (${fromAcct.slice(-4)}) · ${ref}`,
          is_internal_transfer: false,
          needs_review: false,
          is_atm_cashout: false,
          tags: ["sms", "cbe"],
          raw_message: chunk.raw,
          template: "cbe_receive_in",
        },
      };
    }
  }

  // 3. Mobile Banking Generic Debit
  {
    const m = body.match(
      /A debit transaction of\s+ETB\s*([\d,]+(?:\.\d{1,2})?)\s+has occurred on your account\s+(\S+)\.\s*Service charge of ETB\s*([\d,.]+)\s+and VAT\(15%\) of ETB\s*([\d,.]+)\s+and Disaster Recovery\(5%\) of\s*([\d,.]+)[\s\S]*?current balance is\s+ETB\s*([\d,]+(?:\.\d{1,2})?)/i,
    );
    if (m) {
      const amount = parseMoney(m[1]) ?? 0;
      const fee = round2((parseMoney(m[3]) ?? 0) + (parseMoney(m[4]) ?? 0) + (parseMoney(m[5]) ?? 0));
      const balance = parseMoney(m[6]);
      const ref = mbRef || ftRef || shortHash(body);
      return {
        tx: {
          key: baseKey,
          provider: "cbe",
          external_ref: `cbe:${ref}`,
          tx_date: txDate,
          tx_time: txTime,
          direction: "out",
          amount,
          fee,
          fee_estimated: false,
          reported_balance: balance,
          category_slug: "debit-unknown-recipient",
          counterparty: "",
          description: `CBE debit (${ref})`,
          is_internal_transfer: false,
          needs_review: true,
          is_atm_cashout: false,
          tags: ["sms", "cbe"],
          raw_message: chunk.raw,
          template: "cbe_debit_mb",
        },
      };
    }
  }

  // 4. Core / Branch / ATM Debit (e.g. `has been debited with ETB 4016.8 including Service charge ETB14.00 ETB0.70 and VAT(15%) ETB2.10`)
  {
    const m = body.match(
      /Account\s+(\S+)\s+has been debited with\s+ETB\s*([\d,]+(?:\.\d{1,2})?)(?:\s+including Service charge\s*ETB\s*([\d,.]+)\s+ETB\s*([\d,.]+)\s+and VAT\(15%\)\s*(?:ETB\s*([\d,.]+))?)?[\s\S]*?Current Balance is\s+ETB\s*([\d,]+(?:\.\d{1,2})?)/i,
    );
    if (m) {
      const totalDebited = parseMoney(m[2]) ?? 0;
      const fee = round2((parseMoney(m[3]) ?? 0) + (parseMoney(m[4]) ?? 0) + (parseMoney(m[5]) ?? 0));
      const amount = fee > 0 && fee < totalDebited ? round2(totalDebited - fee) : totalDebited;
      const balance = parseMoney(m[6]);
      const ref = ftRef || mbRef || shortHash(`${txDate}:${txTime}:${totalDebited}:${balance}`);
      return {
        tx: {
          key: baseKey,
          provider: "cbe",
          external_ref: `cbe:${ref}`,
          tx_date: txDate,
          tx_time: txTime,
          direction: "out",
          amount,
          fee,
          fee_estimated: false,
          reported_balance: balance,
          category_slug: "debit-unknown-recipient",
          counterparty: "",
          description: `CBE debit (${ref})`,
          is_internal_transfer: false,
          needs_review: true,
          is_atm_cashout: false,
          tags: ["sms", "cbe"],
          raw_message: chunk.raw,
          template: "cbe_debit_core",
        },
      };
    }
  }

  // 5. Core / Branch Credit
  {
    const m = body.match(
      /Account\s+(\S+)\s+has been credited with\s+ETB\s*([\d,]+(?:\.\d{1,2})?)[\s\S]*?Current Balance is\s+ETB\s*([\d,]+(?:\.\d{1,2})?)/i,
    );
    if (m) {
      const amount = parseMoney(m[2]) ?? 0;
      const balance = parseMoney(m[3]);
      const ref = ftRef || mbRef || shortHash(`${txDate}:${txTime}:${amount}:${balance}`);
      return {
        tx: {
          key: baseKey,
          provider: "cbe",
          external_ref: `cbe:${ref}`,
          tx_date: txDate,
          tx_time: txTime,
          direction: "in",
          amount,
          fee: 0,
          fee_estimated: false,
          reported_balance: balance,
          category_slug: "deposit-unknown-sender",
          counterparty: "",
          description: `CBE deposit (${ref})`,
          is_internal_transfer: false,
          needs_review: true,
          is_atm_cashout: false,
          tags: ["sms", "cbe"],
          raw_message: chunk.raw,
          template: "cbe_credit_core",
        },
      };
    }
  }

  return { skip: "Unrecognized CBE message" };
}

/**
 * Parse one or more SMS exports/snippets across Telebirr, CBE, and Siinqee.
 * Can be called multiple times (e.g. one file per bank) or with combined text.
 */
export function parseFinanceSms(rawText: string, providerHint: SmsProviderHint = "auto"): SmsParseResult {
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

    if (provider === "telebirr") {
      const res = parseTelebirrMessage(chunk, i);
      if (res.tx) {
        providersSet.add("telebirr");
        transactions.push(res.tx);
      } else {
        skipped.push({
          provider: "telebirr",
          reason: res.skip ?? "Skipped",
          preview: chunk.body.replace(/\s+/g, " ").slice(0, 90),
          raw_message: chunk.raw,
        });
      }
      continue;
    }

    if (provider === "cbe") {
      const res = parseCbeMessage(chunk, i);
      if (res.tx) {
        providersSet.add("cbe");
        transactions.push(res.tx);
      } else {
        skipped.push({
          provider: "cbe",
          reason: res.skip ?? "Skipped",
          preview: chunk.body.replace(/\s+/g, " ").slice(0, 90),
          raw_message: chunk.raw,
        });
      }
      continue;
    }

    if (provider === "siinqee") {
      const res = parseSiinqeeMessage(chunk, i);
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
        providersSet.add("siinqee");
        transactions.push(res.tx);
      } else {
        skipped.push({
          provider: "siinqee",
          reason: res.skip ?? "Skipped",
          preview: chunk.body.replace(/\s+/g, " ").slice(0, 90),
          raw_message: chunk.raw,
        });
      }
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
