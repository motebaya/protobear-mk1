import type { GameId } from "@/content/games";

/**
 * Daily directive — brief §9.4: deterministic, date-based challenges.
 *
 * - the challenge for a given UTC date is a pure function of that date
 * - mulberry32 seeded via FNV-1a so every client sees the same directive
 * - UTC date boundaries (a defined timezone), no global ranking claims —
 *   state is local to this terminal (there is no backend)
 */

export function hashSeed(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** UTC calendar day key, "YYYY-MM-DD" — the directive's identity. */
export function utcDateKey(d: Date = new Date()): string {
  return d.toISOString().slice(0, 10);
}

export interface DailyChallenge {
  sim: GameId;
  simName: string;
  metric: string;
  metricLabel: string;
  target: number;
  objective: string;
  xp: number;
}

interface DailyOption {
  sim: GameId;
  simName: string;
  metric: string;
  metricLabel: string;
  unit: string;
  targets: [number, number, number]; // recon / assault / nightmare tier
}

const OPTIONS: DailyOption[] = [
  { sim: "packet-storm", simName: "PACKET STORM", metric: "score", metricLabel: "SCORE", unit: "pts", targets: [2000, 3500, 5000] },
  { sim: "grid-runner", simName: "GRIDRUNNER", metric: "score", metricLabel: "SCORE", unit: "pts", targets: [1500, 3000, 5000] },
  { sim: "purge-protocol", simName: "PURGE PROTOCOL", metric: "purged", metricLabel: "PURGED", unit: "payloads", targets: [40, 70, 110] },
  { sim: "void-sweeper", simName: "VOID SWEEPER", metric: "kills", metricLabel: "KILLS", unit: "hostiles", targets: [25, 40, 60] },
  { sim: "firewall-routing", simName: "FIREWALL ROUTING", metric: "level", metricLabel: "LEVEL", unit: "", targets: [4, 6, 8] },
  { sim: "data-serpent", simName: "DATA SERPENT", metric: "packets", metricLabel: "PACKETS", unit: "packets", targets: [8, 14, 22] },
  { sim: "overclock", simName: "OVERCLOCK", metric: "score", metricLabel: "SCORE", unit: "pts", targets: [2000, 4000, 6500] },
  { sim: "signal-echo", simName: "SIGNAL ECHO", metric: "level", metricLabel: "LEVEL", unit: "", targets: [4, 6, 9] },
  { sim: "wallbreach", simName: "WALLBREACH", metric: "bricks", metricLabel: "BRICKS", unit: "bricks", targets: [24, 44, 68] },
];

const TIER_NAMES = ["RECON", "ASSAULT", "NIGHTMARE"];
const TIER_XP = [60, 90, 130];

/** The directive for a UTC date — pure, deterministic, testable. */
export function dailyChallenge(dateKey: string): DailyChallenge {
  const rng = mulberry32(hashSeed(`pbmk1:daily:${dateKey}`));
  const opt = OPTIONS[Math.floor(rng() * OPTIONS.length)];
  const tier = Math.floor(rng() * 3);
  const target = opt.targets[tier];
  const objective = opt.unit
    ? `${opt.metricLabel} ≥ ${target} ${opt.unit}`
    : `${opt.metricLabel} ≥ ${target}`;
  return {
    sim: opt.sim,
    simName: opt.simName,
    metric: opt.metric,
    metricLabel: opt.metricLabel,
    target,
    objective: `${TIER_NAMES[tier]} — ${objective}`,
    xp: TIER_XP[tier],
  };
}

/** Milliseconds until the next UTC midnight (directive rollover). */
export function msUntilRollover(now: Date = new Date()): number {
  const next = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0, 0, 0, 0,
  );
  return next - now.getTime();
}
