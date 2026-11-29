"use server";

import { and, eq, inArray, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db/client";
import { product } from "@/lib/db/schema";
import { resolveProductDocumentPhotos } from "@/lib/data/projects";
import type { ProductFamily } from "@/lib/data/types";
import { captureError } from "@/lib/observability";
import { readModelSpecs } from "@/lib/project-request-model-specs";
import type { PositionKind, PositionSubcategory, SpecValues } from "@/lib/project-request-position-specs";

// Spec 0092 kawałek 2: dwa odczyty dla koszyka w przeglądarce. Oba zwracają tylko dane, które i
// tak są publiczne na stronie produktu (nazwa, rodzina, okładka), i tylko dla opublikowanych modeli.

export interface InspirationLookup {
  productId: string;
  family: ProductFamily;
  name: string;
  imageUrl?: string;
}

// Ta sama lista dozwolonych ścieżek co useInspirationHint (spec 0090 AC-6).
const PRODUCT_PATH = /^\/([a-z]{2})\/(project|sauna|outdoor-kitchen|outdoor-tv)\/([a-z0-9-]{1,200})$/;

// AC-6: `/project-request?inspiration=<ścieżka>` dodaje model do koszyka. Ścieżka spoza listy,
// nieznany albo nieopublikowany produkt daje null (adres jest ignorowany bez błędu).
export async function lookupInspirationByPath(path: string, locale: string): Promise<InspirationLookup | null> {
  const match = typeof path === "string" ? PRODUCT_PATH.exec(path) : null;
  if (!match || match[1] !== locale) return null;
  const value = match[3];
  try {
    const byId = z.uuid().safeParse(value).success;
    const [row] = await db
      .select({ id: product.id, name: product.name, family: product.family, coverImageUrl: product.coverImageUrl })
      .from(product)
      .where(
        and(eq(product.status, "published"), byId ? or(eq(product.slug, value), eq(product.id, value)) : eq(product.slug, value)),
      )
      .limit(1);
    if (!row) return null;
    const photos = await resolveProductDocumentPhotos([row.id]);
    const imageUrl = photos.get(row.id)?.coverUrl ?? (row.coverImageUrl?.trim() || undefined);
    return { productId: row.id, family: row.family, name: row.name?.trim() || "", imageUrl };
  } catch (error) {
    captureError(error, { path: "lookupInspirationByPath" });
    return null;
  }
}

export interface InspirationModel {
  productId: string;
  family: ProductFamily;
  subcategory: PositionSubcategory | null;
  kind: PositionKind | null;
  model: SpecValues | null;
}

// Spec 0093 AC-10: wartości modelu dla pozycji z inspiracji (start kreatora z modelu). Tylko dane
// już publiczne w katalogu (podkategoria, metraż, pokoje, pola techniczne, domyślny piec), bez ceny,
// producenta i szkiców tekstu. Najwyżej 10 identyfikatorów; produkt usunięty nie ma wpisu. Błędne
// wejście albo błąd bazy daje pustą listę (kreator działa wtedy jak przy braku produktu).
export async function getInspirationModels(productIds: string[]): Promise<InspirationModel[]> {
  const parsed = z.array(z.uuid()).max(10).safeParse(productIds);
  if (!parsed.success || parsed.data.length === 0) return [];
  try {
    const specs = await readModelSpecs(parsed.data);
    return [...specs.values()].map(({ id, family, subcategory, kind, model }) => ({ productId: id, family, subcategory, kind, model }));
  } catch (error) {
    captureError(error, { path: "getInspirationModels" });
    return [];
  }
}

// AC-12: które modele z koszyka są dalej opublikowane. Przy błędzie bazy zwraca wszystkie (lepiej
// nie pokazać dopisku niż pokazać go błędnie).
export async function listPublishedInspirationIds(productIds: string[]): Promise<string[]> {
  const ids = (Array.isArray(productIds) ? productIds : []).filter((id) => z.uuid().safeParse(id).success).slice(0, 10);
  if (ids.length === 0) return [];
  try {
    const rows = await db
      .select({ id: product.id })
      .from(product)
      .where(and(inArray(product.id, ids), eq(product.status, "published")));
    return rows.map((row) => row.id);
  } catch (error) {
    captureError(error, { path: "listPublishedInspirationIds" });
    return ids;
  }
}
