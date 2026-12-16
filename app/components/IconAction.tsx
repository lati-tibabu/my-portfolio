import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";

const base =
  "group relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--color-surface-border)] text-base transition hover:bg-[var(--color-surface-container-low)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60";

function Tip({ label }: { label: string }) {
  return (
    <span
      role="tooltip"
      className="pointer-events-none absolute left-1/2 top-full z-20 mt-2 -translate-x-1/2 whitespace-nowrap rounded-md bg-[var(--color-on-surface)] px-2 py-1 text-[11px] font-medium text-[var(--color-surface)] opacity-0 shadow transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
    >
      {label}
    </span>
  );
}

type Props = {
  label: string;
  children: ReactNode;
  danger?: boolean;
  className?: string;
};

export function IconButton({
  label,
  children,
  danger,
  className = "",
  ...rest
}: Props & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "className">) {
  return (
    <button
      type="button"
      aria-label={label}
      {...rest}
      className={`${base} ${danger ? "text-[var(--color-error)]" : ""} ${className}`}
    >
      {children}
      <Tip label={label} />
    </button>
  );
}

export function IconLink({ label, href, children }: { label: string; href: string; children: ReactNode }) {
  return (
    <Link href={href} aria-label={label} className={base}>
      {children}
      <Tip label={label} />
    </Link>
  );
}
