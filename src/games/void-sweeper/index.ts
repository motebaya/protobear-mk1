import {
  buildSprite,
  JET,
  JET_PALETTE,
  BOSS_SPRITES,
  type SpritePalette,
} from "./sprites";
import { BOSSES, pickEnemyType, spriteOf, type EnemyType } from "./bestiary";
import { ITEMS, ITEM_BY_EFFECT, type ItemEffect } from "./items";
import { bestiaryStore } from "@/state/bestiary";
import {
  monoText,
  rnd,
  submitScore,
  getHighScore,
  type Frame,
  type GameFactory,
} from "../engine";

/**
 * VOID SWEEPER — full arcade build.
 *
 * Ten enemy archetypes with distinct movement and fire patterns, two bosses
 * (every fifth wave) with telegraphed attacks, and ten pickups with separate
 * effects: weapon mods (tri-shot, overdrive, lance, seeker), sentries, and
 * support (aegis, tar pit, tractor, field kit, purge charge).
 */

let AMBER = "rgb(255 179 71)";
let RED = "rgb(255 91 91)";
let CYAN = "rgb(62 240 255)";

const buildJetSprite = (scale: number) => buildSprite(JET, JET_PALETTE, scale);

interface Enemy {
  type: EnemyType;
  x: number; y: number;
  baseY: number; hp: number; maxHp: number;
  ph: number; fireT: number;
  state: number;      // pattern sub-state timer (dash windup, sniper aim, boss telegraph)
  invuln: number;     // phantom flicker
  boss: boolean; bossId?: string; cycle?: number;
  sprite: HTMLCanvasElement;
}
interface Bolt { x: number; y: number; vx: number; vy: number; hostile: boolean }
interface Cell { x: number; y: number; effect: ItemEffect; ph: number }
interface Part { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string }
interface Orb { ang: number }
interface Shock { x: number; y: number; r: number; vr: number; life: number; max: number; color: string }

const ENEMY_SPRITE_PAL: Record<string, SpritePalette> = {};
const palFor = (color: string): SpritePalette => {
  if (!ENEMY_SPRITE_PAL[color]) {
    ENEMY_SPRITE_PAL[color] = { body: color, dark: "#10131a", glow: "#ffffff", hot: "#ffffff", accent: "#10131a" };
  }
  return ENEMY_SPRITE_PAL[color];
};

let flash = 0;

