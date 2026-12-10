import { lazy, Suspense, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { audio } from "@/audio/miniAudio";
import { achievementStore } from "@/state/achievements";
import { GAMES, type GameId } from "@/content/games";
import { getHighScore, HS_EVENT } from "@/games/engine";
import { activeMission, MISSIONS } from "@/content/missions";
import { progressStore, useProgress } from "@/state/progress";
import { masteryStore, masteryMark, nextMastery, useMastery } from "@/state/mastery";
import { dailyChallenge, msUntilRollover, utcDateKey } from "@/lib/daily";
import { dailyStore, useDaily } from "@/state/daily";
import { utcWeekKey, weekDates, WEEKDAY_GLYPHS } from "@/lib/week";
import { CONTRACT, contractProgress, contractStore, useContract } from "@/state/contract";
import { petStore } from "@/state/pet";
import { launchIntent } from "@/state/launchIntent";
import { DecodeText } from "@/components/ui/DecodeText";
import { useShell } from "@/os/shell";
import { CabinetArt } from "./CabinetArt";

/** Five simulations + the engine are ~2,500 LOC that nobody needs until they
 *  press LAUNCH — split into their own chunk (audit PERF-002). */
const GameOverlay = lazy(() =>
  import("./GameOverlay").then((m) => ({ default: m.GameOverlay })),
);

function SimLoading() {
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-void/[0.985] font-mono text-[11px] tracking-[0.35em] text-cyan" role="status">
      ▸ SPOOLING SIMULATION…
    </div>
  );
}

