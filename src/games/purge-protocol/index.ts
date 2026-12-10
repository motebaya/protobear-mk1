import {
  monoText,
  rnd,
  pick,
  submitScore,
  getHighScore,
  type Frame,
  type GameFactory,
} from "../engine";

/**
 * PURGE PROTOCOL — type hostile payloads out of existence before they reach
 * the shield. First keystroke locks the nearest matching word; finish it to
 * purge. Wrong keys break your combo. Threat level (word speed) is selectable
 * on the title screen — 1 CALM / 2 STANDARD / 3 OVERCLOCK — and persists.
 */

let CYAN = "rgb(62 240 255)";
let AMBER = "rgb(255 179 71)";
let RED = "rgb(255 91 91)";

/**
 * Signature pool generator — the visitor asked for pool sizes that actually
 * differ per threat level: CALM builds 16×16 = 256 unique payloads, STANDARD
 * adds executable doubles (512), OVERCLOCK ships four file strains (1024).
 */
const POOL_A = [
  "zero", "dark", "cyber", "ghost", "iron", "void", "hex", "byte",
  "grim", "static", "null", "bolt", "chrome", "echo", "frost", "ember",
];
const POOL_B = [
  "fang", "ward", "lock", "crawl", "bite", "storm", "veil", "bind",
  "shade", "pulse", "drift", "wake", "gnaw", "howl", "spike", "husk",
];
const POOL_EXT: string[][] = [
  [""],                                // CALM      16 × 16        = 256
  [".exe", ".dll"],                    // STANDARD  16 × 16 × 2   = 512
  [".exe", ".dll", ".sys", ".bin"],    // OVERCLOCK 16 × 16 × 4   = 1024
];
const POOL_SIZE = [256, 512, 1024] as const;

const poolCache = new Map<number, string[]>();
function signaturePool(level: number): string[] {
  const hit = poolCache.get(level);
  if (hit) return hit;
  const pool: string[] = [];
  for (const a of POOL_A) {
    for (const b of POOL_B) {
      for (const ext of POOL_EXT[level]) {
        pool.push(a + b + ext);
      }
    }
  }
  poolCache.set(level, pool);
  return pool;
}

const SPEED_MULT = [0.65, 1, 1.5] as const;
const SPEED_NAMES = ["CALM", "STANDARD", "OVERCLOCK"] as const;
const SPEED_KEY = "pbmk1:purge:speed";

function loadSpeed(): number {
  try {
    const v = Number(localStorage.getItem(SPEED_KEY));
    return v === 0 || v === 2 ? v : 1;
  } catch {
    return 1;
  }
}

interface Word {
  text: string; typed: number; x: number; y: number;
  speed: number; locked: boolean; flash: number;
}
interface Part { x: number; y: number; vx: number; vy: number; life: number; ch: string }
interface Ring { x: number; y: number; r: number; vr: number; life: number; max: number; color: string }

