import {
  monoText,
  rnd,
  submitScore,
  getHighScore,
  type Frame,
  type GameFactory,
} from "../engine";

/**
 * FIREWALL ROUTING — puzzle defense. The Grid's routing matrix is scrambled.
 * Click tiles to rotate them; live data flows from the core the moment a
 * connection is valid. Energize all three servers before the corruption
 * timer runs out. Each level scrambles harder and drains faster.
 */

let CYAN = "rgb(62 240 255)";
let AMBER = "rgb(255 179 71)";
let RED = "rgb(255 91 91)";

const COLS = 7;
const ROWS = 5;
const MID = 2;
const SERVER_ROWS = [1, 2, 3];

// direction bits
const N = 1, E = 2, S = 4, W = 8;
const DIRS: [number, number, number, number][] = [
  [0, -1, N, S], // dx, dy, bit, opposite
  [1, 0, E, W],
  [0, 1, S, N],
  [-1, 0, W, E],
];

interface Tile {
  base: number;   // solution orientation bits (rot 0)
  rot: number;    // current rotation steps (0..3)
  ang: number;    // displayed angle (degrees, eased)
  used: boolean;  // part of a carved path
}

interface GameState {
  tiles: Tile[];
  level: number;
  time: number;
  timeMax: number;
  won: boolean;
  clearedT: number;
  energized: boolean[];
  prevState: string;
}

function makeTiles(): Tile[] {
  return Array.from({ length: COLS * ROWS }, () => ({
    base: 0, rot: 0, ang: 0, used: false,
  }));
}

const at = (g: GameState, x: number, y: number) => g.tiles[y * COLS + x];
const bitsOf = (t: Tile) => {
  let b = t.base;
  for (let i = 0; i < t.rot % 4; i++) {
    b = ((b & N) ? E : 0) | ((b & E) ? S : 0) | ((b & S) ? W : 0) | ((b & W) ? N : 0);
  }
  return b;
};

function connect(g: GameState, x1: number, y1: number, x2: number, y2: number) {
  for (const [dx, dy, bit, opp] of DIRS) {
    if (x1 + dx === x2 && y1 + dy === y2) {
      at(g, x1, y1).base |= bit;
      at(g, x2, y2).base |= opp;
      return;
    }
  }
}

function carvePath(g: GameState, fromY: number, toY: number) {
  let cx = 0;
  let cy = fromY;
  at(g, cx, cy).used = true;
  let guard = 0;
  while ((cx < COLS - 1 || cy !== toY) && guard++ < 200) {
    let nx = cx;
    let ny = cy;
    if (cx < COLS - 1 && (cy === toY || Math.random() < 0.58)) nx = cx + 1;
    else if (cy < toY) ny = cy + 1;
    else ny = cy - 1;
    connect(g, cx, cy, nx, ny);
    cx = nx;
    cy = ny;
    at(g, cx, cy).used = true;
  }
}

function fillRandom(g: GameState) {
  for (const t of g.tiles) {
    if (t.used || t.base === 0) {
      if (t.base === 0) {
        const roll = Math.random();
        t.base = roll < 0.4 ? N | S : roll < 0.8 ? N | E : N | E | S;
      }
    }
  }
}

function newLevel(state: GameState, level: number) {
  state.level = level;
  state.tiles = makeTiles();
  for (const row of SERVER_ROWS) carvePath(state, MID, row);
  fillRandom(state);
  // scramble — level 1 is gentle, later levels get extra random twists
  for (const t of state.tiles) {
    t.rot = Math.floor(rnd(0, level === 1 ? 3.2 : 4));
    t.ang = t.rot * 90;
  }
  state.timeMax = Math.max(30, 56 - level * 4);
  state.time = state.timeMax;
  state.won = false;
  state.clearedT = 0;
  state.energized = [false, false, false];
}

