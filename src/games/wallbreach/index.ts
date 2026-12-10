import {
  monoText,
  rnd,
  submitScore,
  getHighScore,
  type Frame,
  type GameFactory,
} from "../engine";

/**
 * WALLBREACH — one shield paddle, one pulse ball, a wall that fights back.
 * Standard segments fall in one hit, amber core segments take two. Broken
 * segments sometimes drop capsules: WIDE extends the paddle, MULTI forks
 * the ball, SLOW bleeds its speed. Three hulls; clear the wall to advance.
 */

let CYAN = "rgb(62 240 255)";
let AMBER = "rgb(255 179 71)";
const RED = "rgb(255 91 91)";

interface Ball { x: number; y: number; vx: number; vy: number; stuck: boolean }
interface Brick { x: number; y: number; w: number; h: number; hp: number; maxHp: number; core: boolean; alive: boolean }
interface Drop { x: number; y: number; kind: "wide" | "multi" | "slow"; dead: boolean }
interface Part { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string }

const DROP_KINDS: Drop["kind"][] = ["wide", "multi", "slow"];

export const createWallbreach: GameFactory = (onHud) => {
  let started = false;
  let over = false;
  let record = false;
  let score = 0;
  let best = getHighScore("wallbreach");
  let level = 1;
  let lives = 3;
  let bricksBroken = 0;

  let paddleX = 0;
  let wideT = 0;
  let slowT = 0;
  let balls: Ball[] = [];
  let bricks: Brick[] = [];
  let drops: Drop[] = [];
  const parts: Part[] = [];

  const paddleW = () => (wideT > 0 ? 168 : 112);
  const status = () => `LV ${level} // HULL ${"◆".repeat(Math.max(0, lives))}${"◇".repeat(Math.max(0, 3 - lives))}`;
  const push = () => onHud({
    score, best, status: status(), over, record,
    hp: Math.max(0, lives) / 3,
    metrics: { bricks: bricksBroken, level, score },
  });

  const buildWall = (f: Frame) => {
    bricks = [];
    const cols = 9;
    const rows = 4 + Math.min(3, level - 1);
    const gap = 6;
    const bw = Math.min(72, (f.w - 80 - gap * (cols - 1)) / cols);
    const bh = 20;
    const totalW = cols * bw + (cols - 1) * gap;
    const x0 = (f.w - totalW) / 2;
    const y0 = 64;
    for (let r = 0; r < rows; r++) {
      const core = r === 0;
      for (let c = 0; c < cols; c++) {
        bricks.push({
          x: x0 + c * (bw + gap), y: y0 + r * (bh + gap),
          w: bw, h: bh, hp: core ? 2 : 1, maxHp: core ? 2 : 1,
          core, alive: true,
        });
      }
    }
  };

  const serveBall = (f: Frame) => {
    balls = [{ x: paddleX, y: f.h - 52, vx: 0, vy: 0, stuck: true }];
  };

  const reset = (f: Frame) => {
    score = 0; level = 1; lives = 3; bricksBroken = 0;
    over = false; record = false; started = false;
    wideT = 0; slowT = 0;
    drops = [];
    parts.length = 0;
    paddleX = f.w / 2;
    buildWall(f);
    serveBall(f);
    push();
  };

  const burst = (x: number, y: number, color: string, n = 10) => {
    for (let k = 0; k < n; k++) {
      const a = rnd(0, Math.PI * 2);
      const s = rnd(40, 190);
      parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rnd(0.25, 0.5), max: 0.5, color });
    }
  };

  const launch = (f: Frame) => {
    for (const b of balls) {
      if (b.stuck) {
        b.stuck = false;
        const ang = rnd(-0.5, 0.5);
        const sp = 350;
        b.vx = Math.sin(ang) * sp;
        b.vy = -Math.cos(ang) * sp;
        f.sfx.play("zap", 0.7);
      }
    }
  };

  const gameOver = (f: Frame) => {
    over = true;
    record = submitScore("wallbreach", score);
    f.sfx.play("boom");
    f.sfx.play("gameover");
    if (record) f.sfx.play("chime");
    push();
  };

  return {
    tick(f: Frame) {
      const { ctx, w, h, dt } = f;
      CYAN = f.palette.primary;
      AMBER = f.palette.secondary;
      if (bricks.length === 0 && !over) reset(f);
      const paddleY = h - 40;
      const pw = paddleW();

      // ---- paddle control ----
      if (f.pointer.x > 0) paddleX = f.pointer.x;
      const kbd = (f.keys.has("a") || f.keys.has("arrowleft") ? -1 : 0) + (f.keys.has("d") || f.keys.has("arrowright") ? 1 : 0);
      if (kbd !== 0) paddleX += kbd * 560 * dt;
      paddleX = Math.max(pw / 2 + 6, Math.min(w - pw / 2 - 6, paddleX));

      if (!started) {
        if (f.pointer.pressed || f.taps.size > 0) {
          started = true;
          launch(f);
        }
      } else if (!over) {
        if (f.pointer.pressed || f.taps.has(" ")) launch(f);
        wideT = Math.max(0, wideT - dt);
        slowT = Math.max(0, slowT - dt);

        // ---- balls ----
        const speedScale = slowT > 0 ? 0.68 : 1;
        for (const b of balls) {
          if (b.stuck) {
            b.x = paddleX;
            b.y = paddleY - 14;
            continue;
          }
          b.x += b.vx * speedScale * dt;
          b.y += b.vy * speedScale * dt;
          if (b.x < 10) { b.x = 10; b.vx = Math.abs(b.vx); f.sfx.play("tick", 0.5); }
          if (b.x > w - 10) { b.x = w - 10; b.vx = -Math.abs(b.vx); f.sfx.play("tick", 0.5); }
          if (b.y < 10) { b.y = 10; b.vy = Math.abs(b.vy); f.sfx.play("tick", 0.5); }
          // paddle bounce — angle follows the contact point
          if (b.vy > 0 && b.y > paddleY - 12 && b.y < paddleY + 10 && Math.abs(b.x - paddleX) < pw / 2 + 6) {
            const off = Math.max(-1, Math.min(1, (b.x - paddleX) / (pw / 2)));
            const sp = Math.min(580, Math.hypot(b.vx, b.vy) + 4);
            const ang = off * 1.05;
            b.vx = Math.sin(ang) * sp;
            b.vy = -Math.cos(ang) * sp;
            b.y = paddleY - 13;
            f.sfx.play("clack", 0.7);
          }
          // bricks
          for (const br of bricks) {
            if (!br.alive) continue;
            if (b.x > br.x - 6 && b.x < br.x + br.w + 6 && b.y > br.y - 6 && b.y < br.y + br.h + 6) {
              const penL = b.x - (br.x - 6);
              const penR = (br.x + br.w + 6) - b.x;
              const penT = b.y - (br.y - 6);
              const penB = (br.y + br.h + 6) - b.y;
              const minPen = Math.min(penL, penR, penT, penB);
              if (minPen === penL) b.vx = -Math.abs(b.vx);
              else if (minPen === penR) b.vx = Math.abs(b.vx);
              else if (minPen === penT) b.vy = -Math.abs(b.vy);
              else b.vy = Math.abs(b.vy);
              br.hp -= 1;
              if (br.hp <= 0) {
                br.alive = false;
                bricksBroken += 1;
                score += br.core ? 25 : 10;
                burst(br.x + br.w / 2, br.y + br.h / 2, br.core ? AMBER : CYAN);
                f.sfx.play("pop");
                if (Math.random() < 0.13) {
                  drops.push({ x: br.x + br.w / 2, y: br.y + br.h, kind: DROP_KINDS[Math.floor(rnd(0, 3))], dead: false });
                }
              } else {
                score += 5;
                burst(b.x, b.y, AMBER, 5);
                f.sfx.play("clack");
              }
              break;
            }
          }
        }
        balls = balls.filter((b) => b.y < h + 16);
        if (balls.length === 0) {
          lives -= 1;
          f.shake(8);
          f.sfx.play("boom", 0.8);
          if (lives <= 0) gameOver(f);
          else serveBall(f);
        }
        if (!over && bricks.every((b) => !b.alive)) {
          level += 1;
          score += 100;
          f.sfx.play("victory", 0.7);
          buildWall(f);
          serveBall(f);
        }

        // ---- drops ----
        for (const d of drops) {
          d.y += 150 * dt;
          if (d.y > paddleY - 10 && d.y < paddleY + 14 && Math.abs(d.x - paddleX) < pw / 2 + 8) {
            d.dead = true;
            f.sfx.play("pickup");
            if (d.kind === "wide") wideT = 9;
            else if (d.kind === "slow") slowT = 6;
            else {
              const src = balls.find((b) => !b.stuck) ?? balls[0];
              if (src && balls.length < 3) {
                const nb: Ball = { x: src.x, y: src.y, vx: -src.vx || 140, vy: src.vy, stuck: src.stuck };
                balls.push(nb);
              }
            }
          }
          if (d.y > h + 12) d.dead = true;
        }
        drops = drops.filter((d) => !d.dead);
      } else if (over && (f.pointer.pressed || f.taps.has(" ") || f.taps.has("enter"))) {
        reset(f);
      }

      // ---- particles ----
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.94;
        p.vy *= 0.94;
        if (p.life <= 0) parts.splice(i, 1);
      }

      // ================= render =================
      ctx.fillStyle = "#08090c";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "rgba(62,240,255,0.05)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let gx = 0; gx < w; gx += 34) { ctx.moveTo(gx + 0.5, 0); ctx.lineTo(gx + 0.5, h); }
      for (let gy = 0; gy < h; gy += 34) { ctx.moveTo(0, gy + 0.5); ctx.lineTo(w, gy + 0.5); }
      ctx.stroke();

      // bricks
      for (const br of bricks) {
        if (!br.alive) continue;
        ctx.save();
        if (br.core) {
          ctx.fillStyle = br.hp === 2 ? "rgba(255,179,71,0.85)" : "rgba(255,179,71,0.35)";
          ctx.shadowColor = AMBER;
          ctx.shadowBlur = br.hp === 2 ? 10 : 4;
        } else {
          ctx.fillStyle = "rgba(62,240,255,0.55)";
          ctx.shadowColor = CYAN;
          ctx.shadowBlur = 6;
        }
        ctx.fillRect(br.x, br.y, br.w, br.h);
        ctx.fillStyle = "rgba(8,9,12,0.55)";
        ctx.fillRect(br.x + 3, br.y + 3, br.w - 6, 3);
        if (br.core && br.hp === 1) {
          ctx.strokeStyle = "rgba(8,9,12,0.8)";
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(br.x + 6, br.y + 3);
          ctx.lineTo(br.x + br.w * 0.4, br.y + br.h - 4);
          ctx.lineTo(br.x + br.w * 0.55, br.y + 6);
          ctx.lineTo(br.x + br.w - 8, br.y + br.h - 5);
          ctx.stroke();
        }
        ctx.restore();
      }

      // drops
      for (const d of drops) {
        ctx.save();
        ctx.translate(d.x, d.y);
        ctx.strokeStyle = d.kind === "wide" ? CYAN : d.kind === "multi" ? AMBER : "#e8ecf1";
        ctx.lineWidth = 1.6;
        ctx.shadowColor = ctx.strokeStyle;
        ctx.shadowBlur = 8;
        ctx.strokeRect(-10, -7, 20, 14);
        monoText(ctx, d.kind === "wide" ? "W" : d.kind === "multi" ? "M" : "S", 0, 1, 11, ctx.strokeStyle as string, "center");
        ctx.restore();
      }

      // paddle — the shield bar
      ctx.save();
      ctx.translate(paddleX, paddleY);
      ctx.shadowColor = CYAN;
      ctx.shadowBlur = 14;
      ctx.fillStyle = CYAN;
      ctx.beginPath();
      ctx.roundRect(-pw / 2, -6, pw, 12, 6);
      ctx.fill();
      ctx.fillStyle = "#08090c";
      ctx.fillRect(-pw / 2 + 10, -2, pw - 20, 4);
      ctx.restore();
      if (wideT > 0) monoText(ctx, `WIDE ${wideT.toFixed(0)}s`, paddleX, paddleY + 24, 10, CYAN);
      if (slowT > 0) monoText(ctx, `SLOW ${slowT.toFixed(0)}s`, paddleX, paddleY + 38, 10, "#e8ecf1");

      // balls
      for (const b of balls) {
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.shadowColor = "#ffffff";
        ctx.shadowBlur = 12;
        ctx.fillStyle = "#e8fffb";
        ctx.beginPath();
        ctx.arc(0, 0, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // particles
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const p of parts) {
        ctx.globalAlpha = p.life / p.max;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
        ctx.stroke();
      }
      ctx.restore();

      // start / end screens
      if (!started && !over) {
        ctx.fillStyle = "rgba(8,9,12,0.6)";
        ctx.fillRect(0, 0, w, h);
        monoText(ctx, "WALLBREACH", w / 2, h * 0.52, 26, CYAN, "center", 16);
        monoText(ctx, "AMBER CORES TAKE TWO HITS — CATCH THE CAPSULES", w / 2, h * 0.52 + 32, 13, AMBER);
        monoText(ctx, "W WIDE · M MULTI-BALL · S SLOW — THREE HULLS", w / 2, h * 0.52 + 54, 11, "rgba(232,236,241,0.6)");
        const a = 0.5 + 0.5 * Math.sin(f.t * 5);
        ctx.save();
        ctx.globalAlpha = a;
        monoText(ctx, "CLICK / SPACE TO LAUNCH", w / 2, h * 0.52 + 88, 12, "rgba(232,236,241,0.85)");
        ctx.restore();
      }
      if (over) {
        ctx.fillStyle = "rgba(8,9,12,0.72)";
        ctx.fillRect(0, 0, w, h);
        monoText(ctx, "WALL HOLDS", w / 2, h * 0.38, 26, RED, "center", 18);
        monoText(ctx, `SCORE ${score}  //  LEVEL ${level}  //  ${bricksBroken} BRICKS`, w / 2, h * 0.38 + 34, 14, CYAN);
        if (record) monoText(ctx, "◆ NEW RECORD ◆", w / 2, h * 0.38 + 56, 13, AMBER);
        const a = 0.5 + 0.5 * Math.sin(f.t * 5);
        ctx.save();
        ctx.globalAlpha = a;
        monoText(ctx, "CLICK / TAP / SPACE TO BREACH AGAIN", w / 2, h * 0.38 + 88, 12, "rgba(232,236,241,0.8)");
        ctx.restore();
        if (score > best) best = score;
      }

      push();
    },
  };
};
