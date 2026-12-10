import {
  monoText,
  submitScore,
  getHighScore,
  type Frame,
  type GameFactory,
} from "../engine";

/**
 * SIGNAL ECHO — the grid speaks in flashes; repeat it back exactly.
 * A 3x3 node matrix plays a growing sequence (every flash has a tone, but
 * the flash is always the information — sound is only the twin). Echo it
 * by clicking nodes or pressing 1-9. A wrong node costs one of three
 * strikes and the sequence replays; each cleared level adds a step and
 * quickens the playback.
 */

let CYAN = "rgb(62 240 255)";
let AMBER = "rgb(255 179 71)";
const RED = "rgb(255 91 91)";

const NODE_CUES = ["blip", "tick", "clack", "toggle", "click", "blip", "tick", "clack", "toggle"] as const;

type Phase = "show" | "input" | "clear" | "strike";

export const createSignalEcho: GameFactory = (onHud) => {
  let started = false;
  let over = false;
  let record = false;
  let score = 0;
  let best = getHighScore("signal-echo");
  let level = 1;
  let echoes = 0;
  let strikes = 0;

  let sequence: number[] = [];
  let phase: Phase = "show";
  let phaseT = 0;
  let showIdx = 0;
  let inputIdx = 0;
  let litNode = -1;
  let litT = 0;

  const status = () => {
    if (!started) return "AWAITING OPERATOR";
    if (phase === "show") return `LEVEL ${level} // WATCH THE SIGNAL`;
    if (phase === "input") return `LEVEL ${level} // ECHO ${inputIdx}/${sequence.length}`;
    if (phase === "strike") return `LEVEL ${level} // SIGNAL LOST — REPLAYING`;
    return `LEVEL ${level} // SIGNAL LOCKED`;
  };
  const push = () => onHud({
    score, best, status: status(), over, record,
    hp: Math.max(0, 3 - strikes) / 3,
    metrics: { level, echoes, score },
  });

  const nodePos = (f: Frame, i: number) => {
    const cell = Math.min(118, f.w * 0.2, f.h * 0.19);
    const gx = f.w / 2 + (i % 3 - 1) * cell;
    const gy = f.h * 0.52 + (Math.floor(i / 3) - 1) * cell;
    return { x: gx, y: gy, r: cell * 0.36, cell };
  };

  const flash = (f: Frame, i: number) => {
    litNode = i;
    litT = 0.34;
    f.sfx.play(NODE_CUES[i], 0.8);
  };

  const newSequence = (f: Frame, len: number) => {
    sequence = [];
    for (let k = 0; k < len; k++) {
      let n = Math.floor(Math.random() * 9);
      if (k > 0 && n === sequence[k - 1]) n = (n + 3) % 9; // no immediate repeats
      sequence.push(n);
    }
    phase = "show";
    phaseT = 0.7;
    showIdx = 0;
    inputIdx = 0;
    void f;
  };

  const reset = (f: Frame) => {
    score = 0; level = 1; echoes = 0; strikes = 0;
    over = false; record = false; started = false;
    litNode = -1; litT = 0;
    newSequence(f, 3);
    push();
  };

  const gameOver = (f: Frame) => {
    over = true;
    record = submitScore("signal-echo", score);
    f.sfx.play("gameover");
    if (record) f.sfx.play("chime");
    push();
  };

  const answer = (f: Frame, i: number) => {
    flash(f, i);
    if (i === sequence[inputIdx]) {
      inputIdx += 1;
      echoes += 1;
      score += 10;
      if (inputIdx >= sequence.length) {
        score += 20 * level;
        phase = "clear";
        phaseT = 0.9;
        f.sfx.play("purge", 0.7);
      }
    } else {
      strikes += 1;
      f.sfx.play("deny");
      f.shake(6);
      if (strikes >= 3) {
        gameOver(f);
      } else {
        phase = "strike";
        phaseT = 1.0;
        inputIdx = 0;
      }
    }
    push();
  };

  return {
    tick(f: Frame) {
      const { ctx, w, h, dt } = f;
      CYAN = f.palette.primary;
      AMBER = f.palette.secondary;
      if (sequence.length === 0) reset(f);

      if (!started) {
        if (f.pointer.pressed || f.taps.size > 0) {
          started = true;
          f.sfx.play("click");
        }
      } else if (!over) {
        litT -= dt;
        if (litT <= 0) litNode = -1;

        if (phase === "show") {
          phaseT -= dt;
          const stepDur = Math.max(0.3, 0.56 - level * 0.018);
          if (phaseT <= 0) {
            if (showIdx < sequence.length) {
              flash(f, sequence[showIdx]);
              showIdx += 1;
              phaseT = stepDur;
            } else {
              phase = "input";
              inputIdx = 0;
            }
          }
        } else if (phase === "clear") {
          phaseT -= dt;
          if (phaseT <= 0) {
            level += 1;
            newSequence(f, level + 2);
          }
        } else if (phase === "strike") {
          phaseT -= dt;
          if (phaseT <= 0) {
            phase = "show";
            phaseT = 0.6;
            showIdx = 0;
          }
        } else if (phase === "input") {
          // keyboard 1-9, row-major
          for (const k of f.taps) {
            if (k >= "1" && k <= "9") answer(f, Number(k) - 1);
          }
          // pointer
          if (f.pointer.pressed) {
            for (let i = 0; i < 9; i++) {
              const p = nodePos(f, i);
              if (Math.hypot(f.pointer.x - p.x, f.pointer.y - p.y) < p.r + 8) {
                answer(f, i);
                break;
              }
            }
          }
        }
      } else if (over && (f.pointer.pressed || f.taps.has(" ") || f.taps.has("enter"))) {
        reset(f);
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

      // header readout
      monoText(ctx, `SIGNAL ECHO — LEVEL ${level}`, w / 2, 40, 15, CYAN, "center");
      monoText(ctx, `STRIKES ${"✕".repeat(strikes)}${"·".repeat(Math.max(0, 3 - strikes))}`, w / 2, 62, 11, strikes > 0 ? RED : "rgba(232,236,241,0.5)", "center");
      if (started && !over) {
        const label = phase === "show" ? "◉ WATCH" : phase === "input" ? "◎ ECHO IT BACK" : phase === "strike" ? "✕ SIGNAL LOST" : "◆ LOCKED";
        const color = phase === "show" ? AMBER : phase === "input" ? CYAN : phase === "strike" ? RED : AMBER;
        monoText(ctx, label, w / 2, 84, 12, color, "center");
      }
      // progress pips during input
      if (phase === "input" || phase === "clear") {
        for (let k = 0; k < sequence.length; k++) {
          ctx.fillStyle = k < inputIdx || phase === "clear" ? CYAN : "rgba(232,236,241,0.18)";
          ctx.beginPath();
          ctx.arc(w / 2 + (k - (sequence.length - 1) / 2) * 16, 104, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // nodes — one colour family per row (primary, secondary, hostile);
      // position AND colour carry the signal, never colour alone
      const nodeColors = [CYAN, CYAN, CYAN, AMBER, AMBER, AMBER, RED, RED, RED];
      for (let i = 0; i < 9; i++) {
        const p = nodePos(f, i);
        const color = nodeColors[i];
        const lit = litNode === i;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.beginPath();
        ctx.arc(0, 0, p.r, 0, Math.PI * 2);
        if (lit) {
          ctx.shadowColor = color;
          ctx.shadowBlur = 26;
          ctx.fillStyle = color;
          ctx.fill();
          ctx.fillStyle = "#08090c";
          monoText(ctx, String(i + 1), 0, 2, 16, "#08090c", "center");
        } else {
          ctx.strokeStyle = color;
          ctx.globalAlpha = 0.55;
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.globalAlpha = 0.8;
          monoText(ctx, String(i + 1), 0, 2, 13, color, "center");
        }
        ctx.restore();
      }

      // start / end screens
      if (!started && !over) {
        ctx.fillStyle = "rgba(8,9,12,0.55)";
        ctx.fillRect(0, h * 0.68, w, h * 0.32);
        monoText(ctx, "WATCH THE FLASHES — ECHO THE SEQUENCE BACK", w / 2, h * 0.76, 13, AMBER);
        monoText(ctx, "THREE STRIKES ENDS THE RUN — EVERY LEVEL ADDS A STEP", w / 2, h * 0.76 + 22, 11, "rgba(232,236,241,0.6)");
        const a = 0.5 + 0.5 * Math.sin(f.t * 5);
        ctx.save();
        ctx.globalAlpha = a;
        monoText(ctx, "CLICK / ANY KEY TO BEGIN", w / 2, h * 0.76 + 52, 12, "rgba(232,236,241,0.85)");
        ctx.restore();
      }
      if (over) {
        ctx.fillStyle = "rgba(8,9,12,0.72)";
        ctx.fillRect(0, 0, w, h);
        monoText(ctx, "SIGNAL LOST", w / 2, h * 0.36, 26, RED, "center", 18);
        monoText(ctx, `SCORE ${score}  //  LEVEL ${level}  //  ${echoes} ECHOES`, w / 2, h * 0.36 + 34, 14, CYAN);
        if (record) monoText(ctx, "◆ NEW RECORD ◆", w / 2, h * 0.36 + 56, 13, AMBER);
        const a = 0.5 + 0.5 * Math.sin(f.t * 5);
        ctx.save();
        ctx.globalAlpha = a;
        monoText(ctx, "CLICK / TAP / ENTER TO LISTEN AGAIN", w / 2, h * 0.36 + 88, 12, "rgba(232,236,241,0.8)");
        ctx.restore();
        if (score > best) best = score;
      }

      push();
    },
  };
};