/** BFS the live flow from the core; returns energized state per server. */
function computeFlow(g: GameState) {
  const seen = new Set<number>();
  const queue = [MID * COLS]; // core feeds (0, MID) from the west
  seen.add(MID * COLS);
  while (queue.length) {
    const idx = queue.pop()!;
    const x = idx % COLS;
    const y = Math.floor(idx / COLS);
    const bits = bitsOf(g.tiles[idx]);
    for (const [dx, dy, bit, opp] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) continue;
      if (!(bits & bit)) continue;
      const nIdx = ny * COLS + nx;
      if (seen.has(nIdx)) continue;
      if (bitsOf(g.tiles[nIdx]) & opp) {
        seen.add(nIdx);
        queue.push(nIdx);
      }
    }
  }
  return SERVER_ROWS.map((row) => seen.has((COLS - 1) + row * COLS));
}

export const createFirewallRouting: GameFactory = (onHud) => {
  let started = false;
  let over = false;
  let record = false;
  let score = 0;
  let best = getHighScore("firewall-routing");

  const state: GameState = {
    tiles: [], level: 1, time: 50, timeMax: 50,
    won: false, clearedT: 0, energized: [false, false, false], prevState: "",
  };
  newLevel(state, 1);

  // Keyboard cursor (audit A11Y-003): arrows move, Space/Enter rotates. The
  // pointer still does both in one gesture.
  const cursor = { x: Math.floor(COLS / 2), y: MID };

  const status = () => `LV ${state.level} // SERVERS ${state.energized.filter(Boolean).length}/3`;
  const push = () => onHud({ score, best, status: status(), hp: state.time / state.timeMax, over, record, metrics: { level: state.level } });

  const geometry = (f: Frame) => {
    const cell = Math.min((f.w - 280) / COLS, (f.h - 190) / ROWS, 96);
    const bw = cell * COLS;
    const bh = cell * ROWS;
    const bx = (f.w - bw) / 2 + 30;
    const by = (f.h - bh) / 2 + 14;
    return { cell, bx, by };
  };

  return {
    tick(f: Frame) {
      const { ctx, w, h, dt } = f;
      CYAN = f.palette.primary;
      AMBER = f.palette.secondary;
      RED = f.palette.hostile;
      const { cell, bx, by } = geometry(f);

      const dx = f.taps.has("arrowleft") ? -1 : f.taps.has("arrowright") ? 1 : 0;
      const dy = f.taps.has("arrowup") ? -1 : f.taps.has("arrowdown") ? 1 : 0;
      if ((dx || dy) && started && !over) {
        cursor.x = Math.max(0, Math.min(COLS - 1, cursor.x + dx));
        cursor.y = Math.max(0, Math.min(ROWS - 1, cursor.y + dy));
        f.sfx.play("tick", 0.5);
      }
      const rotateKey = f.taps.has(" ") || f.taps.has("enter");

      if (!started) {
        if (f.pointer.pressed || rotateKey || f.taps.size > 0) {
          started = true;
          f.sfx.play("click");
        }
      } else if (!over && !state.won) {
        // ---- rotate on click / keyboard ----
        let rotate = rotateKey;
        if (f.pointer.pressed) {
          const gx = Math.floor((f.pointer.x - bx) / cell);
          const gy = Math.floor((f.pointer.y - by) / cell);
          if (gx >= 0 && gx < COLS && gy >= 0 && gy < ROWS) {
            cursor.x = gx;
            cursor.y = gy;
            rotate = true;
          }
        }
        if (rotate) {
          const t = at(state, cursor.x, cursor.y);
          t.rot = (t.rot + 1) % 4;
          f.sfx.play("clack", 0.8);
        }
        // ---- timer ----
        state.time -= dt;
        if (state.time <= 0) {
          state.time = 0;
          over = true;
          record = submitScore("firewall-routing", score);
          f.sfx.play("gameover");
          if (record) f.sfx.play("chime");
        }
        // ---- flow ----
        state.energized = computeFlow(state);
        state.energized.forEach((on, i) => {
          if (on && state.prevState[i] !== "1") f.sfx.play("pickup", 0.7);
        });
        state.prevState = state.energized.map((b) => (b ? "1" : "0")).join("");
        if (state.energized.every(Boolean)) {
          state.won = true;
          state.clearedT = 1.8;
          const bonus = Math.round(state.time * 10);
          score += 150 * state.level + bonus;
          f.sfx.play("purge");
          f.sfx.play("chime");
        }
      } else if (state.won) {
        state.clearedT -= dt;
        if (state.clearedT <= 0) {
          newLevel(state, state.level + 1);
          f.sfx.play("alert", 0.6);
        }
      } else if (over && (f.pointer.pressed || rotateKey)) {
        over = false;
        record = false;
        score = 0;
        newLevel(state, 1);
        started = true;
        f.sfx.play("click");
      }

      // ease tile angles toward their rotation
      for (const t of state.tiles) {
        t.ang += (t.rot * 90 - t.ang) * Math.min(1, dt * 14);
      }

      // ================= render =================
      ctx.fillStyle = "#08090c";
      ctx.fillRect(0, 0, w, h);

      // faint grid
      ctx.strokeStyle = "rgba(62,240,255,0.05)";
      ctx.lineWidth = 1;
      for (let gx = 0; gx < w; gx += 56) {
        ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke();
      }
      for (let gy = 0; gy < h; gy += 56) {
        ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
      }

      const flow = started && !over ? computeFlow(state) : [false, false, false];
      const energizedSet = new Set<number>();
      if (started && !over) {
        // recompute seen-set for per-tile glow (cheap at 35 tiles)
        const seen = new Set<number>();
        const queue = [MID * COLS];
        seen.add(MID * COLS);
        while (queue.length) {
          const idx = queue.pop()!;
          const x = idx % COLS;
          const y = Math.floor(idx / COLS);
          const bits = bitsOf(state.tiles[idx]);
          for (const [dx, dy, bit, opp] of DIRS) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) continue;
            if (!(bits & bit)) continue;
            const nIdx = ny * COLS + nx;
            if (seen.has(nIdx) || !(bitsOf(state.tiles[nIdx]) & opp)) continue;
            seen.add(nIdx);
            queue.push(nIdx);
          }
        }
        for (const idx of seen) energizedSet.add(idx);
      }

      // core (source)
      const coreX = bx - cell * 0.62;
      const coreY = by + MID * cell + cell / 2;
      ctx.save();
      ctx.translate(coreX, coreY);
      ctx.shadowColor = CYAN;
      ctx.shadowBlur = 16;
      ctx.strokeStyle = CYAN;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i + f.t * 0.4;
        const px = Math.cos(a) * cell * 0.3;
        const py = Math.sin(a) * cell * 0.3;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = "rgba(62,240,255,0.15)";
      ctx.fill();
      ctx.restore();

      // servers
      SERVER_ROWS.forEach((row, i) => {
        const sx = bx + COLS * cell + cell * 0.62;
        const sy = by + row * cell + cell / 2;
        const on = flow[i];
        ctx.save();
        ctx.translate(sx, sy);
        ctx.shadowColor = on ? CYAN : "rgba(232,236,241,0.3)";
        ctx.shadowBlur = on ? 16 : 0;
        ctx.strokeStyle = on ? CYAN : "rgba(232,236,241,0.3)";
        ctx.lineWidth = 2;
        // server rack — chassis with vents, status LEDs and feet, not a bare box
        const rw = cell * 0.5;
        const rh = cell * 0.62;
        ctx.beginPath();
        ctx.moveTo(-rw / 2 + 4, -rh / 2);
        ctx.lineTo(rw / 2, -rh / 2);
        ctx.lineTo(rw / 2 + 3, -rh / 2 + 4);
        ctx.lineTo(rw / 2 + 3, rh / 2 - 4);
        ctx.lineTo(rw / 2 - 4, rh / 2);
        ctx.lineTo(-rw / 2, rh / 2);
        ctx.lineTo(-rw / 2 - 3, rh / 2 - 4);
        ctx.lineTo(-rw / 2 - 3, -rh / 2 + 4);
        ctx.closePath();
        ctx.fillStyle = on ? "rgba(62,240,255,0.12)" : "rgba(18,20,26,0.9)";
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.stroke();
        // vent slats
        ctx.strokeStyle = on ? "rgba(62,240,255,0.55)" : "rgba(232,236,241,0.25)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let k = 0; k < 4; k++) {
          const yy = -rh / 2 + 9 + k * (rh * 0.13);
          ctx.moveTo(-rw / 2 + 3, yy);
          ctx.lineTo(rw / 2 - 3, yy);
        }
        ctx.stroke();
        // status LEDs
        ctx.fillStyle = on ? CYAN : "rgba(232,236,241,0.25)";
        for (let k = 0; k < 2; k++) {
          ctx.beginPath();
          ctx.arc(rw / 2 - 6, -rh / 2 + 9 + k * 5, 1.6, 0, Math.PI * 2);
          ctx.fill();
        }
        // feet
        ctx.fillRect(-rw / 2 + 1, rh / 2, 4, 3);
        ctx.fillRect(rw / 2 - 5, rh / 2, 4, 3);
        ctx.restore();
      });

      // tiles
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          const t = at(state, x, y);
          const cx = bx + x * cell + cell / 2;
          const cy = by + y * cell + cell / 2;
          const live = energizedSet.has(y * COLS + x);
          ctx.save();
          ctx.translate(cx, cy);
          // cell plate
          ctx.strokeStyle = "rgba(62,240,255,0.08)";
          ctx.strokeRect(-cell / 2 + 3, -cell / 2 + 3, cell - 6, cell - 6);
          ctx.rotate((t.ang * Math.PI) / 180);
          // pipes (drawn in base orientation, whole frame rotated)
          ctx.strokeStyle = live ? CYAN : "rgba(232,236,241,0.28)";
          ctx.shadowColor = live ? CYAN : "transparent";
          ctx.shadowBlur = live ? 10 : 0;
          ctx.lineWidth = 5;
          ctx.lineCap = "round";
          for (const [, , bit] of DIRS) {
            if (!(t.base & bit)) continue;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            if (bit === N) ctx.lineTo(0, -cell / 2 + 3);
            if (bit === E) ctx.lineTo(cell / 2 - 3, 0);
            if (bit === S) ctx.lineTo(0, cell / 2 - 3);
            if (bit === W) ctx.lineTo(-cell / 2 + 3, 0);
            ctx.stroke();
          }
          // junction node — a round coupler, not a square
          ctx.fillStyle = live ? CYAN : "rgba(232,236,241,0.3)";
          ctx.beginPath();
          ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "rgba(8,9,12,0.8)";
          ctx.lineWidth = 1.4;
          ctx.stroke();
          // flowing dashes on live pipes
          if (live) {
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            ctx.strokeStyle = "rgba(255,255,255,0.85)";
            ctx.lineWidth = 1.6;
            ctx.setLineDash([3, 11]);
            ctx.lineDashOffset = -f.t * 60;
            for (const [, , bit] of DIRS) {
              if (!(t.base & bit)) continue;
              ctx.beginPath();
              ctx.moveTo(0, 0);
              if (bit === N) ctx.lineTo(0, -cell / 2 + 3);
              if (bit === E) ctx.lineTo(cell / 2 - 3, 0);
              if (bit === S) ctx.lineTo(0, cell / 2 - 3);
              if (bit === W) ctx.lineTo(-cell / 2 + 3, 0);
              ctx.stroke();
            }
            ctx.restore();
          }
          ctx.restore();
        }
      }

      // keyboard focus ring — always visible while the matrix is live, so
      // keyboard players can see which tile Space will turn
      if (started && !over && !state.won) {
        const kx = bx + cursor.x * cell;
        const ky = by + cursor.y * cell;
        ctx.save();
        ctx.strokeStyle = AMBER;
        ctx.shadowColor = AMBER;
        ctx.shadowBlur = 12;
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.lineDashOffset = -f.t * 24;
        ctx.strokeRect(kx + 2, ky + 2, cell - 4, cell - 4);
        ctx.restore();
      }

      // core → first column feed pipe
      ctx.save();
      ctx.strokeStyle = CYAN;
      ctx.shadowColor = CYAN;
      ctx.shadowBlur = 8;
      ctx.lineWidth = 4;
      ctx.setLineDash([5, 9]);
      ctx.lineDashOffset = -f.t * 60;
      ctx.beginPath();
      ctx.moveTo(coreX + cell * 0.3, coreY);
      ctx.lineTo(bx + 3, coreY);
      ctx.stroke();
      ctx.restore();

      // corruption timer bar
      const barW = Math.min(420, w * 0.5);
      const barX = w / 2 - barW / 2;
      const pct = state.time / state.timeMax;
      ctx.fillStyle = "rgba(232,236,241,0.08)";
      ctx.fillRect(barX, 34, barW, 7);
      ctx.fillStyle = pct > 0.35 ? CYAN : RED;
      ctx.shadowColor = pct > 0.35 ? CYAN : RED;
      ctx.shadowBlur = 10;
      ctx.fillRect(barX, 34, barW * pct, 7);
      ctx.shadowBlur = 0;
      monoText(ctx, `CORRUPTION IN ${Math.ceil(state.time)}s`, barX - 12, 41, 10, "rgba(232,236,241,0.5)", "right", 0);
      monoText(ctx, `LEVEL ${state.level}`, barX + barW + 12, 41, 10, AMBER, "left", 0);

      // start / win / lose screens
      if (!started && !over) {
        ctx.fillStyle = "rgba(8,9,12,0.82)";
        ctx.fillRect(0, 0, w, h);
        monoText(ctx, "FIREWALL ROUTING", w / 2, h * 0.34, 26, CYAN, "center", 16);
        monoText(ctx, "ROTATE THE TILES — FEED ALL THREE SERVERS FROM THE CORE", w / 2, h * 0.34 + 32, 13, AMBER);
        monoText(ctx, "CLICK A TILE · OR ARROWS + SPACE · DATA FLOWS THE MOMENT A PATH IS VALID", w / 2, h * 0.34 + 54, 11, "rgba(232,236,241,0.75)");
        const a = 0.5 + 0.5 * Math.sin(f.t * 5);
        ctx.save();
        ctx.globalAlpha = a;
        monoText(ctx, "CLICK / ANY KEY TO OPEN THE MATRIX", w / 2, h * 0.34 + 88, 12, "rgba(232,236,241,0.85)");
        ctx.restore();
      }
      if (state.won && started) {
        monoText(ctx, "ALL SERVERS ONLINE", w / 2, by - 18, 18, CYAN, "center", 14);
        monoText(ctx, `+${150 * state.level + Math.round(state.time * 10)}  //  NEXT LEVEL SCRAMBLING…`, w / 2, by + ROWS * cell + 34, 12, AMBER, "center", 8);
      }
      if (over) {
        ctx.fillStyle = "rgba(8,9,12,0.72)";
        ctx.fillRect(0, 0, w, h);
        monoText(ctx, "PERIMETER COLLAPSED", w / 2, h * 0.38, 26, RED, "center", 18);
        monoText(ctx, `REACHED LEVEL ${state.level}  //  SCORE ${score}`, w / 2, h * 0.38 + 34, 14, CYAN);
        if (record) monoText(ctx, "◆ NEW RECORD ◆", w / 2, h * 0.38 + 56, 13, AMBER);
        const a = 0.5 + 0.5 * Math.sin(f.t * 5);
        ctx.save();
        ctx.globalAlpha = a;
        monoText(ctx, "CLICK / TAP / SPACE TO REBUILD", w / 2, h * 0.38 + 88, 12, "rgba(232,236,241,0.8)");
        ctx.restore();
        if (score > best) best = score;
      }

      push();
    },
  };
};
