import { expect, test } from "@playwright/test";

test("the console stays one click away and replay opens at the chosen sample", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("banner")
    .getByRole("link", { name: "Open console" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Fleet overview" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "ForgeMind home" }).click();
  const timeline = page.getByRole("slider", { name: "Motor replay time" });
  await expect(timeline).toHaveValue("47");
  await page.getByRole("button", { name: "Play motor replay" }).click();
  await page.getByRole("button", { name: "Pause motor replay" }).click();
  await timeline.press("Home");
  await timeline.press("ArrowRight");
  await expect(timeline).toHaveAttribute("aria-valuetext", /00:10 elapsed/);
  await page.getByRole("link", { name: "Inspect in 3D" }).click();
  await expect(page.getByRole("slider", { name: "Timeline" })).toHaveAttribute(
    "aria-valuetext",
    "Elapsed 00:10",
  );
});

test("mobile menu, simulation and the engine experiment", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByText("Bearing vibration")).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  const menu = page.getByRole("button", { name: "Product menu" });
  await menu.click();
  await menu.press("Escape");
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await menu.click();
  await page.getByRole("link", { name: "Simulation" }).click();
  await page.getByRole("radio", { name: "Fast" }).click();
  await expect(page.locator("#costs strong")).toHaveText(
    "Reduce until service",
  );
  await page.getByRole("link", { name: "Edit cost assumptions" }).click();
  await expect(page.getByRole("radio", { name: "Fast" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await expect(page.locator("#comparison strong")).toHaveText(
    "Reduce until service",
  );
  await page.goto("/");
  await expect(
    page.getByRole("link", { name: "View on GitHub" }),
  ).toHaveAttribute("href", "https://github.com/ahmedmaaloul/ForgeMind");
  await page.getByRole("link", { name: "Try the engine experiment" }).click();
  await expect(page.getByText("Estimated range 12 to 36 cycles")).toBeVisible();
});

test("product page recovers when the simulation is unavailable", async ({
  page,
}) => {
  await page.route("**/api/v1/planning", (r) => r.abort(), { times: 1 });
  await page.goto("/");
  await expect(page.getByText(/Simulation unavailable/)).toBeVisible();
  await page.locator("#costs").getByRole("button", { name: "Retry" }).click();
  await expect(page.locator("#costs strong")).toHaveText("Planned service");
});
