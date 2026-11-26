import { afterEach, describe, expect, it, vi } from "vitest";

const sendMock = vi.hoisted(() => vi.fn().mockResolvedValue(true));
const captureErrorMock = vi.hoisted(() => vi.fn());
const recipientsMock = vi.hoisted(() => vi.fn());
vi.mock("./send", () => ({ sendNotificationEmail: sendMock }));
vi.mock("@/lib/observability", () => ({ captureError: captureErrorMock }));
vi.mock("@/lib/db/large-order-recipients", () => ({ getProducerRecipientsForLargeOrder: recipientsMock }));
// Globalny mock z vitest.setup.ts zawsze zwraca polskie teksty; tu sprawdzamy język, więc
// podstawiamy prawdziwy tłumacz use-intl (pełne ICU) nad messages/<język>.json.
vi.mock("next-intl/server", async () => {
  const { readFileSync } = await import("node:fs");
  const path = await import("node:path");
  const { createTranslator } = await import("use-intl/core");
  return {
    getTranslations: async ({ locale, namespace }: { locale: string; namespace: string }) => {
      const messages = JSON.parse(readFileSync(path.resolve(process.cwd(), `messages/${locale}.json`), "utf-8"));
      return createTranslator({ locale, messages, namespace });
    },
  };
});

import type { LargeOrderProducerRecipient } from "@/lib/db/large-order-recipients";
import {
  absoluteImageUrl,
  groupPositionsByProducer,
  notifyClientOfGroupReceived,
  notifyProducersOfNewGroup,
  notifyTeamOfNewGroup,
  type GroupPositionForMail,
} from "./large-order-group";

// Spec 0092 AC-19, AC-20, AC-21: jeden mail na grupę. Wysyłka i dopasowanie podstawione,
// treść z prawdziwych tłumaczeń.
const houseA: GroupPositionForMail = {
  requestId: "11111111-1111-4111-8111-111111111111",
  positionIndex: 1,
  name: "Dom A",
  imageUrl: "https://cdn.example/a.jpg",
  unitCount: 20,
  family: "dom",
};
const houseB: GroupPositionForMail = { ...houseA, requestId: "22222222-2222-4222-8222-222222222222", positionIndex: 2, name: "Dom B", unitCount: 10 };
const sauna: GroupPositionForMail = {
  requestId: "33333333-3333-4333-8333-333333333333",
  positionIndex: 3,
  name: null,
  imageUrl: null,
  unitCount: 2,
  family: "spa-modulowe",
};

function recipient(producerId: string, email: string, locale: LargeOrderProducerRecipient["locale"] = "pl"): LargeOrderProducerRecipient {
  return { producerId, userId: `user-${email}`, email, locale };
}

afterEach(() => {
  sendMock.mockClear();
  captureErrorMock.mockClear();
  recipientsMock.mockReset();
  delete process.env.OPERATIONS_NOTIFY_EMAIL;
});

describe("groupPositionsByProducer", () => {
  it("gives each producer only its matched positions, in position order, with unique addresses", () => {
    const houses = recipient("p-houses", "domy@example.test");
    const housesMember = recipient("p-houses", "DOMY@example.test");
    const saunas = recipient("p-saunas", "sauny@example.test");

    const digests = groupPositionsByProducer([
      { position: houseB, recipients: [houses, housesMember] },
      { position: houseA, recipients: [houses] },
      { position: sauna, recipients: [saunas] },
    ]);

    expect(digests).toHaveLength(2);
    const housesDigest = digests.find((digest) => digest.producerId === "p-houses")!;
    expect(housesDigest.positions.map((position) => position.positionIndex)).toEqual([1, 2]);
    expect(housesDigest.recipients).toHaveLength(1);
    expect(digests.find((digest) => digest.producerId === "p-saunas")!.positions).toEqual([sauna]);
  });
});

describe("absoluteImageUrl", () => {
  it("keeps full addresses, prefixes our own paths and drops anything else", () => {
    expect(absoluteImageUrl("https://cdn.example/a.jpg")).toBe("https://cdn.example/a.jpg");
    expect(absoluteImageUrl("/images/x.webp")).toMatch(/^https?:\/\/[^/]+\/images\/x\.webp$/);
    expect(absoluteImageUrl("javascript:alert(1)")).toBeUndefined();
    expect(absoluteImageUrl(null)).toBeUndefined();
  });
});

