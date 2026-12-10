import { describe, expect, it } from "vitest";
import { dailyChallenge, hashSeed, mulberry32, msUntilRollover, utcDateKey } from "./daily";

describe("mulberry32", () => {
  it("is deterministic for the same seed", () => {
    const a = mulberry32(12345);
    const b = mulberry32(12345);
    const seqA = Array.from({ length: 16 }, () => a());
    const seqB = Array.from({ length: 16 }, () => b());
    expect(seqA).toEqual(seqB);
  });

  it("produces values in [0, 1)", () => {
    const rng = mulberry32(42);
    for (let i = 0; i < 1000; i++) {
      const v = rng();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it("different seeds diverge", () => {
    expect(mulberry32(1)()).not.toBe(mulberry32(2)());
  });
});

describe("hashSeed", () => {
  it("is stable and well spread", () => {
    expect(hashSeed("pbmk1:daily:2026-11-05")).toBe(hashSeed("pbmk1:daily:2026-11-05"));
    expect(hashSeed("a")).not.toBe(hashSeed("b"));
  });
});

describe("dailyChallenge", () => {
  it("is a pure function of the date key", () => {
    const a = dailyChallenge("2026-11-05");
    const b = dailyChallenge("2026-11-05");
    expect(a).toEqual(b);
  });

  it("changes with the date (statistically — sampled)", () => {
    const keys = Array.from({ length: 30 }, (_, i) => `2026-10-${String(i + 1).padStart(2, "0")}`);
    const sigs = new Set(keys.map((k) => `${dailyChallenge(k).sim}:${dailyChallenge(k).target}`));
    // 30 days must not collapse to one directive
    expect(sigs.size).toBeGreaterThan(3);
  });

  it("always references a real sim with a positive target and XP", () => {
    for (let d = 0; d < 120; d++) {
      const key = `2027-01-${String(d + 1).padStart(2, "0")}`;
      const ch = dailyChallenge(key);
      expect(["packet-storm", "grid-runner", "purge-protocol", "void-sweeper", "firewall-routing", "data-serpent", "overclock", "signal-echo", "wallbreach"]).toContain(ch.sim);
      expect(ch.target).toBeGreaterThan(0);
      expect(ch.xp).toBeGreaterThan(0);
      expect(ch.objective).toContain(String(ch.target));
    }
  });
});

describe("utcDateKey + rollover", () => {
  it("uses UTC calendar days", () => {
    // 23:30 UTC on Nov 5 → "2026-11-05"
    expect(utcDateKey(new Date("2026-11-05T23:30:00Z"))).toBe("2026-11-05");
    // 00:30 UTC on Nov 6 → "2026-11-06"
    expect(utcDateKey(new Date("2026-11-06T00:30:00Z"))).toBe("2026-11-06");
  });

  it("rollover is less than 24h away and non-negative", () => {
    const ms = msUntilRollover(new Date("2026-11-05T12:00:00Z"));
    expect(ms).toBe(12 * 3_600_000);
    expect(msUntilRollover()).toBeGreaterThan(0);
  });
});
