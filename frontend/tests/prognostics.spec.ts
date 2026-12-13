import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("recompute a forecast from earlier readings and export it", async ({
  page,
}) => {
  await page.goto("/prognostics");
  await expect(page.getByText("Estimated range 12 to 36 cycles")).toBeVisible();
  await page.getByRole("radio", { name: "Fleet", exact: true }).click();
  await expect(page.getByText("Estimated range 17 to 47 cycles")).toBeVisible();
  const slider = page.getByRole("slider", { name: "Observation cycle" });
  await slider.press("Home");
  await expect(page.getByText("Observed at cycle 30")).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export forecast" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("FD001_engine_24_cycle_30_fleet.csv");
  const rows = (await readFile(await file.path(), "utf8"))
    .split("\n")
    .slice(1)
    .map((s) => s.split(","));
  expect(rows.filter((row) => row[7])).toHaveLength(16);
  expect(
    rows.filter((row) => Number(row[6]) > 30).every((row) => !row[7] && row[8]),
  ).toBe(true);
  await page.getByRole("button", { name: "Latest" }).click();
  await expect(page.getByText("Observed at cycle 186")).toBeVisible();
  await page.getByLabel("Engine", { exact: true }).click();
  await page.getByRole("option", { name: "Engine 001" }).click();
  await expect(page.getByText("Observed at cycle 31")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole("link", { name: "Life", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});

test("adaptive pump calibration follows the report", async ({ page }) => {
  await page.goto("/hydraulics");
  await page.getByRole("radio", { name: "Adaptive" }).click();
  await expect(page.getByText(/reference cycles within/)).toBeVisible();
  await expect(page.getByText(/missed 1 leakage case/)).toBeVisible();
  await page.getByRole("button", { name: "Investigate readings" }).click();
  await page.getByRole("link", { name: "View report" }).click();
  await expect(page.getByText(/Calibration used 60/).first()).toBeVisible();
  await page.getByRole("link", { name: "View cycle" }).click();
  await expect(page).toHaveURL(/cycle=1&adaptive=true/);
  await expect(page.getByRole("radio", { name: "Adaptive" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
});