export const createPurgeProtocol: GameFactory = (onHud) => {
  let started = false;
  let over = false;
  let record = false;
  let score = 0;
  let best = getHighScore("purge-protocol");
  let integrity = 3;
  let combo = 1;
  let spawnT = 1;
  let flash = 0;
  let keystrokes = 0;
  let hits = 0;
  let runT = 0; // seconds since this run started — difficulty must not read the page clock
  let speedIdx = loadSpeed();
  let pool = signaturePool(speedIdx); // rebuilt when the threat level changes

  const words: Word[] = [];
  const parts: Part[] = [];
  const rings: Ring[] = [];
  const shieldX = () => 90;

  let purged = 0;
  const status = () => `LV ${SPEED_NAMES[speedIdx]} // INTEGRITY ${integrity}/3 // COMBO x${combo}`;
  const push = () => onHud({ score, best, status: status(), over, record, metrics: { purged } });

  const reset = () => {
    started = false; over = false; record = false;
    score = 0; integrity = 3; combo = 1; spawnT = 1; flash = 0;
    keystrokes = 0; hits = 0; runT = 0;
    words.length = 0; parts.length = 0; rings.length = 0;
    push();
  };

  const purge = (wd: Word, f: Frame, i: number) => {
    words.splice(i, 1);
    purged += 1;
    combo = Math.min(9, combo + 1);
    const gained = wd.text.length * 10 * combo;
    score += gained;
    for (const ch of wd.text) {
      parts.push({ x: wd.x + rnd(-20, 60), y: wd.y, vx: rnd(-60, 160), vy: rnd(-140, -40), life: rnd(0.4, 0.8), ch });
    }
    // purge shockwave — the payload detonates off the wire
    rings.push({ x: wd.x + 10, y: wd.y, r: 4, vr: 240, life: 0.35, max: 0.35, color: CYAN });
    if (combo >= 4) {
      rings.push({ x: wd.x + 10, y: wd.y, r: 2, vr: 150, life: 0.5, max: 0.5, color: AMBER });
    }
    f.sfx.play("purge");
  };

  const laneY = (f: Frame) => {
    const lanes = [0.24, 0.38, 0.52, 0.66, 0.8].map((p) => p * f.h);
    const used = new Set(words.map((w2) => w2.y));
    const free = lanes.filter((l) => !used.has(l));
    return free.length ? pick(free) : pick(lanes);
  };

  return {
    tick(f: Frame) {
      const { ctx, w, h, dt } = f;
      CYAN = f.palette.primary;
      AMBER = f.palette.secondary;
      RED = f.palette.hostile;

      if (!started) {
        // speed preset selection: 1/2/3 keys or clicking an option box
        const optionBox = (i: number) => {
          const bw = 130;
          const gap = 18;
          const total = bw * 3 + gap * 2;
          const x0 = w / 2 - total / 2 + i * (bw + gap);
          return { x: x0, y: h * 0.36 + 76, w: bw, h: 34 };
        };
        let selectionHandled = false;
        for (let i = 0; i < 3; i++) {
          if (f.taps.has(String(i + 1))) {
            speedIdx = i;
            pool = signaturePool(i);
            try { localStorage.setItem(SPEED_KEY, String(i)); } catch { /* noop */ }
            f.sfx.play("click", 0.7);
            selectionHandled = true;
          } else if (f.pointer.pressed) {
            const b = optionBox(i);
            if (f.pointer.x >= b.x && f.pointer.x <= b.x + b.w && f.pointer.y >= b.y && f.pointer.y <= b.y + b.h) {
              speedIdx = i;
            pool = signaturePool(i);
              try { localStorage.setItem(SPEED_KEY, String(i)); } catch { /* noop */ }
              f.sfx.play("click", 0.7);
              selectionHandled = true;
            }
          }
        }
        if (!selectionHandled && (f.pointer.pressed || f.keys.has("enter") || f.typed.length > 0)) {
          started = true;
          f.sfx.play("click");
        }
      } else if (!over) {
        runT += dt;
        // ---- spawn ----
        spawnT -= dt;
        const maxWords = Math.min(5, 2 + Math.floor(runT / 25));
        if (spawnT <= 0 && words.length < maxWords) {
          words.push({
            text: pick(pool.filter((w) => !words.some((wd) => wd.text === w))) ?? pick(pool),
            typed: 0, x: w + 30, y: laneY(f),
            speed: Math.min(84, 26 + runT * 0.55) * SPEED_MULT[speedIdx] * rnd(0.85, 1.2),
            locked: false, flash: 0,
          });
          spawnT = Math.max(1.0, 2.6 - runT * 0.045) * rnd(0.8, 1.25) / SPEED_MULT[speedIdx];
        }

        // ---- typing ----
        if (f.typed) {
          for (const ch of f.typed.toLowerCase()) {
            if (ch === " ") continue;
            keystrokes += 1;
            let target = words.find((wd) => wd.locked);
            if (!target) {
              // lock the closest word whose next char matches
              let bx = Infinity;
              for (const wd of words) {
                if (wd.text[wd.typed] === ch && wd.x < bx) {
                  bx = wd.x;
                  target = wd;
                }
              }
              if (target) target.locked = true;
            }
            if (target && target.text[target.typed] === ch) {
              target.typed += 1;
              hits += 1;
              f.sfx.play("clack", 0.7);
              if (target.typed >= target.text.length) {
                const i = words.indexOf(target);
                purge(target, f, i);
              }
            } else {
              combo = 1;
              if (target) target.flash = 0.25;
              f.sfx.play("deny", 0.5);
            }
          }
        }

        // ---- movement / shield breach ----
        for (let i = words.length - 1; i >= 0; i--) {
          const wd = words[i];
          wd.x -= wd.speed * dt;
          if (wd.flash > 0) wd.flash -= dt;
          if (wd.x < shieldX() + 14) {
            words.splice(i, 1);
            integrity -= 1;
            combo = 1;
            flash = 0.4;
            f.shake(8);
            f.sfx.play("boom", 0.7);
            if (integrity <= 0) {
              integrity = 0;
              over = true;
              record = submitScore("purge-protocol", score);
              f.sfx.play("gameover");
              if (record) f.sfx.play("chime");
            }
          }
        }
      } else if (over && (f.pointer.pressed || f.taps.has("enter"))) {
        reset();
      }

      // particles
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 260 * dt;
        if (p.life <= 0) parts.splice(i, 1);
      }
      for (let i = rings.length - 1; i >= 0; i--) {
        const rg = rings[i];
        rg.life -= dt;
        rg.r += rg.vr * dt;
        if (rg.life <= 0) rings.splice(i, 1);
      }
      if (flash > 0) flash -= dt;

      // ================= render =================
      ctx.fillStyle = "#08090c";
      ctx.fillRect(0, 0, w, h);

      // faint column grid
      ctx.strokeStyle = "rgba(62,240,255,0.05)";
      ctx.lineWidth = 1;
      for (let gx = shieldX() + 40; gx < w; gx += 72) {
        ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke();
      }

      // shield wall
      ctx.save();
      ctx.strokeStyle = integrity > 1 ? CYAN : integrity > 0 ? AMBER : RED;
      ctx.shadowColor = ctx.strokeStyle as string;
      ctx.shadowBlur = 14;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(shieldX(), 0);
      ctx.lineTo(shieldX(), h);
      ctx.stroke();
      ctx.restore();
      // integrity pips
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = i < integrity ? CYAN : "rgba(232,236,241,0.15)";
        ctx.fillRect(shieldX() - 26, h * 0.42 + i * 18, 16, 6);
      }
      monoText(ctx, "SHIELD", shieldX() - 34, h * 0.42 - 10, 10, "rgba(232,236,241,0.5)", "left", 0);

      // words
      for (const wd of words) {
        const done = wd.text.slice(0, wd.typed);
        const rest = wd.text.slice(wd.typed);
        ctx.save();
        ctx.font = `600 16px "JetBrains Mono", monospace`;
        ctx.textBaseline = "middle";
        const doneW = ctx.measureText(done).width;
        // bracket the locked target
        if (wd.locked) {
          ctx.strokeStyle = "rgba(62,240,255,0.45)";
          ctx.strokeRect(wd.x - 12, wd.y - 15, ctx.measureText(wd.text).width + 24, 30);
        }
        if (done) {
          ctx.shadowColor = CYAN;
          ctx.shadowBlur = 10;
          ctx.fillStyle = CYAN;
          ctx.fillText(done, wd.x, wd.y);
        }
        ctx.shadowColor = wd.flash > 0 ? RED : "transparent";
        ctx.shadowBlur = wd.flash > 0 ? 12 : 0;
        ctx.fillStyle = wd.flash > 0 ? RED : "rgba(255,122,110,0.85)";
        ctx.fillText(rest, wd.x + doneW, wd.y);
        ctx.restore();
      }

      // purge particles
      ctx.save();
      for (const p of parts) {
        ctx.globalAlpha = Math.min(1, p.life / 0.4);
        ctx.fillStyle = CYAN;
        ctx.font = `600 14px "JetBrains Mono", monospace`;
        ctx.fillText(p.ch, p.x, p.y);
      }
      // purge shockwaves
      ctx.globalCompositeOperation = "lighter";
      for (const rg of rings) {
        const a = rg.life / rg.max;
        ctx.globalAlpha = a * 0.7;
        ctx.strokeStyle = rg.color;
        ctx.lineWidth = 2 + a * 2;
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      // breach flash
      if (flash > 0) {
        ctx.fillStyle = `rgba(255,59,92,${flash * 0.5})`;
        ctx.fillRect(0, 0, w, h);
      }

      // start / end screens
      if (!started && !over) {
        monoText(ctx, "PURGE PROTOCOL", w / 2, h * 0.36 - 44, 26, CYAN, "center", 16);
        monoText(ctx, "TYPE THE PAYLOADS BEFORE THEY REACH THE SHIELD", w / 2, h * 0.36 - 12, 13, AMBER);
        monoText(ctx, "FIRST KEY LOCKS THE NEAREST MATCH — MISKEYS BREAK COMBO", w / 2, h * 0.36 + 10, 11, "rgba(232,236,241,0.6)");
        monoText(ctx, "SELECT THREAT LEVEL", w / 2, h * 0.36 + 58, 11, "rgba(232,236,241,0.55)");
        const optionBox = (i: number) => {
          const bw = 130;
          const gap = 18;
          const total = bw * 3 + gap * 2;
          const x0 = w / 2 - total / 2 + i * (bw + gap);
          return { x: x0, y: h * 0.36 + 76, w: bw, h: 34 };
        };
        for (let i = 0; i < 3; i++) {
          const b = optionBox(i);
          const sel = i === speedIdx;
          ctx.save();
          ctx.strokeStyle = sel ? CYAN : "rgba(232,236,241,0.25)";
          ctx.lineWidth = sel ? 2 : 1;
          if (sel) {
            ctx.shadowColor = CYAN;
            ctx.shadowBlur = 12;
          }
          ctx.strokeRect(b.x, b.y, b.w, b.h);
          ctx.fillStyle = sel ? "rgba(62,240,255,0.08)" : "transparent";
          ctx.fillRect(b.x, b.y, b.w, b.h);
          ctx.restore();
          monoText(ctx, `[${i + 1}] ${SPEED_NAMES[i]} · ${POOL_SIZE[i]}`, b.x + b.w / 2, b.y + 22, 11, sel ? CYAN : "rgba(232,236,241,0.45)", "center", sel ? 8 : 0);
        }
        const a = 0.5 + 0.5 * Math.sin(f.t * 5);
        ctx.save();
        ctx.globalAlpha = a;
        monoText(ctx, "PRESS ANY OTHER KEY / CLICK TO JACK IN", w / 2, h * 0.36 + 142, 12, "rgba(232,236,241,0.85)");
        ctx.restore();
      }
      if (over) {
        ctx.fillStyle = "rgba(8,9,12,0.72)";
        ctx.fillRect(0, 0, w, h);
        monoText(ctx, "SHIELD COLLAPSED", w / 2, h * 0.36, 26, RED, "center", 18);
        const mins = Math.max(runT, 1) / 60;
        const wpm = Math.round(hits / 5 / mins);
        const acc = keystrokes ? Math.min(100, Math.round((hits / keystrokes) * 100)) : 100;
        monoText(ctx, `SCORE ${score}  //  ${wpm} WPM  //  ${acc}% ACC`, w / 2, h * 0.36 + 34, 14, CYAN);
        if (record) monoText(ctx, "◆ NEW RECORD ◆", w / 2, h * 0.36 + 56, 13, AMBER);
        const a = 0.5 + 0.5 * Math.sin(f.t * 5);
        ctx.save();
        ctx.globalAlpha = a;
        monoText(ctx, "CLICK / TAP / ENTER TO RE-ENGAGE", w / 2, h * 0.36 + 88, 12, "rgba(232,236,241,0.8)");
        ctx.restore();
        if (score > best) best = score;
      }

      push();
    },
  };
};
