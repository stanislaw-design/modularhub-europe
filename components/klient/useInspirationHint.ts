"use client";

import { useEffect } from "react";

// Spec 0090 AC-6: dozwolone są tylko strony produktu (dowolnej rodziny) w bieżącym
// języku albo strona ekranów komercyjnych. Inne ścieżki, pełne adresy i obce strony
// są ignorowane, żeby do uwag nie trafił obcy link.
const PRODUCT_PATH = /^\/([a-z]{2})\/(project|sauna|outdoor-kitchen|outdoor-tv)\/[a-z0-9-]+$/;
const COMMERCIAL_DISPLAYS_PATH = /^\/([a-z]{2})\/commercial-displays$/;

export function parseInspirationPath(raw: string | null, locale: string): string | null {
  if (!raw) return null;
  const match = PRODUCT_PATH.exec(raw) ?? COMMERCIAL_DISPLAYS_PATH.exec(raw);
  if (!match || match[1] !== locale) return null;
  return raw;
}

// Strona /project-request jest statyczna, więc parametr czytamy po zamontowaniu,
// ten sam wzorzec co useCountryHint (bez różnic przy hydracji). Linijka trafia do
// uwag tylko wtedy, gdy pole jest puste: tekst wpisany przez inwestora zostaje.
export function useInspirationHint(
  locale: string,
  formatLine: (url: string) => string,
  setNote: (update: (current: string) => string) => void,
) {
  useEffect(() => {
    const path = parseInspirationPath(new URLSearchParams(window.location.search).get("inspiration"), locale);
    if (!path) return;
    const line = formatLine(`${window.location.origin}${path}`);
    setNote((current) => (current.trim().length > 0 ? current : line));
    // formatLine pochodzi z tłumaczeń i jest stabilny dla danego języka.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale, setNote]);
}
