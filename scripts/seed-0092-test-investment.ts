// Spec 0092 (kawałki 3 i 4): przykładowa inwestycja w bazie dev, żeby obejrzeć panele producenta,
// admina i inwestora bez kreatora (kawałek 2). Tworzy grupę przez prawdziwą akcję
// submitProjectRequestGroup i wgrywa dwa pliki tą samą drogą co przeglądarka (token gościa,
// podpisany adres R2, potwierdzenie z etykietą i dopiskiem).
//
// Użycie (tylko baza dev, skrypt sprawdza projekt Neon):
//   npx tsx --env-file=.env.local scripts/seed-0092-test-investment.ts create <email>
//   npx tsx --env-file=.env.local scripts/seed-0092-test-investment.ts clean
//
// create: dwa opublikowane domy i jedna opublikowana sauna z katalogu dev, plus jedna pozycja
//   „własny projekt” (dom). Kontakt na podany e mail; jeśli w bazie jest klient z tym e mailem,
//   zapytania od razu dostają jego client_id (inaczej dowiążą się przy logowaniu).
// clean: usuwa wszystkie grupy oznaczone przez ten skrypt (pole location_detail), ich zapytania,
//   oferty, pliki (także obiekty w R2) i wiersze pomocnicze.
//
// Maile nie wychodzą (next-intl działa tylko w Next), analityka i Sentry są wyłączone.

import Module from "node:module";
import path from "node:path";
import { deflateSync } from "node:zlib";

const MARKER = "Dane testowe spec 0092 (scripts/seed-0092-test-investment.ts)";

// --- Środowisko skryptu, zanim załaduje się kod aplikacji ---------------------------------------
// Bez wysyłki zdarzeń, błędów i maili z lokalnego skryptu.
delete process.env.NEXT_PUBLIC_POSTHOG_KEY;
delete process.env.SENTRY_DSN;
delete process.env.NEXT_PUBLIC_SENTRY_DSN;
delete process.env.RESEND_API_KEY;

// `server-only` rzuca poza Next, a `auth()` potrzebuje żądania HTTP. Skrypt działa jak gość:
// podmieniamy oba moduły w pamięci podręcznej require, zanim cokolwiek je zaimportuje.
function stubModule(filename: string, exports: Record<string, unknown>): void {
  const stub = new Module(filename);
  stub.filename = filename;
  stub.loaded = true;
  stub.exports = exports;
  require.cache[filename] = stub;
}
stubModule(require.resolve("server-only"), {});
stubModule(path.resolve(__dirname, "..", "auth.ts"), { auth: async () => null });

