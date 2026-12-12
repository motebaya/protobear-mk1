import {
  monoText,
  rnd,
  submitScore,
  getHighScore,
  type Frame,
  type GameFactory,
} from "../engine";

/**
 * GRIDRUNNER — pilot the MK1 recon jet down the neon grid.
 * TAP to bank up (every press is a thrust impulse — holding keeps re-impulsing),
 * release to fall. Slip through firewall gates, bank data shards, don't touch
 * anything that glows red.
 */

let CYAN = "rgb(62 240 255)";
let AMBER = "rgb(255 179 71)";
const RED = "rgb(255 91 91)";

/* ---- pixel jet sprite (top-down, nose pointing right, 16×7) ---- */
const JET = [
  ".......gA.......",
  ".....ggggggg....",
  "..gggggCCCgggg..",
  "gggggggCCCgggggg",
  "..gggggCCCgggg..",
  ".....ggggggg....",
  ".......gA.......",
];
const JET_PALETTE: Record<string, string> = {
  g: "#454f5f",
  C: "#3ef0ff",
  A: "#ffb347",
};

function buildJet(scale: number): HTMLCanvasElement {
  const w = Math.max(...JET.map((r) => r.length));
  const cv = document.createElement("canvas");
  cv.width = w * scale;
  cv.height = JET.length * scale;
  const ctx = cv.getContext("2d")!;
  JET.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const color = JET_PALETTE[row[x]];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  });
  return cv;
}

interface Gate { x: number; gapY: number; gapH: number; passed: boolean }
interface Shard { x: number; y: number; taken: boolean; ph: number }
interface Mine { x: number; y: number; ph: number }
interface Ghost { x: number; y: number; life: number }
interface Ring { x: number; y: number; r: number; vr: number; life: number; max: number; color: string }

