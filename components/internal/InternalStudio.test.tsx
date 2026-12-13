import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import InternalStudioPage from "@/app/[locale]/internal/studio/page";
import { internalHref, resolveCurrent } from "./internal-nav";

const auth = vi.hoisted(() => vi.fn());
vi.mock("@/auth", () => ({ auth }));
vi.mock("next/navigation", () => ({
  redirect: (href: string) => {
    throw new Error(href);
  },
}));
vi.mock("@/components/studio/scene", () => ({
  mount: () => ({ dispose: vi.fn(), update: vi.fn() }),
}));

const page = () =>
  InternalStudioPage({ params: Promise.resolve({ locale: "pl" }) });

it("returns visitors to the studio after login", async () => {
  auth.mockResolvedValue(null);
  await expect(page()).rejects.toThrow(
    "/pl/login?callbackUrl=%2Fpl%2Finternal%2Fstudio",
  );
});

it.each(["producer", "client"])(
  "redirects %s away from the admin demo",
  async (role) => {
    auth.mockResolvedValue({ user: { role } });
    await expect(page()).rejects.toThrow(/^\/pl$/);
  },
);

it("opens the beta for admins and saves only the demo draft", async () => {
  const section = resolveCurrent("/pl/internal/studio", "pl")?.section;
  expect(section?.beta).toBe(true);
  expect(internalHref("pl", section!.tabs[0].paths[0])).toBe(
    "/pl/internal/studio",
  );
  auth.mockResolvedValue({ user: { id: "demo-admin", role: "admin" } });
  render(await page());
  expect(await screen.findByText("Beta testy")).toBeVisible();
  fireEvent.click(screen.getByRole("checkbox"));
  expect(localStorage.getItem("studio-admin-beta-v1:demo-admin")).toBeTruthy();
  expect(localStorage.getItem("studio-v1:demo-admin")).toBeNull();
  localStorage.removeItem("studio-admin-beta-v1:demo-admin");
});
