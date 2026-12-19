"use client";

import { useState } from "react";
import { FiExternalLink, FiPlay } from "react-icons/fi";
import { getTrailerEmbed } from "../../../lib/movies/model";

export default function Trailer({ url, title }: { url: string; title: string }) {
  const [playing, setPlaying] = useState(false);
  const embed = getTrailerEmbed(url);
  if (!/^https:\/\//i.test(url)) return null;

  if (playing && embed) {
    return <iframe className="movie-trailer" src={embed} title={`${title} trailer`} allow="fullscreen; encrypted-media; picture-in-picture" allowFullScreen />;
  }

  if (embed) {
    return <button type="button" className="movie-button movie-button-primary" onClick={() => setPlaying(true)}><FiPlay aria-hidden="true" /> Play trailer</button>;
  }

  return <a className="movie-button movie-button-primary" href={url} target="_blank" rel="noopener noreferrer"><FiExternalLink aria-hidden="true" /> Open trailer</a>;
}
