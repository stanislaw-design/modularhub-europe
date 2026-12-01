"use client";

import { ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";

interface FilterSelectProps {
  label: string;
  // Adres wybranej teraz opcji. Opcje to gotowe adresy listy, więc filtr zostaje w parametrach URL.
  value: string;
  options: { href: string; label: string }[];
}

// Filtr listy jako rozwijana lista: kilka filtrów mieści się w jednej linii. Wybrana opcja
// inna niż pierwsza ("Wszystkie") dostaje ciemniejszą ramkę, żeby było widać, że coś zawęża.
export function FilterSelect({ label, value, options }: FilterSelectProps) {
  const router = useRouter();
  const narrowed = value !== options[0]?.href;

  return (
    <label className="flex items-center gap-brand-2">
      <span className="text-label font-medium uppercase tracking-[0.08em] text-brand-technical-graphite">{label}</span>
      <span className="relative inline-flex">
        <select
          key={value}
          defaultValue={value}
          onChange={(event) => router.push(event.target.value)}
          className={`focus-ring h-10 appearance-none rounded-data border bg-brand-warm-white pr-10 pl-brand-3 text-data font-medium text-brand-foundation-navy ${
            narrowed ? "border-brand-foundation-navy" : "border-brand-steel"
          }`}
        >
          {options.map((option) => (
            <option key={option.href} value={option.href}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2" />
      </span>
    </label>
  );
}
