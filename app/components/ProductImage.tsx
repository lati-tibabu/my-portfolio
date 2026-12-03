"use client";
import Image from "next/image";
import { useState } from "react";
import { FiBox } from "react-icons/fi";

export default function ProductImage({
  src,
  name,
  sizes = "(min-width: 1024px) 400px, 90vw",
}: {
  src?: string;
  name: string;
  sizes?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string>();
  const [loadedSrc, setLoadedSrc] = useState<string>();
  const canLoad = src !== undefined && src.trim().length > 0 && failedSrc !== src && !src.includes("placehold.co");
  const loaded = canLoad && loadedSrc === src;

  return (
    <>
      {!loaded && (
        <div className="flex h-full flex-col items-center justify-center gap-4 p-8 text-center text-[var(--color-electric-blue)]">
          <FiBox size={44} strokeWidth={1} aria-hidden />
          <span className="font-heading text-lg">{name}</span>
        </div>
      )}
      {canLoad && (
        <Image
          src={src}
          alt={`${name} preview`}
          fill
          sizes={sizes}
          className={`object-contain p-3 ${loaded ? "" : "invisible"}`}
          unoptimized
          ref={(image) => {
            if (image?.complete && image.naturalWidth > 0) setLoadedSrc(src);
          }}
          onLoad={() => setLoadedSrc(src)}
          onError={() => setFailedSrc(src)}
        />
      )}
    </>
  );
}
