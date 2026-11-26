import { eq, inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db } from "./client";
import {
  bulkProductInquiry,
  inquiryAttachment,
  producer,
  product,
  projectRequest,
  projectRequestGroup,
  users,
} from "./schema";

// Spec 0092, Kawałek 1, zadanie 1 (drizzle/0079): wyzwalacze pisane ręcznie, sprawdzane na
// prawdziwej bazie dev (vitest.setup.ts pilnuje, że to dev). Numer pozycji i pełna grupa,
// cofnięcie całego db.batch przy limicie e maili, próg 15 oraz gałąź pliku wspólnego grupy w
// wyzwalaczu plików obok dwóch dotychczasowych rodziców.
async function rejectionMessage(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    const top = error instanceof Error ? error.message : String(error);
    const cause = error instanceof Error && error.cause instanceof Error ? error.cause.message : "";
    return `${top} ${cause}`;
  }
  return "no error";
}

const MB = 1024 * 1024;

describe.skipIf(!process.env.DATABASE_URL)("lib/db/schema: project_request_group (migracja 0079)", () => {
  const staffUserId = crypto.randomUUID();
  const producerUserId = crypto.randomUUID();
  const producerId = crypto.randomUUID();
  const productId = crypto.randomUUID();
  const groupIds: string[] = [];
  const requestIds: string[] = [];
  const inquiryIds: string[] = [];
  const emails: string[] = [];

  beforeAll(async () => {
    await db.insert(users).values([
      { id: staffUserId, email: `grp-staff-${staffUserId}@example.test`, phone: "+48000000092", role: "admin" },
      { id: producerUserId, email: `grp-prod-${producerUserId}@example.test`, phone: "+48000000093", role: "producer" },
    ]);
    await db.insert(producer).values({
      id: producerId,
      userId: producerUserId,
      nip: `GR${producerId.slice(0, 9)}`,
      name: "Group Test Producer",
      countryCode: "PL",
      technology: "szkielet-drewniany",
    });
    await db.insert(product).values({ id: productId, producerId, family: "dom", status: "published", name: "Group Test Product" });
  });

  afterAll(async () => {
    if (groupIds.length > 0) {
      await db.delete(inquiryAttachment).where(inArray(inquiryAttachment.projectRequestGroupId, groupIds));
    }
    const allRequests = emails.length
      ? await db.select({ id: projectRequest.id }).from(projectRequest).where(inArray(projectRequest.contactEmail, emails))
      : [];
    const ids = [...new Set([...requestIds, ...allRequests.map((row) => row.id)])];
    if (ids.length > 0) {
      await db.delete(inquiryAttachment).where(inArray(inquiryAttachment.projectRequestId, ids));
      await db.delete(projectRequest).where(inArray(projectRequest.id, ids));
    }
    if (inquiryIds.length > 0) {
      await db.delete(inquiryAttachment).where(inArray(inquiryAttachment.bulkProductInquiryId, inquiryIds));
      await db.delete(bulkProductInquiry).where(inArray(bulkProductInquiry.id, inquiryIds));
    }
    if (groupIds.length > 0) await db.delete(projectRequestGroup).where(inArray(projectRequestGroup.id, groupIds));
    await db.delete(product).where(eq(product.id, productId));
    await db.delete(producer).where(eq(producer.id, producerId));
    await db.delete(users).where(inArray(users.id, [staffUserId, producerUserId]));
  });

  function newEmail(): string {
    const email = `grp-${crypto.randomUUID()}@example.test`;
    emails.push(email);
    return email;
  }

  function groupValues(id: string, email: string): typeof projectRequestGroup.$inferInsert {
    groupIds.push(id);
    return { id, contactName: "Group Test", contactEmail: email, countryCode: "PL", projectType: "resort" };
  }

  function requestValues(
    email: string,
    values: Partial<typeof projectRequest.$inferInsert> = {},
  ): typeof projectRequest.$inferInsert {
    const id = values.id ?? crypto.randomUUID();
    requestIds.push(id);
    return {
      id,
      contactName: "Group Test",
      contactEmail: email,
      countryCode: "PL",
      projectType: "resort",
      families: ["dom"],
      unitCount: 1,
      ...values,
    };
  }

  async function newGroup(positions: number, email = newEmail()): Promise<{ groupId: string; email: string }> {
    const groupId = crypto.randomUUID();
    await db.batch([
      db.insert(projectRequestGroup).values(groupValues(groupId, email)),
      ...Array.from({ length: positions }, () => db.insert(projectRequest).values(requestValues(email, { groupId }))),
    ]);
    return { groupId, email };
  }

  async function positionsOf(groupId: string): Promise<number[]> {
    const rows = await db
      .select({ positionIndex: projectRequest.positionIndex })
      .from(projectRequest)
      .where(eq(projectRequest.groupId, groupId));
    return rows.map((row) => row.positionIndex ?? 0).sort((a, b) => a - b);
  }

  // -------------------------------------------------------------------------
  // Numer pozycji i pełna grupa (AC-14, AC-26)
  // -------------------------------------------------------------------------

  it("numbers positions 1..N in batch order, with one deadline for the whole batch", async () => {
    const groupId = crypto.randomUUID();
    const email = newEmail();
    const ids = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
    const [, ...inserted] = await db.batch([
      db.insert(projectRequestGroup).values(groupValues(groupId, email)),
      ...ids.map((id) =>
        db
          .insert(projectRequest)
          .values(requestValues(email, { id, groupId }))
          .returning({ id: projectRequest.id, positionIndex: projectRequest.positionIndex, deadlineAt: projectRequest.deadlineAt }),
      ),
    ]);

    expect(inserted.map(([row]) => [row.id, row.positionIndex])).toEqual([
      [ids[0], 1],
      [ids[1], 2],
      [ids[2], 3],
    ]);
    const deadlines = new Set(inserted.map(([row]) => row.deadlineAt.getTime()));
    expect(deadlines.size).toBe(1);
  });

  it("ignores a position index sent by code and leaves requests without a group unnumbered", async () => {
    const { groupId, email } = await newGroup(1);
    await db.insert(projectRequest).values(requestValues(email, { groupId, positionIndex: 7 }));
    expect(await positionsOf(groupId)).toEqual([1, 2]);

    const [single] = await db
      .insert(projectRequest)
      .values(requestValues(email, { positionIndex: 3 }))
      .returning({ positionIndex: projectRequest.positionIndex });
    expect(single.positionIndex).toBeNull();
  });

  it("rejects the eleventh request of a group, counting closed ones", async () => {
    const { groupId, email } = await newGroup(10);
    await db
      .update(projectRequest)
      .set({ status: "closed", closedAt: new Date(), closedReason: "client_cancelled" })
      .where(eq(projectRequest.groupId, groupId));

    expect(await rejectionMessage(db.insert(projectRequest).values(requestValues(email, { groupId })))).toMatch(
      /project_request_group_full/,
    );
  });

  it("lets only one of two concurrent inserts take position 10", async () => {
    const { groupId, email } = await newGroup(9);

    const results = await Promise.allSettled([
      db.insert(projectRequest).values(requestValues(email, { groupId })),
      db.insert(projectRequest).values(requestValues(email, { groupId })),
    ]);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((result) => result.status === "rejected") as PromiseRejectedResult;
    const reason = rejected.reason as Error;
    expect(`${reason.message} ${reason.cause instanceof Error ? reason.cause.message : ""}`).toMatch(/project_request_group_full/);
    expect(await positionsOf(groupId)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it("rejects a position without a group and a group link without a group row", async () => {
    const email = newEmail();
    expect(await rejectionMessage(db.insert(projectRequest).values(requestValues(email, { groupId: crypto.randomUUID() })))).toMatch(
      /foreign key|project_request_group_id_project_request_group_id_fk/i,
    );
  });

  // -------------------------------------------------------------------------
  // Limit 15 aktywnych zapytań na e mail i atomowość db.batch (AC-16, AC-17)
  // -------------------------------------------------------------------------

  async function seedActive(email: string, count: number): Promise<void> {
    await db.insert(projectRequest).values(Array.from({ length: count }, () => requestValues(email)));
  }

  it("allows 15 active requests per email and rejects the sixteenth", async () => {
    const email = newEmail();
    await seedActive(email, 14);
    await db.insert(projectRequest).values(requestValues(email));

    expect(await rejectionMessage(db.insert(projectRequest).values(requestValues(email)))).toMatch(/bulk_request_email_limit_exceeded/);
  });

  it("rolls back the whole batch (group and every request) when the limit trips in the middle", async () => {
    const email = newEmail();
    await seedActive(email, 13);
    const groupId = crypto.randomUUID();

    const message = await rejectionMessage(
      db.batch([
        db.insert(projectRequestGroup).values(groupValues(groupId, email)),
        db.insert(projectRequest).values(requestValues(email, { groupId })),
        db.insert(projectRequest).values(requestValues(email, { groupId })),
        db.insert(projectRequest).values(requestValues(email, { groupId })),
      ]),
    );

    expect(message).toMatch(/bulk_request_email_limit_exceeded/);
    expect(await db.select().from(projectRequestGroup).where(eq(projectRequestGroup.id, groupId))).toHaveLength(0);
    expect(await db.select().from(projectRequest).where(eq(projectRequest.groupId, groupId))).toHaveLength(0);
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(projectRequest)
      .where(eq(projectRequest.contactEmail, email));
    expect(count).toBe(13);
  });

  it("lets the same batch through when it fits under the limit", async () => {
    const email = newEmail();
    await seedActive(email, 12);
    const { groupId } = await newGroup(3, email);
    expect(await positionsOf(groupId)).toEqual([1, 2, 3]);
  });

  // -------------------------------------------------------------------------
  // Wyzwalacz plików: trzy rodzaje rodzica (AC-10, AC-18, AC-28)
  // -------------------------------------------------------------------------

  function file(link: Partial<typeof inquiryAttachment.$inferInsert>, overrides: Partial<typeof inquiryAttachment.$inferInsert> = {}) {
    return {
      r2Key: `${crypto.randomUUID()}.pdf`,
      filename: "plan.pdf",
      mimeType: "application/pdf",
      sizeBytes: 1000,
      uploadedByKind: "guest",
      ...link,
      ...overrides,
    } satisfies typeof inquiryAttachment.$inferInsert;
  }

  it("group parent: ten shared files pass with label and caption, the eleventh is rejected", async () => {
    const { groupId } = await newGroup(2);
    for (let index = 0; index < 10; index += 1) {
      await db.insert(inquiryAttachment).values(file({ projectRequestGroupId: groupId }, { label: "site", caption: "Działka od południa" }));
    }
    expect(await rejectionMessage(db.insert(inquiryAttachment).values(file({ projectRequestGroupId: groupId })))).toMatch(
      /inquiry_attachment_limit_count/,
    );
  });

  it("group parent: the 60 MB active limit counts only the group's own files", async () => {
    const { groupId } = await newGroup(1);
    for (let index = 0; index < 3; index += 1) {
      await db.insert(inquiryAttachment).values(file({ projectRequestGroupId: groupId }, { sizeBytes: 20 * MB }));
    }
    expect(
      await rejectionMessage(db.insert(inquiryAttachment).values(file({ projectRequestGroupId: groupId }, { sizeBytes: 1 }))),
    ).toMatch(/inquiry_attachment_limit_size/);
  });

  it("group parent: accepts while one request of the group takes files, rejects when none does, staff always", async () => {
    const { groupId } = await newGroup(2);
    const [first, second] = await db
      .select({ id: projectRequest.id })
      .from(projectRequest)
      .where(eq(projectRequest.groupId, groupId))
      .orderBy(projectRequest.positionIndex);

    await db.update(projectRequest).set({ status: "closed", closedAt: new Date(), closedReason: "client_cancelled" }).where(eq(projectRequest.id, first.id));
    await db.insert(inquiryAttachment).values(file({ projectRequestGroupId: groupId }));

    await db.update(projectRequest).set({ summaryPublishedAt: new Date() }).where(eq(projectRequest.id, second.id));
    expect(await rejectionMessage(db.insert(inquiryAttachment).values(file({ projectRequestGroupId: groupId })))).toMatch(
      /inquiry_attachment_closed/,
    );
    await db
      .insert(inquiryAttachment)
      .values(file({ projectRequestGroupId: groupId }, { uploadedByKind: "staff", uploadedByUserId: staffUserId }));
  });

  it("group files and request files keep separate limits", async () => {
    const { groupId } = await newGroup(1);
    const [request] = await db.select({ id: projectRequest.id }).from(projectRequest).where(eq(projectRequest.groupId, groupId));
    for (let index = 0; index < 10; index += 1) {
      await db.insert(inquiryAttachment).values(file({ projectRequestGroupId: groupId }));
    }
    for (let index = 0; index < 10; index += 1) {
      await db.insert(inquiryAttachment).values(file({ projectRequestId: request.id }));
    }
    expect(await rejectionMessage(db.insert(inquiryAttachment).values(file({ projectRequestId: request.id })))).toMatch(
      /inquiry_attachment_limit_count/,
    );
  });

  it("request parent: unchanged, ten files then rejection, closed request refuses guests", async () => {
    const email = newEmail();
    const [request] = await db.insert(projectRequest).values(requestValues(email)).returning({ id: projectRequest.id });
    for (let index = 0; index < 10; index += 1) await db.insert(inquiryAttachment).values(file({ projectRequestId: request.id }));
    expect(await rejectionMessage(db.insert(inquiryAttachment).values(file({ projectRequestId: request.id })))).toMatch(
      /inquiry_attachment_limit_count/,
    );

    const [closed] = await db
      .insert(projectRequest)
      .values(requestValues(email, { status: "closed", closedAt: new Date(), closedReason: "staff_closed" }))
      .returning({ id: projectRequest.id });
    expect(await rejectionMessage(db.insert(inquiryAttachment).values(file({ projectRequestId: closed.id })))).toMatch(
      /inquiry_attachment_closed/,
    );
  });

  it("product inquiry parent: unchanged, ten files then rejection", async () => {
    const [inquiry] = await db
      .insert(bulkProductInquiry)
      .values({ productId, contactName: "Group Test", contactEmail: newEmail(), unitCount: 10, deliveryCountryCode: "PL" })
      .returning({ id: bulkProductInquiry.id });
    inquiryIds.push(inquiry.id);

    for (let index = 0; index < 10; index += 1) {
      await db.insert(inquiryAttachment).values(file({ bulkProductInquiryId: inquiry.id }));
    }
    expect(await rejectionMessage(db.insert(inquiryAttachment).values(file({ bulkProductInquiryId: inquiry.id })))).toMatch(
      /inquiry_attachment_limit_count/,
    );
  });

  it("rejects a file linked to two parents and a caption over 200 characters", async () => {
    const { groupId, email } = await newGroup(1);
    const [request] = await db.insert(projectRequest).values(requestValues(email)).returning({ id: projectRequest.id });

    expect(
      await rejectionMessage(db.insert(inquiryAttachment).values(file({ projectRequestGroupId: groupId, projectRequestId: request.id }))),
    ).toMatch(/inquiry_attachment_exactly_one_link/);
    expect(
      await rejectionMessage(db.insert(inquiryAttachment).values(file({ projectRequestGroupId: groupId }, { caption: "x".repeat(201) }))),
    ).toMatch(/inquiry_attachment_caption_length/);
  });
});
