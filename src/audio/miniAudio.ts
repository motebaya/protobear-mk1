/**
 * miniAudio — zero-asset synthesized SFX via Web Audio.
 * Everything is generated from oscillators + noise bursts, so the site stays
 * fully offline. The AudioContext is created lazily on the first user gesture
 * (autoplay policy); a global mute persists to localStorage.
 */

export type Cue =
  | "blip"        // UI hover
  | "click"       // UI press
  | "toggle"      // switch
  | "clack"       // terminal key / typing hit
  | "tick"        // tiny tick
  | "zap"         // weapon fire
  | "pop"         // small target destroyed
  | "boom"        // impact / explosion
  | "purge"       // word purged (asc arp)
  | "chime"       // achievement / record
  | "pickup"      // shard collected
  | "alert"       // wave / critical warning
  | "deny"        // invalid action
  | "land"        // mascot touchdown
  | "whoosh"      // fly-by
  | "growl"       // MK1 leitmotif
  | "bossintro"   // boss signature hit
  | "victory"     // mission complete fanfare
  | "deploy"      // sentinel activation power-up
  | "inspect"     // weapon handling click-clack
  | "gameover";   // run ended

const STORE_KEY = "pbmk1:muted";
const VOL_KEY = "pbmk1:vol";

export type VolBus = "master" | "sfx" | "music" | "ambient";

/** One music stem per arcade sim — ids deliberately match the GameId union. */
export type MusicStem =
  | "packet-storm"
  | "grid-runner"
  | "purge-protocol"
  | "void-sweeper"
  | "firewall-routing"
  | "data-serpent"
  | "overclock"
  | "signal-echo"
  | "wallbreach";

interface MusicStemDef {
  bpm: number;
  bass: (number | null)[]; // 16 steps, frequency or rest
  bassType: OscillatorType;
  bassLen?: number; // note length in 16ths (default 1.8)
  bassFilter?: number; // lowpass for gritty bass voices
  arp?: (number | null)[];
  arpType: OscillatorType;
  hat?: number; // hat every N steps (0/undefined = none)
  pad?: number[]; // chord at each bar start
}

