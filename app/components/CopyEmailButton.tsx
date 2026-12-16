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
      className={`group inline-flex items-center gap-2 rounded-full bg-[var(--color-surface-container-lowest)] px-4 py-1.5 text-xs font-medium text-[var(--color-on-surface)] transition-all duration-150 hover:bg-[var(--color-surface-container-low)] active:scale-95 ${className}`}
    >
      <span className="font-mono">{email}</span>
      <span
        aria-hidden
        className="inline-flex items-center text-[var(--color-on-surface-variant)] group-hover:text-[var(--color-on-surface)]"
      >
        {copied ? (
          <FiCheck size={14} className="text-emerald-600 dark:text-emerald-400" />
        ) : (
          <FiCopy size={14} />
        )}
      </span>
      <span role="status" className="sr-only">{copied ? "Copied" : ""}</span>
    </button>
  );
}

