import {
  monoText,
  submitScore,
  getHighScore,
  type Frame,
  type GameFactory,
} from "../engine";

/**
 * OVERCLOCK — ride the beat or cook the core. Notes fall down four lanes
 * on a 120 BPM grid (the same tempo as this sim's music stem); strike
 * D / F / J / K — or tap the lane — as each note crosses the ring.
 * PERFECT cools the core, GOOD holds it, a MISS dumps heat in. Heat at
 * 100% ends the run, so accuracy is survival, not just score.
 */

let CYAN = "rgb(62 240 255)";
let AMBER = "rgb(255 179 71)";
const RED = "rgb(255 91 91)";

const BEAT = 60 / 120; // 120 BPM
const LANE_KEYS = ["d", "f", "j", "k"];
const LANE_LABELS = ["D", "F", "J", "K"];

interface Note { lane: number; hitAt: number; judged: boolean }
interface Float { text: string; x: number; y: number; life: number; max: number; color: string }

export const createOverclock: GameFactory = (onHud) => {
  let started = false;
  let over = false;
  let record = false;
  let score = 0;
  let best = getHighScore("overclock");
  let combo = 0;
  let maxCombo = 0;
  let perfects = 0;
  let heat = 20;
  let runT = 0;
  let nextBeat = 1;
  let lastLane = -1;

  let notes: Note[] = [];
  const floats: Float[] = [];

  const status = () => `COMBO x${combo} // HEAT ${Math.floor(heat)}%`;
  const push = () => onHud({
    score, best, status: status(), over, record,
    hp: Math.max(0, 1 - heat / 100),
    metrics: { maxCombo, perfects, score },
  });

  const reset = () => {
    score = 0; combo = 0; maxCombo = 0; perfects = 0;
    heat = 20; runT = 0; nextBeat = 1; lastLane = -1;
    over = false; record = false; started = false;
    notes = [];
    floats.length = 0;
    push();
  };

  const gameOver = (f: Frame) => {
    over = true;
    record = submitScore("overclock", score);
    f.sfx.play("boom");
    f.sfx.play("gameover");
    if (record) f.sfx.play("chime");
    push();
  };

  const laneX = (f: Frame, lane: number) => f.w / 2 + (lane - 1.5) * Math.min(96, f.w * 0.16);
  const ringY = (f: Frame) => f.h * 0.78;
  const travel = () => Math.max(1.12, 1.5 - runT * 0.004);

  const judge = (f: Frame, lane: number) => {
    // nearest unjudged note in this lane
    let cand: Note | null = null;
    let candDelta = Infinity;
    for (const n of notes) {
      if (n.lane !== lane || n.judged) continue;
      const d = Math.abs(n.hitAt - runT);
      if (d < candDelta) { candDelta = d; cand = n; }
    }
    const x = laneX(f, lane);
    const y = ringY(f);
    if (!cand || candDelta > 0.22) return; // stray strike — no penalty
    cand.judged = true;
    if (candDelta <= 0.075) {
      perfects += 1;
      combo += 1;
      heat = Math.max(0, heat - 3);
      const mult = 1 + Math.floor(combo / 20);
      score += 30 * mult;
      floats.push({ text: "PERFECT", x, y: y - 44, life: 0.6, max: 0.6, color: CYAN });
      f.sfx.play("clack", 0.9);
    } else if (candDelta <= 0.15) {
      combo += 1;
      heat = Math.max(0, heat - 1);
      const mult = 1 + Math.floor(combo / 20);
      score += 10 * mult;
      floats.push({ text: "GOOD", x, y: y - 44, life: 0.6, max: 0.6, color: "#e8ecf1" });
      f.sfx.play("tick", 0.8);
    } else {
      combo = 0;
      heat = Math.min(100, heat + 10);
      floats.push({ text: "LATE", x, y: y - 44, life: 0.6, max: 0.6, color: RED });
      f.sfx.play("deny", 0.6);
    }
    maxCombo = Math.max(maxCombo, combo);
    push();
  };

  return {
    tick(f: Frame) {
      const { ctx, w, h, dt } = f;
      CYAN = f.palette.primary;
      AMBER = f.palette.secondary;

      if (!started) {
        if (f.pointer.pressed || f.taps.size > 0) {
          started = true;
          runT = 0;
          nextBeat = 1;
          f.sfx.play("deploy", 0.7);
        }
      } else if (!over) {
        runT += dt;
        heat = Math.max(0, heat - 2.5 * dt); // passive cooling

        // ---- spawn on the beat grid ----
        while (nextBeat * BEAT <= runT + travel()) {
          const beatTime = nextBeat * BEAT;
          if (beatTime > runT) {
            const density = Math.min(0.85, 0.55 + runT * 0.004);
            if (Math.random() < density) {
              let lane = Math.floor(Math.random() * 4);
              if (lane === lastLane) lane = (lane + 1 + Math.floor(Math.random() * 3)) % 4;
              lastLane = lane;
              notes.push({ lane, hitAt: beatTime, judged: false });
              // occasional double note at higher pressure
              if (runT > 45 && Math.random() < 0.22) {
                let lane2 = (lane + 2) % 4;
                if (lane2 === lastLane) lane2 = (lane2 + 1) % 4;
                notes.push({ lane: lane2, hitAt: beatTime, judged: false });
              }
            }
          }
          nextBeat += 1;
        }

        // ---- input ----
        for (const k of f.taps) {
          const lane = LANE_KEYS.indexOf(k);
          if (lane >= 0) judge(f, lane);
        }
        if (f.pointer.pressed) {
          for (let lane = 0; lane < 4; lane++) {
            if (Math.abs(f.pointer.x - laneX(f, lane)) < 44 && f.pointer.y > h * 0.4) {
              judge(f, lane);
              break;
            }
          }
        }

        // ---- misses ----
        for (const n of notes) {
          if (!n.judged && runT - n.hitAt > 0.16) {
            n.judged = true;
            combo = 0;
            heat = Math.min(100, heat + 16);
            floats.push({ text: "MISS", x: laneX(f, n.lane), y: ringY(f) - 44, life: 0.6, max: 0.6, color: RED });
            f.sfx.play("deny", 0.5);
            push();
          }
        }
        notes = notes.filter((n) => runT - n.hitAt < 0.4);

        if (heat >= 100) gameOver(f);
      } else if (over && (f.pointer.pressed || f.taps.has("enter"))) {
        reset();
      }

      // ---- floats ----
      for (let i = floats.length - 1; i >= 0; i--) {
        const fl = floats[i];
        fl.life -= dt;
        fl.y -= 34 * dt;
        if (fl.life <= 0) floats.splice(i, 1);
      }

      // ================= render =================
      ctx.fillStyle = "#08090c";
      ctx.fillRect(0, 0, w, h);
      const ry = ringY(f);
      const laneW = Math.min(96, w * 0.16);

      // heat rails — the frame itself warms up
      const heatColor = heat > 70 ? RED : heat > 40 ? AMBER : CYAN;
      ctx.fillStyle = "rgba(255,91,91,0.10)";
      ctx.fillRect(0, 0, 8, h * (heat / 100));
      ctx.fillRect(w - 8, 0, 8, h * (heat / 100));
      ctx.fillStyle = heatColor;
      ctx.fillRect(0, 0, 3, h * (heat / 100));
      ctx.fillRect(w - 3, 0, 3, h * (heat / 100));

      // lanes
      for (let lane = 0; lane < 4; lane++) {
        const x = laneX(f, lane);
        ctx.fillStyle = lane % 2 === 0 ? "rgba(62,240,255,0.04)" : "rgba(255,255,255,0.02)";
        ctx.fillRect(x - laneW / 2, 0, laneW, h);
        ctx.strokeStyle = "rgba(62,240,255,0.10)";
        ctx.lineWidth = 1;
        ctx.strokeRect(x - laneW / 2 + 0.5, -1, laneW - 1, h + 2);
        // beat lines
        if (started && !over) {
          const beatPhase = (runT % BEAT) / BEAT;
          for (let b = 0; b < 4; b++) {
            const by = ry - ((b + beatPhase) / 4) * ry;
            ctx.fillStyle = "rgba(62,240,255,0.07)";
            ctx.fillRect(x - laneW / 2, by, laneW, 1);
          }
        }
        // ring + key label
        const pulse = started && !over ? 1 + Math.max(0, 0.12 - (runT % BEAT)) * 1.4 : 1;
        ctx.save();
        ctx.translate(x, ry);
        ctx.scale(pulse, pulse);
        ctx.beginPath();
        ctx.arc(0, 0, 24, 0, Math.PI * 2);
        ctx.strokeStyle = heatColor;
        ctx.lineWidth = 2.4;
        ctx.shadowColor = heatColor;
        ctx.shadowBlur = 10;
        ctx.stroke();
        ctx.restore();
        monoText(ctx, LANE_LABELS[lane], x, ry + 44, 13, "rgba(232,236,241,0.75)", "center");
      }

      // notes — chevrons falling to their hit time
      for (const n of notes) {
        if (n.judged) continue;
        const remain = n.hitAt - runT;
        const y = ry - (remain / travel()) * ry;
        if (y < -30) continue;
        const x = laneX(f, n.lane);
        ctx.save();
        ctx.translate(x, y);
        ctx.shadowColor = AMBER;
        ctx.shadowBlur = 12;
        ctx.fillStyle = AMBER;
        ctx.beginPath();
        ctx.moveTo(0, 12);
        ctx.lineTo(-14, -6);
        ctx.lineTo(-5, -6);
        ctx.lineTo(-5, -13);
        ctx.lineTo(5, -13);
        ctx.lineTo(5, -6);
        ctx.lineTo(14, -6);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // combo readout
      if (started && !over && combo >= 5) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, combo / 12);
        monoText(ctx, `x${combo}`, w / 2, h * 0.3, 30, CYAN, "center", 10);
        ctx.restore();
      }

      // floats
      for (const fl of floats) {
        ctx.save();
        ctx.globalAlpha = fl.life / fl.max;
        monoText(ctx, fl.text, fl.x, fl.y, 13, fl.color, "center");
        ctx.restore();
      }

      // start / end screens
      if (!started && !over) {
        ctx.fillStyle = "rgba(8,9,12,0.62)";
        ctx.fillRect(0, 0, w, h);
        monoText(ctx, "OVERCLOCK", w / 2, h * 0.34, 26, CYAN, "center", 16);
        monoText(ctx, "STRIKE D F J K AS EACH NOTE CROSSES THE RING", w / 2, h * 0.34 + 32, 13, AMBER);
        monoText(ctx, "PERFECT COOLS THE CORE — A MISS DUMPS HEAT — 100% IS DEATH", w / 2, h * 0.34 + 54, 11, "rgba(232,236,241,0.6)");
        const a = 0.5 + 0.5 * Math.sin(f.t * 5);
        ctx.save();
        ctx.globalAlpha = a;
        monoText(ctx, "ANY KEY / CLICK TO START THE BEAT", w / 2, h * 0.34 + 88, 12, "rgba(232,236,241,0.85)");
        ctx.restore();
      }
      if (over) {
        ctx.fillStyle = "rgba(8,9,12,0.74)";
        ctx.fillRect(0, 0, w, h);
        monoText(ctx, "CORE MELTDOWN", w / 2, h * 0.36, 26, RED, "center", 18);
        monoText(ctx, `SCORE ${score}  //  MAX COMBO x${maxCombo}  //  ${perfects} PERFECT`, w / 2, h * 0.36 + 34, 14, CYAN);
        if (record) monoText(ctx, "◆ NEW RECORD ◆", w / 2, h * 0.36 + 56, 13, AMBER);
        const a = 0.5 + 0.5 * Math.sin(f.t * 5);
        ctx.save();
        ctx.globalAlpha = a;
        monoText(ctx, "CLICK / TAP / ENTER TO RESTART", w / 2, h * 0.36 + 88, 12, "rgba(232,236,241,0.8)");
        ctx.restore();
        if (score > best) best = score;
      }

      push();
    },
  };
};
