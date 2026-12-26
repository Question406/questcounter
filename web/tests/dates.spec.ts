import { expect, test } from "@playwright/test";
import { plus, shift, valid } from "../src/lib/dates";

test("planning and reminder dates cross daylight saving and year boundaries by day", () => {
  expect(plus("2026-03-08", 1)).toBe("2026-03-09");
  expect(plus("2026-11-02", -1)).toBe("2026-11-01");
  expect(plus("2027-01-01", -1)).toBe("2026-12-31");
  expect(plus("9999-12-31", 1)).toBe("");
  expect(plus("0001-01-01", -1)).toBe("");
});

test("month navigation clamps the day and rejects impossible typed dates", () => {
  expect(shift("2028-01-31", 1)).toBe("2028-02-29");
  expect(shift("2028-02-29", -12)).toBe("2027-02-28");
  expect(valid("2028-02-29")).toBe(true);
  expect(valid("2027-02-29")).toBe(false);
  expect(valid("2027-2-9")).toBe(false);
});
