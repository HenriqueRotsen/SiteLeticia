import { describe, expect, it } from "vitest";
import { patientWaitMs, remainingWaitMs } from "@/lib/labs/patient-wait";

describe("patientWaitMs", () => {
  it("keeps the wait between 1.5 s and 13 s", () => {
    expect(patientWaitMs()).toBe(13_000);
    expect(patientWaitMs("abc")).toBe(13_000);
    expect(patientWaitMs(60_000)).toBe(13_000);
    expect(patientWaitMs(100)).toBe(1_500);
    expect(patientWaitMs(8_200.4)).toBe(8_200);
  });
});

describe("remainingWaitMs", () => {
  it("discounts the upload time so the whole send fits in 15 s", () => {
    expect(remainingWaitMs(0, 1_000)).toBe(13_000);
    expect(remainingWaitMs(0, 6_000)).toBe(8_000);
    expect(remainingWaitMs(0, 20_000)).toBe(1_500);
  });
});
