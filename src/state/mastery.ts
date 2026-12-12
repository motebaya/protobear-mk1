import { useSyncExternalStore } from "react";
import type { GameId } from "@/content/games";
import { medalFor, type MedalTier } from "@/state/commendations";

/**
 * SIM MASTERY — the replay ladder behind the nine training sims.
 *
 * A high score is a single number and a medal is one threshold; neither gives
 * a visitor a reason to come back to a sim they already like. Mastery adds a
 * three-step ladder per sim that combines *time invested* (runs completed) with
 * *skill demonstrated* (best score reaching the existing medal thresholds), and
 * pays XP once per tier — never per run.
 *
 * Everything here is derived from records the arcade already keeps; the only
 * new persisted state is a per-sim run count and the highest tier reached.
 */

export type MasteryTier = "cleared" | "adept" | "elite";

export const MASTERY_TIERS: MasteryTier[] = ["cleared", "adept", "elite"];

export const MASTERY_META: Record<MasteryTier, { label: string; glyph: string; xp: number; runs: number }> = {
  cleared: { label: "CLEARED", glyph: "▮", xp: 60, runs: 1 },
  adept: { label: "ADEPT", glyph: "▮▮", xp: 150, runs: 5 },
  elite: { label: "ELITE", glyph: "▮▮▮", xp: 400, runs: 15 },
};

export interface SimProgress {
  runs: number;
  /** 0 = none, 1 = cleared, 2 = adept, 3 = elite */
  tier: 0 | 1 | 2 | 3;
}

export type MasteryState = Partial<Record<GameId, SimProgress>>;

const KEY = "pbmk1:mastery";

/** Runs and skill both matter: five lucky runs are not mastery. */
export function tierFor(runs: number, best: number, sim: GameId): 0 | 1 | 2 | 3 {
  const medal: MedalTier | null = medalFor(sim, best);
  if (runs >= MASTERY_META.elite.runs && (medal === "silver" || medal === "gold")) return 3;
  if (runs >= MASTERY_META.adept.runs && medal !== null) return 2;
  if (runs >= MASTERY_META.cleared.runs) return 1;
  return 0;
}

/** Human-readable next objective, or null when the ladder is finished. */
export function nextMastery(
  runs: number,
  best: number,
  sim: GameId,
): { tier: MasteryTier; runsNeeded: number; scoreNeeded: boolean } | null {
  const tier = tierFor(runs, best, sim);
  if (tier >= 3) return null;
  const next = MASTERY_TIERS[tier];
  const meta = MASTERY_META[next];
  const medal = medalFor(sim, best);
  const scoreNeeded = next === "adept" ? medal === null : next === "elite" ? medal === "bronze" : false;
  return { tier: next, runsNeeded: Math.max(0, meta.runs - runs), scoreNeeded };
}

function valid(state: unknown): MasteryState {
  if (!state || typeof state !== "object") return {};
  const out: MasteryState = {};
  for (const [k, v] of Object.entries(state as Record<string, unknown>)) {
    if (!v || typeof v !== "object") continue;
    const rec = v as { runs?: unknown; tier?: unknown };
    if (typeof rec.runs !== "number" || !Number.isFinite(rec.runs) || rec.runs < 0) continue;
    const tier = rec.tier === 1 || rec.tier === 2 || rec.tier === 3 ? rec.tier : 0;
    out[k as GameId] = { runs: Math.min(9999, Math.floor(rec.runs)), tier };
  }
  return out;
}

function read(): MasteryState {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? valid(JSON.parse(raw)) : {};
  } catch {
    return {};
  }
}

let state: MasteryState = read();
const listeners = new Set<() => void>();

/** Three-pip ladder for UI: ▮▮▯ = adept. */
export function masteryMark(tier: number): string {
  return [0, 1, 2].map((i) => (i < tier ? "▮" : "▯")).join("");
}

export const masteryStore = {
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  },
  getSnapshot: () => state,
  get: (sim: GameId): SimProgress => state[sim] ?? { runs: 0, tier: 0 },
  /** Called by the arcade after a completed run. Returns the tier gained. */
  recordRun(sim: GameId, best: number): { tierUp: MasteryTier | null; xp: number; tier: 0 | 1 | 2 | 3 } {
    const prev = state[sim] ?? { runs: 0, tier: 0 };
    const runs = prev.runs + 1;
    const next = Math.max(prev.tier, tierFor(runs, best, sim)) as 0 | 1 | 2 | 3;
    state = { ...state, [sim]: { runs, tier: next } };
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      /* private mode */
    }
    listeners.forEach((fn) => fn());

    let tierUp: MasteryTier | null = null;
    let xp = 0;
    for (let t = prev.tier + 1; t <= next; t++) {
      const tier = MASTERY_TIERS[t - 1];
      xp += MASTERY_META[tier].xp;
      tierUp = tier;
    }
    return { tierUp, xp, tier: next };
  },
};

/** Subscribes to the per-sim mastery records. */
export function useMastery(): MasteryState {
  return useSyncExternalStore(masteryStore.subscribe, masteryStore.getSnapshot);
}

/** Resets the in-module cache — test-only. */
export function __resetMasteryForTests() {
  state = {};
}
