"use client";

import { useState } from "react";
import { FiCheck, FiCopy } from "react-icons/fi";

type CopyEmailButtonProps = {
  email: string;
  className?: string;
};

export default function CopyEmailButton({
  email,
  className = "",
}: CopyEmailButtonProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(email);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.location.href = `mailto:${email}`;
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      aria-label={`Copy ${email} to clipboard`}
      className={`group inline-flex items-center gap-2 rounded-full border border-[var(--color-surface-border)] bg-[var(--color-surface-container-lowest)] px-3.5 py-1.5 text-xs font-medium text-[var(--color-on-surface)] transition-all duration-150 hover:border-[var(--color-on-surface)] active:scale-95 ${className}`}
    >
      <span className="font-mono">{email}</span>
      <span className="inline-flex items-center gap-1 border-l border-[var(--color-surface-border)] pl-2 text-[10px] uppercase tracking-[0.12em] text-[var(--color-on-surface-variant)] group-hover:text-[var(--color-on-surface)]">
        {copied ? (
          <>
            <FiCheck size={12} className="text-emerald-600 dark:text-emerald-400" />
            Copied
          </>
        ) : (
          <>
            <FiCopy size={12} />
            Copy
          </>
        )}
      </span>
    </button>
  );
}