/** Little inline SVG emblems per cabinet. */
function Emblem({ id }: { id: GameId }) {
  if (id === "packet-storm") {
    return (
      <svg viewBox="0 0 48 48" className="h-10 w-10" aria-hidden>
        <circle cx="24" cy="24" r="14" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="6 5" />
        <circle cx="24" cy="24" r="5" fill="currentColor" opacity="0.5" />
        <path d="M24 2v9M24 37v9M2 24h9M37 24h9" style={{ stroke: "var(--pb-amber)" }} strokeWidth="2" />
      </svg>
    );
  }
  if (id === "grid-runner") {
    return (
      <svg viewBox="0 0 48 48" className="h-10 w-10" aria-hidden>
        <path d="M8 30 24 14l16 16M12 38h24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M30 10l6-4-2 7" fill="none" style={{ stroke: "var(--pb-amber)" }} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (id === "void-sweeper") {
    return (
      <svg viewBox="0 0 48 48" className="h-10 w-10" aria-hidden>
        <path d="M6 24h26M18 24l-6-8M18 24l-6 8M32 24l-8-7v14z" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="41" cy="24" r="3" fill="#ff5b5b" />
      </svg>
    );
  }
  if (id === "firewall-routing") {
    return (
      <svg viewBox="0 0 48 48" className="h-10 w-10" aria-hidden>
        <rect x="4" y="19" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="2.5" />
        <rect x="34" y="5" width="10" height="10" fill="none" style={{ stroke: "var(--pb-amber)" }} strokeWidth="2.5" />
        <rect x="34" y="33" width="10" height="10" fill="none" style={{ stroke: "var(--pb-amber)" }} strokeWidth="2.5" />
        <path d="M14 24h8V10h12M22 24v14h12" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
      </svg>
    );
  }
  if (id === "data-serpent") {
    return (
      <svg viewBox="0 0 48 48" className="h-10 w-10" aria-hidden>
        <path d="M6 32c6-10 12 4 18-4s10-8 14-4" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        <rect x="36" y="10" width="7" height="7" transform="rotate(45 39.5 13.5)" style={{ fill: "var(--pb-amber)" }} />
        <circle cx="10" cy="30" r="1.8" fill="#08090c" />
      </svg>
    );
  }
  if (id === "overclock") {
    return (
      <svg viewBox="0 0 48 48" className="h-10 w-10" aria-hidden>
        <path d="M10 4v30M19 4v30M28 4v30M37 4v30" stroke="currentColor" strokeWidth="2" opacity="0.55" />
        <path d="M4 36h40" style={{ stroke: "var(--pb-amber)" }} strokeWidth="2.5" />
        <path d="M19 12l4 6h-8z" style={{ fill: "var(--pb-amber)" }} />
        <path d="M28 22l4 6h-8z" fill="currentColor" />
      </svg>
    );
  }
  if (id === "signal-echo") {
    return (
      <svg viewBox="0 0 48 48" className="h-10 w-10" aria-hidden>
        <circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="2" />
        <circle cx="24" cy="12" r="4" style={{ fill: "var(--pb-amber)" }} />
        <circle cx="36" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="2" />
        <circle cx="12" cy="24" r="4" fill="none" stroke="currentColor" strokeWidth="2" />
        <circle cx="24" cy="24" r="4" fill="currentColor" />
        <circle cx="36" cy="24" r="4" fill="none" stroke="currentColor" strokeWidth="2" />
        <circle cx="12" cy="36" r="4" fill="none" stroke="currentColor" strokeWidth="2" />
        <circle cx="24" cy="36" r="4" fill="none" stroke="currentColor" strokeWidth="2" />
        <circle cx="36" cy="36" r="4" fill="none" style={{ stroke: "var(--pb-amber)" }} strokeWidth="2" />
      </svg>
    );
  }
  if (id === "wallbreach") {
    return (
      <svg viewBox="0 0 48 48" className="h-10 w-10" aria-hidden>
        <path d="M6 8h10v6H6zM18 8h10v6H18zM30 8h10v6H30zM12 17h10v6H12zM24 17h10v6H24z" fill="none" stroke="currentColor" strokeWidth="2" />
        <circle cx="24" cy="32" r="3.5" style={{ fill: "var(--pb-amber)" }} />
        <path d="M12 42h24" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 48 48" className="h-10 w-10" aria-hidden>
      <path d="M14 8h-6v32h6M34 8h6v32h-6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M18 30h12" style={{ stroke: "var(--pb-amber)" }} strokeWidth="2.5" strokeLinecap="round" />
      <path d="M18 16h8M18 22h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity="0.6" />
    </svg>
  );
}

/**
 * Grants the weekly contract if its three clauses are met — called after any
 * qualifying action so the payout cannot be missed, and cannot pay twice.
 */
function settleContract(): string | null {
  const reward = contractStore.claim();
  if (!reward) return null;
  progressStore.addXP(reward.xp);
  petStore.addBond(reward.bond);
  petStore.grantTreats(reward.treats);
  achievementStore.unlock("contractor");
  return `WEEKLY CONTRACT COMPLETE — +${reward.xp} XP`;
}

/** One contract clause with its progress rail. */
function Clause({ label, value, target }: { label: string; value: number; target: number }) {
  const pct = Math.min(100, Math.round((Math.min(value, target) / target) * 100));
  const met = value >= target;
  return (
    <div>
      <div className="flex items-center justify-between gap-2 font-mono text-[10px] tracking-[0.2em]">
        <span className="text-white/55">{label}</span>
        <span className={met ? "text-cyan" : "text-white/70"}>
          {Math.min(value, target)}/{target}
        </span>
      </div>
      <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/5">
        <div
          className={`h-full rounded-full ${met ? "bg-cyan shadow-[0_0_8px_rgb(var(--pb-cyan))]" : "bg-amber/70"}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

/** DAILY DIRECTIVE + WEEKLY CONTRACT — one visit hook at two timescales. */
function DailyDirective({ embedded = false }: { embedded?: boolean }) {
  useDaily(); // re-render when the directive clears
  const contract = useContract();
  const dateKey = utcDateKey();
  const ch = dailyChallenge(dateKey);
  const [, forceTick] = useState(0);

  // rollover countdown — refresh every 30s
  useEffect(() => {
    const iv = window.setInterval(() => forceTick((v) => v + 1), 30_000);
    return () => window.clearInterval(iv);
  }, []);

  const h = Math.floor(msUntilRollover() / 3_600_000);
  const m = Math.floor((msUntilRollover() % 3_600_000) / 60_000);
  const done = dailyStore.isDone(dateKey);

  const week = utcWeekKey();
  const cp = contractProgress(contract, week);
  const days = weekDates(week);
  const todayIdx = days.indexOf(dateKey);

  const claim = () => {
    if (settleContract()) audio.play("chime");
  };

  return (
    <motion.div
      data-bear-card
      initial={embedded ? false : { opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.5 }}
      className={`relative overflow-hidden rounded-lg border ${embedded ? "mt-3 p-4" : "mt-10 p-6"} ${
        done ? "border-cyan/25 bg-charcoal/40" : "border-cyan/40 bg-charcoal/70"
      }`}
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 h-16 animate-sweep bg-gradient-to-b from-cyan/10 to-transparent" />
      <div className="flex flex-wrap items-center justify-between gap-3 font-mono text-[10px] tracking-[0.3em]">
        <span className="text-cyan">DAILY DIRECTIVE — {dateKey} (UTC)</span>
        <span className="text-white/55">RESETS IN {String(h).padStart(2, "0")}H {String(m).padStart(2, "0")}M</span>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-xl font-bold text-white/95">{ch.simName}</h3>
          <p className="mt-1 font-mono text-[11px] tracking-[0.2em] text-white/65">
            OBJECTIVE: <span className="text-amber">{ch.objective}</span>
          </p>
        </div>
        <div className={`rounded-sm border px-4 py-2 font-mono text-[10px] tracking-[0.25em] ${
          done ? "border-cyan/40 bg-cyan/10 text-cyan" : "border-white/15 text-white/55"
        }`}>
          {done ? `◆ CLEARED — +${ch.xp} XP` : `REWARD +${ch.xp} XP`}
        </div>
      </div>

      {/* WEEKLY CONTRACT — three clauses, one payout, resets each ISO week */}
      <div className="mt-5 border-t border-white/10 pt-5">
        <div className="flex flex-wrap items-center justify-between gap-3 font-mono text-[10px] tracking-[0.3em]">
          <span className="text-amber">WEEKLY CONTRACT — {week} (UTC)</span>
          <span className="text-white/55">
            {cp.paid ? "◆ PAID THIS WEEK" : `REWARD +${CONTRACT.xp} XP · ${CONTRACT.treats} TREATS`}
          </span>
        </div>

        <div className="mt-3 flex items-center gap-1.5">
          {days.map((d, i) => {
            const cleared = cp.days.includes(d);
            return (
              <span
                key={d}
                title={cleared ? `${d} — directive cleared` : d}
                aria-current={i === todayIdx ? "date" : undefined}
                className={`grid h-5 w-5 place-items-center rounded-sm border font-mono text-[10px] ${
                  cleared
                    ? "border-cyan/50 bg-cyan/15 text-cyan"
                    : i === todayIdx
                      ? "border-amber/50 text-amber"
                      : "border-white/10 text-white/40"
                }`}
              >
                {cleared ? "◆" : WEEKDAY_GLYPHS[i]}
              </span>
            );
          })}
          <span className="ml-2 font-mono text-[10px] tracking-[0.2em] text-white/55">
            {cp.directives} OF {CONTRACT.directives} DIRECTIVE DAYS
          </span>
        </div>

        <div className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-3">
          <Clause label="DIRECTIVE DAYS" value={cp.directives} target={CONTRACT.directives} />
          <Clause label="SIMS FLOWN" value={cp.sims} target={CONTRACT.sims} />
          <Clause label="RUNS" value={cp.runs} target={CONTRACT.runs} />
        </div>

        {cp.complete && !cp.paid && (
          <button
            onClick={claim}
            onMouseEnter={() => audio.play("blip", 0.5)}
            className="mt-4 rounded-sm border border-amber/50 px-4 py-1.5 font-mono text-[10px] tracking-[0.3em] text-amber transition-all hover:bg-amber/10 hover:shadow-[0_0_22px_rgb(var(--pb-amber)/0.35)]"
          >
            ▸ CLAIM +{CONTRACT.xp} XP
          </button>
        )}
      </div>
    </motion.div>
  );
}

export function Arcade() {
  const { embedded } = useShell();
  const [active, setActive] = useState<GameId | null>(null);
  const [hsTick, setHsTick] = useState(0);
  const progress = useProgress();
  const mastery = useMastery();
  const mission = activeMission(progress.missions);
  const [missionResult, setMissionResult] = useState<string | null>(null);

  useEffect(() => {
    const refresh = () => setHsTick((v) => v + 1);
    window.addEventListener(HS_EVENT, refresh);
    return () => window.removeEventListener(HS_EVENT, refresh);
  }, []);

  const launchSim = (id: GameId) => {
    audio.init();
    audio.play("click");
    achievementStore.unlock("sim-operator");
    petStore.addBond(5); // companion: showing up to train counts (§8.9)
    petStore.grantTreats(1);
    window.dispatchEvent(new CustomEvent("pbmk1:deploy-pose")); // the bear snaps to ready
    setActive(id);
  };

  // deep-launch: threat intel / command deck can request a sim even before
  // this component mounts — consume any pending intent on mount
  useEffect(() => {
    const pending = launchIntent.consume();
    if (pending && GAMES.some((g) => g.id === pending)) launchSim(pending as GameId);
    const onLaunch = (e: Event) => {
      const gid = (e as CustomEvent<GameId>).detail;
      // the event was addressed to a mounted arcade — the stored intent is spent
      launchIntent.consume();
      if (gid && GAMES.some((g) => g.id === gid)) launchSim(gid);
    };
    window.addEventListener("pbmk1:launch-sim", onLaunch);
    return () => window.removeEventListener("pbmk1:launch-sim", onLaunch);
  }, []);

  return (
    <section id="arcade" className="relative px-5 py-28" data-hs-tick={hsTick}>
      <div className="mx-auto max-w-7xl">
        <motion.div
          // inside an OS window the cards must be visible immediately — a
          // whileInView entrance can leave the app looking empty until the
          // visitor scrolls a window they just opened
          initial={embedded ? false : { opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.6 }}
        >
          <p className="font-mono text-xs tracking-[0.4em] text-cyan">// 04 — TRAINING SIMS</p>
          <h2 className="mt-3 font-display text-4xl font-bold sm:text-5xl">
            <DecodeText text="The Grid doesn't sleep." delay={0.15} />
          </h2>
          <p className="mt-4 max-w-xl text-white/65">
            Nine field sims, streamed straight from MK1&apos;s neuro-helm. Fully offline —
            the simulator runs on your machine, not ours. High scores persist on this terminal.
          </p>
        </motion.div>

        <DailyDirective embedded={embedded} />

        {mission && (
          <motion.div
            data-bear-card
            initial={embedded ? false : { opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.5 }}
            className={`relative overflow-hidden rounded-lg border border-amber/40 bg-charcoal/70 ${embedded ? "mt-3 p-4" : "mt-10 p-6"}`}
          >
            <div className="pointer-events-none absolute inset-x-0 top-0 h-16 animate-sweep bg-gradient-to-b from-amber/10 to-transparent" />
            <div className="flex flex-wrap items-center justify-between gap-3 font-mono text-[10px] tracking-[0.3em]">
              <span className="text-amber">MISSION BRIEFING — {mission.code}</span>
              <span className="text-white/55">THREAT: {mission.threat}</span>
            </div>
            <h3 className="mt-3 font-display text-2xl font-bold text-white/95">{mission.name}</h3>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/55">{mission.objective}</p>
            <div className="mt-4 flex flex-wrap gap-x-8 gap-y-1 font-mono text-[10px] tracking-[0.2em] text-white/55">
              <span>SIM: <span className="text-cyan">{mission.simName}</span></span>
              <span>RECOMMENDED: <span className="text-cyan">{mission.recommended}</span></span>
              <span>OBJECTIVE: <span className="text-amber">{mission.metricLabel} ≥ {mission.target}</span></span>
              <span>REWARD: <span className="text-amber">+{mission.xp} XP</span></span>
            </div>
            {missionResult && (
              <div className="mt-4 rounded border border-cyan/40 bg-cyan/10 px-4 py-2 font-mono text-[11px] tracking-[0.2em] text-cyan">
                ◆ {missionResult}
              </div>
            )}
          </motion.div>
        )}

        <div className={embedded ? "mt-3 grid gap-3 sm:grid-cols-2" : "mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"}>
          {GAMES.map((g, i) => {
            const rec = mastery[g.id];
            const next = nextMastery(rec?.runs ?? 0, getHighScore(g.id), g.id);
            return (
            <motion.article
              key={g.id}
              data-bear-card
              initial={embedded ? false : { opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: 0.5, delay: i * 0.08 }}
              className={`group relative flex flex-col overflow-hidden rounded-lg border border-cyan/15 bg-charcoal/60 backdrop-blur-sm transition-colors hover:border-cyan/40 ${embedded ? "p-3" : "p-5"}`}
            >
              <div className="flex items-start justify-between">
                <Emblem id={g.id} />
                <span className="font-mono text-[10px] tracking-[0.3em] text-white/55">
                  SIM-{String(i + 1).padStart(2, "0")}
                </span>
              </div>

              {/* live preview built from the sim's own assets (§8.6) */}
              <div className={embedded ? "mt-2" : "mt-4"}>
                <CabinetArt id={g.id} />
              </div>

              <h3 className={`font-display font-bold tracking-wide text-white/90 ${embedded ? "mt-2 text-sm" : "mt-4 text-lg"}`}>{g.title}</h3>
              {!embedded && <p className="mt-2 text-sm leading-relaxed text-white/60">{g.tagline}</p>}

              <div className={`flex-1 space-y-1.5 font-mono text-[11px] ${embedded ? "mt-1.5" : "mt-5"}`}>
                {!embedded && (
                  <div className="text-white/55">
                    <span className="text-cyan/70">CTL</span> {g.controls}
                  </div>
                )}
                <div className="text-white/55">
                  <span className="text-amber/70">BEST</span>{" "}
                  <span className="text-white/70">{getHighScore(g.id).toLocaleString("en-US")}</span>
                </div>
                <div className="text-white/55">
                  <span className="text-cyan/70">MK</span>{" "}
                  <span className="text-cyan" aria-label={`Mastery ${rec?.tier ?? 0} of 3`}>
                    {masteryMark(rec?.tier ?? 0)}
                  </span>{" "}
                  <span className="text-white/55">
                    {rec?.runs ? `${rec.runs} RUN${rec.runs === 1 ? "" : "S"}` : "NOT FLOWN"}
                  </span>
                  {!embedded && next && (
                    <span className="text-white/55">
                      {" · "}
                      {next.tier.toUpperCase()}
                      {next.runsNeeded > 0 ? ` IN ${next.runsNeeded}` : ""}
                      {next.scoreNeeded ? " · SCORE" : ""}
                    </span>
                  )}
                </div>
              </div>

              <button
              onClick={() => launchSim(g.id)}
                className={`w-full rounded-sm border border-cyan/40 font-mono text-xs tracking-[0.3em] text-cyan transition-all hover:bg-cyan/10 hover:shadow-[0_0_24px_rgb(var(--pb-cyan) /0.25)] ${embedded ? "mt-2.5 px-3 py-1.5" : "mt-6 px-4 py-2.5"}`}
              >
                ▸ LAUNCH
              </button>
            </motion.article>
            );
          })}
        </div>
      </div>

      {active && (
        <Suspense fallback={<SimLoading />}>
        <GameOverlay
          gameId={active}
          onClose={(result) => {
            const notes: string[] = [];
            if (result) {
              // §9.2 — score XP counts only each sim's best run per session
              const gained = progressStore.scoreXP(active, result.score);
              if (gained > 0) notes.push(`+${gained} XP`);
              contractStore.noteRun(active); // weekly contract: distinct sims + runs
              // SIM MASTERY — runs completed + skill ladder, paid once per tier
              const best = Math.max(result.score, getHighScore(active));
              const m = masteryStore.recordRun(active, best);
              if (m.tierUp) {
                progressStore.addXP(m.xp);
                notes.push(`MASTERY ${m.tierUp.toUpperCase()} — +${m.xp} XP`);
                if (m.tierUp === "elite") achievementStore.unlock("elite-operator");
              }
              const def = MISSIONS.find((m) => m.sim === active);
              if (def && mission && mission.id === def.id) {
                const value = result.metrics[def.metric] ?? 0;
                if (value >= def.target) {
                  const granted = progressStore.completeMission(def.id, def.xp);
                  if (granted) {
                    notes.push(`${def.code} COMPLETE — +${def.xp} XP`);
                    achievementStore.unlock("mission-clear");
                    petStore.addBond(25);
                    petStore.grantTreats(3);
                    audio.play("victory");
                  }
                }
              }
              // daily directive — deterministic per UTC date, one grant per day
              const dateKey = utcDateKey();
              const ch = dailyChallenge(dateKey);
              if (ch.sim === active && !dailyStore.isDone(dateKey)) {
                if ((result.metrics[ch.metric] ?? 0) >= ch.target) {
                  if (dailyStore.complete(dateKey)) {
                    contractStore.noteDirective(dateKey);
                    progressStore.addXP(ch.xp);
                    notes.push(`DAILY DIRECTIVE CLEARED — +${ch.xp} XP`);
                    achievementStore.unlock("daily-op");
                    petStore.addBond(40);
                    petStore.grantTreats(5);
                    audio.play("victory");
                  }
                }
              }
              const contractNote = settleContract();
              if (contractNote) notes.push(contractNote);
            }
            if (notes.length) {
              setMissionResult(notes.join(" · "));
              window.setTimeout(() => setMissionResult(null), 5200);
            }
            setActive(null);
          }}
        />
        </Suspense>
      )}
    </section>
  );
}
