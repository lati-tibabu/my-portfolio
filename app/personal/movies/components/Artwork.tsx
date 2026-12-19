import Image from "next/image";
import { FiFilm } from "react-icons/fi";

export default function Artwork({ source, className = "", priority = false }: {
  source?: string | null;
  className?: string;
  priority?: boolean;
}) {
  const url = source && /^https:\/\//i.test(source) ? source : null;
  return (
    <div className={`movie-artwork ${className}`}>
      {url ? (
        <Image src={url} alt="" fill unoptimized priority={priority} referrerPolicy="no-referrer" sizes="(max-width: 640px) 50vw, 320px" />
      ) : <FiFilm aria-hidden="true" />}
    </div>
  );
}
