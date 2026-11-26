"use client";

import { ImageOff } from "lucide-react";
import { useState } from "react";

interface InspirationThumbnailProps {
  src: string | null;
  // Pusty, gdy obok jest już nazwa modelu (obrazek tylko ilustruje).
  alt?: string;
  className?: string;
}

// Spec 0092 AC-15: zdjęcie inspiracji to adres zapisany przy wysyłce. Może przestać działać
// (produkt i jego pliki usunięte z R2), więc przy błędzie albo braku adresu pokazujemy grafikę
// zastępczą, nigdy pękniętego obrazka. Zwykły <img>: mała miniatura z R2 bez optymalizacji
// Vercela, jak kafelki w ProjectInteriorStyles (spec 0081 AC-9).
export function InspirationThumbnail({ src, alt = "", className = "size-16" }: InspirationThumbnailProps) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <span
        aria-hidden="true"
        data-testid="inspiration-fallback"
        className={`flex shrink-0 items-center justify-center rounded-data border border-current/20 bg-current/5 opacity-70 ${className}`}
      >
        <ImageOff className="size-5" />
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- miniatura z R2 bez optymalizacji Vercela, z własną grafiką zastępczą
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={`shrink-0 rounded-data object-cover ${className}`}
    />
  );
}
