export type GameId =
  | "packet-storm"
  | "grid-runner"
  | "purge-protocol"
  | "void-sweeper"
  | "firewall-routing"
  | "data-serpent"
  | "overclock"
  | "signal-echo"
  | "wallbreach";

export interface GameMeta {
  id: GameId;
  title: string;
  tagline: string;
  controls: string;
  training: string;
}

export const GAMES: GameMeta[] = [
  {
    id: "packet-storm",
    title: "PACKET STORM",
    tagline: "Hostile packets inbound. The datacore is yours to lose.",
    controls: "AIM mouse/touch · HOLD to fire",
    training: "Reflex + target priority",
  },
  {
    id: "grid-runner",
    title: "GRIDRUNNER",
    tagline: "Thread the firewall at full burn. Bank every shard.",
    controls: "TAP / SPACE to fly · hold for sustained thrust",
    training: "Rhythm under pressure",
  },
  {
    id: "purge-protocol",
    title: "PURGE PROTOCOL",
    tagline: "Type hostile payloads out of existence.",
    controls: "TYPE the payloads · first key locks target · 1/2/3 = threat level",
    training: "Clean hands, clean entries",
  },
  {
    id: "void-sweeper",
    title: "VOID SWEEPER",
    tagline: "Ten hostiles, two bosses, ten pickups. Sweep it.",
    controls: "MOVE pointer/WASD · HOLD to fire · glyphs = different pickups",
    training: "Target tracking under swarm pressure",
  },
  {
    id: "firewall-routing",
    title: "FIREWALL ROUTING",
    tagline: "The routing matrix is scrambled. Feed the servers before the rot wins.",
    controls: "CLICK tiles to rotate · energize all 3 servers in time",
    training: "Spatial reasoning against the clock",
  },
  {
    id: "data-serpent",
    title: "DATA SERPENT",
    tagline: "Route the worm. Bank every packet. Do not eat yourself.",
    controls: "WASD / ARROWS to steer · HOLD pointer to guide",
    training: "Route planning at rising speed",
  },
  {
    id: "overclock",
    title: "OVERCLOCK",
    tagline: "Ride the beat or cook the core. Every miss is heat.",
    controls: "D F J K / TAP lanes on the beat",
    training: "Rhythm and composure",
  },
  {
    id: "signal-echo",
    title: "SIGNAL ECHO",
    tagline: "The grid speaks in flashes. Repeat it back, exactly.",
    controls: "CLICK nodes / keys 1-9 to echo",
    training: "Pattern memory",
  },
  {
    id: "wallbreach",
    title: "WALLBREACH",
    tagline: "One shield paddle, one pulse ball, a wall that fights back.",
    controls: "MOVE pointer / A-D · CLICK or SPACE to launch",
    training: "Angles and anticipation",
  },
];
