// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { informationEstimateFromLocal, informationEstimateLocalValue } from "./information-estimate";

afterEach(() => vi.unstubAllEnvs());

it("converts a local selection to an instant without imposing a future-only limit", () => {
  vi.stubEnv("TZ", "Asia/Shanghai");
  expect(informationEstimateFromLocal("2026-11-20T18:00")).toBe("2026-11-20T10:00:00.000Z");
  expect(informationEstimateLocalValue("2026-11-20T10:00:00Z")).toBe("2026-11-20T18:00");
  expect(informationEstimateFromLocal("2000-01-01T09:00:30.123")).toBe("2000-01-01T01:00:30.123Z");
});

it("formats restored instants in local time and retains supported displayed seconds", () => {
  vi.stubEnv("TZ", "America/New_York");
  expect(informationEstimateLocalValue("2026-11-20T18:00:30.123456+08:00")).toBe("2026-11-20T05:00:30.123");
});

it("distinguishes clearing from incomplete or invalid local input", () => {
  expect(informationEstimateFromLocal("")).toBe("");
  for (const value of ["2026-11-20", "2026-02-30T09:00", "2026-13-20T18:00", "2026-11-20T24:00",
    "2026-11-20T18:60", "2026-11-20T18:00Z", "2026-11-20T18:00:00.123456", "invalid"]) {
    expect(informationEstimateFromLocal(value)).toBeNull();
  }
});

it("rejects nonexistent DST times and resolves repeated times to the first occurrence", () => {
  vi.stubEnv("TZ", "America/New_York");
  expect(informationEstimateFromLocal("2026-03-08T02:30")).toBeNull();
  expect(informationEstimateFromLocal("2026-11-01T01:30")).toBe("2026-11-01T05:30:00.000Z");
});
