import { describe, expect, it } from "vitest";
import { reviewStateFor } from "./project-request-review-gate";

// Spec 0094 AC-1: bramka dla gościa i dla klienta bez zatwierdzonego B2B.
describe("reviewStateFor", () => {
  it("guest (no signed in client) goes to the gate", () => {
    expect(reviewStateFor(null)).toBe("pending_review");
  });

  it.each(["pending", "not_submitted", "rejected"])("client with B2B %s goes to the gate", (status) => {
    expect(reviewStateFor({ b2bVerificationStatus: status })).toBe("pending_review");
  });

  it("client with approved B2B skips the gate", () => {
    expect(reviewStateFor({ b2bVerificationStatus: "approved" })).toBe("open");
  });
});
