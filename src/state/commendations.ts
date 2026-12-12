import type { GameId } from "@/content/games";

/**
 * Commendations — brief §9.3: medal tiers for arcade performance so score
 * records become an inspectable collection, not a single number. Tiers are
 * computed from persisted high scores (no separate persistence needed).
 */

export type MedalTier = "bronze" | "silver" | "gold";

interface TierDef {
  bronze: number;
  silver: number;
  gold: number;
}

/** Score thresholds per sim — tuned so bronze is a solid first session. */
const TIERS: Record<GameId, TierDef> = {
  "packet-storm": { bronze: 1500, silver: 4000, gold: 9000 },
  "grid-runner": { bronze: 1200, silver: 3000, gold: 7000 },
  "purge-protocol": { bronze: 1000, silver: 2500, gold: 6000 },
  "void-sweeper": { bronze: 2500, silver: 8000, gold: 18000 },
  "firewall-routing": { bronze: 600, silver: 1500, gold: 3200 },
  "data-serpent": { bronze: 300, silver: 800, gold: 1600 },
  "overclock": { bronze: 2000, silver: 5000, gold: 10000 },
  "signal-echo": { bronze: 400, silver: 1000, gold: 2200 },
  "wallbreach": { bronze: 500, silver: 1300, gold: 2800 },
};

/** The medal earned for a best score, or null when none yet. */
export function medalFor(sim: GameId, best: number): MedalTier | null {
  const t = TIERS[sim];
  if (best >= t.gold) return "gold";
  if (best >= t.silver) return "silver";
  if (best >= t.bronze) return "bronze";
  return null;
}

/** Next threshold above the current best (for "X to next medal" hints). */
export function nextThreshold(sim: GameId, best: number): { tier: MedalTier; at: number } | null {
  const t = TIERS[sim];
  if (best < t.bronze) return { tier: "bronze", at: t.bronze };
  if (best < t.silver) return { tier: "silver", at: t.silver };
  if (best < t.gold) return { tier: "gold", at: t.gold };
  return null;
}

export const MEDAL_STYLE: Record<MedalTier, { label: string; glyph: string; color: string }> = {
  gold: { label: "GOLD", glyph: "◆◆", color: "rgb(var(--pb-amber))" },
  silver: { label: "SILVER", glyph: "◆", color: "rgb(190 205 220)" },
  bronze: { label: "BRONZE", glyph: "◈", color: "rgb(205 127 80)" },
};

/** Count of sims holding each tier — for summary lines on the service card. */
export function medalSummary(bestBySim: Record<string, number>): {
  gold: number;
  silver: number;
  bronze: number;
} {
  let gold = 0;
  let silver = 0;
  let bronze = 0;
  for (const sim of Object.keys(TIERS) as GameId[]) {
    const m = medalFor(sim, bestBySim[sim] ?? 0);
    if (m === "gold") gold++;
    else if (m === "silver") silver++;
    else if (m === "bronze") bronze++;
  }
  return { gold, silver, bronze };
}
