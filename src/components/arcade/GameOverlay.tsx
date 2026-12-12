import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { audio } from "@/audio/miniAudio";
import { announce } from "@/state/announcer";
import { GAMES, type GameId } from "@/content/games";
import {
  startCanvasGame,
  type GameFactory,
  type GameHandle,
  type GameHud,
} from "@/games/engine";
import { createPacketStorm } from "@/games/packet-storm";
import { createGridRunner } from "@/games/grid-runner";
import { createPurgeProtocol } from "@/games/purge-protocol";
import { createVoidSweeper } from "@/games/void-sweeper";
import { createFirewallRouting } from "@/games/firewall-routing";
import { createDataSerpent } from "@/games/data-serpent";
import { createOverclock } from "@/games/overclock";
import { createSignalEcho } from "@/games/signal-echo";
import { createWallbreach } from "@/games/wallbreach";

const FACTORIES: Record<GameId, GameFactory> = {
  "packet-storm": createPacketStorm,
  "grid-runner": createGridRunner,
  "purge-protocol": createPurgeProtocol,
  "void-sweeper": createVoidSweeper,
  "firewall-routing": createFirewallRouting,
  "data-serpent": createDataSerpent,
  "overclock": createOverclock,
  "signal-echo": createSignalEcho,
  "wallbreach": createWallbreach,
};

const INITIAL_HUD: GameHud = { score: 0, best: 0, status: "", over: false, record: false };

