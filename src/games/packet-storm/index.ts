import {
  clearVoid,
  glowRect,
  monoText,
  rnd,
  submitScore,
  getHighScore,
  type Frame,
  type GameFactory,
} from "../engine";

/**
 * PACKET STORM — defend the datacore. Aim with the pointer, hold to fire
 * tracer beams, intercept hostile packets before they breach the core.
 */

let CYAN = "rgb(62 240 255)";
let AMBER = "rgb(255 179 71)";

/** Distance from the turret pivot to the barrel tip (draw and fire must agree). */
const TURRET_MUZZLE = 30;

interface Packet {
  x: number; y: number; vx: number; vy: number;
  r: number; hp: number; dmg: number; score: number;
  color: string; wob: number; wobAmp: number; speed: number;
  rot: number; rotV: number;
  kind: "std" | "fast" | "tank";
}
interface Beam { x1: number; y1: number; x2: number; y2: number; life: number }
interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string }
interface FloatText { x: number; y: number; text: string; life: number; color: string }
/** Expanding shockwave ring on kills / core hits. */
interface Ring { x: number; y: number; r: number; vr: number; life: number; max: number; color: string }

export const createPacketStorm: GameFactory = (onHud) => {
  let score = 0;
  let best = getHighScore("packet-storm");
  let hp = 100;
  let wave = 0;
  let toSpawn = 0;
  let spawnT = 0;
  let intermission = 1.4; // brief breath before wave 1
  let fireT = 0;
  let combo = 1;
  let comboT = 0;
  let flash = 0;
  let over = false;
  let record = false;
  let status = "WAVE 1 INBOUND";

  const packets: Packet[] = [];
  const beams: Beam[] = [];
  const parts: Particle[] = [];
  const floats: FloatText[] = [];
  const rings: Ring[] = [];

  const push = () =>
    onHud({
      score,
      best,
      status,
      hp: Math.max(0, hp) / 100,
      over,
      record,
    });

  const reset = () => {
    score = 0; hp = 100; wave = 0; toSpawn = 0; intermission = 1.4;
    combo = 1; flash = 0; over = false; record = false;
    packets.length = 0; beams.length = 0; floats.length = 0;
    parts.length = 0; rings.length = 0;
    status = "WAVE 1 INBOUND";
    push();
  };

  const spawn = (f: Frame) => {
    const roll = Math.random();
    const type: "std" | "fast" | "tank" =
      roll < Math.min(0.4, 0.16 + wave * 0.03) ? "fast" : wave >= 2 && roll > 0.86 ? "tank" : "std";
    const fromTop = Math.random() < 0.6;
    const x = fromTop ? rnd(8, f.w - 8) : Math.random() < 0.5 ? -16 : f.w + 16;
    const y = fromTop ? -16 : rnd(0, f.h * 0.45);
    const base = { std: 46, fast: 82, tank: 34 }[type] + Math.min(70, wave * 7) + rnd(-8, 14);
    packets.push({
      x, y,
      vx: 0, vy: 0,
      r: { std: 9, fast: 6, tank: 15 }[type],
      hp: type === "tank" ? 2 : 1,
      dmg: { std: 8, fast: 5, tank: 16 }[type],
      score: { std: 10, fast: 15, tank: 30 }[type],
      color: { std: "#ff7a6e", fast: AMBER, tank: "#ff3b5c" }[type],
      wob: rnd(0, Math.PI * 2),
      wobAmp: rnd(14, 40),
      speed: base,
      rot: rnd(0, Math.PI),
      rotV: rnd(-2.4, 2.4),
      kind: type,
    });
  };

  const killPacket = (p: Packet, f: Frame, i: number) => {
    packets.splice(i, 1);
    comboT = 1.6;
    combo = Math.min(8, combo + 1);
    const gained = p.score * combo;
    score += gained;
    floats.push({ x: p.x, y: p.y, text: `+${gained}${combo > 2 ? ` x${combo}` : ""}`, life: 0.8, color: combo > 4 ? AMBER : CYAN });
    rings.push({ x: p.x, y: p.y, r: p.r * 0.6, vr: 150, life: 0.32, max: 0.32, color: p.color });
    for (let k = 0; k < 14; k++) {
      const a = rnd(0, Math.PI * 2);
      const s = rnd(40, 190);
      parts.push({ x: p.x, y: p.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rnd(0.25, 0.55), max: 0.55, color: p.color });
    }
    f.sfx.play("pop", 0.8);
  };

  return {
    tick(f: Frame) {
      const { ctx, w, h, dt } = f;
      CYAN = f.palette.primary;
      AMBER = f.palette.secondary;
      const cx = w / 2;
      const cy = h * 0.66;
      const coreR = Math.min(38, Math.max(26, w * 0.045));
      const turretY = cy - coreR - 4;

      if (!over) {
        // ---- wave director ----
        if (intermission > 0) {
          intermission -= dt;
          if (intermission <= 0) {
            wave += 1;
            toSpawn = 5 + wave * 3;
            spawnT = 0.3;
            status = `WAVE ${wave}`;
            f.sfx.play("alert");
          }
        } else {
          if (toSpawn > 0) {
            spawnT -= dt;
            if (spawnT <= 0) {
              spawn(f);
              toSpawn -= 1;
              spawnT = Math.max(0.26, 0.95 - wave * 0.07) * rnd(0.7, 1.3);
            }
          } else if (packets.length === 0) {
            intermission = 2.2;
            status = `WAVE ${wave} CLEARED`;
            score += 25 * wave;
          }
        }

        // ---- combo decay ----
        if (comboT > 0) {
          comboT -= dt;
          if (comboT <= 0) combo = 1;
        }

        // ---- packets ----
        for (let i = packets.length - 1; i >= 0; i--) {
          const p = packets[i];
          const dx = cx - p.x;
          const dy = cy - p.y;
          const d = Math.hypot(dx, dy) || 1;
          p.vx = (dx / d) * p.speed;
          p.vy = (dy / d) * p.speed;
          p.wob += dt * 3.2;
          p.rot += p.rotV * dt;
          p.x += (p.vx + Math.cos(p.wob) * p.wobAmp * 0.4) * dt;
          p.y += (p.vy + Math.sin(p.wob * 1.3) * p.wobAmp * 0.2) * dt;

          if (d < coreR + p.r) {
            packets.splice(i, 1);
            hp -= p.dmg;
            flash = 0.3;
            f.shake(7);
            f.sfx.play("boom", 0.9);
            combo = 1;
            rings.push({ x: p.x, y: p.y, r: p.r, vr: 260, life: 0.4, max: 0.4, color: "#ff5b5b" });
            for (let k = 0; k < 10; k++) {
              const a = rnd(0, Math.PI * 2);
              parts.push({ x: p.x, y: p.y, vx: Math.cos(a) * rnd(30, 120), vy: Math.sin(a) * rnd(30, 120), life: 0.4, max: 0.4, color: "#ff5b5b" });
            }
            if (hp <= 0) {
              hp = 0;
              over = true;
              record = submitScore("packet-storm", score);
              status = "CORE BREACHED";
              f.sfx.play("gameover");
              if (record) f.sfx.play("chime");
            }
          }
        }

        // ---- firing ----
        fireT -= dt;
        const aimX = f.pointer.x < 0 ? cx : f.pointer.x;
        const aimY = f.pointer.y < 0 ? 0 : f.pointer.y;
        if (f.pointer.down && !over && fireT <= 0) {
          fireT = 0.15;
          const ang = Math.atan2(aimY - turretY, aimX - cx);
          const len = Math.min(Math.hypot(aimX - cx, aimY - turretY) + 30, Math.hypot(w, h));
          const x2 = cx + Math.cos(ang) * len;
          const y2 = turretY + Math.sin(ang) * len;
          // the tracer leaves the muzzle, not the pivot
          beams.push({
            x1: cx + Math.cos(ang) * TURRET_MUZZLE,
            y1: turretY + Math.sin(ang) * TURRET_MUZZLE,
            x2,
            y2,
            life: 0.1,
          });
          // nearest packet along the ray
          let hitI = -1;
          let hitD = Infinity;
          for (let i = 0; i < packets.length; i++) {
            const p = packets[i];
            const t = ((p.x - cx) * Math.cos(ang) + (p.y - turretY) * Math.sin(ang));
            if (t < 0 || t > len) continue;
            const px = cx + Math.cos(ang) * t;
            const py = turretY + Math.sin(ang) * t;
            const perp = Math.hypot(p.x - px, p.y - py);
            if (perp < p.r + 3 && t < hitD) {
              hitD = t;
              hitI = i;
            }
          }
          if (hitI >= 0) {
            const p = packets[hitI];
            p.hp -= 1;
            // impact sparks at the hit point
            const hx = cx + Math.cos(ang) * hitD;
            const hy = turretY + Math.sin(ang) * hitD;
            for (let k = 0; k < 4; k++) {
              const sa = ang + Math.PI + rnd(-0.9, 0.9);
              parts.push({ x: hx, y: hy, vx: Math.cos(sa) * rnd(60, 160), vy: Math.sin(sa) * rnd(60, 160), life: 0.22, max: 0.22, color: CYAN });
            }
            if (p.hp <= 0) killPacket(p, f, hitI);
            else {
              p.color = "#ffd0d0";
              f.sfx.play("tick");
            }
          }
          // muzzle flash at the barrel tip
          parts.push({
            x: cx + Math.cos(ang) * TURRET_MUZZLE,
            y: turretY + Math.sin(ang) * TURRET_MUZZLE,
            vx: 0, vy: 0, life: 0.06, max: 0.06, color: CYAN,
          });
          f.sfx.play("zap", 0.5);
        }
      } else if (f.pointer.pressed || f.taps.has(" ") || f.taps.has("enter")) {
        reset();
      }

      // ---- beams decay ----
      for (let i = beams.length - 1; i >= 0; i--) {
        beams[i].life -= dt;
        if (beams[i].life <= 0) beams.splice(i, 1);
      }
      // ---- particles ----
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.96;
        p.vy *= 0.96;
        if (p.life <= 0) parts.splice(i, 1);
      }
      // ---- shockwave rings ----
      for (let i = rings.length - 1; i >= 0; i--) {
        const rg = rings[i];
        rg.life -= dt;
        rg.r += rg.vr * dt;
        if (rg.life <= 0) rings.splice(i, 1);
      }
      for (let i = floats.length - 1; i >= 0; i--) {
        floats[i].life -= dt;
        floats[i].y -= 26 * dt;
        if (floats[i].life <= 0) floats.splice(i, 1);
      }
      if (flash > 0) flash -= dt;

      // ================= render =================
      clearVoid(ctx, w, h, 0.38);

      // backdrop grid
      ctx.save();
      ctx.strokeStyle = "rgba(62,240,255,0.05)";
      ctx.lineWidth = 1;
      const gs = 48;
      const off = (f.t * 12) % gs;
      for (let gx = -gs + (off % gs); gx < w; gx += gs) {
        ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke();
      }
      for (let gy = -gs + off; gy < h; gy += gs) {
        ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
      }
      ctx.restore();

      // ---- core ----
      ctx.save();
      ctx.translate(cx, cy);
      const pulse = 0.5 + 0.5 * Math.sin(f.t * 2.4);
      // rotating rings
      for (const [r, speed, dash, col] of [
        [coreR + 14, 0.7, [4, 10], CYAN],
        [coreR + 24, -0.45, [2, 14], "rgba(62,240,255,0.4)"],
      ] as const) {
        ctx.save();
        ctx.rotate(f.t * speed);
        ctx.strokeStyle = col;
        ctx.setLineDash(dash);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      // hex body
      ctx.save();
      ctx.rotate(f.t * 0.15);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        const px = Math.cos(a) * coreR;
        const py = Math.sin(a) * coreR;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = "#0d1420";
      ctx.fill();
      ctx.strokeStyle = CYAN;
      ctx.lineWidth = 2;
      ctx.shadowColor = CYAN;
      ctx.shadowBlur = 18 + pulse * 10;
      ctx.stroke();
      // inner glow dot
      ctx.fillStyle = CYAN;
      ctx.globalAlpha = 0.35 + pulse * 0.4;
      ctx.beginPath();
      ctx.arc(0, 0, coreR * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // hp arc
      ctx.strokeStyle = hp > 35 ? CYAN : "#ff5b5b";
      ctx.lineWidth = 3;
      ctx.shadowColor = ctx.strokeStyle;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(0, 0, coreR + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (hp / 100));
      ctx.stroke();
      ctx.restore();

      // ---- turret: bolted mount + chamfered housing + tapered barrel ----
      const aimX = f.pointer.x < 0 ? cx : f.pointer.x;
      const aimY = f.pointer.y < 0 ? 0 : f.pointer.y;
      const ang = Math.atan2(aimY - turretY, aimX - cx);

      // static mount, bolted to the core crown (does not swing with the aim)
      ctx.save();
      ctx.translate(cx, turretY + 3);
      ctx.beginPath();
      ctx.moveTo(-13, 6);
      ctx.lineTo(-9, -4);
      ctx.lineTo(9, -4);
      ctx.lineTo(13, 6);
      ctx.closePath();
      ctx.fillStyle = "#0b1017";
      ctx.fill();
      ctx.strokeStyle = "rgba(62,240,255,0.45)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = "rgba(232,236,241,0.45)";
      for (const boltX of [-10, 10]) {
        ctx.beginPath();
        ctx.arc(boltX, 2.5, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      ctx.save();
      ctx.translate(cx, turretY);
      ctx.rotate(ang);
      ctx.scale(1.35, 1.35); // reads at canvas scale; muzzle lands at TURRET_MUZZLE
      // heat-sink housing
      ctx.beginPath();
      ctx.moveTo(-11, -3);
      ctx.lineTo(-7, -7.5);
      ctx.lineTo(4, -7.5);
      ctx.lineTo(8, -4);
      ctx.lineTo(8, 4);
      ctx.lineTo(4, 7.5);
      ctx.lineTo(-7, 7.5);
      ctx.lineTo(-11, 3);
      ctx.closePath();
      ctx.fillStyle = "#141a25";
      ctx.shadowColor = CYAN;
      ctx.shadowBlur = 10;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = CYAN;
      ctx.stroke();
      ctx.shadowBlur = 0;
      // heat vents
      ctx.strokeStyle = "rgba(62,240,255,0.5)";
      ctx.lineWidth = 1;
      for (let v = 0; v < 3; v++) {
        ctx.beginPath();
        ctx.moveTo(-6 + v * 3.2, -4.2);
        ctx.lineTo(-4.6 + v * 3.2, 4.2);
        ctx.stroke();
      }
      // barrel: shoulder, taper, muzzle brake
      ctx.beginPath();
      ctx.moveTo(6, -3.4);
      ctx.lineTo(19, -2);
      ctx.lineTo(22, -3);
      ctx.lineTo(22, 3);
      ctx.lineTo(19, 2);
      ctx.lineTo(6, 3.4);
      ctx.closePath();
      ctx.fillStyle = "#1d2533";
      ctx.fill();
      ctx.strokeStyle = CYAN;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.strokeStyle = "rgba(62,240,255,0.8)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(18.5, -3.2);
      ctx.lineTo(18.5, 3.2);
      ctx.moveTo(20.5, -3);
      ctx.lineTo(20.5, 3);
      ctx.stroke();
      // bore glow
      ctx.fillStyle = CYAN;
      ctx.shadowColor = CYAN;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(22, 0, 1.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // ---- packets: distinct silhouettes per type (no anonymous squares) ----
      for (const p of packets) {
        ctx.save();
        const j = Math.random() < 0.08 ? 1.5 : 0; // glitch jitter
        ctx.translate(p.x + j, p.y);
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 12;
        ctx.strokeStyle = p.color;
        ctx.fillStyle = p.color;
        ctx.lineWidth = 2;
        if (p.kind === "fast") {
          // dart — nose pointed along its velocity
          ctx.rotate(Math.atan2(p.vy, p.vx));
          const r = p.r + 2;
          ctx.beginPath();
          ctx.moveTo(r * 1.5, 0);
          ctx.lineTo(-r, -r * 0.85);
          ctx.lineTo(-r * 0.45, 0);
          ctx.lineTo(-r, r * 0.85);
          ctx.closePath();
          ctx.globalAlpha = 0.3;
          ctx.fill();
          ctx.globalAlpha = 1;
          ctx.stroke();
          // thruster flicker
          ctx.globalAlpha = 0.55 + Math.sin(f.t * 30 + p.wob) * 0.3;
          glowRect(ctx, -r * 1.35, -1.2, 5, 2.4, p.color, 6);
          ctx.globalAlpha = 1;
        } else if (p.kind === "tank") {
          // armored hexagon with plating ring + hp pips
          ctx.rotate(p.rot * 0.4);
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const a = (Math.PI / 3) * i;
            const px = Math.cos(a) * p.r;
            const py = Math.sin(a) * p.r;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.globalAlpha = 0.3;
          ctx.fill();
          ctx.globalAlpha = 1;
          ctx.stroke();
          // inner plating ring + rivets (no square inlay)
          ctx.globalAlpha = 0.7;
          ctx.lineWidth = 1;
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const ia = (Math.PI / 3) * i + Math.PI / 6;
            const ir = p.r * 0.62;
            const ix = Math.cos(ia) * ir;
            const iy = Math.sin(ia) * ir;
            if (i === 0) ctx.moveTo(ix, iy);
            else ctx.lineTo(ix, iy);
          }
          ctx.closePath();
          ctx.stroke();
          ctx.globalAlpha = 0.9;
          for (const ra of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
            ctx.beginPath();
            ctx.arc(Math.cos(ra) * p.r * 0.42, Math.sin(ra) * p.r * 0.42, 1.2, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
          // hp pips
          for (let k = 0; k < p.hp; k++) {
            ctx.fillRect(-3 + k * 7, -p.r - 6, 5, 2.5);
          }
        } else {
          // standard: a jagged corruption shard, not a spinning square
          ctx.rotate(p.rot);
          const r = p.r + 1;
          ctx.beginPath();
          ctx.moveTo(0, -r * 1.15);
          ctx.lineTo(r * 0.9, -r * 0.25);
          ctx.lineTo(r * 0.5, r * 0.55);
          ctx.lineTo(0, r);
          ctx.lineTo(-r * 0.75, r * 0.35);
          ctx.lineTo(-r * 0.6, -r * 0.5);
          ctx.closePath();
          ctx.globalAlpha = 0.32;
          ctx.fill();
          ctx.globalAlpha = 1;
          ctx.stroke();
          // data core + two detached fragments (reads as corrupted, not clean)
          ctx.globalAlpha = 0.55 + Math.sin(f.t * 9 + p.wob) * 0.35;
          ctx.beginPath();
          ctx.moveTo(0, -r * 0.34);
          ctx.lineTo(r * 0.34, r * 0.16);
          ctx.lineTo(-r * 0.3, r * 0.18);
          ctx.closePath();
          ctx.fill();
          ctx.globalAlpha = 0.45;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(-r * 0.2, -r * 1.34);
          ctx.lineTo(r * 0.32, -r * 1.34);
          ctx.moveTo(-r * 0.58, r * 1.2);
          ctx.lineTo(-r * 0.05, r * 1.2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
        ctx.restore();
      }

      // ---- shockwave rings (additive) ----
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const rg of rings) {
        const a = rg.life / rg.max;
        ctx.strokeStyle = rg.color;
        ctx.globalAlpha = a * 0.7;
        ctx.lineWidth = 2 + a * 2;
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      // ---- beams (additive) ----
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const b of beams) {
        const a = b.life / 0.1;
        ctx.strokeStyle = CYAN;
        ctx.globalAlpha = a * 0.9;
        ctx.lineWidth = 2.5 * a;
        ctx.shadowColor = CYAN;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.moveTo(b.x1, b.y1);
        ctx.lineTo(b.x2, b.y2);
        ctx.stroke();
      }
      // particles
      for (const p of parts) {
        const a = p.life / p.max;
        ctx.globalAlpha = a;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
        ctx.stroke();
      }
      ctx.restore();

      // ---- float text ----
      for (const ft of floats) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, ft.life / 0.4);
        monoText(ctx, ft.text, ft.x, ft.y, 11, ft.color, "center", 8);
        ctx.restore();
      }

      // ---- aim reticle: open ring + four ticks, not a hollow square ----
      if (f.pointer.x >= 0 && !over) {
        ctx.save();
        const rx = f.pointer.x;
        const ry = f.pointer.y;
        ctx.strokeStyle = "rgba(62,240,255,0.75)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(rx, ry, 9, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          ctx.moveTo(rx + dx * 12, ry + dy * 12);
          ctx.lineTo(rx + dx * 17, ry + dy * 17);
        }
        ctx.stroke();
        ctx.fillStyle = "rgba(62,240,255,0.9)";
        ctx.beginPath();
        ctx.arc(rx, ry, 1.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // ---- intermission banner ----
      if (intermission > 0 && !over) {
        const a = 0.5 + 0.5 * Math.sin(f.t * 8);
        monoText(ctx, `WAVE ${wave + 1} INBOUND`, w / 2, h * 0.3, 20, AMBER, "center", 14 + a * 10);
      }

      // ---- damage flash ----
      if (flash > 0) {
        const grad = ctx.createRadialGradient(w / 2, h / 2, h * 0.2, w / 2, h / 2, h * 0.75);
        grad.addColorStop(0, "rgba(255,59,92,0)");
        grad.addColorStop(1, `rgba(255,59,92,${flash * 1.4})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }

      // ---- game over ----
      if (over) {
        ctx.fillStyle = "rgba(8,9,12,0.72)";
        ctx.fillRect(0, 0, w, h);
        monoText(ctx, "CORE BREACHED", w / 2, h * 0.4, 26, "#ff5b5b", "center", 18);
        monoText(ctx, `SCORE ${score}  //  BEST ${Math.max(best, score)}`, w / 2, h * 0.4 + 34, 14, CYAN);
        if (record) monoText(ctx, "◆ NEW RECORD ◆", w / 2, h * 0.4 + 56, 13, AMBER);
        const blinkA = 0.55 + 0.45 * Math.sin(f.t * 5);
        ctx.save();
        ctx.globalAlpha = blinkA;
        monoText(ctx, "CLICK / TAP / SPACE TO REDEPLOY", w / 2, h * 0.4 + 88, 12, "rgba(232,236,241,0.8)");
        ctx.restore();
        if (score > best) best = score;
      }

      onHud({ metrics: { score } });
      push();
    },
  };
};
