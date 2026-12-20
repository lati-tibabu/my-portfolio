"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { FiArrowRight, FiLoader } from "react-icons/fi";

export default function PersonalHubLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  const [opening, setOpening] = useState(false);

  return (
    <Link
      href={href}
      onClick={() => setOpening(true)}
      aria-busy={opening || undefined}
      className={`pw-hub-tile${opening ? " pw-hub-tile-loading" : ""}`}
    >
      {children}
      <span className="pw-hub-arrow" aria-hidden="true">
        {opening ? <FiLoader size={16} className="pw-spin" /> : <FiArrowRight size={17} />}
      </span>
    </Link>
  );
}
