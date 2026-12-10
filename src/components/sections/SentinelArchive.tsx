import { useEffect, useRef, useState } from "react";
import { motion, useInView } from "framer-motion";
import { audio } from "@/audio/miniAudio";
import { achievementStore } from "@/state/achievements";
import { CHARACTERS } from "@/content/characters";
import { ENVIRONMENTS } from "@/content/environments";
import { showcaseStore, useShowcaseSelection } from "@/state/showcase";
import { DecodeText } from "@/components/ui/DecodeText";
import { ShowcaseCanvas } from "@/components/canvas/ShowcaseCanvas";
import { preloadVariant } from "@/components/canvas/ProtobearGLB";
import { useScreenStress, CrackLayer } from "@/components/ui/CrackOverlay";
import { GAMES } from "@/content/games";
import { getHighScore, HS_EVENT } from "@/games/engine";
import { MEDAL_STYLE, medalFor, nextThreshold } from "@/state/commendations";
import { useMastery, masteryMark } from "@/state/mastery";
import { useProgress, clearanceProgress } from "@/state/progress";
import { useUnlockedAchievements, ACHIEVEMENTS } from "@/state/achievements";
import { useDiscovered } from "@/state/bestiary";
import { BESTIARY, BOSSES } from "@/games/void-sweeper/bestiary";
import { ENEMY_SPRITES, BOSS_SPRITES } from "@/games/void-sweeper/sprites";
import { PixelSprite } from "@/components/ui/PixelSprite";
import { ServiceCardButton } from "@/components/ui/ServiceCard";

/**
 * // 05 — SENTINEL ARCHIVE
 *
 * Character showcase: switch between guardian variants, rotate 360°, inspect
 * the loadout, and theme the scene. The environment choice also re-colors the
 * fixed backdrop scene page-wide (see EnvironmentRig).
 */

const WEAPON_LABEL: Record<string, string> = {
  "ak-cyber": "AK-CYBER ENERGY RIFLE",
  "energy-katana": "ENERGY KATANA",
  "dual-blades": "DUAL ENERGY BLADES",
  "titan-hammer": "TITAN HAMMER",
};

const BOSS_SPRITE_GRIDS = BOSS_SPRITES as Record<string, readonly string[]>;

/** // 05a — SERVICE RECORD: medals, commendations, clearance at a glance. */
function ServiceRecord() {
  const [hsTick, setHsTick] = useState(0);
  const progress = useProgress();
  const unlocked = useUnlockedAchievements();
  const mastery = useMastery();
  const clearance = clearanceProgress(progress.xp);

  useEffect(() => {
    const refresh = () => setHsTick((v) => v + 1);
    window.addEventListener(HS_EVENT, refresh);
    return () => window.removeEventListener(HS_EVENT, refresh);
  }, []);

  const pct = Math.min(100, Math.round(((progress.xp - clearance.floor) / Math.max(1, clearance.ceil - clearance.floor)) * 100));

  return (
    <div className="mt-12 rounded-lg border border-cyan/15 bg-charcoal/60 p-6 backdrop-blur-sm" data-hs-tick={hsTick}>
      <div className="flex flex-wrap items-center justify-between gap-3 font-mono text-[10px] tracking-[0.3em]">
        <span className="text-amber">SERVICE RECORD — THIS TERMINAL</span>
        <div className="flex items-center gap-4">
          <span className="text-white/55">
            CLEARANCE {clearance.level} · {progress.xp.toLocaleString("en-US")} XP · {unlocked.length}/{ACHIEVEMENTS.length} COMMENDATIONS
          </span>
          <ServiceCardButton />
        </div>
      </div>

      {/* clearance bar — real persisted state */}
      <div className="mt-4">
        <div className="flex items-center justify-between font-mono text-[10px] tracking-[0.25em] text-white/55">
          <span>CLEARANCE LVL {clearance.level}</span>
          <span>NEXT AT {clearance.ceil.toLocaleString("en-US")} XP</span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/5">
          <div
            className="h-full rounded-full bg-cyan shadow-[0_0_10px_rgb(var(--pb-cyan))]"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {/* medal table — earned tiers computed from persisted high scores */}
      <div className="mt-5 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
        {GAMES.map((g) => {
          const best = getHighScore(g.id);
          const medal = medalFor(g.id, best);
          const next = nextThreshold(g.id, best);
          return (
            <div key={g.id} className="rounded border border-white/10 bg-void/40 px-3 py-2.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] tracking-[0.2em] text-white/60">{g.title}</span>
                {medal ? (
                  <span className="font-mono text-[10px] tracking-[0.15em]" style={{ color: MEDAL_STYLE[medal].color }}>
                    {MEDAL_STYLE[medal].glyph} {MEDAL_STYLE[medal].label}
                  </span>
                ) : (
                  <span className="font-mono text-[10px] tracking-[0.15em] text-white/55">— NO MEDAL</span>
                )}
              </div>
              <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-white/60">
                <span>BEST {best.toLocaleString("en-US")}</span>
                <span className="text-cyan">{masteryMark(mastery[g.id]?.tier ?? 0)}</span>
              </div>
              <div className="font-mono text-[10px] tracking-[0.15em] text-white/55">
                {next ? `${next.tier.toUpperCase()} AT ${next.at.toLocaleString("en-US")}` : "ALL TIERS EARNED"}
              </div>
            </div>
          );
        })}
      </div>

      {/* commendation roster — earned and unearned are both inspectable (§9.3) */}
      <div className="mt-5 flex flex-wrap gap-1.5">
        {ACHIEVEMENTS.map((a) => {
          const earned = unlocked.includes(a.id);
          return (
            <span
              key={a.id}
              title={a.hint}
              className={`rounded-sm border px-2 py-1 font-mono text-[10px] tracking-[0.15em] ${
                earned ? "border-amber/50 bg-amber/10 text-amber" : "border-white/10 text-white/55"
              }`}
            >
              {earned ? `◆ ${a.name}` : `◇ ${a.name}`}
            </span>
          );
        })}
      </div>
    </div>
  );
}

