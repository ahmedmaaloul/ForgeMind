import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("test turbine estimates against later records and export the selected evidence", async ({
  page,
}) => {
  await page.goto("/planning?view=history");
  await expect(page.getByText("147 prior · 128 test")).toBeVisible();
  await expect(page.getByText("97.96 h")).toBeVisible();
  await expect(
    page.getByRole("row").filter({ hasText: "K5.2018.11" }),
  ).toContainText("39.08 h");
  await page.getByRole("radio", { name: "Average" }).click();
  await expect(page.getByText("189.94 h")).toBeVisible();
  await page
    .getByRole("combobox", { name: "Asset" })
    .selectOption({ label: "KEL01" });
  await expect(page.getByText("33 prior · 24 test")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Apply to scenario" }),
  ).toHaveCount(0);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export evidence" }).click();
  const lines = (await readFile(await (await download).path(), "utf8")).split(
    "\n",
  );
  expect(lines).toHaveLength(94);
  expect(
    lines
      .slice(1)
      .every((r) => r.includes("KEL01") && r.includes("kelmarsh_v4")),
  ).toBe(true);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});
