import { useEffect, useRef } from "react";
import type { GameId } from "@/content/games";
import { buildSprite, JET, JET_PALETTE, ENEMY_SPRITES } from "@/games/void-sweeper/sprites";
import { paletteFor } from "@/components/ui/PixelSprite";

/**
 * Cabinet art — brief §8.6: distinct per-sim previews built from the REAL
 * game assets (the sweeper's authored pixel sprites, the gate/shard/packet
 * shapes the sims actually draw), not arbitrary decoration. One small canvas
 * per cabinet, paused while the tab is hidden or a sim is fullscreen.
 */

type Painter = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number, pal: { primary: string; amber: string; hostile: string }) => void;

/* PACKET STORM — the core turret ring with inbound packets */
const paintPacketStorm: Painter = (ctx, w, h, t, pal) => {
  ctx.clearRect(0, 0, w, h);
  const cx = w * 0.24;
  const cy = h / 2;
  // core
  ctx.strokeStyle = pal.primary;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.arc(cx, cy, 14, t * 0.8, t * 0.8 + Math.PI * 1.6);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = pal.primary;
  ctx.globalAlpha = 0.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  // inbound packets
  for (let i = 0; i < 4; i++) {
    const p = ((t * 0.22 + i * 0.25) % 1);
    const x = w * 0.3 + p * (w * 0.62);
    const y = cy + Math.sin(i * 2.4 + t * 1.4) * (h * 0.26);
    const size = 3 + i % 2 * 2;
    ctx.fillStyle = i === 1 ? pal.amber : pal.hostile;
    ctx.beginPath();
    ctx.moveTo(x + size, y);
    ctx.lineTo(x - size, y - size);
    ctx.lineTo(x - size, y + size);
    ctx.closePath();
    ctx.fill();
  }
};

/* GRIDRUNNER — scrolling firewall gates, shard in the gap */
const paintGridRunner: Painter = (ctx, w, h, t, pal) => {
  ctx.clearRect(0, 0, w, h);
  const speed = 40;
  for (let i = 0; i < 3; i++) {
    const gx = w - (((t * speed + i * (w / 3)) % (w + 30)));
    const gapY = h * (0.3 + 0.4 * (0.5 + Math.sin(i * 2.7) / 2));
    const gapH = 22;
    ctx.fillStyle = pal.amber;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(gx, 0, 4, gapY - gapH / 2);
    ctx.fillRect(gx, gapY + gapH / 2, 4, h - (gapY + gapH / 2));
    ctx.globalAlpha = 1;
    if (i === (Math.floor(t * 0.5) % 3)) {
      ctx.fillStyle = pal.primary;
      ctx.shadowColor = pal.primary;
      ctx.shadowBlur = 6;
      ctx.fillRect(gx + 12, gapY - 2, 5, 5);
      ctx.shadowBlur = 0;
    }
  }
  // lane floor line
  ctx.fillStyle = pal.primary;
  ctx.globalAlpha = 0.25;
  ctx.fillRect(0, h - 3, w, 1);
  ctx.globalAlpha = 1;
};

/* PURGE PROTOCOL — payload lines with the lock bracket */
const paintPurge: Painter = (ctx, w, h, t, pal) => {
  ctx.clearRect(0, 0, w, h);
  const words = ["rm -rf", "0xDEAD", "sudo", " exploits", "worm.exe"];
  ctx.font = '600 11px "JetBrains Mono", monospace';
  words.forEach((word, i) => {
    const y = 14 + i * ((h - 20) / words.length);
    const x = w - ((t * 26 + i * 34) % (w + 70));
    const locked = i === 1;
    ctx.fillStyle = locked ? pal.primary : "rgba(255,255,255,0.35)";
    if (locked) {
      ctx.shadowColor = pal.primary;
      ctx.shadowBlur = 6;
      ctx.strokeStyle = pal.primary;
      ctx.strokeRect(x - 6, y - 10, ctx.measureText(word).width + 12, 15);
      ctx.shadowBlur = 0;
    }
    ctx.fillText(word, x, y + 2);
  });
};

