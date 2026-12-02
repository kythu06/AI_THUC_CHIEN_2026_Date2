import { describe, expect, it } from "vitest";
import {
  HOURS_OF_DAY,
  formatHcmDateDisplay,
  formatUtcToHcmDate,
  formatUtcToHcmHour,
  getTodayHcmDate,
  isSlotInPast,
  toHcmIsoRange,
} from "../src/lib/time";

describe("Asia/Ho_Chi_Minh time helpers", () => {
  it("exposes 14 integer start hours from 07:00 to 20:00 (07:00-21:00)", () => {
    expect(HOURS_OF_DAY[0]).toBe(7);
    expect(HOURS_OF_DAY[HOURS_OF_DAY.length - 1]).toBe(20);
    expect(HOURS_OF_DAY).toHaveLength(14);
  });

  it("RB-T3: converts 20:00-21:00 Asia/Ho_Chi_Minh to exact UTC timestamps without shifting date", () => {
    const { startAt, endAt } = toHcmIsoRange("2026-12-02", 20, 21);
    expect(startAt).toBe("2026-12-02T13:00:00.000Z");
    expect(endAt).toBe("2026-12-02T14:00:00.000Z");
    expect(formatUtcToHcmHour(startAt)).toBe(20);
    expect(formatUtcToHcmHour(endAt)).toBe(21);
    expect(formatUtcToHcmDate(startAt)).toBe("2026-12-02");
  });

  it("keeps 23:30 Asia/Ho_Chi_Minh on the Vietnam calendar day instead of UTC previous/next day", () => {
    const lateEveningUtc = new Date("2026-12-02T16:30:00.000Z"); // 23:30 on 2026-12-02 UTC+7
    expect(getTodayHcmDate(lateEveningUtc)).toBe("2026-12-02");
  });

  it("detects past slots accurately in Asia/Ho_Chi_Minh", () => {
    const now = new Date("2026-12-02T03:30:00.000Z"); // 10:30 UTC+7
    expect(isSlotInPast("2026-12-02", 10, now)).toBe(true);
    expect(isSlotInPast("2026-12-02", 11, now)).toBe(false);
    expect(isSlotInPast("2026-12-01", 20, now)).toBe(true);
    expect(isSlotInPast("2026-12-03", 7, now)).toBe(false);
  });

  it("rejects out-of-range or reversed hours", () => {
    expect(() => toHcmIsoRange("2026-12-02", 6, 8)).toThrow();
    expect(() => toHcmIsoRange("2026-12-02", 10, 10)).toThrow();
    expect(() => toHcmIsoRange("2026-12-02", 19, 22)).toThrow();
  });

  it("formats YYYY-MM-DD into Vietnamese display date", () => {
    expect(formatHcmDateDisplay("2026-12-02")).toBe("02/12/2026");
  });
});
