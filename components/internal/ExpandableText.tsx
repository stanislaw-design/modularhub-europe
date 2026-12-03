"use client";

import { useState } from "react";

// Długi tekst (zakres, plan płatności) zwinięty do kilku linii z przyciskiem rozwinięcia.
// Przycisk pojawia się tylko, gdy tekst ma więcej linii albo znaków niż mieści się po zwinięciu.
export function ExpandableText({ text, lines = 6 }: { text: string; lines?: number }) {
  const [expanded, setExpanded] = useState(false);
  const isLong = text.split("\n").length > lines || text.length > lines * 80;

  return (
    <div className="flex flex-col items-start gap-brand-1">
      <p
        className="whitespace-pre-line break-words"
        style={!expanded && isLong ? { display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: lines, overflow: "hidden" } : undefined}
      >
        {text}
      </p>
      {isLong && (
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
          className="text-data font-medium text-brand-technical-graphite underline underline-offset-2 hover:text-brand-foundation-navy"
        >
          {expanded ? "Zwiń" : "Pokaż całość"}
        </button>
      )}
    </div>
  );
}
