/** The account's logo, or a dot in its colour when it has none. */
export default function AccountLogo({
  account,
  size = 18,
}: {
  account: { logo_url?: string | null; color?: string } | undefined | null;
  size?: number;
}) {
  if (!account?.logo_url) {
    return <span className="fin-dot" style={{ background: account?.color ?? "#767676" }} />;
  }
  return (
    // Content-hashed and cached forever by the browser; next/image would add nothing.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={account.logo_url}
      alt=""
      width={size}
      height={size}
      decoding="async"
      className="fin-logo"
    />
  );
}

const MAX_LENGTH = 12000;

/** Shrink any image to a small square data URI that fits the database limit. */
export async function shrinkLogo(file: File): Promise<string> {
  const image = await createImageBitmap(file).catch(() => {
    throw new Error("That file is not an image.");
  });
  for (const size of [64, 48, 32]) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const scale = Math.min(size / image.width, size / image.height);
    const width = image.width * scale;
    const height = image.height * scale;
    canvas.getContext("2d")!.drawImage(image, (size - width) / 2, (size - height) / 2, width, height);
    for (const type of ["image/png", "image/webp"]) {
      const uri = canvas.toDataURL(type, 0.85);
      if (uri.startsWith(`data:${type}`) && uri.length <= MAX_LENGTH) return uri;
    }
  }
  throw new Error("Could not make that image small enough.");
}