export const createGridRunner: GameFactory = (onHud) => {
  let started = false; // waits for first press
  let over = false;
  let record = false;
  let score = 0;
  let best = getHighScore("grid-runner");
  let dist = 0;
  let shards = 0;
  let gatesPassed = 0; // folded into the score formula — a direct bonus was overwritten each frame
  let speed = 195;

  const player = { y: 0, vy: 0, r: 10, tilt: 0 };
  const ghosts: Ghost[] = [];
  const gates: Gate[] = [];
  const shardList: Shard[] = [];
  const mines: Mine[] = [];
  const debris: { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; s: number }[] = [];
  const rings: Ring[] = [];
  let jetX = 0; // drawn jet x — captured each frame for the death burst
  let nextGateX = 320;
  let jet: HTMLCanvasElement | null = null;
  let holdBoost = 0;

  const status = () => `DIST ${String(Math.floor(dist)).padStart(4, "0")}M // SHARDS ${shards}`;
  const push = () => onHud({ score, best, status: status(), over, record, metrics: { shards, score } });

  const reset = () => {
    started = false; over = false; record = false;
    score = 0; dist = 0; shards = 0; gatesPassed = 0; speed = 195;
    player.y = 0; player.vy = 0; player.tilt = 0;
    ghosts.length = 0; gates.length = 0; shardList.length = 0; mines.length = 0;
    debris.length = 0; rings.length = 0;
    nextGateX = 320;
    push();
  };

  const die = (f: Frame) => {
    over = true;
    score = Math.floor(dist) + shards * 25 + gatesPassed * 10;
    record = submitScore("grid-runner", score);
    f.shake(12);
    f.sfx.play("boom");
    f.sfx.play("gameover");
    if (record) f.sfx.play("chime");
    // the jet comes apart — debris burst + shockwave rings at the impact point
    const ix = jetX || 300;
    const iy = player.y;
    for (let k = 0; k < 26; k++) {
      const a = rnd(0, Math.PI * 2);
      const s = rnd(50, 260);
      debris.push({
        x: ix, y: iy,
        vx: Math.cos(a) * s - 60, // blasts backwards with the scroll
        vy: Math.sin(a) * s,
        life: rnd(0.4, 0.9), max: 0.9,
        color: k % 3 === 0 ? AMBER : k % 3 === 1 ? CYAN : "#ffffff",
        s: rnd(2, 5),
      });
    }
    rings.push({ x: ix, y: iy, r: 6, vr: 320, life: 0.45, max: 0.45, color: CYAN });
    rings.push({ x: ix, y: iy, r: 2, vr: 190, life: 0.6, max: 0.6, color: "#ff5b5b" });
  };

  const hitRect = (x: number, y: number, w: number, h: number, px: number, py: number, r: number) =>
    px + r > x && px - r < x + w && py + r > y && py - r < y + h;

  return {
    tick(f: Frame) {
      const { ctx, w, h, dt } = f;
      const px = w * 0.28;
      const holding = f.pointer.down || f.keys.has(" ") || f.keys.has("arrowup") || f.keys.has("w");
      const tapped = f.pointer.pressed || f.taps.has(" ") || f.taps.has("arrowup") || f.taps.has("w");

      if (!jet) jet = buildJet(Math.max(2, Math.round(h / 180)));

      if (!over && tapped && !started) {
        started = true;
        player.y = h * 0.45;
        player.vy = -260;
      }
      if (started && player.y === 0) player.y = h * 0.45;

      CYAN = f.palette.primary;
      AMBER = f.palette.secondary;
      if (started && !over) {
        // audit 05: the crawl start read as "nothing is happening" — begin at pace
        speed = Math.min(520, 195 + dist * 0.55);
        dist += (speed * dt) / 10;
        score = Math.floor(dist) + shards * 25 + gatesPassed * 10;

        // --- tap-to-fly: every press is an impulse; holding re-impulses so
        //     both play styles feel right ---
        holdBoost -= dt;
        if (holding && holdBoost <= 0 && player.vy > -280) {
          player.vy = -300;
          holdBoost = 0.16;
          if (f.pointer.pressed || f.taps.size > 0) f.sfx.play("whoosh", 0.35);
        }

        // gravity + smoothing
        player.vy += 980 * dt;
        player.vy = Math.max(-380, Math.min(460, player.vy));
        player.y += player.vy * dt;
        player.tilt += ((player.vy / 900) - player.tilt) * Math.min(1, dt * 10);

        // trail ghosts
        if (Math.random() < dt * 40) ghosts.push({ x: px - 14, y: player.y, life: 0.35 });
        for (let i = ghosts.length - 1; i >= 0; i--) {
          ghosts[i].life -= dt;
          ghosts[i].x -= speed * dt;
          if (ghosts[i].life <= 0) ghosts.splice(i, 1);
        }

        // spawn gates ahead
        nextGateX -= speed * dt;
        if (nextGateX <= 0) {
          const gapH = Math.max(130, 210 - dist * 0.05);
          const gapY = rnd(gapH * 0.6 + 30, h - gapH * 0.6 - 30);
          gates.push({ x: w + 40, gapY, gapH, passed: false });
          const n = 1 + (Math.random() < 0.5 ? 1 : 0);
          for (let i = 0; i < n; i++) {
            shardList.push({ x: w + 40 + rnd(-14, 14), y: gapY + (n === 1 ? 0 : rnd(-gapH * 0.25, gapH * 0.25)), taken: false, ph: rnd(0, 6) });
          }
          if (Math.random() < Math.min(0.5, 0.12 + dist * 0.0004)) {
            mines.push({ x: w + 40 + rnd(120, 260), y: rnd(60, h - 60), ph: rnd(0, 6) });
          }
          nextGateX = Math.max(150, 260 - dist * 0.04) + rnd(-20, 40);
        }

        // scroll + collide
        for (let i = gates.length - 1; i >= 0; i--) {
          const gt = gates[i];
          gt.x -= speed * dt;
          if (!gt.passed && gt.x + 22 < px) {
            gt.passed = true;
            gatesPassed += 1;
          }
          if (hitRect(gt.x, 0, 22, gt.gapY - gt.gapH / 2, px, player.y, player.r) ||
              hitRect(gt.x, gt.gapY + gt.gapH / 2, 22, h, px, player.y, player.r)) {
            die(f);
          }
          if (gt.x < -40) gates.splice(i, 1);
        }
        for (let i = shardList.length - 1; i >= 0; i--) {
          const s = shardList[i];
          s.x -= speed * dt;
          s.ph += dt * 4;
          if (Math.hypot(s.x - px, s.y - player.y) < player.r + 11) {
            shardList.splice(i, 1);
            shards += 1;
            f.sfx.play("pickup");
          } else if (s.x < -30) shardList.splice(i, 1);
        }
        for (let i = mines.length - 1; i >= 0; i--) {
          const m = mines[i];
          m.x -= speed * dt;
          m.ph += dt * 3;
          const my = m.y + Math.sin(m.ph) * 14;
          if (Math.hypot(m.x - px, my - player.y) < player.r + 12) die(f);
          if (m.x < -30) mines.splice(i, 1);
        }
        // floor / ceiling
        if (player.y < player.r || player.y > h - player.r) {
          player.y = Math.max(player.r, Math.min(h - player.r, player.y));
          die(f);
        }
      } else if (over && (f.pointer.pressed || f.taps.has(" ") || f.taps.has("enter"))) {
        reset();
      }

      // death debris + shockwaves keep flying while the run is over
      if (started) {
        for (let i = debris.length - 1; i >= 0; i--) {
          const d = debris[i];
          d.life -= dt;
          d.x += (d.vx - speed * 0.6) * dt;
          d.y += d.vy * dt;
          d.vy += 260 * dt; // gravity — pieces tumble off the lane
          if (d.life <= 0) debris.splice(i, 1);
        }
        for (let i = rings.length - 1; i >= 0; i--) {
          const rg = rings[i];
          rg.life -= dt;
          rg.r += rg.vr * dt;
          rg.x -= speed * dt * 0.6;
          if (rg.life <= 0) rings.splice(i, 1);
        }
      }

      // ================= render =================
      ctx.fillStyle = "#08090c";
      ctx.fillRect(0, 0, w, h);

      // far stars
      ctx.save();
      for (let i = 0; i < 46; i++) {
        const sx = (i * 137.5 - dist * 2) % (w + 20);
        const sy = (i * 89.7) % h;
        const tw = 0.25 + 0.2 * Math.sin(f.t * 2 + i);
        ctx.fillStyle = `rgba(232,236,241,${tw})`;
        ctx.fillRect(((sx % (w + 20)) + w + 20) % (w + 20), sy, 2, 2);
      }
      ctx.restore();

      // mid parallax grid columns
      ctx.strokeStyle = "rgba(62,240,255,0.07)";
      ctx.lineWidth = 1;
      for (let i = 0; i < 12; i++) {
        const gx = ((i * 120 - dist * 6) % (w + 120) + w + 120) % (w + 120) - 60;
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, h);
        ctx.stroke();
      }
      // floor + ceiling energy lines
      ctx.save();
      ctx.shadowColor = CYAN;
      ctx.shadowBlur = 8;
      ctx.strokeStyle = "rgba(62,240,255,0.5)";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, 1.5); ctx.lineTo(w, 1.5); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, h - 1.5); ctx.lineTo(w, h - 1.5); ctx.stroke();
      ctx.restore();

      // gates
      for (const gt of gates) {
        const topH = gt.gapY - gt.gapH / 2;
        const botY = gt.gapY + gt.gapH / 2;
        ctx.fillStyle = "rgba(255,179,71,0.12)";
        ctx.fillRect(gt.x, 0, 22, topH);
        ctx.fillRect(gt.x, botY, 22, h - botY);
        ctx.save();
        ctx.shadowColor = AMBER;
        ctx.shadowBlur = 10;
        ctx.strokeStyle = AMBER;
        ctx.lineWidth = 2;
        ctx.strokeRect(gt.x, -4, 22, topH + 4);
        ctx.strokeRect(gt.x, botY, 22, h - botY + 4);
        ctx.restore();
        // hazard chevrons on the wall faces — reads as "wall", not "bar"
        ctx.save();
        ctx.strokeStyle = "rgba(255,179,71,0.5)";
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let cy2 = 14; cy2 < topH - 8; cy2 += 22) {
          ctx.moveTo(gt.x + 4, cy2 + 8);
          ctx.lineTo(gt.x + 11, cy2);
          ctx.lineTo(gt.x + 18, cy2 + 8);
        }
        for (let cy2 = botY + 14; cy2 < h - 8; cy2 += 22) {
          ctx.moveTo(gt.x + 4, cy2 + 8);
          ctx.lineTo(gt.x + 11, cy2);
          ctx.lineTo(gt.x + 18, cy2 + 8);
        }
        ctx.stroke();
        ctx.restore();
        ctx.save();
        ctx.strokeStyle = "rgba(62,240,255,0.5)";
        ctx.setLineDash([3, 5]);
        ctx.beginPath();
        ctx.moveTo(gt.x + 11, topH);
        ctx.lineTo(gt.x + 11, botY);
        ctx.stroke();
        ctx.restore();
      }

      // shards
      for (const s of shardList) {
        if (s.taken) continue;
        const y = s.y + Math.sin(s.ph) * 3;
        ctx.save();
        ctx.translate(s.x, y);
        ctx.rotate(s.ph * 0.5);
        ctx.shadowColor = CYAN;
        ctx.shadowBlur = 12;
        ctx.fillStyle = CYAN;
        ctx.beginPath();
        ctx.moveTo(0, -8); ctx.lineTo(6, 0); ctx.lineTo(0, 8); ctx.lineTo(-6, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // mines
      for (const m of mines) {
        const y = m.y + Math.sin(m.ph) * 14;
        ctx.save();
        ctx.translate(m.x, y);
        ctx.rotate(m.ph);
        ctx.shadowColor = RED;
        ctx.shadowBlur = 12;
        ctx.strokeStyle = RED;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (Math.PI / 4) * i;
          const rr = i % 2 === 0 ? 11 : 6;
          if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
          else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        ctx.closePath();
        ctx.stroke();
        ctx.fillStyle = "rgba(255,59,92,0.4)";
        ctx.fill();
        ctx.restore();
      }

      // trail ghosts
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const gho of ghosts) {
        ctx.globalAlpha = (gho.life / 0.35) * 0.3;
        ctx.fillStyle = CYAN;
        ctx.beginPath();
        ctx.arc(gho.x, gho.y, 6, 0, Math.PI * 2);
        ctx.fill();
      }
      // death shockwave rings
      for (const rg of rings) {
        const a = rg.life / rg.max;
        ctx.globalAlpha = a * 0.7;
        ctx.strokeStyle = rg.color;
        ctx.lineWidth = 2 + a * 2.5;
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2);
        ctx.stroke();
      }
      // debris shards — spinning fragments, additive glow
      for (const d of debris) {
        ctx.globalAlpha = Math.min(1, d.life / 0.3);
        ctx.save();
        ctx.translate(d.x, d.y);
        ctx.rotate(d.life * 9 * (d.s > 3 ? 1 : -1));
        ctx.fillStyle = d.color;
        // a torn hull shard, not a spinning square
        ctx.beginPath();
        ctx.moveTo(-d.s / 2, -d.s / 2);
        ctx.lineTo(d.s / 2, -d.s / 4);
        ctx.lineTo(0, d.s / 2);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      // jet — hidden once destroyed; the debris cloud replaces it
      if (!over && jet) {
        jetX = px;
        ctx.save();
        ctx.translate(px - jet.width / 2 + 6, player.y);
        ctx.rotate(Math.max(-0.5, Math.min(0.5, player.tilt * 0.7)));
        // exhaust flame
        if (holding && !over) {
          const fl = 8 + Math.random() * 10;
          ctx.save();
          ctx.shadowColor = AMBER;
          ctx.shadowBlur = 10;
          ctx.fillStyle = Math.random() < 0.5 ? AMBER : "#ff8a3d";
          ctx.beginPath();
          ctx.moveTo(-jet.width / 2 + 2, -3);
          ctx.lineTo(-jet.width / 2 - fl, 0);
          ctx.lineTo(-jet.width / 2 + 2, 3);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        ctx.shadowColor = CYAN;
        ctx.shadowBlur = 12;
        ctx.drawImage(jet, -jet.width / 2, -jet.height / 2);
        ctx.restore();
      }

      // start / end screens
      if (!started && !over) {
        monoText(ctx, "GRIDRUNNER", w / 2, h * 0.36, 26, CYAN, "center", 16);
        monoText(ctx, "TAP / PRESS TO BANK UP — HOLD FOR SUSTAINED THRUST", w / 2, h * 0.36 + 32, 13, AMBER);
        monoText(ctx, "SLIP THE GATES // BANK THE SHARDS // DODGE RED", w / 2, h * 0.36 + 54, 11, "rgba(232,236,241,0.6)");
        const a = 0.5 + 0.5 * Math.sin(f.t * 5);
        ctx.save();
        ctx.globalAlpha = a;
        monoText(ctx, "TAP / HOLD TO LAUNCH", w / 2, h * 0.36 + 88, 12, "rgba(232,236,241,0.85)");
        ctx.restore();
      }
      if (over) {
        ctx.fillStyle = "rgba(8,9,12,0.7)";
        ctx.fillRect(0, 0, w, h);
        monoText(ctx, "JET DOWN", w / 2, h * 0.38, 26, RED, "center", 18);
        monoText(ctx, `${Math.floor(dist)}M  //  ${shards} SHARDS  //  SCORE ${score}`, w / 2, h * 0.38 + 34, 14, CYAN);
        if (record) monoText(ctx, "◆ NEW RECORD ◆", w / 2, h * 0.38 + 56, 13, AMBER);
        const a = 0.5 + 0.5 * Math.sin(f.t * 5);
        ctx.save();
        ctx.globalAlpha = a;
        monoText(ctx, "CLICK / TAP / SPACE TO RE-RUN", w / 2, h * 0.38 + 88, 12, "rgba(232,236,241,0.8)");
        ctx.restore();
        if (score > best) best = score;
      }

      push();
    },
  };
};
