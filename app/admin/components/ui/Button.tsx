"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "secondary" | "danger" | "ghost";
type Size = "sm" | "md";

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  children: ReactNode;
};

const variantClass: Record<Variant, string> = {
  primary: "pw-btn-primary",
  secondary: "",
  danger: "text-[var(--color-error)] hover:bg-[var(--cd-error-container)]",
  ghost: "border-transparent bg-transparent text-[var(--color-on-surface-variant)]",
};

export default function Button({
  variant = "secondary",
  size = "md",
  className = "",
  children,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`pw-btn ${variantClass[variant]} ${size === "sm" ? "pw-btn-sm" : ""} disabled:pointer-events-none disabled:opacity-60 ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}