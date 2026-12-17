"use client";

import DialogModal from "./DialogModal";

export type LightboxImage = { src: string; alt: string };

export default function ImageLightbox({ image, onClose }: { image: LightboxImage | null; onClose: () => void }) {
  return (
    <div className="print:hidden">
      <DialogModal isOpen={image !== null} onClose={onClose} label={image?.alt || "Image preview"}>
        {image && (
          <figure>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={image.src}
              alt={image.alt}
              referrerPolicy="no-referrer"
              className="mx-auto max-h-[78dvh] w-full rounded-md object-contain"
            />
            {image.alt && <figcaption className="mt-2 text-center text-sm">{image.alt}</figcaption>}
          </figure>
        )}
      </DialogModal>
    </div>
  );
}
