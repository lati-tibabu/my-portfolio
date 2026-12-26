"use client";

import { useId, useState } from "react";
import type { ReactNode } from "react";
import { FiChevronDown } from "react-icons/fi";

export type FormSectionProps = {
  title: string;
  description?: ReactNode;
  columns?: 1 | 2;
  collapsible?: boolean;
  defaultOpen?: boolean;
  children: ReactNode;
  className?: string;
};

export default function FormSection({
  title,
  description,
  columns = 1,
  collapsible = false,
  defaultOpen = true,
  children,
  className = "",
}: FormSectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();

  return (
    <section className={`studio-form-section ${className}`} aria-labelledby={`${id}-heading`}>
      <header className="studio-form-heading">
        <h2 id={`${id}-heading`} className="pw-section-title">
          {collapsible ? (
            <button
              type="button"
              onClick={() => setOpen((current) => !current)}
              className="studio-form-toggle"
              aria-expanded={open}
              aria-controls={id}
            >
              {title}
              <FiChevronDown aria-hidden />
            </button>
          ) : title}
        </h2>
        {description && <p className="pw-meta">{description}</p>}
      </header>
      <div id={id} hidden={collapsible && !open}>
        <div className={`studio-form-fields ${columns === 2 ? "sm:grid-cols-2" : ""}`}>
          {children}
        </div>
      </div>
    </section>
  );
}
