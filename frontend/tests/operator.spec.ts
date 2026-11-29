import { expect, test } from "@playwright/test";

test("review and approve an offline investigation", async ({
  page,
  request,
}) => {
  const health = await request.get("/health");
  expect(
    (await health.json()).mock,
    "The operator test requires a mock backend",
  ).toBe(true);
  await page.goto("/");
  await page.getByRole("button", { name: "New investigation" }).click();
  await page.getByLabel("Operating window").selectOption("SC-001");
  await page.getByRole("button", { name: "Start investigation" }).click();
  await page.getByRole("link", { name: "View report" }).click();
  await expect(
    page.getByRole("heading", { name: "Evidence register" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Approve ticket" }).click();
  await expect(page.getByText(/^SIM-[a-f0-9]+$/)).toBeVisible();
  await page.getByRole("link", { name: "Benchmarks" }).click();
  await expect(
    page.getByRole("heading", { name: "Mode comparison" }),
  ).toBeVisible();
});

test("inspect measurements and navigate at phone width", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByText("Inspect measurements").click();
  await expect(
    page.getByRole("columnheader", { name: "Elapsed time" }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.getByRole("button", { name: "Toggle color theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Toggle navigation" }).click();
  await page.getByRole("link", { name: "Diagnostic reports" }).click();
  await expect(
    page.getByRole("heading", { name: "Diagnostic reports", exact: true }),
  ).toBeVisible();
});
