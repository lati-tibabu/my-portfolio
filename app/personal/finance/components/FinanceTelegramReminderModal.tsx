"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FiCheck, FiCopy, FiExternalLink, FiSend, FiX } from "react-icons/fi";
import { formatMoney } from "../../../lib/personal/financeModel";
import type { ReceivableComputed } from "../../../lib/personal/financeReceivablesModel";
import { saveReceivableTelegramAction, sendTelegramReminderAction } from "../upgradesActions";

type TemplateId = "en_friendly" | "en_direct" | "om" | "am";

const PAYMENT_INFO_KEY = "fin-telegram-payment-info";

function buildMessage({
  item,
  template,
  includeReason,
  includePaymentInfo,
  paymentInfo,
}: {
  item: ReceivableComputed;
  template: TemplateId;
  includeReason: boolean;
  includePaymentInfo: boolean;
  paymentInfo: string;
}): string {
  const firstName = item.person.trim().split(/\s+/)[0] || item.person.trim();
  const amt = `${item.currency} ${formatMoney(item.remaining)}`;
  const reasonPart = includeReason && item.reason.trim() ? ` (${item.reason.trim()})` : "";
  const overduePart =
    item.is_overdue && item.due_date ? ` It was due on ${item.due_date}.` : "";
  const payPart =
    includePaymentInfo && paymentInfo.trim() ? `\n\nYou can send it to: ${paymentInfo.trim()}` : "";

  switch (template) {
    case "en_direct":
      return `Hi ${firstName}, friendly reminder that ${amt}${reasonPart} is still open.${overduePart} Please let me know when you can send it over. Thanks!${payPart}`;
    case "om":
      return `Akkam ${firstName}? Yaadachiisa salphaa: qarshiin ${amt}${reasonPart} na biraa qabdan ammallee hin deebine. Yeroo siif mijatu naaf ergi, galatoomi!${includePaymentInfo && paymentInfo.trim() ? `\n\nKana irratti erguu dandeessa: ${paymentInfo.trim()}` : ""}`;
    case "am":
      return `ሰላም ${firstName}፣ ቀላል ማስታወሻ፦ ${amt}${reasonPart} ገና አልተመለሰም። ሲመችህ/ሽ ብትልክልኝ አመሰግናለሁ!${includePaymentInfo && paymentInfo.trim() ? `\n\nመላኪያ: ${paymentInfo.trim()}` : ""}`;
    case "en_friendly":
    default:
      return `Hey ${firstName}! Hope you're doing well 🙂 Just a quick reminder about the ${amt}${reasonPart} whenever you get a chance.${overduePart} Thanks so much!${payPart}`;
  }
}

