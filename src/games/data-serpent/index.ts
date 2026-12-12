import {
  monoText,
  rnd,
  submitScore,
  getHighScore,
  type Frame,
  type GameFactory,
} from "../engine";

/**
 * DATA SERPENT — route the worm through the matrix. Eat data packets to
 * grow, bank the rare golden packet before it decays, and do not let the
 * firewall — or your own tail — close the route. Every five packets the
 * grid grows another firewall block and the worm runs a little faster.
 */

let CYAN = "rgb(62 240 255)";
let AMBER = "rgb(255 179 71)";
const RED = "rgb(255 91 91)";

interface CellPos { x: number; y: number }
interface Part { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string }

const DIRS: Record<string, CellPos> = {
  arrowup: { x: 0, y: -1 }, w: { x: 0, y: -1 },
  arrowdown: { x: 0, y: 1 }, s: { x: 0, y: 1 },
  arrowleft: { x: -1, y: 0 }, a: { x: -1, y: 0 },
  arrowright: { x: 1, y: 0 }, d: { x: 1, y: 0 },
};

export const createDataSerpent: GameFactory = (onHud) => {
  let started = false;
  let over = false;
  let record = false;
  let score = 0;
  let best = getHighScore("data-serpent");
  let packets = 0;
  let stepT = 0;
  let dir: CellPos = { x: 1, y: 0 };
  let nextDir: CellPos = { x: 1, y: 0 };
  let grow = 0;

  let snake: CellPos[] = [];
  let food: CellPos = { x: 5, y: 5 };
  let golden: (CellPos & { ttl: number }) | null = null;
  let blocks: CellPos[] = [];
  const parts: Part[] = [];

  const status = () => `LEN ${snake.length} // PACKETS ${packets}`;
  const push = () => onHud({ score, best, status: status(), over, record, metrics: { packets, length: snake.length, score } });

  const grid = (f: Frame) => {
    const cell = 24;
    return { cell, cols: Math.max(12, Math.floor(f.w / cell)), rows: Math.max(10, Math.floor(f.h / cell)) };
  };

  const freeCell = (f: Frame): CellPos => {
    const { cols, rows } = grid(f);
    const taken = (c: CellPos) =>
      snake.some((s) => s.x === c.x && s.y === c.y) ||
      blocks.some((b) => b.x === c.x && b.y === c.y) ||
      (food.x === c.x && food.y === c.y) ||
      (golden !== null && golden.x === c.x && golden.y === c.y);
    for (let tries = 0; tries < 60; tries++) {
      const c = { x: Math.floor(rnd(1, cols - 1)), y: Math.floor(rnd(1, rows - 1)) };
      if (!taken(c)) return c;
    }
    return { x: 2, y: 2 };
  };

  const placeFood = (f: Frame) => { food = freeCell(f); };

  const reset = (f: Frame) => {
    const { cols, rows } = grid(f);
    const cy = Math.floor(rows / 2);
    const cx = Math.floor(cols / 3);
    snake = [{ x: cx, y: cy }, { x: cx - 1, y: cy }, { x: cx - 2, y: cy }, { x: cx - 3, y: cy }];
    dir = { x: 1, y: 0 };
    nextDir = { x: 1, y: 0 };
    grow = 0;
    score = 0; packets = 0; stepT = 0;
    over = false; record = false; started = false;
    golden = null;
    blocks = [];
    parts.length = 0;
    placeFood(f);
    push();
  };

  const burst = (c: CellPos, cell: number, color: string, n = 12) => {
    for (let k = 0; k < n; k++) {
      const a = rnd(0, Math.PI * 2);
      const s = rnd(40, 170);
      parts.push({
        x: c.x * cell + cell / 2, y: c.y * cell + cell / 2,
        vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        life: rnd(0.25, 0.5), max: 0.5, color,
      });
    }
  };

  const die = (f: Frame, cell: number) => {
    over = true;
    record = submitScore("data-serpent", score);
    for (const s of snake) burst(s, cell, CYAN, 3);
    f.shake(10);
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
      const { cell, cols, rows } = grid(f);
      if (snake.length === 0) reset(f);

      // ---- steering ----
      for (const k of f.taps) {
        const d = DIRS[k];
        if (d && !(d.x === -dir.x && d.y === -dir.y)) nextDir = d;
      }
      if (f.pointer.down && started && !over) {
        const head = snake[0];
        const px = Math.floor(f.pointer.x / cell) - head.x;
        const py = Math.floor(f.pointer.y / cell) - head.y;
        if (Math.abs(px) !== Math.abs(py)) {
          const d: CellPos = Math.abs(px) > Math.abs(py) ? { x: Math.sign(px), y: 0 } : { x: 0, y: Math.sign(py) };
          if (!(d.x === -dir.x && d.y === -dir.y)) nextDir = d;
        }
      }

      if (!started) {
        if (f.pointer.pressed || f.taps.size > 0) {
          started = true;
          f.sfx.play("click");
        }
      } else if (!over) {
        stepT -= dt;
        const stepEvery = Math.max(0.075, 0.14 - packets * 0.0022);
        while (stepT <= 0 && !over) {
          stepT += stepEvery;
          dir = nextDir;
          const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
          const hitsWall = head.x < 0 || head.y < 0 || head.x >= cols || head.y >= rows;
          const hitsBlock = blocks.some((b) => b.x === head.x && b.y === head.y);
          const bodyToCheck = grow > 0 ? snake : snake.slice(0, -1);
          const hitsSelf = bodyToCheck.some((s) => s.x === head.x && s.y === head.y);
          if (hitsWall || hitsBlock || hitsSelf) {
            die(f, cell);
            break;
          }
          snake.unshift(head);
          if (head.x === food.x && head.y === food.y) {
            packets += 1;
            score += 10;
            grow += 1;
            burst(food, cell, CYAN);
            f.sfx.play("pickup");
            placeFood(f);
            if (packets % 5 === 0) blocks.push(freeCell(f));
            if (packets % 6 === 0 && !golden) {
              const c = freeCell(f);
              golden = { ...c, ttl: 6 };
            }
          } else if (golden && head.x === golden.x && head.y === golden.y) {
            score += 50;
            grow += 3;
            burst(golden, cell, AMBER, 18);
            f.sfx.play("chime", 0.8);
            golden = null;
          }
          if (grow > 0) grow -= 1;
          else snake.pop();
        }
        if (golden) {
          golden.ttl -= dt;
          if (golden.ttl <= 0) golden = null;
        }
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

      // matrix grid
      ctx.strokeStyle = "rgba(62,240,255,0.05)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= cols; x++) { ctx.moveTo(x * cell + 0.5, 0); ctx.lineTo(x * cell + 0.5, rows * cell); }
      for (let y = 0; y <= rows; y++) { ctx.moveTo(0, y * cell + 0.5); ctx.lineTo(cols * cell, y * cell + 0.5); }
      ctx.stroke();
      // firewall frame
      ctx.strokeStyle = "rgba(255,91,91,0.35)";
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, cols * cell - 2, rows * cell - 2);

      // firewall blocks
      for (const b of blocks) {
        ctx.save();
        ctx.translate(b.x * cell, b.y * cell);
        ctx.fillStyle = "rgba(255,91,91,0.16)";
        ctx.fillRect(2, 2, cell - 4, cell - 4);
        ctx.strokeStyle = RED;
        ctx.lineWidth = 1.6;
        ctx.strokeRect(2, 2, cell - 4, cell - 4);
        ctx.beginPath();
        ctx.moveTo(6, 6); ctx.lineTo(cell - 6, cell - 6);
        ctx.moveTo(cell - 6, 6); ctx.lineTo(6, cell - 6);
        ctx.stroke();
        ctx.restore();
      }

      // food packet — a diamond core
      const pulse = 1 + Math.sin(f.t * 5) * 0.12;
      ctx.save();
      ctx.translate(food.x * cell + cell / 2, food.y * cell + cell / 2);
      ctx.scale(pulse, pulse);
      ctx.rotate(Math.PI / 4);
      ctx.shadowColor = CYAN;
      ctx.shadowBlur = 12;
      ctx.fillStyle = CYAN;
      ctx.fillRect(-5, -5, 10, 10);
      ctx.restore();

      // golden packet — bigger, blinking out as it decays
      if (golden && (golden.ttl > 1.5 || Math.floor(f.t * 8) % 2 === 0)) {
        ctx.save();
        ctx.translate(golden.x * cell + cell / 2, golden.y * cell + cell / 2);
        ctx.scale(pulse, pulse);
        ctx.rotate(Math.PI / 4);
        ctx.shadowColor = AMBER;
        ctx.shadowBlur = 16;
        ctx.fillStyle = AMBER;
        ctx.fillRect(-7, -7, 14, 14);
        ctx.fillStyle = "#08090c";
        ctx.fillRect(-3, -3, 6, 6);
        ctx.restore();
      }

      // serpent — head bright, tail fading, eyes on the heading
      for (let i = snake.length - 1; i >= 0; i--) {
        const s = snake[i];
        const headSeg = i === 0;
        const fade = 1 - (i / Math.max(1, snake.length)) * 0.55;
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.fillStyle = headSeg ? "#e8fffb" : CYAN;
        ctx.shadowColor = CYAN;
        ctx.shadowBlur = headSeg ? 14 : 7;
        const inset = headSeg ? 2 : 3;
        ctx.beginPath();
        ctx.roundRect(s.x * cell + inset, s.y * cell + inset, cell - inset * 2, cell - inset * 2, 5);
        ctx.fill();
        if (headSeg) {
          ctx.fillStyle = "#08090c";
          ctx.shadowBlur = 0;
          const ex = dir.x, ey = dir.y;
          const px2 = -ey, py2 = ex;
          for (const sideSign of [-1, 1]) {
            const cxp = s.x * cell + cell / 2 + ex * 4 + px2 * sideSign * 5;
            const cyp = s.y * cell + cell / 2 + ey * 4 + py2 * sideSign * 5;
            ctx.beginPath();
            ctx.arc(cxp, cyp, 2.1, 0, Math.PI * 2);
            ctx.fill();
          }
        }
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
        ctx.fillStyle = "rgba(8,9,12,0.66)";
        ctx.fillRect(0, 0, w, h);
        monoText(ctx, "DATA SERPENT", w / 2, h * 0.36, 26, CYAN, "center", 16);
        monoText(ctx, "EAT PACKETS TO GROW — GOLD PAYS 50 BUT DECAYS", w / 2, h * 0.36 + 32, 13, AMBER);
        monoText(ctx, "EVERY 5 PACKETS THE GRID GROWS A FIREWALL BLOCK", w / 2, h * 0.36 + 54, 11, "rgba(232,236,241,0.6)");
        const a = 0.5 + 0.5 * Math.sin(f.t * 5);
        ctx.save();
        ctx.globalAlpha = a;
        monoText(ctx, "WASD / ARROWS / HOLD TO STEER — ANY KEY TO START", w / 2, h * 0.36 + 88, 12, "rgba(232,236,241,0.85)");
        ctx.restore();
      }
      if (over) {
        ctx.fillStyle = "rgba(8,9,12,0.72)";
        ctx.fillRect(0, 0, w, h);
        monoText(ctx, "ROUTE TERMINATED", w / 2, h * 0.38, 26, RED, "center", 18);
        monoText(ctx, `SCORE ${score}  //  LENGTH ${snake.length}  //  ${packets} PACKETS`, w / 2, h * 0.38 + 34, 14, CYAN);
        if (record) monoText(ctx, "◆ NEW RECORD ◆", w / 2, h * 0.38 + 56, 13, AMBER);
        const a = 0.5 + 0.5 * Math.sin(f.t * 5);
        ctx.save();
        ctx.globalAlpha = a;
        monoText(ctx, "CLICK / TAP / SPACE TO RE-ROUTE", w / 2, h * 0.38 + 88, 12, "rgba(232,236,241,0.8)");
        ctx.restore();
        if (score > best) best = score;
      }

      push();
    },
  };
};
