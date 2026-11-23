import type { MetadataRoute } from "next";
import { cacheLife, cacheTag } from "next/cache";
import { getModularProjects } from "@/lib/data/modularprojects";
import { getSitemapProducts } from "@/lib/data/projects";
import { routing } from "@/lib/i18n/routing";
import { captureError } from "@/lib/observability/errors";
import { resolveProductHref } from "@/lib/product-family-groups";
import { getSiteUrl } from "@/lib/site-url";

// Treść zmienia się wolno, a roboty wołają często: baza jest czytana raz na dobę (spec 0073 AC-13,
// spec 0078 AC-11). Funkcja z cache rzuca błąd bazy, a łapie go wywołujący, więc fallback (same
// stałe strony) nie zostaje zapisany w cache na dobę (spec 0078 AC-12).
async function getCachedSitemapProducts() {
  "use cache";
  cacheLife("days");
  cacheTag("products");
  return getSitemapProducts();
}

// Spec 0090 AC-15: bez /producers i /verified-manufacturers (przekierowane, AC-14).
const PUBLIC_PATHS = ["", "/results", "/sauna", "/project-request", "/contact", "/modularprojects", "/commercial-displays", "/outdoor-kitchen"];

function localizedEntry(
  base: string,
  pathFor: (locale: string) => string,
  lastModified?: Date,
): MetadataRoute.Sitemap {
  const languages = Object.fromEntries(routing.locales.map((code) => [code, `${base}${pathFor(code)}`]));
  return routing.locales.map((locale) => ({
    url: `${base}${pathFor(locale)}`,
    ...(lastModified ? { lastModified } : {}),
    alternates: { languages },
  }));
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = getSiteUrl();
  const staticEntries = PUBLIC_PATHS.flatMap((path) => localizedEntry(base, (locale) => `/${locale}${path}`));
  // Wpisy ModularProjects leżą w kodzie, więc nie zależą od bazy (spec 0076 AC-11).
  const modularProjects = await getModularProjects(routing.defaultLocale);
  const modularProjectEntries = modularProjects.flatMap((project) =>
    localizedEntry(base, (locale) => `/${locale}/modularprojects/${project.slug}`, new Date(project.publishedAt)),
  );
  const fixedEntries = [...staticEntries, ...modularProjectEntries];

  try {
    const products = await getCachedSitemapProducts();
    const productEntries = products.flatMap((item) =>
      localizedEntry(
        base,
        (locale) => resolveProductHref(item.family, item.id, locale, item.slug, item.spaSubcategory),
        item.updatedAt,
      ),
    );
    return [...fixedEntries, ...productEntries];
  } catch (error) {
    // Baza niedostępna (np. limit Neon) nie może dawać 500 dla robotów: oddajemy same stałe strony.
    captureError(error, { area: "sitemap", section: "products" });
    return fixedEntries;
  }
}