// NOTE_FREQS: D2 73.4 · F2 87.3 · G2 98 · A2 110 · C3 130.8 · D3 146.8 ·
// E2 82.4 · B1 61.7 · C2 65.4 · Eb2 77.8
const STEMS: Record<MusicStem, MusicStemDef> = {
  // PACKET STORM — driving D-minor techno: steady four-floor bass, offbeat arp
  "packet-storm": {
    bpm: 132,
    bass: [73.4, null, null, null, 73.4, null, 73.4, null, 87.3, null, null, null, 65.4, null, 98, null],
    bassType: "square",
    bassFilter: 420,
    arp: [null, 587.3, null, 440, null, 349.2, null, 523.3, null, 587.3, null, 440, null, 349.2, 440, null],
    arpType: "sine",
    hat: 2,
  },
  // GRIDRUNNER — bright A-minor pentatonic sprint
  "grid-runner": {
    bpm: 144,
    bass: [110, null, 110, null, 110, null, 146.8, null, 110, null, 110, null, 130.8, null, 98, null],
    bassType: "triangle",
    arp: [440, 523.3, 659.3, 523.3, 440, 523.3, 659.3, 523.3, 392, 493.9, 587.3, 493.9, 392, 493.9, 587.3, 493.9],
    arpType: "square",
    hat: 4,
  },
  // PURGE PROTOCOL — tense minimal: low E pulse, sparse high blips
  "purge-protocol": {
    bpm: 96,
    bass: [82.4, null, null, null, null, null, null, null, 82.4, null, null, null, null, null, 61.7, null],
    bassType: "sine",
    bassLen: 3.2,
    arp: [null, null, 659.3, null, null, null, null, 493.9, null, null, 659.3, null, null, null, null, null],
    arpType: "triangle",
  },
  // VOID SWEEPER — dark C-minor ostinato with a bitter arp
  "void-sweeper": {
    bpm: 152,
    bass: [65.4, 65.4, null, 65.4, null, 65.4, 77.8, 77.8, 65.4, 65.4, null, 65.4, 98, 98, 77.8, 77.8],
    bassType: "sawtooth",
    bassFilter: 380,
    arp: [523.3, null, 622.3, 784, null, 622.3, 523.3, null, 466.2, null, 622.3, 784, null, 622.3, 466.2, null],
    arpType: "square",
    hat: 2,
  },
  // FIREWALL ROUTING — calm puzzle bed: soft Fmaj pad, gentle plucks
  "firewall-routing": {
    bpm: 88,
    bass: [87.3, null, null, null, null, null, 110, null, 73.4, null, null, null, null, null, 98, null],
    bassType: "sine",
    bassLen: 2.4,
    arp: [null, null, 698.5, null, 880, null, null, null, null, null, 587.3, null, null, 659.3, null, null],
    arpType: "sine",
    pad: [174.6, 220, 261.6],
  },
  // DATA SERPENT — slithering G-minor: a bass line that keeps changing direction
  "data-serpent": {
    bpm: 118,
    bass: [98, null, null, 98, null, 116.5, null, 98, null, null, 87.3, null, 98, null, 146.8, null],
    bassType: "triangle",
    arp: [null, 392, null, null, 466.2, null, 392, null, null, 349.2, null, 392, null, null, 587.3, null],
    arpType: "sine",
    hat: 4,
  },
  // OVERCLOCK — E-minor at the sim's own 120 BPM so the music and the note highway share a tempo
  "overclock": {
    bpm: 120,
    bass: [82.4, null, 82.4, null, 82.4, null, 82.4, 98, 82.4, null, 82.4, null, 123.5, null, 110, null],
    bassType: "square",
    bassFilter: 500,
    arp: [659.3, null, 784, null, 659.3, null, 987.8, null, 659.3, null, 784, null, 1318.5, null, 987.8, null],
    arpType: "square",
    hat: 2,
  },
  // SIGNAL ECHO — sparse and patient: low pulse, answering blips
  "signal-echo": {
    bpm: 76,
    bass: [73.4, null, null, null, null, null, null, null, 65.4, null, null, null, null, null, null, null],
    bassType: "sine",
    bassLen: 3.6,
    arp: [null, null, null, 587.3, null, null, null, null, null, null, 440, null, null, null, null, null],
    arpType: "sine",
    pad: [146.8, 220, 293.7],
  },
  // WALLBREACH — bouncy C: a bass line that rebounds off the floor
  "wallbreach": {
    bpm: 126,
    bass: [65.4, null, null, 130.8, null, null, 98, null, 65.4, null, null, 130.8, null, 146.8, null, 164.8, null],
    bassType: "triangle",
    arp: [523.3, null, 659.3, null, 784, null, 659.3, null, 587.3, null, 659.3, null, 880, null, 784, null],
    arpType: "triangle",
    hat: 4,
  },
};

interface ToneOpts {
  vol?: number;
  delay?: number;
  filter?: { type: BiquadFilterType; freq: number };
}

class MiniAudio {
  muted = false;
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private ambGain: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  // independent bus volumes (§7.5) — persisted
  private vols: Record<VolBus, number> = { master: 0.8, sfx: 0.9, music: 0.7, ambient: 0.8 };

  constructor() {
    if (typeof localStorage !== "undefined") {
      this.muted = localStorage.getItem(STORE_KEY) === "1";
      try {
        const raw = localStorage.getItem(VOL_KEY);
        if (raw) {
          const p = JSON.parse(raw) as Partial<Record<VolBus, unknown>>;
          (Object.keys(this.vols) as VolBus[]).forEach((k) => {
            const v = p[k];
            if (typeof v === "number" && v >= 0 && v <= 1) this.vols[k] = v;
          });
        }
      } catch {
        /* private mode */
      }
    }
  }

