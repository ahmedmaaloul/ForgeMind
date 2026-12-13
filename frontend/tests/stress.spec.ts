import { expect, test } from "@playwright/test";
import { stress } from "../lib/twin";

test("stress preserves the region above the operating limit for critical colours", () => {
  expect(stress(60, 64, 80)).toBe(0);
  expect(stress(72, 64, 80)).toBe(0.5);
  expect(stress(80, 64, 80)).toBe(1);
  expect(stress(88, 64, 80)).toBe(1.5);
  expect(stress(79, 80, 80)).toBe(0);
  expect(stress(88, 84, 80)).toBeCloseTo(1.1);
});
