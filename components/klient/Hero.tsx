import { FileText, SendHorizontal, ShieldCheck } from "lucide-react";
import { getTranslations } from "next-intl/server";
import Image from "next/image";
import type { ReactNode } from "react";
import { Container } from "@/components/ui";

interface HeroProps {
  children?: ReactNode;
}

// Full-bleed photo background, content anchored bottom-left under a
// transparent overlay header (SiteHeader's isHomeRoute branch) — supersedes
// spec 0015 AC-2/AC-13's "single column, no photo, centered" decision, see
// spec 0025. No dark scrim over the photo (deliberately dropped, not a TEMP
// state — legibility relies on the heading's own text-shadow instead).
// Update: a soft directional scrim was added below after the design review
// (heading sat on a busy part of the photo); left padding now matches the
// header and the sections below (3%) instead of the old 1%.
// -mt-brand-5 fully cancels RouteShell's pt-brand-5 (not just partially, like
// the old -mt-brand-4 did against the previously in-flow sticky header) so
// the photo reaches the true top of the viewport — SiteHeader now floats
// over it via fixed positioning instead of occupying layout space.
export async function Hero({ children }: HeroProps) {
  const t = await getTranslations("Hero");
  const trustBadges = [
    { icon: ShieldCheck, label: t("trustVerified") },
    // Spec 0090: bez cen i bez oceny zgodności, więc odznaki mówią o samym procesie.
    { icon: SendHorizontal, label: t("trustOneRequest") },
    { icon: FileText, label: t("trustSummary") },
  ];

  return (
    <section className="full-bleed -mt-brand-5 relative isolate flex min-h-[640px] flex-col justify-end overflow-hidden pt-24 pb-brand-6 text-brand-v4-surface lg:min-h-[760px] lg:pb-brand-8">
      <Image
        src="/images/hero/klient-hero-bg.webp"
        alt=""
        fill
        priority
        sizes="100vw"
        className="-z-10 object-cover"
      />
      <Container className="mx-0 flex max-w-none flex-col items-start gap-brand-5 px-10 text-left">
        {/* hero-heading-mask (globals.css) clips only for the entrance's
            duration, then reverts to visible — so descenders/diacritics/the
            underline are never clipped once the heading settles. */}
        <div className="hero-heading-mask">
          <h1 className="hero-heading-in font-display text-balance sm:whitespace-nowrap text-[clamp(1.75rem,4.6vw,5.25rem)] leading-[0.97] font-bold tracking-[-0.04em] text-brand-v4-surface [text-shadow:0_2px_12px_rgba(0,0,0,0.35)]">
            {t("headingLine1")}{" "}
            <span className="hero-underline">{t("headingUnderline1")}</span>{" "}
            {t("headingLine2")}{" "}
            <span className="hero-underline">{t("headingUnderline2")}</span>
          </h1>
        </div>
        {children ? <div className="w-full max-w-3xl">{children}</div> : null}
        <div className="flex flex-col items-start gap-brand-2">
          <p className="max-w-[46ch] text-body-l text-brand-v4-mist">{t("subheading")}</p>
          <ul className="flex flex-col items-start gap-brand-2 sm:flex-row sm:flex-wrap sm:gap-brand-4">
            {trustBadges.map(({ icon: Icon, label }) => (
              <li
                key={label}
                className="flex items-center gap-brand-1 text-data font-medium text-brand-v4-surface"
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                {label}
              </li>
            ))}
          </ul>
        </div>
      </Container>
      {/* Soft scrim on the text side + bottom only: keeps the heading and USP
          legible over the busy terrace/trees without darkening the pool. */}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,rgba(0,0,0,0.65)_0%,rgba(0,0,0,0.25)_45%,transparent_70%),linear-gradient(to_right,rgba(0,0,0,0.45)_0%,transparent_60%)]"
      />
      {/* Sentinel FloatingRequestButton observes to know when the hero has
          scrolled out of view — a plain marker rather than watching Hero's
          own root, so its visibility threshold doesn't shift if Hero's
          height/padding changes later. */}
      <div id="hero-end" aria-hidden="true" className="absolute right-0 bottom-0 left-0 h-px" />
    </section>
  );
}
