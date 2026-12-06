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
  await page.getByLabel("Operating window").click();
  await page.getByRole("option", { name: /^SC-001 / }).click();
  await page.getByRole("button", { name: "Start investigation" }).click();
  await page.getByRole("link", { name: "View report" }).click();
  await expect(
    page.getByRole("heading", { name: "Evidence register" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Approve ticket" }).click();
  await expect(page.getByText(/^SIM-[a-f0-9]+$/)).toBeVisible();
  await page.getByRole("link", { name: "Benchmarks" }).click();
  await expect(
    page.getByRole("heading", { name: "All metrics" }),
  ).toBeVisible();
});

test("replay a pressure excursion on the digital twin", async ({ page }) => {
  await page.goto("/twin?asset=CMP-303&scenario=SC-008");
  await expect(page.locator("canvas")).toBeVisible();
  await expect(page.getByText("Pressure exceeded 8.48 bar")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Focus Receiver tank" }),
  ).toBeVisible();
  const timeline = page.getByRole("slider", { name: "Timeline" });
  await page.getByRole("button", { name: "Jump to crossing" }).click();
  await expect(timeline).not.toHaveAttribute("aria-valuetext", "Elapsed 07:50");
  await page.getByRole("button", { name: "Play replay" }).click();
  await expect(page.getByRole("button", { name: "Pause replay" })).toBeVisible();
});

test("simulate a cooling fault and watch it cross the limit", async ({
  page,
}) => {
  await page.goto("/twin?asset=MTR-101&source=simulator");
  await expect(page.locator("canvas")).toBeVisible();
  await page.getByLabel("Fault").click();
  await page.getByRole("option", { name: "Cooling fouling" }).click();
  await page.getByRole("radio", { name: "Severe" }).click();
  await page.getByRole("button", { name: "Run simulation" }).click();
  await expect(page.getByText("Temperature exceeded 80 °C")).toBeVisible();
  await expect(page.getByText(/Showing severe cooling fouling from 03:00/)).toBeVisible();
  // Switching back to recorded data leaves simulator mode. The switch is a React transition,
  // which a CPU-starved runner may hold for up to React's own 5 s limit, the same as the
  // default expect timeout, so this check gets room beyond it.
  await page.getByRole("radio", { name: "Recorded" }).click();
  await expect(page).not.toHaveURL(/source=simulator/, { timeout: 15_000 });
});

test("import a CSV and replay it, or see what to fix", async ({ page }) => {
  await page.goto("/twin?asset=MTR-101&source=import");
  const rows = ["minute,vibration,temperature,pressure,power,speed"];
  for (let m = 0; m <= 470; m += 10)
    rows.push(`${m},2.2,${m >= 300 ? 85 : 64},6,18,1480`);
  const chooser = page.getByLabel("Choose CSV file");
  await chooser.setInputFiles({
    name: "motor.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(rows.join("\n")),
  });
  await expect(page.getByText("Temperature exceeded 80 °C")).toBeVisible();
  await expect(page.getByText(/Showing 48 readings from motor\.csv/)).toBeVisible();
  await chooser.setInputFiles({
    name: "broken.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("minute,vibration\n0,2\n10,2\n"),
  });
  await expect(page.getByText(/Missing column 'temperature'/)).toBeVisible();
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
  await page.getByRole("link", { name: "Reports", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Diagnostic reports", exact: true }),
  ).toBeVisible();
});
