import { useEffect, useState } from "react";
import { MANUAL, type ManualCategory } from "@/content/manual";
import { useReadDossiers, manualStore, READ_XP } from "@/state/manual";
import { useProgress, clearanceProgress } from "@/state/progress";
import { audio } from "@/audio/miniAudio";
import { announce } from "@/state/announcer";
import { DecodeText } from "@/components/ui/DecodeText";
import { useShell } from "@/os/shell";

/**
 * // 06 — FIELD MANUAL
 *
 * Twelve dossiers about the systems that actually exist in this build. Reading
 * one for the first time pays XP; finishing the set unlocks ARCHIVIST. This is
 * the app that gives a visitor something to *do* while they are here besides
 * play, and it is the cheapest honest retention surface the project has.
 */

const CATEGORIES: (ManualCategory | "ALL")[] = ["ALL", "OPERATIVE", "SECTOR", "THREAT", "PROTOCOL"];

export function FieldManual() {
  const { embedded } = useShell();
  const read = useReadDossiers();
  const progress = useProgress();
  const clearance = clearanceProgress(progress.xp);
  const [filter, setFilter] = useState<ManualCategory | "ALL">("ALL");
  const [openId, setOpenId] = useState<string | null>(null);

  const entries = MANUAL.filter((e) => filter === "ALL" || e.category === filter);
  const pct = Math.round((read.length / MANUAL.length) * 100);

  // Reading happens on open, not on hover: opening is a deliberate act.
  useEffect(() => {
    if (!openId) return;
    // No auto-scroll: opening a card must not yank the window/page, which is
    // disorienting on mobile and pushed the section under the fixed nav.
    if (manualStore.markRead(openId)) {
      audio.play("clack", 0.6);
      announce(`Dossier read. ${read.length + 1} of ${MANUAL.length}. Plus ${READ_XP} XP.`);
    }
  }, [openId, read.length]);

  return (
    <section id="manual" className={embedded ? "relative" : "relative px-5 py-28"}>
      <div className="mx-auto max-w-7xl">
        {/* A window already names the app in its title bar — the page-scale
            headline would just eat the first screen of a 640 px window. */}
        {embedded ? (
          <p className="max-w-2xl text-sm leading-relaxed text-white/65">
            Twelve dossiers on the Grid, its sentinels, sectors, hostiles and protocols. First
            read pays {READ_XP} XP; all twelve unlock ARCHIVIST.
          </p>
        ) : (
          <div>
            <p className="font-mono text-xs tracking-[0.4em] text-cyan">// 06 — FIELD MANUAL</p>
            <h2 className="mt-3 font-display text-4xl font-bold sm:text-5xl">
              <DecodeText text="Read the dossier." delay={0.15} />
            </h2>
            <p className="mt-4 max-w-2xl text-white/65">
              Twelve entries on the Grid, its four sentinels, its sectors, its hostiles and the
              nine training protocols. Every dossier is about a system in this build. Opening one
              for the first time pays {READ_XP} XP; clearing all twelve earns the ARCHIVIST
              commendation.
            </p>
          </div>
        )}

        {/* progress */}
        <div className="mt-6 rounded-lg border border-cyan/20 bg-charcoal/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] tracking-[0.25em]">
            <span className="text-cyan">
              DOSSIERS {read.length}/{MANUAL.length}
            </span>
            <span className="text-white/60">
              CLEARANCE {clearance.level} · {progress.xp.toLocaleString("en-US")} XP ·{" "}
              {read.length === MANUAL.length ? "MANUAL COMPLETE" : `${pct}% READ`}
            </span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-cyan shadow-[0_0_10px_rgb(var(--pb-cyan))] transition-[width] duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        {/* category filter */}
        <div className="mt-4 flex flex-wrap gap-2">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              onClick={() => {
                audio.play("tick", 0.6);
                setFilter(c);
              }}
              aria-pressed={filter === c}
              className={`rounded-sm border px-3 py-1.5 font-mono text-[10px] tracking-[0.2em] transition-colors ${
                filter === c
                  ? "border-cyan/60 bg-cyan/10 text-cyan"
                  : "border-white/15 text-white/60 hover:border-cyan/35 hover:text-white/85"
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        {/* dossier list */}
        <div className="mt-4 grid gap-2 md:grid-cols-2">
          {entries.map((e) => {
            const isRead = read.includes(e.id);
            const open = openId === e.id;
            return (
              <article
                key={e.id}
                className={`rounded-lg border bg-charcoal/50 transition-colors ${
                  open ? "border-cyan/50" : "border-white/10 hover:border-cyan/25"
                }`}
              >
                <h3>
                  <button
                    onClick={() => {
                      audio.play("toggle");
                      setOpenId(open ? null : e.id);
                    }}
                    aria-expanded={open}
                    aria-controls={`manual-body-${e.id}`}
                    className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left"
                  >
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-2 font-mono text-[10px] tracking-[0.2em] text-white/60">
                        <span className="text-amber">{e.code}</span>
                        <span>{e.category}</span>
                        <span className="text-white/55">· {e.clearance}</span>
                      </span>
                      <span className="mt-1 block font-display text-base font-bold text-white/95">
                        {e.title}
                      </span>
                      <span className="mt-1 block text-sm leading-relaxed text-white/60">
                        {e.summary}
                      </span>
                    </span>
                    <span
                      aria-hidden
                      className={`shrink-0 font-mono text-[10px] tracking-[0.2em] ${
                        isRead ? "text-cyan" : "text-white/55"
                      }`}
                    >
                      {isRead ? "◆ READ" : "◇"}
                    </span>
                  </button>
                </h3>

                {open && (
                  <div
                    id={`manual-body-${e.id}`}
                    className="border-t border-white/10 px-4 py-4"
                  >
                    {e.body.map((p, i) => (
                      <p key={i} className="mb-3 text-sm leading-relaxed text-white/80 last:mb-0">
                        {p}
                      </p>
                    ))}
                    <p className="mt-3 border-l-2 border-amber/50 pl-3 font-mono text-[11px] leading-relaxed tracking-[0.08em] text-amber/90">
                      FIELD NOTE — {e.note}
                    </p>
                  </div>
                )}
              </article>
            );
          })}
        </div>

        {read.length === MANUAL.length && (
          <div className="mt-4 rounded-lg border border-amber/40 bg-amber/5 px-4 py-3 font-mono text-[11px] tracking-[0.2em] text-amber">
            ◆ MANUAL COMPLETE — every dossier on this terminal is read. ARCHIVIST logged.
          </div>
        )}
      </div>
    </section>
  );
}