/* VOID SWEEPER — the real jet + drone sprites, tracers flying */
const paintSweeper: Painter = (ctx, w, h, t, pal) => {
  ctx.clearRect(0, 0, w, h);
  const jet = buildSprite(JET, JET_PALETTE, 2);
  const jetY = h / 2 + Math.sin(t * 1.6) * 6;
  ctx.drawImage(jet, 14, jetY - jet.height / 2);
  // tracer bolts
  ctx.fillStyle = pal.primary;
  for (let i = 0; i < 3; i++) {
    const bx = 14 + jet.width + ((t * 150 + i * 30) % (w - 40));
    ctx.fillRect(bx, jetY - 1, 8, 2);
  }
  // drifting drone (real enemy sprite)
  const drone = buildSprite(ENEMY_SPRITES.drone, paletteFor("#ffb347"), 2);
  const dx = w - 24 - ((t * 18) % 30);
  ctx.drawImage(drone, dx, h / 2 - drone.height / 2 + Math.sin(t * 1.1) * 5);
};

/* FIREWALL ROUTING — mini routing matrix with a live path */
const paintFirewall: Painter = (ctx, w, h, t, pal) => {
  ctx.clearRect(0, 0, w, h);
  const cols = 5;
  const rows = 3;
  const cell = Math.min((w - 24) / cols, (h - 12) / rows);
  const ox = w - cols * cell - 6;
  const oy = (h - rows * cell) / 2;
  // path: core → snake → server
  const path: [number, number][] = [[0, 1], [1, 1], [1, 0], [2, 0], [3, 0], [3, 1], [4, 1]];
  ctx.strokeStyle = pal.primary;
  ctx.lineWidth = 3;
  ctx.shadowColor = pal.primary;
  ctx.shadowBlur = 5;
  ctx.beginPath();
  path.forEach(([cx, cy], i) => {
    const x = ox + cx * cell + cell / 2;
    const y = oy + cy * cell + cell / 2;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
  ctx.shadowBlur = 0;
  // flowing dash overlay
  ctx.setLineDash([4, 10]);
  ctx.lineDashOffset = -t * 30;
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.setLineDash([]);
  // core + server nodes
  ctx.fillStyle = pal.amber;
  ctx.fillRect(ox - 4, oy + cell + cell / 2 - 5, 8, 10);
  ctx.fillRect(ox + cols * cell - 3, oy + cell + cell / 2 - 5, 8, 10);
  // unlit tiles
  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.lineWidth = 1;
  for (let cx = 0; cx < cols; cx++) {
    for (let cy = 0; cy < rows; cy++) {
      if (path.some(([px, py]) => px === cx && py === cy)) continue;
      ctx.strokeRect(ox + cx * cell + 3, oy + cy * cell + 3, cell - 6, cell - 6);
    }
  }
};

/* DATA SERPENT — a worm slithering a sine route after a packet */
const paintSerpent: Painter = (ctx, w, h, t, pal) => {
  ctx.clearRect(0, 0, w, h);
  const cy = h / 2;
  ctx.fillStyle = pal.amber;
  ctx.save();
  ctx.translate(w * 0.86, cy + Math.sin(t * 2.2) * 6);
  ctx.rotate(Math.PI / 4);
  ctx.fillRect(-4, -4, 8, 8);
  ctx.restore();
  for (let i = 0; i < 9; i++) {
    const x = w * 0.78 - i * (w * 0.075);
    const y = cy + Math.sin(t * 3 - i * 0.7) * (h * 0.22);
    ctx.fillStyle = pal.primary;
    ctx.globalAlpha = 1 - i * 0.09;
    ctx.beginPath();
    ctx.roundRect(x - 6, y - 6, 12, 12, 3);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
};

/* OVERCLOCK — notes falling four lanes toward the ring line */
const paintOverclock: Painter = (ctx, w, h, t, pal) => {
  ctx.clearRect(0, 0, w, h);
  const ringY = h * 0.8;
  for (let lane = 0; lane < 4; lane++) {
    const x = w * (0.32 + lane * 0.13);
    ctx.strokeStyle = "rgba(255,255,255,0.10)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, ringY, 7, 0, Math.PI * 2);
    ctx.strokeStyle = pal.primary;
    ctx.stroke();
    const p = ((t * 0.5 + lane * 0.27) % 1);
    const y = p * ringY;
    ctx.fillStyle = pal.amber;
    ctx.beginPath();
    ctx.moveTo(x, y + 5);
    ctx.lineTo(x - 5, y - 3);
    ctx.lineTo(x + 5, y - 3);
    ctx.closePath();
    ctx.fill();
  }
};

/* SIGNAL ECHO — the 3x3 matrix, one node flashing in sequence */
const paintEcho: Painter = (ctx, w, h, t, pal) => {
  ctx.clearRect(0, 0, w, h);
  const cell = Math.min(w * 0.16, h * 0.26);
  const lit = Math.floor(t * 1.6) % 9;
  for (let i = 0; i < 9; i++) {
    const x = w * 0.62 + (i % 3 - 1) * cell;
    const y = h / 2 + (Math.floor(i / 3) - 1) * cell;
    const color = i < 3 ? pal.primary : i < 6 ? pal.amber : pal.hostile;
    ctx.beginPath();
    ctx.arc(x, y, cell * 0.32, 0, Math.PI * 2);
    if (i === lit) {
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 10;
      ctx.fill();
      ctx.shadowBlur = 0;
    } else {
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
};

/* WALLBREACH — brick rows, a bouncing pulse ball, the shield paddle */
const paintWallbreach: Painter = (ctx, w, h, t, pal) => {
  ctx.clearRect(0, 0, w, h);
  const bw = w * 0.11;
  const bh = 7;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 5; c++) {
      ctx.fillStyle = r === 0 ? pal.amber : pal.primary;
      ctx.globalAlpha = r === 0 ? 0.9 : 0.55;
      ctx.fillRect(w * 0.3 + c * (bw + 4), 8 + r * (bh + 4), bw, bh);
    }
  }
  ctx.globalAlpha = 1;
  const bx = w * 0.55 + Math.sin(t * 1.7) * w * 0.2;
  const by = h * 0.55 + Math.abs(Math.sin(t * 2.6)) * -h * 0.18;
  ctx.fillStyle = "#e8fffb";
  ctx.beginPath();
  ctx.arc(bx, by + h * 0.1, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = pal.primary;
  ctx.beginPath();
  ctx.roundRect(bx - 22, h - 12, 44, 5, 2);
  ctx.fill();
};

const PAINTERS: Record<GameId, Painter> = {
  "packet-storm": paintPacketStorm,
  "grid-runner": paintGridRunner,
  "purge-protocol": paintPurge,
  "void-sweeper": paintSweeper,
  "firewall-routing": paintFirewall,
  "data-serpent": paintSerpent,
  "overclock": paintOverclock,
  "signal-echo": paintEcho,
  "wallbreach": paintWallbreach,
};

export function CabinetArt({ id }: { id: GameId }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      const rect = cv.getBoundingClientRect();
      cv.width = Math.round(rect.width * dpr);
      cv.height = Math.round(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(cv);
    resize();
    const css = getComputedStyle(document.documentElement);
    const read = (name: string, fb: string) => {
      const v = css.getPropertyValue(name).trim();
      return v ? `rgb(${v.split(/\s+/).join(" ")})` : fb;
    };
    const pal = {
      primary: read("--pb-cyan", "rgb(62 240 255)"),
      amber: read("--pb-amber", "rgb(255 179 71)"),
      hostile: "rgb(255 91 91)",
    };
    const paint = PAINTERS[id];
    let raf = 0;
    const t0 = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (document.hidden || document.body.dataset.arcadeOpen) return;
      paint(ctx, cv.clientWidth, cv.clientHeight, (now - t0) / 1000, pal);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [id]);

  return (
    <canvas
      ref={ref}
      aria-hidden
      className="h-[74px] w-full rounded border border-white/5 bg-void/60"
    />
  );
}
