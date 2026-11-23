import type { ReactNode } from "react";

// Spec 0091 AC-7: w treści poradników **pogrubienie** oznacza nazwę z panelu (przycisk, pole,
// pozycja menu). Zwykły podział po `**`, bez HTML z danych, więc nic nie trzeba sanitizować.
export function HelpRichText({ text }: { text: string }): ReactNode {
  const parts = text.split("**");
  return parts.map((part, index) =>
    index % 2 === 1 ? (
      <strong key={index} className="font-semibold">
        {part}
      </strong>
    ) : (
      part
    ),
  );
}