export const createVoidSweeper: GameFactory = (onHud) => {
  let started = false;
  let over = false;
  let record = false;
  let score = 0;
  let best = getHighScore("void-sweeper");
  let hull = 3;
  const maxHull = 3;
  let runT = 0; // seconds since this run started — wave pacing must not read the page clock
  let invuln = 0;
  let fireT = 0;
  let wave = 1;
  let spawnT = 0.5;
  let banner = 2.2;
  let bannerText = "WAVE 1";
  let jet: HTMLCanvasElement | null = null;
  let kills = 0;
  let firstBurst = true;

  // effect state: one weapon mod + separate support timers
  let weapon: ItemEffect | null = null;
  let weaponT = 0;
  let orbital: Orb[] = [];
  let orbitalT = 0;
  let shield = false;
  let slowT = 0;
  let magnetT = 0;

  const player = { x: 0, y: 0 };
  const bolts: Bolt[] = [];
  const enemies: Enemy[] = [];
  const cells: Cell[] = [];
  const parts: Part[] = [];
  const booms: Shock[] = [];
  const stars = Array.from({ length: 60 }, (_, i) => ({
    x: (i * 197.3) % 1600, y: (i * 83.7) % 900, z: 0.2 + ((i * 37) % 10) / 10,
  }));
  let boss: Enemy | null = null;

  const effectLabel = () => {
    const parts: string[] = [];
    if (weapon) parts.push(ITEM_BY_EFFECT[weapon].name);
    if (shield) parts.push("AEGIS");
    if (orbitalT > 0) parts.push("SENTRIES");
    if (slowT > 0) parts.push("TAR");
    if (magnetT > 0) parts.push("TRACTOR");
    return parts.length ? ` // ${parts.join("+")}` : "";
  };
  const status = () => `WAVE ${wave} // HULL ${hull}/${maxHull}${effectLabel()}`;
  const push = () => onHud({ score, best, status: status(), hp: Math.min(1, hull / maxHull), over, record, metrics: { wave, kills } });

  const reset = () => {
    started = false; over = false; record = false;
    score = 0; hull = 3; invuln = 0; fireT = 0; wave = 1; runT = 0; spawnT = 0.5; banner = 2.2;
    bannerText = "WAVE 1"; weapon = null; weaponT = 0; orbital = []; orbitalT = 0;
    shield = false; slowT = 0; magnetT = 0; boss = null; kills = 0; firstBurst = true;
    bolts.length = 0; enemies.length = 0; cells.length = 0; parts.length = 0;
    push();
  };

  const boom = (x: number, y: number, color: string, n = 14) => {
    for (let k = 0; k < n; k++) {
      const a = rnd(0, Math.PI * 2);
      const s = rnd(40, 200);
      parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rnd(0.25, 0.55), max: 0.55, color });
    }
    // shockwave — big hits announce themselves
    booms.push({ x, y, r: n > 20 ? 10 : 4, vr: n > 20 ? 300 : 180, life: 0.4, max: 0.4, color });
  };

  const hurt = (f: Frame) => {
    if (invuln > 0) return;
    if (shield) {
      shield = false;
      invuln = 1;
      f.sfx.play("deny", 0.8);
      return;
    }
    hull -= 1;
    invuln = 1.5;
    weapon = null;
    f.shake(9);
    f.sfx.play("boom");
    if (hull <= 0) {
      hull = 0;
      over = true;
      record = submitScore("void-sweeper", score);
      f.sfx.play("gameover");
      if (record) f.sfx.play("chime");
    }
  };

  const dropCell = (x: number, y: number) => {
    const def = ITEMS[Math.floor(rnd(0, ITEMS.length))];
    cells.push({ x, y, effect: def.effect, ph: rnd(0, 6) });
  };

  const spawnEnemy = (f: Frame) => {
    const type = pickEnemyType(wave);
    const y = rnd(60, f.h - 60);
    const hpScale = 1 + (wave - 1) * 0.12;
    enemies.push({
      type,
      x: f.w + 30, y, baseY: y,
      hp: Math.ceil(type.hp * hpScale), maxHp: Math.ceil(type.hp * hpScale),
      ph: rnd(0, Math.PI * 2), fireT: rnd(type.fireEvery[0], type.fireEvery[1]),
      state: 0, invuln: 0, boss: false,
      sprite: buildSprite(spriteOf(type), palFor(type.color), Math.max(2, Math.round(f.h / 170))),
    });
  };

  const spawnBoss = (f: Frame) => {
    const cycle = Math.floor(wave / 5);
    const def = BOSSES[(cycle - 1) % BOSSES.length];
    const hp = def.hp(cycle);
    const grid = def.id === "broodkeeper" ? BOSS_SPRITES.broodkeeper : BOSS_SPRITES.siegebreaker;
    const bossType: EnemyType = {
      id: def.id, name: def.name, sprite: "drone", pattern: "sine",
      hp: 1, r: def.r, score: def.score, color: def.color,
      minWave: 0, weight: 0, fireEvery: [1.4, 2.6],
    };
    const e: Enemy = {
      type: bossType,
      x: f.w + 80, y: f.h * 0.3, baseY: f.h * 0.3,
      hp, maxHp: hp, ph: 0, fireT: 1.6, state: 0, invuln: 0,
      boss: true, bossId: def.id, cycle,
      sprite: buildSprite(grid, palFor(def.color), Math.max(3, Math.round(f.h / 120))),
    };
    boss = e;
    enemies.push(e);
    bannerText = `⚠ ${def.name} ⚠`;
    banner = 2.4;
    f.sfx.play("alert");
    f.sfx.play("bossintro", 1);
  };

  const killEnemy = (e: Enemy, f: Frame) => {
    const i = enemies.indexOf(e);
    if (i >= 0) enemies.splice(i, 1);
    score += e.boss ? e.type.score : e.type.score * (1 + Math.floor(wave / 3));
    // confirmed kill → bestiary intel unlocks in the Archive's hostile index
    if (e.boss && e.bossId) bestiaryStore.discover(e.bossId);
    else bestiaryStore.discover(e.type.id);
    boom(e.x, e.y, e.type.color, e.boss ? 40 : 14);
    if (e.boss) {
      boss = null;
      bannerText = "BOSS DOWN";
      banner = 2;
      f.shake(10);
      f.sfx.play("boom");
      dropCell(e.x - 20, e.y);
      dropCell(e.x + 20, e.y);
    } else {
      f.sfx.play("pop", 0.8);
      if (e.type.pattern === "split") {
        for (const dy of [-30, 30]) {
          const mini: EnemyType = { ...e.type, pattern: "dive", hp: 1, r: 8, score: 80 };
          enemies.push({
            type: mini, x: e.x, y: e.y + dy, baseY: e.y + dy,
            hp: 1, maxHp: 1, ph: rnd(0, 6), fireT: 2, state: 0, invuln: 0, boss: false,
            sprite: buildSprite(spriteOf(mini), palFor(mini.color), Math.max(2, Math.round(f.h / 170))),
          });
        }
      }
      if (e.type.pattern === "orbit") {
        for (let k = 0; k < 6; k++) {
          const a = (Math.PI / 3) * k;
          bolts.push({ x: e.x, y: e.y, vx: Math.cos(a) * 180, vy: Math.sin(a) * 180, hostile: true });
        }
      }
      kills += 1;
      if (Math.random() < 0.14 || kills % 9 === 0) dropCell(e.x, e.y);
    }
  };

  const applyEffect = (effect: ItemEffect, f: Frame) => {
    const def = ITEM_BY_EFFECT[effect];
    // pickup feedback: named ring + flash so you know what you grabbed
    booms.push({ x: player.x, y: player.y, r: 8, vr: 220, life: 0.35, max: 0.35, color: def.color });
    bannerText = `▲ ${def.name}`;
    banner = Math.max(banner, 1.1);
    switch (effect) {
      case "heal":
        hull = Math.min(maxHull + 1, hull + 1);
        break;
      case "nuke":
        for (let j = enemies.length - 1; j >= 0; j--) {
          const e = enemies[j];
          e.hp -= 3;
          if (e.hp <= 0) killEnemy(e, f);
        }
        f.shake(8);
        flash = 0.5;
        break;
      case "shield":
        shield = true;
        break;
      case "orbital":
        orbital = [{ ang: 0 }, { ang: Math.PI }];
        orbitalT = 10;
        break;
      case "spread":
      case "rapid":
      case "laser":
      case "homing":
        weapon = effect;
        weaponT = effect === "laser" ? 6 : 8;
        break;
      case "slow":
        slowT = 6;
        break;
      case "magnet":
        magnetT = 10;
        break;
    }
    score += 40;
    f.sfx.play("chime", 0.7);
    bannerText = `${def.name} ONLINE`;
    banner = 1.4;
  };

  return {
    tick(f: Frame) {
      const { ctx, w, h, dt } = f;
      CYAN = f.palette.primary;
      AMBER = f.palette.secondary;
      RED = f.palette.hostile;
      const wantScale = Math.max(2, Math.round(h / 160));
      if (!jet || jet.width / 16 !== wantScale) jet = buildJetSprite(wantScale);
      if (player.x === 0) { player.x = w * 0.16; player.y = h / 2; }

      if (!started) {
        if (f.pointer.pressed || f.keys.has("enter") || f.taps.size > 0) {
          started = true;
          player.x = w * 0.16;
          player.y = h / 2;
          f.sfx.play("click");
        }
      } else if (!over) {
        // ---- player movement ----
        const tx = f.pointer.x > 0 ? Math.min(w * 0.5, f.pointer.x - 20) : player.x;
        const ty = f.pointer.y > 0 ? f.pointer.y : player.y;
        let kx = 0, ky = 0;
        if (f.keys.has("arrowup") || f.keys.has("w")) ky -= 320;
        if (f.keys.has("arrowdown") || f.keys.has("s")) ky += 320;
        if (f.keys.has("arrowleft") || f.keys.has("a")) kx -= 320;
        if (f.keys.has("arrowright") || f.keys.has("d")) kx += 320;
        player.x = Math.max(30, Math.min(w * 0.55, player.x + ((tx - player.x) * 6 + kx) * dt));
        player.y = Math.max(24, Math.min(h - 24, player.y + ((ty - player.y) * 6 + ky) * dt));

        // ---- wave director: bosses on every fifth wave ----
        runT += dt;
        const nextWave = 1 + Math.floor(runT / 22);
        if (!boss && nextWave > wave) {
          wave = nextWave;
          banner = 2.2;
          if (wave % 5 === 0) spawnBoss(f);
          else {
            bannerText = `WAVE ${wave}`;
            f.sfx.play("alert");
          }
        }
        if (banner > 0) banner -= dt;

        // ---- spawning (paused while a boss lives) ----
        if (!boss) {
          spawnT -= dt;
          if (spawnT <= 0) {
            spawnEnemy(f);
            if (firstBurst) {
              // opening flight of three — the void should feel inhabited
              const lead = enemies[enemies.length - 1];
              for (let k = 1; k <= 2; k++) {
                spawnEnemy(f);
                const e = enemies[enemies.length - 1];
                e.x = lead.x + k * 90;
                e.y = lead.y;
                e.baseY = lead.baseY;
              }
              firstBurst = false;
            }
            if (wave > 2 && Math.random() < 0.35) spawnEnemy(f);
            spawnT = Math.max(0.34, 1.1 - wave * 0.1) * rnd(0.7, 1.3);
          }
        }

        // ---- firing ----
        fireT -= dt;
        const holding = f.pointer.down || f.keys.has(" ");
        if (holding && fireT <= 0 && weapon !== "laser") {
          fireT = 0.16 * (weapon === "rapid" ? 0.5 : 1);
          const spread = weapon === "spread" ? [-90, 0, 90] : [0];
          for (const vy of spread) {
            bolts.push({ x: player.x + 26, y: player.y, vx: 640, vy, hostile: false });
          }
          f.sfx.play("zap", 0.35);
        }

        if (invuln > 0) invuln -= dt;
        if (weaponT > 0 && (weaponT -= dt) <= 0) weapon = null;
        if (orbitalT > 0 && (orbitalT -= dt) <= 0) orbital = [];
        if (slowT > 0) slowT -= dt;
        if (magnetT > 0) magnetT -= dt;
      } else if (over && (f.pointer.pressed || f.taps.has(" ") || f.taps.has("enter"))) {
        reset();
      }

      const slowFactor = slowT > 0 ? 0.45 : 1;

      // ---- bolts ----
      for (let i = bolts.length - 1; i >= 0; i--) {
        const b = bolts[i];
        if (b.hostile) {
          b.x += b.vx * dt * slowFactor;
          b.y += b.vy * dt * slowFactor;
        } else {
          if (weapon === "homing" && enemies.length) {
            let nearest = enemies[0];
            let nd = Infinity;
            for (const e of enemies) {
              const d = Math.hypot(e.x - b.x, e.y - b.y);
              if (d < nd) { nd = d; nearest = e; }
            }
            const want = Math.atan2(nearest.y - b.y, nearest.x - b.x);
            const cur = Math.atan2(b.vy, b.vx);
            let diff = want - cur;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            const spd = Math.hypot(b.vx, b.vy);
            const turn = cur + Math.max(-4 * dt, Math.min(4 * dt, diff));
            b.vx = Math.cos(turn) * spd;
            b.vy = Math.sin(turn) * spd;
          }
          b.x += b.vx * dt;
          b.y += b.vy * dt;
        }
        if (b.x < -20 || b.x > w + 20 || b.y < -20 || b.y > h + 20) { bolts.splice(i, 1); continue; }
        if (!b.hostile) {
          for (let j = enemies.length - 1; j >= 0; j--) {
            const e = enemies[j];
            if (e.invuln > 0) continue;
            if (Math.hypot(e.x - b.x, e.y - b.y) < e.type.r + 4) {
              bolts.splice(i, 1);
              e.hp -= 1;
              if (e.hp <= 0) killEnemy(e, f);
              else f.sfx.play("tick", 0.6);
              break;
            }
          }
        } else if (Math.hypot(player.x - b.x, player.y - b.y) < 14) {
          bolts.splice(i, 1);
          hurt(f);
        }
      }

      // ---- enemies ----
      for (let i = enemies.length - 1; i >= 0; i--) {
        const e = enemies[i];
        e.ph += dt;
        if (e.invuln > 0) e.invuln -= dt;
        const spd = (90 + wave * 12) * slowFactor * (e.boss ? 0.5 : 1);

        if (e.boss) {
          e.x += ((w - 170) - e.x) * Math.min(1, dt * 1.6);
          if (e.bossId === "broodkeeper") {
            e.y = e.baseY + Math.sin(e.ph * 0.8) * 60;
            e.fireT -= dt;
            if (e.fireT <= 0) {
              e.fireT = 2.6;
              for (let k = -2; k <= 2; k++) {
                const a = Math.atan2(player.y - e.y, player.x - e.x) + k * 0.22;
                bolts.push({ x: e.x - 20, y: e.y, vx: Math.cos(a) * 240, vy: Math.sin(a) * 240, hostile: true });
              }
              if (enemies.length < 7) spawnEnemy(f); // brood
            }
          } else {
            // siegebreaker: slides, telegraphed vertical lance
            e.y = e.baseY + Math.sin(e.ph * 0.5) * 40;
            e.fireT -= dt;
            if (e.state <= 0 && e.fireT <= 0) {
              e.state = 0.9; // telegraph at the player's column
              f.sfx.play("alert", 0.7);
            }
            if (e.state > 0) {
              e.state -= dt;
              if (e.state <= 0) {
                bolts.push({ x: player.x, y: -10, vx: 0, vy: 520, hostile: true });
                bolts.push({ x: player.x + 26, y: -10, vx: 0, vy: 520, hostile: true });
                f.sfx.play("zap", 0.8);
              }
            }
            if (Math.random() < dt * 0.25 && enemies.length < 8) spawnEnemy(f); // escort
          }
        } else {
          const t = e.type;
          switch (t.pattern) {
            case "sine":
            case "phantom":
              e.x -= spd * dt;
              e.y = e.baseY + Math.sin(e.ph * 2.2) * 46;
              break;
            case "dive":
              e.x -= spd * 1.15 * dt;
              e.y += (player.y - e.y) * 0.6 * dt;
              break;
            case "weaver":
              e.x -= spd * 1.25 * dt;
              e.y = e.baseY + Math.sin(e.ph * 3) * 60;
              break;
            case "zigzag":
              e.x -= spd * 0.62 * dt;
              e.y += Math.sin(e.ph * 1.6) * 130 * dt;
              break;
            case "split":
              e.x -= spd * 0.8 * dt;
              break;
            case "orbit": {
              e.x -= spd * 0.55 * dt;
              e.y += (player.y - e.y) * 0.9 * dt + Math.cos(e.ph * 2.6) * 60 * dt;
              break;
            }
            case "sniper": {
              e.x -= spd * dt;
              if (e.x < w * 0.72) {
                e.state -= dt;
                if (e.state <= 0) {
                  const a = Math.atan2(player.y - e.y, player.x - e.x);
                  bolts.push({ x: e.x, y: e.y, vx: Math.cos(a) * 420, vy: Math.sin(a) * 420, hostile: true });
                  e.fireT = rnd(t.fireEvery[0], t.fireEvery[1]);
                  e.state = e.fireT;
                }
              }
              break;
            }
            case "kamikaze": {
              if (e.state === 0) {
                e.x -= spd * 0.5 * dt;
                e.state = -1;
                e.fireT = rnd(1, 2);
              } else if (e.fireT > 0) {
                e.fireT -= dt;
                e.x -= spd * 0.5 * dt;
              } else {
                const a = Math.atan2(player.y - e.y, player.x - e.x);
                e.x += Math.cos(a) * 330 * dt;
                e.y += Math.sin(a) * 330 * dt;
              }
              break;
            }
            case "bulwark":
              e.x -= spd * 0.42 * dt;
              break;
          }
          e.y = Math.max(20, Math.min(h - 20, e.y));

          // phantom flicker: invulnerable half the cycle
          if (t.id === "phantom") {
            e.invuln = Math.sin(e.ph * 2.6) > 0 ? 0.12 : 0;
          }

          // firing
          if (t.pattern !== "kamikaze" && t.pattern !== "sniper") {
            e.fireT -= dt;
            if (e.fireT <= 0 && e.x < w - 60 && e.x > player.x + 70) {
              e.fireT = rnd(t.fireEvery[0], t.fireEvery[1]);
              if (t.pattern === "weaver") {
                const a = Math.atan2(player.y - e.y, player.x - e.x);
                for (const off of [-0.24, 0, 0.24]) {
                  bolts.push({ x: e.x - 10, y: e.y, vx: Math.cos(a + off) * 250, vy: Math.sin(a + off) * 250, hostile: true });
                }
              } else if (t.pattern === "bulwark") {
                bolts.push({ x: e.x - 14, y: e.y, vx: -170, vy: 0, hostile: true });
              } else {
                const a = Math.atan2(player.y - e.y, player.x - e.x);
                bolts.push({ x: e.x - 10, y: e.y, vx: Math.cos(a) * 260, vy: Math.sin(a) * 260, hostile: true });
              }
            }
          }

          const hitPlayer = Math.hypot(e.x - player.x, e.y - player.y) < e.type.r + 12;
          if (hitPlayer) {
            if (e.boss) {
              hurt(f);
              e.x = Math.min(w - 60, e.x + 40); // bounce off instead of grinding
            } else {
              boom(e.x, e.y, e.type.color);
              enemies.splice(i, 1);
              hurt(f);
              continue;
            }
          }
          if (e.x < -60 - e.sprite.width) { enemies.splice(i, 1); continue; }
        }
      }

      // ---- cells ----
      for (let i = cells.length - 1; i >= 0; i--) {
        const c = cells[i];
        c.ph += dt * 4;
        if (magnetT > 0) {
          const a = Math.atan2(player.y - c.y, player.x - c.x);
          c.x += Math.cos(a) * 260 * dt;
          c.y += Math.sin(a) * 260 * dt;
        } else {
          c.x -= 110 * dt;
        }
        if (Math.hypot(c.x - player.x, c.y - player.y) < 20) {
          cells.splice(i, 1);
          applyEffect(c.effect, f);
        } else if (c.x < -30) cells.splice(i, 1);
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
      for (let i = booms.length - 1; i >= 0; i--) {
        const b = booms[i];
        b.life -= dt;
        b.r += b.vr * dt;
        if (b.life <= 0) booms.splice(i, 1);
      }
      if (flash > 0) flash -= dt;

      // ---- laser weapon: continuous piercing beam ----
      if (started && !over && weapon === "laser" && (f.pointer.down || f.keys.has(" "))) {
        for (const e of enemies) {
          if (e.invuln > 0) continue;
          if (Math.abs(e.y - player.y) < e.type.r + 6 && e.x > player.x) {
            e.hp -= 3.4 * dt;
            if (e.hp <= 0) killEnemy(e, f);
          }
        }
      }

      // ---- orbital sentries ----
      if (orbitalT > 0) {
        for (const o of orbital) {
          o.ang += dt * 2.4; // sentries circle the jet (audit: the angle was never advanced)
          const ox = player.x + Math.cos(o.ang) * 44;
          const oy = player.y + Math.sin(o.ang) * 44;
          for (let j = enemies.length - 1; j >= 0; j--) {
            const e = enemies[j];
            if (e.invuln > 0) continue;
            if (Math.hypot(e.x - ox, e.y - oy) < e.type.r + 8) {
              e.hp -= 2.2 * dt;
              if (e.hp <= 0) killEnemy(e, f);
            }
          }
        }
      }

      // ================= render =================
      ctx.fillStyle = "#08090c";
      ctx.fillRect(0, 0, w, h);

      for (const s of stars) {
        const sx = ((s.x - f.t * 40 * s.z) % (w + 10) + w + 10) % (w + 10);
        ctx.fillStyle = `rgba(232,236,241,${0.15 + s.z * 0.35})`;
        ctx.fillRect(sx, s.y % h, s.z > 0.7 ? 2 : 1, s.z > 0.7 ? 2 : 1);
      }

      // cells (distinct item glyphs on readable plates)
      for (const c of cells) {
        const def = ITEM_BY_EFFECT[c.effect];
        ctx.save();
        ctx.translate(c.x, c.y + Math.sin(c.ph) * 4);
        ctx.rotate(Math.sin(c.ph * 0.5) * 0.2);
        const pulse = 1 + Math.sin(c.ph * 1.7) * 0.06;
        ctx.scale(pulse, pulse);
        // plate: dark rounded capsule + colored border so the glyph reads at speed
        ctx.beginPath();
        ctx.roundRect(-13, -13, 26, 26, 6);
        ctx.fillStyle = "rgba(8,9,12,0.82)";
        ctx.fill();
        ctx.shadowColor = def.color;
        ctx.shadowBlur = 10;
        ctx.strokeStyle = def.color;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        // glyph
        ctx.lineWidth = 1.8;
        def.draw(ctx, 7);
        ctx.restore();
      }

      // enemies
      for (const e of enemies) {
        if (e.invuln > 0 && Math.floor(f.t * 14) % 2 === 0) continue;
        ctx.save();
        ctx.translate(e.x, e.y);
        ctx.shadowColor = e.type.color;
        ctx.shadowBlur = e.boss ? 18 : 10;
        ctx.drawImage(e.sprite, -e.sprite.width / 2, -e.sprite.height / 2);
        ctx.restore();
        if (e.maxHp > 2) {
          const bw = e.type.r * 2;
          ctx.fillStyle = "rgba(232,236,241,0.2)";
          ctx.fillRect(e.x - bw / 2, e.y - e.type.r - 9, bw, 3);
          ctx.fillStyle = e.boss ? AMBER : CYAN;
          ctx.fillRect(e.x - bw / 2, e.y - e.type.r - 9, (bw * e.hp) / e.maxHp, 3);
        }
      }

      // boss telegraph (siegebreaker lance column)
      if (boss && boss.bossId === "siegebreaker" && boss.state > 0) {
        ctx.save();
        ctx.strokeStyle = "rgba(255,91,91,0.5)";
        ctx.setLineDash([6, 8]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(player.x, 0);
        ctx.lineTo(player.x, h);
        ctx.stroke();
        ctx.restore();
      }

      // bolts
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const b of bolts) {
        ctx.strokeStyle = b.hostile ? RED : CYAN;
        ctx.shadowColor = b.hostile ? RED : CYAN;
        ctx.shadowBlur = 8;
        ctx.lineWidth = b.hostile ? 2 : 2.5;
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(b.x - (b.hostile ? 10 : 14), b.y - b.vy * 0.02);
        ctx.stroke();
      }
      for (const p of parts) {
        ctx.globalAlpha = p.life / p.max;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
        ctx.stroke();
      }
      // detonation shockwaves
      for (const b of booms) {
        const a = b.life / b.max;
        ctx.globalAlpha = a * 0.7;
        ctx.strokeStyle = b.color;
        ctx.lineWidth = 2 + a * 2.5;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      // laser beam
      if (started && !over && weapon === "laser" && (f.pointer.down || f.keys.has(" "))) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.strokeStyle = CYAN;
        ctx.shadowColor = "#ffffff";
        ctx.shadowBlur = 16;
        ctx.lineWidth = 4 + Math.sin(f.t * 30) * 1.5;
        ctx.beginPath();
        ctx.moveTo(player.x + 24, player.y);
        ctx.lineTo(w, player.y);
        ctx.stroke();
        ctx.restore();
      }

      // player jet
      if (started && !over && jet && (invuln <= 0 || Math.floor(f.t * 14) % 2 === 0)) {
        ctx.save();
        ctx.translate(player.x, player.y);
        const tilt = Math.max(-0.3, Math.min(0.3, (f.pointer.y > 0 ? f.pointer.y - player.y : 0) * 0.003));
        ctx.rotate(tilt);
        if (orbitalT > 0) {
          for (const o of orbital) {
            const ox = Math.cos(o.ang) * 44;
            const oy = Math.sin(o.ang) * 44;
            ctx.fillStyle = CYAN;
            ctx.shadowColor = CYAN;
            ctx.shadowBlur = 12;
            ctx.beginPath();
            ctx.arc(ox, oy, 6, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        if (shield) {
          ctx.strokeStyle = "#9fd4ff";
          ctx.shadowColor = "#9fd4ff";
          ctx.shadowBlur = 10;
          ctx.setLineDash([4, 6]);
          ctx.beginPath();
          ctx.arc(0, 0, 24, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.fillStyle = AMBER;
        ctx.shadowColor = AMBER;
        const fl = 5 + Math.random() * 7;
        ctx.beginPath();
        ctx.moveTo(-jet.width / 2 + 2, -3);
        ctx.lineTo(-jet.width / 2 - fl, 0);
        ctx.lineTo(-jet.width / 2 + 2, 3);
        ctx.closePath();
        ctx.fill();
        ctx.shadowColor = CYAN;
        ctx.shadowBlur = 12;
        ctx.drawImage(jet, -jet.width / 2, -jet.height / 2);
        ctx.restore();
      }

      // boss HP bar
      if (boss) {
        const bw = Math.min(560, w * 0.55);
        const bx = w / 2 - bw / 2;
        ctx.fillStyle = "rgba(232,236,241,0.1)";
        ctx.fillRect(bx, 44, bw, 8);
        ctx.fillStyle = RED;
        ctx.shadowColor = RED;
        ctx.shadowBlur = 10;
        ctx.fillRect(bx, 44, bw * (boss.hp / boss.maxHp), 8);
        ctx.shadowBlur = 0;
        monoText(ctx, boss.type.name, w / 2, 36, 12, AMBER, "center", 8);
      }

      // wave / boss / pickup banner
      if (banner > 0) {
        monoText(ctx, bannerText, w / 2, h * 0.22, 22, bannerText.includes("⚠") ? RED : AMBER, "center", 14);
      }

      // nuke flash
      if (flash > 0) {
        ctx.fillStyle = `rgba(255,255,255,${flash * 0.5})`;
        ctx.fillRect(0, 0, w, h);
      }

      // start / end screens
      if (!started && !over) {
        monoText(ctx, "VOID SWEEPER", w / 2, h * 0.32, 26, CYAN, "center", 16);
        monoText(ctx, "MOVE pointer/WASD · HOLD to fire · 10 PICKUPS · BOSSES EVERY 5TH WAVE", w / 2, h * 0.32 + 32, 12, AMBER);
        monoText(ctx, "COLLECT THE GLYPHS — EACH ONE DOES SOMETHING DIFFERENT", w / 2, h * 0.32 + 54, 11, "rgba(232,236,241,0.6)");
        const a = 0.5 + 0.5 * Math.sin(f.t * 5);
        ctx.save();
        ctx.globalAlpha = a;
        monoText(ctx, "CLICK / ANY KEY TO SCRAMBLE", w / 2, h * 0.32 + 88, 12, "rgba(232,236,241,0.85)");
        ctx.restore();
      }
      if (over) {
        ctx.fillStyle = "rgba(8,9,12,0.72)";
        ctx.fillRect(0, 0, w, h);
        monoText(ctx, "JET LOST", w / 2, h * 0.38, 26, RED, "center", 18);
        monoText(ctx, `SCORE ${score}  //  WAVE ${wave}`, w / 2, h * 0.38 + 34, 14, CYAN);
        if (record) monoText(ctx, "◆ NEW RECORD ◆", w / 2, h * 0.38 + 56, 13, AMBER);
        const a = 0.5 + 0.5 * Math.sin(f.t * 5);
        ctx.save();
        ctx.globalAlpha = a;
        monoText(ctx, "CLICK / TAP / SPACE TO RE-SCRAMBLE", w / 2, h * 0.38 + 88, 12, "rgba(232,236,241,0.8)");
        ctx.restore();
        if (score > best) best = score;
      }

      push();
    },
  };
};