  /** Create/resume the context. Safe to call repeatedly; call from a user gesture. */
  init() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return;
    }
    const AC: typeof AudioContext | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const master = this.ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.6 * this.vols.master;
    const limiter = this.ctx.createDynamicsCompressor();
    limiter.threshold.value = -18;
    limiter.ratio.value = 8;
    master.connect(limiter);
    limiter.connect(this.ctx.destination);
    this.out = master;
    // independent buses under the master (§7.5)
    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = this.vols.sfx;
    this.sfxGain.connect(master);
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this.vols.music;
    this.musicGain.connect(master);
    this.ambGain = this.ctx.createGain();
    this.ambGain.gain.value = this.vols.ambient;
    this.ambGain.connect(master);

    // shared noise buffer (1s of white noise)
    const len = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
  }

  /** Independent bus volume (0..1) — applied live, persisted. */
  setVolume(bus: VolBus, v: number) {
    this.vols[bus] = Math.max(0, Math.min(1, v));
    try {
      localStorage.setItem(VOL_KEY, JSON.stringify(this.vols));
    } catch {
      /* private mode */
    }
    if (!this.ctx || !this.out) return;
    if (bus === "master") this.out.gain.value = this.muted ? 0 : 0.6 * this.vols.master;
    if (bus === "sfx" && this.sfxGain) this.sfxGain.gain.value = this.vols.sfx;
    if (bus === "music" && this.musicGain) this.musicGain.gain.value = this.vols.music;
    if (bus === "ambient" && this.ambGain) this.ambGain.gain.value = this.vols.ambient;
  }

  getVolume(bus: VolBus): number {
    return this.vols[bus];
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (m) {
      this.stopAmbience();
      this.stopMusic();
    } else {
      // restore the beds/stem the page had before the mute
      const amb = this.ambienceMode;
      this.ambienceMode = "";
      if (amb) this.startAmbience(amb);
      const stem = this.musicStem;
      this.musicStem = "";
      if (stem) this.startMusic(stem);
    }
    try {
      localStorage.setItem(STORE_KEY, m ? "1" : "0");
    } catch {
      /* private mode */
    }
    if (this.out) this.out.gain.value = m ? 0 : 0.6 * this.vols.master;
  }

  toggleMuted(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  private ready(): { ctx: AudioContext; out: GainNode } | null {
    if (!this.ctx || !this.out || this.muted) return null;
    if (this.ctx.state === "suspended") void this.ctx.resume();
    return { ctx: this.ctx, out: this.out };
  }

  private tone(
    type: OscillatorType,
    f0: number,
    f1: number,
    dur: number,
    vol: number,
    opts: ToneOpts = {},
  ) {
    const r = this.ready();
    if (!r) return;
    const { ctx, out } = r;
    const t0 = ctx.currentTime + (opts.delay ?? 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, f0), t0);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.001, vol), t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    if (opts.filter) {
      const f = ctx.createBiquadFilter();
      f.type = opts.filter.type;
      f.frequency.value = opts.filter.freq;
      osc.connect(f);
      f.connect(g);
    } else {
      osc.connect(g);
    }
    g.connect(this.sfxGain ?? out);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  private burst(
    dur: number,
    vol: number,
    opts: ToneOpts & { lp?: number; hp?: number } = {},
  ) {
    const r = this.ready();
    if (!r || !this.noiseBuf) return;
    const { ctx, out } = r;
    const t0 = ctx.currentTime + (opts.delay ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    let node: AudioNode = src;
    if (opts.hp) {
      const f = ctx.createBiquadFilter();
      f.type = "highpass";
      f.frequency.value = opts.hp;
      node.connect(f);
      node = f;
    }
    if (opts.lp) {
      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = opts.lp;
      node.connect(f);
      node = f;
    }
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.001, vol), t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    node.connect(g);
    g.connect(this.sfxGain ?? out);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  // ---- environment ambience: layered synth beds per sector theme ----
  private ambienceNodes: { stop: () => void } | null = null;
  private ambienceMode: "grid" | "frost" | "shadow" | "forge" | "" = "";

  /** Cross-fades to the ambience bed for the given theme. No-op when muted
   *  or before unlock. Nodes stop cleanly on theme switch/unlock loss. */
  startAmbience(mode: "grid" | "frost" | "shadow" | "forge") {
    if (this.ambienceMode === mode) return;
    this.stopAmbience();
    this.ambienceMode = mode;
    const r = this.ready();
    if (!r || !this.noiseBuf) return;
    const { ctx, out } = r;
    const stoppables: { stop: (t: number) => void }[] = [];
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.16, ctx.currentTime + 2.4); // slow fade-in
    gain.connect(this.ambGain ?? out);

    const osc = (type: OscillatorType, freq: number, vol: number) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.value = freq;
      g.gain.value = vol;
      o.connect(g);
      g.connect(gain);
      o.start();
      stoppables.push(o);
      return o;
    };
    const noise = (lp: number, vol: number, lfoRate?: number) => {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf!;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = lp;
      const g = ctx.createGain();
      g.gain.value = vol;
      src.connect(f);
      f.connect(g);
      g.connect(gain);
      src.start();
      stoppables.push(src);
      if (lfoRate) {
        const lfo = ctx.createOscillator();
        const lg = ctx.createGain();
        lfo.frequency.value = lfoRate;
        lg.gain.value = lp * 0.4;
        lfo.connect(lg);
        lg.connect(f.frequency);
        lfo.start();
        stoppables.push(lfo);
      }
    };

    if (mode === "grid") {
      osc("sine", 55, 0.06); // electrical hum
      osc("sine", 110.3, 0.025);
      noise(900, 0.012); // server air
    } else if (mode === "frost") {
      noise(520, 0.05, 0.11); // cold wind (LFO on the filter)
      osc("sine", 220.5, 0.012);
    } else if (mode === "shadow") {
      osc("sine", 41, 0.09); // low stealth pulse
      osc("triangle", 82.4, 0.018);
    } else {
      // forge: machinery rumble + periodic knock
      noise(240, 0.075);
      osc("sawtooth", 36, 0.03);
      const knock = ctx.createOscillator();
      const kg = ctx.createGain();
      knock.type = "square";
      knock.frequency.value = 0.45;
      const kg2 = ctx.createGain();
      kg2.gain.value = 0.012;
      knock.connect(kg);
      kg.connect(kg2.gain);
      kg2.connect(gain);
      knock.start();
      stoppables.push(knock);
    }

    this.ambienceNodes = {
      stop: () => {
        try {
          gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.2);
          stoppables.forEach((n) => n.stop(ctx.currentTime + 1.3));
        } catch {
          /* already stopped */
        }
      },
    };
  }

  stopAmbience() {
    this.ambienceNodes?.stop();
    this.ambienceNodes = null;
    this.ambienceMode = "";
  }

  // ---- arcade music: a 16-step sequencer with a procedural stem per sim ----
  // Each stem is a data pattern (bass/arp/hat/pad) scheduled ahead of the
  // audio clock — no samples, still fully offline. Games get distinct keys,
  // tempos and feels instead of sharing one generic loop.

  private musicBus: GainNode | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private nextStepTime = 0;
  private musicStem: MusicStem | "" = "";

  startMusic(stem: MusicStem) {
    if (this.musicStem === stem) return;
    this.stopMusic();
    this.musicStem = stem;
    this.musicStep = 0;
    const r = this.ready();
    if (!r) return; // recorded — starts after unlock/unmute
    const { ctx } = r;
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.0001, ctx.currentTime);
    bus.gain.exponentialRampToValueAtTime(0.5, ctx.currentTime + 1.4);
    bus.connect(this.musicGain ?? this.out!);
    this.musicBus = bus;
    this.nextStepTime = ctx.currentTime + 0.08;
    this.musicTimer = window.setInterval(this.scheduleMusic, 60);
  }

  stopMusic() {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    const bus = this.musicBus;
    this.musicBus = null;
    if (bus && this.ctx) {
      try {
        bus.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 0.5);
        window.setTimeout(() => bus.disconnect(), 700);
      } catch {
        /* already disconnected */
      }
    }
  }

  private scheduleMusic = () => {
    const ctx = this.ctx;
    const stem: MusicStemDef | undefined = this.musicStem ? STEMS[this.musicStem] : undefined;
    if (!ctx || !this.musicBus || !stem) return;
    // hidden tabs throttle timers to ~1s — extend the lookahead so the loop
    // stays gapless (steps pile up slightly ahead, inaudible either way)
    const ahead = document.hidden ? 1.4 : 0.18;
    const spb = 60 / stem.bpm / 4; // 16th-note duration
    while (this.nextStepTime < ctx.currentTime + ahead) {
      const step = this.musicStep % 16;
      const t = this.nextStepTime;
      const bass = stem.bass[step];
      if (bass) {
        this.musicNote(stem.bassType, bass, t, spb * (stem.bassLen ?? 1.8), 0.09, stem.bassFilter);
      }
      const arp = stem.arp?.[step];
      if (arp) this.musicNote(stem.arpType, arp, t, spb * 0.85, 0.05);
      if (stem.hat && step % stem.hat === 0) this.musicHat(t, 0.028);
      if (stem.pad && step === 0) {
        stem.pad.forEach((f: number, i: number) => this.musicNote("triangle", f, t, spb * 15, 0.022 + i * 0.001));
      }
      this.nextStepTime += spb;
      this.musicStep++;
    }
  };

  private musicNote(
    type: OscillatorType,
    freq: number,
    t: number,
    dur: number,
    vol: number,
    lp?: number,
  ) {
    const ctx = this.ctx;
    const bus = this.musicBus;
    if (!ctx || !bus) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node: AudioNode = osc;
    if (lp) {
      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = lp;
      osc.connect(f);
      node = f;
    }
    node.connect(g);
    g.connect(bus);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  private musicHat(t: number, vol: number) {
    const ctx = this.ctx;
    const bus = this.musicBus;
    if (!ctx || !bus || !this.noiseBuf) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = "highpass";
    f.frequency.value = 6500;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    src.connect(f);
    f.connect(g);
    g.connect(bus);
    src.start(t, Math.random() * 0.5, 0.06);
  }

  // ---- music preference (persists; master mute still silences everything) ----
  private musicOff = typeof localStorage !== "undefined" && localStorage.getItem("pbmk1:music") === "0";

  get musicEnabled(): boolean {
    return !this.musicOff;
  }

  setMusicEnabled(v: boolean) {
    this.musicOff = !v;
    try {
      localStorage.setItem("pbmk1:music", v ? "1" : "0");
    } catch {
      /* private mode */
    }
    if (!v) {
      this.stopMusic();
    } else {
      const stem = this.musicStem;
      this.musicStem = "";
      if (stem) this.startMusic(stem);
    }
  }

  /** Character-specific activation stinger (brief §7.2) — texture per sentinel. */
  playSentinel(id: string) {
    this.play("deploy", 0.9);
    switch (id) {
      case "warbear":
        this.play("growl", 0.8); // heavy tactical leitmotif
        break;
      case "frost":
        // crystalline shimmer
        [1568, 1975.5, 2349.3].forEach((f, i) => this.tone("sine", f, f, 0.3, 0.06, { delay: 0.32 + i * 0.07 }));
        break;
      case "shadow":
        // low stealth whisper sweep
        this.tone("sine", 300, 90, 0.4, 0.09, { delay: 0.3 });
        this.burst(0.3, 0.04, { hp: 2400, lp: 6000, delay: 0.34 });
        break;
      case "titan":
        // industrial clank + sub hit
        this.tone("square", 180, 60, 0.22, 0.12, { delay: 0.32, filter: { type: "lowpass", freq: 700 } });
        this.tone("sine", 52, 40, 0.5, 0.16, { delay: 0.36 });
        break;
    }
  }

  play(cue: Cue, vol = 1) {
    switch (cue) {
      case "blip":
        this.tone("sine", 900, 1400, 0.07, 0.12 * vol);
        break;
      case "click":
        this.tone("square", 260, 170, 0.05, 0.12 * vol);
        this.burst(0.03, 0.05 * vol, { hp: 3000 });
        break;
      case "toggle":
        this.tone("sine", 170, 120, 0.09, 0.16 * vol);
        break;
      case "clack":
        this.burst(0.025, 0.09 * vol, { hp: 2500 });
        this.tone("square", 640 + Math.random() * 160, 480, 0.02, 0.04 * vol);
        break;
      case "tick":
        this.tone("square", 1250, 1250, 0.015, 0.05 * vol);
        break;
      case "zap":
        this.tone("sawtooth", 950, 160, 0.13, 0.16 * vol, { filter: { type: "lowpass", freq: 3200 } });
        this.burst(0.07, 0.06 * vol, { hp: 1400 });
        break;
      case "pop":
        this.tone("sine", 420, 90, 0.1, 0.14 * vol);
        this.burst(0.06, 0.08 * vol, { lp: 2400 });
        break;
      case "boom":
        this.burst(0.3, 0.24 * vol, { lp: 900 });
        this.tone("sine", 130, 40, 0.32, 0.26 * vol);
        break;
      case "purge":
        this.tone("sine", 1318, 1318, 0.09, 0.1 * vol);
        this.tone("sine", 1760, 1760, 0.14, 0.1 * vol, { delay: 0.07 });
        break;
      case "chime":
        [523, 659, 784].forEach((f, i) =>
          this.tone("sine", f, f, 0.22, 0.09 * vol, { delay: i * 0.06 }),
        );
        break;
      case "pickup":
        this.tone("sine", 1180, 1760, 0.08, 0.1 * vol);
        break;
      case "alert":
        this.tone("square", 660, 660, 0.09, 0.07 * vol);
        this.tone("square", 520, 520, 0.12, 0.07 * vol, { delay: 0.11 });
        break;
      case "deny":
        this.tone("square", 170, 140, 0.16, 0.12 * vol);
        break;
      case "land":
        this.tone("sine", 220, 90, 0.09, 0.12 * vol);
        this.burst(0.04, 0.05 * vol, { lp: 1200 });
        break;
      case "whoosh":
        this.burst(0.16, 0.07 * vol, { lp: 1600, hp: 300 });
        break;
      case "growl":
        this.tone("sawtooth", 84, 46, 0.4, 0.2 * vol, { filter: { type: "lowpass", freq: 240 } });
        this.burst(0.32, 0.09 * vol, { lp: 400 });
        break;
      case "bossintro":
        // dissonant industrial hit: detuned low pair + metal noise
        this.tone("sawtooth", 92, 88, 0.5, 0.22 * vol, { filter: { type: "lowpass", freq: 500 } });
        this.tone("sawtooth", 123, 116, 0.5, 0.16 * vol, { filter: { type: "lowpass", freq: 500 } });
        this.burst(0.45, 0.12 * vol, { lp: 2600, hp: 300 });
        break;
      case "deploy":
        // sentinel activation: power-up sweep into a confident snap
        this.tone("sine", 120, 480, 0.28, 0.14 * vol);
        this.tone("sawtooth", 84, 300, 0.24, 0.07 * vol, { filter: { type: "lowpass", freq: 900 } });
        this.burst(0.1, 0.09 * vol, { hp: 1200, delay: 0.26 });
        this.tone("square", 660, 660, 0.08, 0.06 * vol, { delay: 0.3 });
        break;
      case "inspect":
        // weapon handling: two mechanical clicks + slide rack
        this.tone("square", 2100, 1400, 0.025, 0.06 * vol);
        this.tone("square", 1500, 1100, 0.03, 0.05 * vol, { delay: 0.07 });
        this.burst(0.08, 0.05 * vol, { hp: 900, lp: 3200, delay: 0.13 });
        break;
      case "victory":
        // mission-complete fanfare: rising perfect fifth stack
        [523.3, 659.3, 784, 1046.5].forEach((f, i) =>
          this.tone("triangle", f, f, 0.3, 0.11 * vol, { delay: i * 0.09 }),
        );
        this.tone("sine", 261.6, 261.6, 0.7, 0.08 * vol, { delay: 0.27 });
        break;
      case "gameover":
        [392, 311, 233].forEach((f, i) =>
          this.tone("triangle", f, f * 0.97, 0.24, 0.12 * vol, { delay: i * 0.14 }),
        );
        break;
    }
  }
}

export const audio = new MiniAudio();

// unlock on the first gesture anywhere (autoplay policy)
if (typeof window !== "undefined") {
  const unlock = () => audio.init();
  window.addEventListener("pointerdown", unlock, { capture: true });
  window.addEventListener("keydown", unlock, { capture: true });
}
