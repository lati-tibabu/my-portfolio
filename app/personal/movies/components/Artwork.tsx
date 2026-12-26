"use client";

import Image from "next/image";
import { useState } from "react";
import { FiFilm } from "react-icons/fi";

function canOptimize(source: string) {
  const url = new URL(source);
  return url.hostname === "s6.imgcdn.dev" && !url.port;
}

function ArtworkImage({ source, priority, sizes }: { source: string; priority: boolean; sizes: string }) {
  const [unoptimized, setUnoptimized] = useState(() => !canOptimize(source));
  const [failed, setFailed] = useState(false);

  if (failed) return <FiFilm aria-hidden="true" />;
  return (
    <Image src={source} alt="" fill unoptimized={unoptimized} priority={priority} sizes={sizes}
      referrerPolicy="no-referrer" onError={() => {
        if (unoptimized) setFailed(true);
        else setUnoptimized(true);
      }} />
  );
}

export default function Artwork({ source, className = "", priority = false, sizes = "(max-width: 680px) 45vw, 200px" }: {
  source?: string | null;
  className?: string;
  priority?: boolean;
  sizes?: string;
}) {
  let url: URL | undefined;
  try {
    if (source) url = new URL(source);
  } catch {
    // Older entries may contain invalid artwork URLs.
  }
  const valid = url?.protocol === "https:" && !url.username && !url.password;
  return (
    <div className={`movie-artwork ${className}`}>
      {url && valid ? (
        <ArtworkImage key={url.href} source={url.href} priority={priority} sizes={sizes} />
      ) : <FiFilm aria-hidden="true" />}
    </div>
  );
}
