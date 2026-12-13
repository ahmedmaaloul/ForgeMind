import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("compare all cases, change costs, block invalid exports and reset", async ({
  page,
}) => {
  await page.goto("/planning");
  const winner = page.locator("#comparison strong");
  await expect(winner).toHaveText("Planned service");
  await page.getByRole("radio", { name: "Fast" }).click();
  await expect(winner).toHaveText("Reduce until service");
  await page.getByRole("radio", { name: "Slow" }).click();
  await expect(winner).toHaveText("Continue");
  await page.getByRole("radio", { name: "Base" }).click();
  const service = page
    .locator("details")
    .filter({ hasText: "Planned service" });
  await service.locator("summary").click();
  await expect(service.getByText("€1,200.00")).toBeVisible();
  await page.getByLabel("Service cost (€)").fill("9500");
  await expect(winner).toHaveText("Reduce output");
  await expect(service.getByText("€9,500.00")).toBeVisible();
  const download = page.getByRole("button", { name: "Export CSV" });
  await page.getByLabel("Days to compare").fill("3");
  await expect(page.locator("main").getByRole("alert")).toContainText(
    "0 to 71",
  );
  await expect(download).toBeDisabled();
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(winner).toHaveText("Planned service");
  await expect(download).toBeEnabled();
  const file = page.waitForEvent("download");
  await download.click();
  const [header, ...data] = (
    await readFile(await (await file).path(), "utf8")
  ).split("\n");
  const keys = header.split(",");
  expect(data).toHaveLength(12);
  for (const line of data) {
    const row = line.split(",");
    expect(row).toHaveLength(keys.length);
    expect(row[keys.indexOf("planned_cost")]).toBe("1200");
    expect(Number(row[keys.indexOf("kwh")])).toBeGreaterThan(0);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.getByRole("radio", { name: "Engine forecast" }).click();
  await expect(page.getByText(/24 cycles left/)).toBeVisible();
  await expect(page.getByText(/€8,300.00 less than continuing/)).toBeVisible();
  await expect(page.getByText("€5,300.00", { exact: true })).toBeVisible();
  await page.getByRole("radio", { name: "Late" }).click();
  await expect(winner).toHaveText("Continue");
});

test("plan against an earlier forecast using the selected calibration", async ({
  page,
}) => {
  await page.goto("/prognostics");
  await page.getByRole("radio", { name: "Fleet", exact: true }).click();
  await expect(page.getByText("Estimated range 17 to 47 cycles")).toBeVisible();
  await page.getByRole("slider", { name: "Observation cycle" }).press("Home");
  await page.getByRole("link", { name: "Compare maintenance costs" }).click();
  await expect(page.getByText(/Engine 24 · fleet · cycle 30/)).toBeVisible();
});

test("plan from the displayed twin window even after an unsimulated edit", async ({
  page,
}) => {
  await page.goto("/twin?asset=MTR-101&source=simulator");
  await expect(page.getByText(/Showing severe bearing wear/)).toBeVisible();
  await page.getByLabel("Fault").click();
  await page.getByRole("option", { name: "Cooling fouling" }).click();
  await page.getByRole("link", { name: "Compare maintenance costs" }).click();
  await expect(
    page.getByText(/bearing degradation · 100% severity/),
  ).toBeVisible();
  await expect(page.getByText(/Repair at hour 0/)).toHaveCount(4);
});
