"use client";

import type { ReactNode } from "react";

export type PillTone = "success" | "neutral" | "warning" | "info";

export type StatusPillProps = {
  tone?: PillTone;
  children: ReactNode;
  className?: string;
};

const toneClass: Record<PillTone, string> = {
  success: "pw-badge-ok",
  neutral: "",
  warning: "pw-badge-warn",
  info: "pw-badge-solid",
};

export default function StatusPill({
  tone = "neutral",
  children,
  className = "",
}: StatusPillProps) {
  return (
    <span
      className={`pw-badge ${toneClass[tone]} ${className}`}
    >
      {children}
    </span>
  );
}