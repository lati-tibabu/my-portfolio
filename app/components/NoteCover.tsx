"use client";

import Image from "next/image";
import { useState } from "react";
import ImageLightbox from "./ImageLightbox";

export default function NoteCover({ src, title }: { src: string; title: string }) {
  const [open, setOpen] = useState(false);
  const alt = `Cover for ${title}`;

  return (
    <div className="article-cover mt-8">
      <div className="rounded-2xl">
        <button
          type="button"
          aria-label={`Enlarge cover for ${title}`}
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
          className="relative block aspect-video w-full cursor-zoom-in overflow-hidden rounded-[inherit] border border-[var(--color-surface-border)] bg-[var(--color-surface-container-low)] focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[var(--color-on-surface)]"
        >
          <Image src={src} alt={alt} fill unoptimized loading="eager" referrerPolicy="no-referrer" className="object-cover" />
        </button>
      </div>
      <ImageLightbox image={open ? { src, alt } : null} onClose={() => setOpen(false)} />
    </div>
  );
}