describe("notifyProducersOfNewGroup", () => {
  it("sends one mail per producer listing only its own requests (AC-21)", async () => {
    recipientsMock.mockImplementation(async (_kind: string, requestId: string) => {
      if (requestId === sauna.requestId) return [recipient("p-saunas", "sauny@example.test", "de")];
      return [recipient("p-houses", "domy@example.test")];
    });

    await notifyProducersOfNewGroup({ groupId: "g-1", countryCode: "NL", deadlineAt: new Date("2026-12-10T12:00:00Z"), positions: [houseA, houseB, sauna] });

    expect(sendMock).toHaveBeenCalledTimes(2);
    const houseMail = sendMock.mock.calls.find((call) => call[0].to === "domy@example.test")![0];
    expect(houseMail.emailType).toBe("large_order_producer_new_group");
    expect(houseMail.text).toContain("Dom A");
    expect(houseMail.text).toContain("Dom B");
    expect(houseMail.text).not.toContain("spa");
    expect(houseMail.html).toContain("https://cdn.example/a.jpg");
    expect(houseMail.text).toContain(`/pl/producer/panel/board/${houseA.requestId}`);

    const saunaMail = sendMock.mock.calls.find((call) => call[0].to === "sauny@example.test")![0];
    expect(saunaMail.text).not.toContain("Dom A");
    expect(saunaMail.text).toContain("Modul-Spa");
    expect(saunaMail.text).toContain(`/de/producer/panel/board/${sauna.requestId}`);
  });

  it("never throws, even when matching fails", async () => {
    recipientsMock.mockRejectedValue(new Error("db down"));
    await expect(
      notifyProducersOfNewGroup({ groupId: "g-1", countryCode: "NL", deadlineAt: new Date(), positions: [houseA] }),
    ).resolves.toBeUndefined();
    expect(captureErrorMock).toHaveBeenCalled();
  });
});

describe("notifyClientOfGroupReceived", () => {
  it("sends one mail in the page language listing every position with quantity (AC-19)", async () => {
    await notifyClientOfGroupReceived({
      groupId: "g-2",
      email: "inwestor@example.test",
      name: "Jan",
      locale: "en",
      countryCode: "NL",
      deadlineAt: new Date("2026-12-10T12:00:00Z"),
      positions: [houseA, houseB, sauna],
    });

    expect(sendMock).toHaveBeenCalledTimes(1);
    const mail = sendMock.mock.calls[0][0];
    expect(mail.to).toBe("inwestor@example.test");
    expect(mail.subject).toContain("3 items");
    expect(mail.text).toContain("Dom A (Quantity: 20)");
    expect(mail.text).toContain("Own project (modular spa) (Quantity: 2)");
    expect(mail.text).toContain(encodeURIComponent("/en/panel/quotes"));
  });
});

describe("notifyTeamOfNewGroup", () => {
  it("lists positions with matched producer counts and warns about unmatched ones (AC-20)", async () => {
    process.env.OPERATIONS_NOTIFY_EMAIL = "team@example.test";

    await notifyTeamOfNewGroup({
      groupId: "g-3",
      countryCode: "NL",
      contactLocale: "nl",
      deadlineAt: new Date("2026-12-10T12:00:00Z"),
      positions: [
        { ...houseA, matchedProducerCount: 4 },
        { ...sauna, matchedProducerCount: 0 },
      ],
    });

    expect(sendMock).toHaveBeenCalledTimes(1);
    const mail = sendMock.mock.calls[0][0];
    expect(mail.to).toBe("team@example.test");
    expect(mail.subject).toMatch(/^Brak dopasowanych producentów/);
    expect(mail.text).toContain("Dom A (Liczba sztuk: 20, dopasowani producenci: 4)");
    expect(mail.text).toContain("dopasowani producenci: 0");
    expect(mail.text).toContain(`/pl/internal/large-orders/${houseA.requestId}?kind=request`);
  });

  it("sends nothing without a team address", async () => {
    const advisor = process.env.ADVISOR_NOTIFY_EMAIL;
    delete process.env.ADVISOR_NOTIFY_EMAIL;
    try {
      await notifyTeamOfNewGroup({ groupId: "g-3", countryCode: "NL", contactLocale: "nl", deadlineAt: new Date(), positions: [houseA] });
      expect(sendMock).not.toHaveBeenCalled();
    } finally {
      if (advisor !== undefined) process.env.ADVISOR_NOTIFY_EMAIL = advisor;
    }
  });
});
