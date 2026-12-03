import { ArrowRight, Images, PencilRuler } from "lucide-react";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import type { EntryDoorLocation } from "@/lib/observability/analytics-client";

interface EntryDoorsProps {
  locale: string;
  /** Do zdarzenia `entry_door_selected` (spec 0090 AC-20). */
  location: EntryDoorLocation;
}

// Spec 0090 AC-1: dwoje drzwi zamiast karty wyszukiwania. "Mam projekt" prowadzi
// prosto do zapytania, "Szukam pomysłu" na ścianę inspiracji. Te same drzwi
// zamykają stronę (AC-2), więc komponent stoi zawsze na ciemnym tle (zdjęcie hero
// albo pas v5-night); v5-night, v5-paper i amber nie odwracają się w trybie ciemnym.
// Klik liczy AnalyticsTracker z atrybutów data, bez onClick w komponencie serwerowym.
export async function EntryDoors({ locale, location }: EntryDoorsProps) {
  const t = await getTranslations("EntryDoors");
  const doors = [
    {
      door: "project",
      href: `/${locale}/project-request`,
      icon: PencilRuler,
      className:
        "bg-brand-v5-amber text-brand-v5-amber-foreground shadow-[0_18px_40px_-18px_rgba(0,0,0,0.7)] hover:bg-brand-v5-amber-strong",
      iconClass: "bg-brand-v5-amber-foreground/10",
      descriptionClass: "text-brand-v5-amber-foreground/75",
    },
    {
      door: "idea",
      // Spec 0092 AC-1: „Szukam pomysłu” otwiera „Co planujesz?” w kreatorze.
      href: `/${locale}/project-request?door=idea`,
      icon: Images,
      className:
        "border border-brand-v5-paper/25 bg-brand-v5-night/45 text-brand-v5-paper backdrop-blur-md hover:border-brand-v5-paper/50 hover:bg-brand-v5-night/65",
      iconClass: "bg-brand-v5-paper/10",
      descriptionClass: "text-brand-v5-paper/70",
    },
  ] as const;

  // Compact horizontal doors: icon badge, title + one line of context, arrow.
  // They read as two clear choices under the heading instead of competing
  // with it as two large colour blocks.
  return (
    <ul className="grid w-full grid-cols-1 gap-brand-2 sm:grid-cols-2 sm:gap-brand-3">
      {doors.map(({ door, href, icon: Icon, className, iconClass, descriptionClass }) => (
        <li key={door} className="flex">
          <Link
            href={href}
            data-entry-door={door}
            data-entry-location={location}
            className={`focus-ring group flex w-full items-center gap-brand-3 rounded-v5-panel p-brand-3 text-left transition-[background-color,border-color,transform] duration-200 hover:-translate-y-0.5 motion-reduce:hover:translate-y-0 ${className}`}
          >
            <span className={`flex size-11 shrink-0 items-center justify-center rounded-full ${iconClass}`}>
              <Icon className="size-5" aria-hidden="true" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="font-display text-[1.1875rem] leading-tight font-bold tracking-tight">
                {t(`${door}.title`)}
              </span>
              <span className={`text-data ${descriptionClass}`}>{t(`${door}.description`)}</span>
            </span>
            <ArrowRight
              className="size-5 shrink-0 transition-transform duration-200 group-hover:translate-x-1"
              aria-hidden="true"
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}