export function GameOverlay({
  gameId,
  onClose,
}: {
  gameId: GameId;
  /** called with the run's final score + metrics when the overlay closes (null if aborted pre-start) */
  onClose: (result: { score: number; metrics: Record<string, number> } | null) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const resumeRef = useRef<HTMLButtonElement>(null);
  const hudRef = useRef<GameHud>(INITIAL_HUD);
  const [hud, setHud] = useState<GameHud>(INITIAL_HUD);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  const handleRef = useRef<GameHandle | null>(null);
  // The parent passes an inline callback, and it re-renders when a new high
  // score lands. Keeping the callback in a ref means a re-render can never
  // restart (and therefore reset) the running simulation.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);
  const meta = GAMES.find((g) => g.id === gameId)!;

  // games push every frame; only re-render the HUD when something actually changed
  const hudMetricsRef = useRef<Record<string, number>>({});
  const handleHud = useCallback((h: Partial<GameHud>) => {
    const next = { ...hudRef.current, ...h };
    const p = hudRef.current;
    if (h.metrics) hudMetricsRef.current = { ...hudMetricsRef.current, ...h.metrics };
    if (
      p.score !== next.score || p.best !== next.best || p.status !== next.status ||
      p.over !== next.over || p.record !== next.record || p.hp !== next.hp
    ) {
      hudRef.current = next;
      setHud(next);
    }
  }, []);

  const setPause = useCallback((next: boolean) => {
    if (pausedRef.current === next) return;
    pausedRef.current = next;
    setPaused(next);
    handleRef.current?.setPaused(next);
    audio.play("toggle");
    announce(next ? "Simulation paused" : "Simulation resumed");
  }, []);

  const handleClose = useCallback(() => {
    const hadRun = hudRef.current.score > 0 || Object.keys(hudMetricsRef.current).length > 0;
    if (hadRun) {
      // new record gets its own fanfare instead of the generic exit blip
      if (hudRef.current.record && !hudRef.current.over) audio.play("victory", 0.9);
      onCloseRef.current({
        score: hudRef.current.score,
        metrics: { ...hudMetricsRef.current },
      });
    } else {
      onCloseRef.current(null);
    }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const handle = startCanvasGame(canvas, FACTORIES[gameId], handleHud);
    handleRef.current = handle;
    // per-sim music stem — the arcade isn't a silent row of cabinets
    audio.startMusic(gameId);
    document.body.dataset.arcadeOpen = "1";
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

    const runActive = () =>
      !hudRef.current.over &&
      (hudRef.current.score > 0 || Object.keys(hudMetricsRef.current).length > 0);

    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      // PURGE PROTOCOL's mobile host input: typing "packet" must not toggle pause
      const el = e.target as HTMLElement | null;
      const typing = !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
      // The overlay is a modal dialog: Tab stays inside it rather than
      // wandering into the inert-looking desktop behind (release audit).
      if (k === "tab") {
        const root = dialogRef.current;
        if (!root) return;
        const items = [
          ...root.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled])'),
        ].filter((item) => item.offsetParent !== null);
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        const active = document.activeElement;
        if (!e.shiftKey && (active === last || !root.contains(active))) {
          e.preventDefault();
          first.focus();
        } else if (e.shiftKey && (active === first || !root.contains(active))) {
          e.preventDefault();
          last.focus();
        }
        return;
      }
      if (k === "escape") {
        // two-stage exit: ESC pauses an active run, ESC again leaves. A run
        // that has not started (or has ended) exits immediately — no trap.
        if (pausedRef.current || !runActive()) handleClose();
        else setPause(true);
        return;
      }
      if (k === "p" && !hudRef.current.over && !typing) {
        setPause(!pausedRef.current);
      }
    };

    // Leaving the tab must never cost a run (WCAG 2.2.2): pause on hide.
    const onVisibility = () => {
      if (document.hidden && runActive() && !pausedRef.current) setPause(true);
    };

    window.addEventListener("keydown", onKey);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      handle.stop();
      handleRef.current = null;
      audio.stopMusic();
      delete document.body.dataset.arcadeOpen;
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [gameId, handleHud, handleClose, setPause]);

  // focus follows the pause state so keyboard users land on the useful button
  useEffect(() => {
    if (paused) resumeRef.current?.focus();
    else closeRef.current?.focus();
  }, [paused]);

  // portal to <body>: <main> creates a stacking context (z-10) that would let
  // the nav/hud (z-30/50) paint above a fullscreen game otherwise
  return createPortal(
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={`${meta.title} — training sim`}
      className="fixed inset-0 z-[70] flex flex-col bg-void/[0.985]"
    >
      <header className="flex items-center justify-between gap-4 border-b border-cyan/20 px-4 py-3 font-mono text-xs">
        <div className="flex min-w-0 items-center gap-3">
          <span className="truncate tracking-[0.25em] text-cyan text-glow">▸ {meta.title}</span>
          <span className="hidden truncate text-white/60 sm:inline">{hud.status}</span>
        </div>
        <div className="flex shrink-0 items-center gap-3 sm:gap-4">
          {hud.record && <span className="hidden text-amber sm:inline">◆ NEW RECORD</span>}
          <span className="text-white/70">
            SCORE <span className="text-cyan">{hud.score.toLocaleString("en-US")}</span>
          </span>
          <span className="hidden text-white/60 sm:inline">
            BEST <span className="text-white/70">{Math.max(hud.best, hud.score).toLocaleString("en-US")}</span>
          </span>
          <button
            aria-label={paused ? "Resume simulation" : "Pause simulation"}
            aria-keyshortcuts="P"
            onClick={() => setPause(!paused)}
            disabled={hud.over}
            className="rounded-sm border border-white/20 px-3 py-1.5 tracking-[0.2em] text-white/70 transition-colors hover:border-cyan/60 hover:text-cyan disabled:opacity-40"
          >
            {paused ? "RESUME" : "PAUSE"}
          </button>
          <button
            ref={closeRef}
            onClick={() => {
              audio.play("toggle");
              handleClose();
            }}
            aria-label="Exit simulation"
            className="rounded-sm border border-white/20 px-3 py-1.5 tracking-[0.2em] text-white/70 transition-colors hover:border-cyan/60 hover:text-cyan"
          >
            EXIT ✕
          </button>
        </div>
      </header>

      {hud.hp !== undefined && (
        <div className="h-1 bg-white/5">
          <div
            className="h-full transition-[width] duration-200"
            style={{
              width: `${Math.round(hud.hp * 100)}%`,
              background: hud.hp > 0.35 ? "rgb(var(--pb-cyan))" : "#ff5b5b",
              boxShadow: `0 0 12px ${hud.hp > 0.35 ? "rgb(var(--pb-cyan))" : "#ff5b5b"}`,
            }}
          />
        </div>
      )}

      <div className="relative min-h-0 flex-1">
        <canvas
          ref={canvasRef}
          aria-label={`${meta.title} simulation field — ${meta.controls}`}
          className="absolute inset-0 h-full w-full touch-none"
        />
        <div className="pb-scan pointer-events-none absolute inset-0" />

        {/* pause veil — state is frozen in the engine, not re-initialised */}
        {paused && (
          <div className="absolute inset-0 grid place-items-center bg-void/80 backdrop-blur-[2px]">
            <div role="status" className="pointer-events-auto w-[min(22rem,86vw)] rounded-lg border border-cyan/35 bg-charcoal/90 p-6 text-center shadow-[0_0_50px_rgb(var(--pb-cyan)/0.18)]">
              <div className="font-mono text-[10px] tracking-[0.4em] text-amber">SIMULATION HELD</div>
              <div className="mt-2 font-display text-2xl font-bold tracking-widest text-cyan text-glow">PAUSED</div>
              <p className="mt-2 font-mono text-[11px] leading-relaxed tracking-[0.12em] text-white/60">
                Run state is frozen. Resume when you are ready — nothing decays while held.
              </p>
              <div className="mt-5 flex gap-2">
                <button
                  ref={resumeRef}
                  onClick={() => setPause(false)}
                  className="flex-1 rounded-sm border border-cyan/60 bg-cyan/10 px-3 py-2 font-mono text-[11px] tracking-[0.25em] text-cyan transition-colors hover:bg-cyan/20"
                >
                  ▸ RESUME
                </button>
                <button
                  onClick={() => {
                    audio.play("toggle");
                    handleClose();
                  }}
                  className="rounded-sm border border-white/20 px-3 py-2 font-mono text-[11px] tracking-[0.25em] text-white/65 transition-colors hover:border-amber/60 hover:text-amber"
                >
                  EXIT
                </button>
              </div>
              <div className="mt-3 font-mono text-[10px] tracking-[0.2em] text-white/55">P RESUME · ESC EXIT</div>
            </div>
          </div>
        )}

        {/* mobile keyboard host for the typing sim */}
        {gameId === "purge-protocol" && (
          <input
            aria-label="Type payloads here"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            onChange={(e) => {
              if (e.target.value) {
                window.dispatchEvent(new CustomEvent("pbmk1:type", { detail: e.target.value.toLowerCase() }));
                e.target.value = "";
              }
            }}
            className="absolute inset-x-6 bottom-4 rounded border border-cyan/30 bg-black/60 px-3 py-2 font-mono text-sm text-cyan outline-none placeholder:text-white/55 md:hidden"
            placeholder="type here…"
          />
        )}
      </div>

      <footer className="border-t border-white/5 px-4 py-2 text-center font-mono text-[10px] tracking-[0.25em] text-white/55">
        {meta.controls} · P PAUSE · ESC PAUSE/EXIT
      </footer>
    </div>,
    document.body,
  );
}