// --- Mały obrazek PNG (jednolity kolor), żeby walidacja sygnatury pliku przeszła ----------------
function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function solidPng(size: number, [r, g, b]: [number, number, number]): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // głębia bitowa
  header[9] = 2; // RGB
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(size * 3, Buffer.from([r, g, b]))]);
  const raw = Buffer.concat(Array.from({ length: size }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", header),
    pngChunk("IDAT", deflateSync(raw)),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// --- Program -------------------------------------------------------------------------------------

async function main(): Promise<void> {
  const [mode, emailArg] = process.argv.slice(2);
  if (mode !== "create" && mode !== "clean") {
    console.error("Użycie: create <email> | clean");
    process.exit(1);
  }

  const { and, eq, inArray, isNotNull, sql } = await import("drizzle-orm");
  const { db } = await import("../lib/db/client");
  const { assertDevDatabase } = await import("../lib/db/dev-database-guard");
  const schema = await import("../lib/db/schema");
  await assertDevDatabase();

  if (mode === "clean") {
    const { deletePrivateObject } = await import("../lib/storage/private-r2-client");
    const groups = await db
      .select({ id: schema.projectRequestGroup.id })
      .from(schema.projectRequestGroup)
      .where(eq(schema.projectRequestGroup.locationDetail, MARKER));
    if (groups.length === 0) {
      console.log("Brak danych testowych do usunięcia.");
      return;
    }
    const groupIds = groups.map((group) => group.id);
    const requests = await db
      .select({ id: schema.projectRequest.id })
      .from(schema.projectRequest)
      .where(inArray(schema.projectRequest.groupId, groupIds));
    const requestIds = requests.map((request) => request.id);
    const quotes = requestIds.length
      ? await db
          .select({ id: schema.projectQuote.id })
          .from(schema.projectQuote)
          .where(inArray(schema.projectQuote.projectRequestId, requestIds))
      : [];
    const quoteIds = quotes.map((quote) => quote.id);

    const attachments = await db
      .select({ r2Key: schema.inquiryAttachment.r2Key })
      .from(schema.inquiryAttachment)
      .where(
        sql`${schema.inquiryAttachment.projectRequestGroupId} in ${groupIds}${
          requestIds.length ? sql` or ${schema.inquiryAttachment.projectRequestId} in ${requestIds}` : sql``
        }`,
      );
    for (const attachment of attachments) {
      try {
        await deletePrivateObject(attachment.r2Key);
      } catch (error) {
        console.warn(`Nie usunięto obiektu R2 ${attachment.r2Key}:`, (error as Error).message);
      }
    }

    const intentWhere = sql`"project_request_group_id" in ${groupIds}${
      requestIds.length ? sql` or "project_request_id" in ${requestIds}` : sql``
    }${quoteIds.length ? sql` or "project_quote_id" in ${quoteIds}` : sql``}`;
    const requestScoped = requestIds.length
      ? [
          db.execute(sql`update "project_request" set "selected_quote_id" = null, "platform_marked_quote_id" = null where "id" in ${requestIds}`),
          ...(quoteIds.length ? [db.execute(sql`delete from "document" where "project_quote_id" in ${quoteIds}`)] : []),
          db.execute(sql`delete from "upload_intent" where ${intentWhere}`),
          db.execute(sql`delete from "project_notification_log" where "project_request_id" in ${requestIds}`),
          db.execute(sql`delete from "project_request_producer_override" where "project_request_id" in ${requestIds}`),
          db.execute(sql`delete from "project_request_view" where "project_request_id" in ${requestIds}`),
          db.execute(sql`delete from "project_quote" where "project_request_id" in ${requestIds}`),
        ]
      : [db.execute(sql`delete from "upload_intent" where ${intentWhere}`)];
    await db.batch([
      ...(requestScoped as [ReturnType<typeof db.execute>, ...ReturnType<typeof db.execute>[]]),
      db.execute(
        sql`delete from "inquiry_attachment" where "project_request_group_id" in ${groupIds}${
          requestIds.length ? sql` or "project_request_id" in ${requestIds}` : sql``
        }`,
      ),
      db.execute(sql`delete from "project_request" where "group_id" in ${groupIds}`),
      db.execute(sql`delete from "project_request_group" where "id" in ${groupIds}`),
    ]);
    console.log(
      `Usunięto: grupy ${groupIds.length}, zapytania ${requestIds.length}, oferty ${quoteIds.length}, pliki ${attachments.length}.`,
    );
    return;
  }

  if (!emailArg || !emailArg.includes("@")) {
    console.error("Podaj e mail inwestora: create <email>");
    process.exit(1);
  }

  const { submitProjectRequestGroup } = await import("../lib/project-request-group-actions");
  const { requestInquiryAttachmentUpload, confirmInquiryAttachment } = await import("../lib/inquiry-attachment-actions");
  const { normalizeContactEmail } = await import("../lib/project-request-specs");
  const { resolveProductHref } = await import("../lib/product-family-groups");

  const productColumns = {
    id: schema.product.id,
    name: schema.product.name,
    family: schema.product.family,
    slug: schema.product.slug,
    spaSubcategory: schema.product.spaSubcategory,
  };
  const houses = await db
    .select(productColumns)
    .from(schema.product)
    .where(and(eq(schema.product.status, "published"), eq(schema.product.family, "dom"), isNotNull(schema.product.name)))
    .orderBy(schema.product.name)
    .limit(2);
  const [sauna] = await db
    .select(productColumns)
    .from(schema.product)
    .where(and(eq(schema.product.status, "published"), eq(schema.product.spaSubcategory, "sauna"), isNotNull(schema.product.name)))
    .orderBy(schema.product.name)
    .limit(1);
  if (houses.length < 2 || !sauna) {
    throw new Error("W katalogu dev brakuje dwóch opublikowanych domów albo opublikowanej sauny.");
  }

  const result = await submitProjectRequestGroup({
    locale: "pl",
    general: {
      countryCode: "NL",
      locationDetail: MARKER,
      projectType: "holiday-park",
      startWindowFrom: "2027-04-01",
      startWindowTo: "2027-05-31",
      deliveryWindowFrom: "2027-08-01",
      deliveryWindowTo: "2027-09-30",
      intendedUse: "year_round",
      extrasNote: "Uwagi ogólne inwestycji testowej: park wypoczynkowy nad jeziorem, dojazd drogą gruntową.",
    },
    positions: [
      {
        inspirationProductId: houses[0].id,
        family: "dom",
        unitCount: 10,
        floorAreaM2Min: 50,
        floorAreaM2Max: 80,
        completionStandard: "deweloperski",
        note: "Pozycja 1: taki układ, większy taras.",
      },
      {
        inspirationProductId: houses[1].id,
        family: "dom",
        unitCount: 5,
        completionStandard: "pod-klucz",
        deliveryWindowFrom: "2027-10-01",
        deliveryWindowTo: "2027-11-30",
        note: "Pozycja 2: nadpisany standard i okno dostawy.",
      },
      { inspirationProductId: sauna.id, family: "spa-modulowe", unitCount: 3, note: "Sauny przy każdym skupisku domków." },
      { family: "dom", unitCount: 1, note: "Własny projekt: dom recepcji, rzuty w plikach." },
    ],
    contact: { contactName: "Inwestor testowy 0092", contactEmail: emailArg, contactPhone: "+31 600 000 000" },
  });

  if (!result.ok || !result.groupId || !result.requests) {
    throw new Error(`submitProjectRequestGroup nie przeszło: ${result.errorCode} ${result.error ?? ""}`);
  }
  const groupId = result.groupId;
  console.log(`Grupa ${groupId}, zapytania: ${result.requests.map((r) => `${r.positionIndex}=${r.id}`).join(", ")}`);

  // Klient z tym e mailem: zapytania od razu w jego panelu (inaczej dowiążą się przy logowaniu).
  const contactEmail = normalizeContactEmail(emailArg);
  const [clientRow] = await db
    .select({ id: schema.client.id })
    .from(schema.client)
    .innerJoin(schema.users, eq(schema.users.id, schema.client.userId))
    .where(sql`lower(${schema.users.email}) = ${contactEmail}`)
    .limit(1);
  if (clientRow) {
    await db.update(schema.projectRequest).set({ clientId: clientRow.id }).where(eq(schema.projectRequest.groupId, groupId));
    console.log(`Zapytania przypisane do istniejącego klienta ${clientRow.id}.`);
  } else {
    console.log("Brak konta klienta z tym e mailem: zapytania dowiążą się przy pierwszym logowaniu tym adresem.");
  }

  async function upload(
    kind: "group" | "request",
    id: string,
    token: string | undefined,
    filename: string,
    bytes: Buffer,
    label: "site" | "facade",
    caption: string,
  ): Promise<void> {
    const requested = await requestInquiryAttachmentUpload(
      kind,
      id,
      { filename, mimeType: "image/png", sizeBytes: bytes.byteLength },
      { uploadToken: token, confirmedNoContactData: true },
    );
    if (!requested.ok || !requested.uploadUrl || !requested.intentId) {
      throw new Error(`Wgranie ${filename} odrzucone: ${requested.errorCode} ${requested.error ?? ""}`);
    }
    const put = await fetch(requested.uploadUrl, { method: "PUT", body: new Uint8Array(bytes), headers: { "Content-Type": "image/png" } });
    if (!put.ok) throw new Error(`PUT do R2 nie przeszedł (${put.status}) dla ${filename}`);
    const confirmed = await confirmInquiryAttachment(requested.intentId, { uploadToken: token, label, caption });
    if (!confirmed.ok) throw new Error(`Potwierdzenie ${filename} nie przeszło: ${confirmed.errorCode} ${confirmed.error ?? ""}`);
    console.log(`Plik ${filename} wgrany (${kind}).`);
  }

  await upload(
    "group",
    groupId,
    result.groupUploadToken,
    "plan-terenu.png",
    solidPng(64, [46, 125, 50]),
    "site",
    "Plan terenu: działka nad jeziorem, wjazd od północy.",
  );
  const first = result.requests.find((request) => request.positionIndex === 1)!;
  await upload(
    "request",
    first.id,
    result.uploadTokens?.[1],
    "elewacja-wzor.png",
    solidPng(64, [121, 85, 72]),
    "facade",
    "Taka elewacja z ciemnego drewna.",
  );

  console.log("\nGotowe. Do obejrzenia:");
  console.log(`  Inwestor: /pl/panel/quotes (zaloguj się jako ${emailArg})`);
  console.log(`  Admin:    /pl/internal/large-orders/${first.id}?kind=request`);
  console.log(`  Producent (dopasowany do pozycji 1): /pl/producer/panel/board/${first.id}`);
  console.log(
    `  Inspiracje: ${[...houses, sauna]
      .map((item) => `${item.name} ${resolveProductHref(item.family, item.id, "pl", item.slug, item.spaSubcategory)}`)
      .join(" | ")}`,
  );
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
