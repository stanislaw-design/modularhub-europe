import { getTranslations } from "next-intl/server";
import Image from "next/image";
import { EntryDoors } from "./EntryDoors";

// Spec 0090 AC-2: zamknięcie strony głównej z tymi samymi dwojgiem drzwi co hero.
// Stały ciemny pas (v5-night nie odwraca się w trybie ciemnym), więc drzwi wyglądają
// tak samo jak na zdjęciu w hero.
export async function ClosingDoors({ locale }: { locale: string }) {
  const t = await getTranslations("ClosingDoors");
  return (
    <section className="full-bleed relative isolate overflow-hidden bg-brand-v5-night py-brand-7 text-brand-v5-paper">
      <Image
        src="/images/houses/golden-hour/karpaty-ridge-72.webp"
        alt=""
        fill
        sizes="100vw"
        className="-z-10 object-cover opacity-25"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-gradient-to-r from-brand-v5-night via-brand-v5-night/85 to-brand-v5-night/40"
      />
      <div className="mx-auto grid max-w-[2000px] grid-cols-1 gap-brand-5 px-[3%] lg:grid-cols-12 lg:items-end">
        <div className="flex flex-col gap-brand-2 lg:col-span-5">
          <h2 className="font-display text-h2 font-bold text-balance">{t("heading")}</h2>
          <p className="max-w-[48ch] text-body-l text-brand-v5-paper/75">{t("body")}</p>
        </div>
        <div className="lg:col-span-7">
          <EntryDoors locale={locale} location="closing" />
        </div>
      </div>
    </section>
  );
}