/** // 05b — HOSTILE INDEX: bestiary intel unlocked by confirmed kills (§9.5). */
function HostileIndex() {
  const discovered = useDiscovered();
  const entries = [
    ...BESTIARY.map((t) => ({
      id: t.id,
      name: t.name,
      pattern: t.pattern,
      color: t.color,
      grid: ENEMY_SPRITES[t.sprite],
      note: `HP ${t.hp} · SCORE ${t.score}`,
    })),
    ...BOSSES.map((b) => ({
      id: b.id,
      name: b.name,
      pattern: "boss",
      color: b.color,
      grid: BOSS_SPRITE_GRIDS[b.sprite],
      note: "BOSS-CLASS SIGNATURE",
    })),
  ];

  return (
    <div className="mt-6 rounded-lg border border-white/10 bg-charcoal/40 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 font-mono text-[10px] tracking-[0.3em]">
        <span className="text-cyan">HOSTILE INDEX — CONFIRMED KILLS UNLOCK INTEL</span>
        <span className="text-white/55">
          {discovered.length}/{entries.length} CATALOGED
        </span>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        {entries.map((e) => {
          const known = discovered.includes(e.id);
          return (
            <div
              key={e.id}
              className={`rounded border px-3 py-2.5 ${
                known ? "border-cyan/25 bg-void/40" : "border-white/5 bg-void/20"
              }`}
            >
              <div className="grid h-12 place-items-center">
                {known ? (
                  <PixelSprite grid={e.grid} color={e.color} scale={3} />
                ) : (
                  <span className="font-mono text-[10px] tracking-[0.25em] text-white/55">▒▒▒▒▒</span>
                )}
              </div>
              <div className={`mt-2 truncate font-mono text-[10px] tracking-[0.15em] ${known ? "text-white/70" : "text-white/55"}`}>
                {known ? e.name : "SIGNAL LOST"}
              </div>
              <div className={`font-mono text-[10px] tracking-[0.15em] ${known ? "text-white/55" : "text-white/55"}`}>
                {known ? `${e.pattern.toUpperCase()} · ${e.note}` : "ENGAGE IN VOID SWEEPER"}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function SentinelArchive() {
  const root = useRef<HTMLDivElement>(null);
  // SCREEN STRESS easter egg: hammer the viewport and the glass cracks
  const crack = useScreenStress(true);
  // mount the second WebGL context only when the section is near the viewport
  const near = useInView(root, { margin: "400px", once: false });
  const { characterId, environmentId } = useShowcaseSelection();
  const character = CHARACTERS.find((c) => c.id === characterId)!;
  const environment = ENVIRONMENTS.find((e) => e.id === environmentId)!;

  return (
    <section id="archive" className="relative px-5 py-28">
      <div className="mx-auto max-w-7xl">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.6 }}
        >
          <p className="font-mono text-xs tracking-[0.4em] text-cyan">// 05 — SENTINEL ARCHIVE</p>
          <h2 className="mt-3 font-display text-4xl font-bold sm:text-5xl">
            <DecodeText text="Choose your sentinel." delay={0.15} />
          </h2>
          <p className="mt-4 max-w-xl text-white/65">
            Eight guardian builds, four sector themes. Your environment choice re-themes the
            entire Grid behind this page; drag the dais to inspect a sentinel from every angle.
          </p>
        </motion.div>

        <div ref={root} className="mt-14 grid gap-8 lg:grid-cols-[1.05fr_1fr]">
          {/* viewport */}
          <motion.div
            data-bear-card
            initial={{ opacity: 0, scale: 0.98 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true, margin: "-100px" }}
            transition={{ duration: 0.6 }}
            onClick={crack.register}
            className="relative aspect-[4/3.4] cursor-stress overflow-hidden rounded-lg border border-cyan/20 bg-void"
          >
            <span className="absolute left-3 top-3 z-10 h-4 w-4 border-l border-t border-cyan/50" />
            <span className="absolute right-3 top-3 z-10 h-4 w-4 border-r border-t border-cyan/50" />
            <span className="absolute bottom-3 left-3 z-10 h-4 w-4 border-b border-l border-cyan/50" />
            <span className="absolute bottom-3 right-3 z-10 h-4 w-4 border-b border-r border-cyan/50" />

            {near ? (
              <ShowcaseCanvas />
            ) : (
              <div className="grid h-full place-items-center font-mono text-[10px] tracking-[0.3em] text-white/55">
                ARCHIVE FEED STANDBY…
              </div>
            )}

            <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 font-mono text-[10px] tracking-[0.3em] text-white/55">
              DRAG TO ROTATE · 360°
            </div>
            <CrackLayer stage={crack.stage} paths={crack.paths} healing={crack.healing} />
          </motion.div>

          {/* controls */}
          <div className="flex flex-col gap-6">
            <div>
              <div className="font-mono text-[10px] tracking-[0.35em] text-white/55">GUARDIAN VARIANT</div>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {CHARACTERS.map((c) => (
                  <button
                    key={c.id}
                    data-bear-card
                    onClick={() => {
                      audio.playSentinel(c.id);
                      achievementStore.unlock("sentinel-scholar");
                      showcaseStore.setCharacter(c.id);
                    }}
                    onMouseEnter={() => {
                      audio.play("blip", 0.4);
                      preloadVariant(c.id); // start the fetch on intent, not on paint
                    }}
                    onFocus={() => preloadVariant(c.id)}
                    aria-pressed={c.id === characterId}
                    className={`rounded-md border px-4 py-3 text-left transition-all ${
                      c.id === characterId
                        ? "border-cyan/60 bg-cyan/10 shadow-[0_0_24px_rgb(var(--pb-cyan) /0.15)]"
                        : "border-white/10 bg-charcoal/50 hover:border-cyan/35"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ background: c.emissive, boxShadow: `0 0 10px ${c.emissive}` }}
                      />
                      <span className="font-display text-sm font-bold text-white/90">{c.name}</span>
                    </div>
                    <div className="mt-1 font-mono text-[10px] tracking-[0.25em] text-white/55">
                      {c.designation} · {WEAPON_LABEL[c.weapon]}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="font-mono text-[10px] tracking-[0.35em] text-white/55">SECTOR THEME</div>
              <div className="mt-3 flex flex-wrap gap-2">
                {ENVIRONMENTS.map((e) => (
                  <button
                    key={e.id}
                    onClick={() => {
                      audio.play("toggle");
                      achievementStore.unlock("world-walker");
                      showcaseStore.setEnvironment(e.id);
                    }}
                    onMouseEnter={() => audio.play("blip", 0.35)}
                    className={`flex items-center gap-2 rounded-sm border px-3 py-2 font-mono text-[10px] tracking-[0.2em] transition-all ${
                      e.id === environmentId
                        ? "border-cyan/60 bg-cyan/10 text-cyan"
                        : "border-white/10 bg-charcoal/50 text-white/65 hover:border-cyan/35"
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ background: e.ground.ring, boxShadow: `0 0 8px ${e.ground.ring}` }}
                    />
                    {e.name}
                  </button>
                ))}
              </div>
            </div>

            {/* dossier */}
            <motion.div
              drag
              dragSnapToOrigin
              dragElastic={0.24}
              whileDrag={{ rotate: -1.4, scale: 1.02, zIndex: 30 }}
              className="relative flex-1 cursor-grab rounded-lg border border-cyan/15 bg-charcoal/60 p-6 shadow-[0_18px_40px_-24px_rgb(0_0_0/0.8)] backdrop-blur-sm active:cursor-grabbing"
            >
              <div className="pointer-events-none absolute inset-x-0 top-0 h-20 animate-sweep bg-gradient-to-b from-cyan/10 to-transparent" />
              <div className="flex items-center justify-between font-mono text-[10px] tracking-[0.3em]">
                <span className="text-amber">DOSSIER — {character.designation}</span>
                <span className="text-cyan/60">{WEAPON_LABEL[character.weapon]}</span>
              </div>
              <h3 className="mt-3 font-display text-2xl font-bold">{character.name}</h3>
              <p className="mt-3 text-sm leading-relaxed text-white/55">{character.description}</p>
              <p className="mt-4 font-mono text-[10px] tracking-[0.2em] text-white/55">
                HOME SECTOR:{" "}
                <button
                  onClick={() => {
                    audio.play("click");
                    showcaseStore.setEnvironment(character.envId);
                  }}
                  className="text-cyan/80 underline decoration-cyan/30 underline-offset-4 hover:text-cyan"
                >
                  {ENVIRONMENTS.find((e) => e.id === character.envId)!.name}
                </button>{" "}
                — ACTIVE THEME: <span className="text-white/60">{environment.name}</span>
              </p>
            </motion.div>
          </div>
        </div>

        <ServiceRecord />
        <HostileIndex />
      </div>
    </section>
  );
}