function buildTelegramUrl(handle: string, message: string): string {
  const encoded = encodeURIComponent(message);
  const cleaned = handle.trim().replace(/^https?:\/\/t\.me\//i, "").replace(/\/+$/, "");
  if (!cleaned) {
    // Lets the user pick any Telegram chat directly with the message pre-filled
    return `https://t.me/share/url?url=%20&text=${encoded}`;
  }
  const username = cleaned.startsWith("@") ? cleaned.slice(1) : cleaned;
  // Support phone numbers like +2519... or 2519...
  if (/^\+?\d{9,15}$/.test(username)) {
    const phone = username.startsWith("+") ? username : `+${username}`;
    return `https://t.me/${phone}?text=${encoded}`;
  }
  return `https://t.me/${encodeURIComponent(username)}?text=${encoded}`;
}

export default function FinanceTelegramReminderModal({
  item,
  botConfigured,
  onClose,
  onNotify,
}: {
  item: ReceivableComputed | null;
  botConfigured: boolean;
  onClose: () => void;
  onNotify: (msg: string) => void;
}) {
  const router = useRouter();
  const [template, setTemplate] = useState<TemplateId>("en_friendly");
  const [handle, setHandle] = useState("");
  const [chatId, setChatId] = useState("");
  const [includeReason, setIncludeReason] = useState(true);
  const [includePaymentInfo, setIncludePaymentInfo] = useState(false);
  const [paymentInfo, setPaymentInfo] = useState("");
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    try {
      const saved = localStorage.getItem(PAYMENT_INFO_KEY) ?? "";
      if (saved) setPaymentInfo(saved);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (!item) return;
    setHandle(item.telegram_handle ?? "");
    setChatId(item.telegram_chat_id ?? "");
    setError(null);
    setCopied(false);
    setMessage(
      buildMessage({
        item,
        template,
        includeReason,
        includePaymentInfo,
        paymentInfo,
      }),
    );
    // Only reset inputs when switching receivable item
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.id]);

  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [item, onClose]);

  const telegramUrl = useMemo(() => buildTelegramUrl(handle, message), [handle, message]);

  if (!item) return null;

  const regenerate = (patch: {
    template?: TemplateId;
    includeReason?: boolean;
    includePaymentInfo?: boolean;
    paymentInfo?: string;
  }) => {
    const nextTemplate = patch.template ?? template;
    const nextReason = patch.includeReason ?? includeReason;
    const nextIncludePay = patch.includePaymentInfo ?? includePaymentInfo;
    const nextPayInfo = patch.paymentInfo ?? paymentInfo;
    if (patch.template !== undefined) setTemplate(nextTemplate);
    if (patch.includeReason !== undefined) setIncludeReason(nextReason);
    if (patch.includePaymentInfo !== undefined) setIncludePaymentInfo(nextIncludePay);
    if (patch.paymentInfo !== undefined) {
      setPaymentInfo(nextPayInfo);
      try {
        localStorage.setItem(PAYMENT_INFO_KEY, nextPayInfo);
      } catch {
        // ignore
      }
    }
    setMessage(
      buildMessage({
        item,
        template: nextTemplate,
        includeReason: nextReason,
        includePaymentInfo: nextIncludePay,
        paymentInfo: nextPayInfo,
      }),
    );
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      onNotify("Reminder copied.");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Could not copy automatically — select the text and copy.");
    }
  };

  const handleSaveContact = () => {
    setError(null);
    startTransition(async () => {
      const res = await saveReceivableTelegramAction(item.id, {
        telegram_handle: handle || null,
        telegram_chat_id: chatId || null,
      });
      if (res.error) setError(res.error);
      else {
        onNotify(res.message ?? "Saved.");
        router.refresh();
      }
    });
  };

  const handleSendViaBot = () => {
    setError(null);
    startTransition(async () => {
      const res = await sendTelegramReminderAction({ chatId, message });
      if (res.error) setError(res.error);
      else {
        onNotify(res.message ?? "Sent on Telegram!");
        onClose();
      }
    });
  };

  return (
    <div className="fin-modal-backdrop" role="dialog" aria-modal="true" aria-label="Send Telegram reminder" onClick={onClose}>
      <div className="fin-modal" onClick={(e) => e.stopPropagation()}>
        <div className="fin-modal-head">
          <div>
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <FiSend size={17} aria-hidden="true" /> Remind {item.person} on Telegram
            </h2>
            <p className="pw-meta mt-0.5">
              Remaining: <strong>{item.currency} {formatMoney(item.remaining)}</strong>
              {item.reason ? ` · ${item.reason}` : ""}
            </p>
          </div>
          <button type="button" className="fin-icon-btn" onClick={onClose} aria-label="Close">
            <FiX size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="fin-modal-body space-y-3.5">
          {/* Recipient Handle */}
          <div className="flex items-end gap-2">
            <label className="pw-label flex-1">
              Telegram @username or phone (optional)
              <input
                type="text"
                className="pw-input"
                placeholder="@username or +2519..."
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
              />
            </label>
            <button type="button" className="pw-btn py-2" disabled={pending} onClick={handleSaveContact}>
              Save
            </button>
          </div>
          <p className="pw-meta text-xs -mt-2">
            Leave blank to pick the chat directly inside Telegram with the message ready to send.
          </p>

          {/* Language / Tone Templates */}
          <div className="fin-pills" role="group" aria-label="Message template">
            {(
              [
                ["en_friendly", "EN · Friendly"],
                ["en_direct", "EN · Direct"],
                ["om", "Afaan Oromo"],
                ["am", "አማርኛ"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className="fin-pill"
                aria-pressed={template === id}
                onClick={() => regenerate({ template: id })}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Message Editor */}
          <label className="pw-label">
            Message
            <textarea
              className="pw-textarea min-h-[120px]"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </label>

          {/* Toggles */}
          <div className="flex flex-wrap gap-4 text-xs">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={includeReason}
                onChange={(e) => regenerate({ includeReason: e.target.checked })}
              />
              Include reason
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={includePaymentInfo}
                onChange={(e) => regenerate({ includePaymentInfo: e.target.checked })}
              />
              Include my payment info
            </label>
          </div>

          {includePaymentInfo && (
            <label className="pw-label">
              Your telebirr / bank info (remembered locally)
              <input
                type="text"
                className="pw-input"
                placeholder="e.g. telebirr 09xxxxxxxx or CBE 1000..."
                value={paymentInfo}
                onChange={(e) => regenerate({ paymentInfo: e.target.value })}
              />
            </label>
          )}

          {botConfigured && (
            <label className="pw-label">
              Telegram numeric chat ID (for direct Bot send)
              <input
                type="text"
                className="pw-input font-mono text-xs"
                placeholder="e.g. 123456789"
                value={chatId}
                onChange={(e) => setChatId(e.target.value)}
              />
            </label>
          )}

          {error && <p className="text-sm text-[var(--color-error)]" role="alert">{error}</p>}
        </div>

        <div className="fin-modal-foot flex-wrap">
          <button type="button" className="pw-btn" onClick={handleCopy}>
            {copied ? <FiCheck size={14} aria-hidden="true" /> : <FiCopy size={14} aria-hidden="true" />}
            {copied ? "Copied" : "Copy"}
          </button>
          {botConfigured && chatId.trim() && (
            <button type="button" className="pw-btn" disabled={pending} onClick={handleSendViaBot}>
              <FiSend size={14} aria-hidden="true" /> {pending ? "Sending…" : "Send via Bot"}
            </button>
          )}
          <a
            href={telegramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="pw-btn pw-btn-primary"
            onClick={() => onNotify("Opening Telegram…")}
          >
            <FiExternalLink size={14} aria-hidden="true" /> Open in Telegram
          </a>
        </div>
      </div>
    </div>
  );
}
