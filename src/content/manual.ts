/**
 * FIELD MANUAL — the archive a visitor can actually read.
 *
 * Long-form dossiers are the cheapest honest retention surface this project
 * has: they cost no runtime network, they give the OS a reason to stay open,
 * and every entry is grounded in a system that exists in the build (sectors,
 * sentinels, sims, audio).
 *
 * Rules: no invented telemetry, no fake statistics, no lore that contradicts
 * the implementation. `body` is plain text; the renderer never injects HTML.
 */

export type ManualCategory = "OPERATIVE" | "SECTOR" | "THREAT" | "PROTOCOL";

export interface ManualEntry {
  id: string;
  category: ManualCategory;
  code: string;
  title: string;
  clearance: string;
  summary: string;
  body: string[];
  note: string;
}

export const MANUAL: ManualEntry[] = [
  {
    id: "grid",
    category: "PROTOCOL",
    code: "FM-00",
    title: "THE GRID",
    clearance: "OPEN",
    summary: "What this place is, and why the desktop is the front door.",
    body: [
      "The Grid is a small, self-contained network rendered in a browser. It has no server, no account system and no analytics. Everything you see — the sectors, the sentinels, the hostile signatures, the arcade — ships inside the page and runs on your machine.",
      "PROTOBEAR OS is the primary interface. It behaves like a desktop because the site is a working environment, not a brochure: the Command Deck shows your real clearance and the mission you have not finished, the Threat Intel window expands a contact file, and the Sentinel Archive lets you rotate a guardian and re-theme the world behind the page.",
      "The scroll page is the escape hatch. It carries the same components in document order, for readers who prefer a page to a shell, for small screens, and for anyone who wants to link to a section.",
    ],
    note: "If the 3D layer fails, the Grid keeps working: every panel is ordinary DOM.",
  },
  {
    id: "warbear",
    category: "OPERATIVE",
    code: "FM-01",
    title: "WARBEAR MK1",
    clearance: "OPEN",
    summary: "The original guardian. Brown fur, AK-CYBER, no patience.",
    body: [
      "WARBEAR MK1 is the first complete sentinel: an anthropomorphic brown bear in tactical cybernetic plating, carrying an AK-CYBER energy rifle. He is the operative staged in the backdrop behind every page, and the model you see there is the authored one — rigged in Blender, exported as a GLB, loaded once.",
      "His idle is not a loop played at you. A life layer runs after the baked animation and adds blink, ear twitch, clamped head tracking toward your pointer, a weapon inspect on request and a deploy pose when a simulation launches. Turn head tracking off in Settings and the tracking stops; the breathing and blinking stay.",
      "The procedural bear you may glimpse while the model streams is not a placeholder to be deleted. It is the fallback, the source of the MK0 hologram, and the reason the scene never shows an empty dais on a slow connection.",
    ],
    note: "Heavy guardian personality: nothing gets past him. Data rounds only.",
  },
  {
    id: "frost",
    category: "OPERATIVE",
    code: "FM-02",
    title: "FROST SENTINEL",
    clearance: "OPEN",
    summary: "Polar-line frame. Ice-blue katana. Sector temperature drops first.",
    body: [
      "The Frost Sentinel is built for cold sectors: pale fur, arctic plating, and an energy katana tuned to a shorter, faster idle than the MK1's. His breath rate is roughly double the baseline and his weapon sway is reduced, which reads as control rather than calm.",
      "Selecting him brings the FROST ZONE theme with him. That is deliberate: a sentinel and a sector are one identity in this build, and the theme is still manually overridable afterwards if you want a white bear in a foundry.",
    ],
    note: "Speaks rarely. The temperature drop announces him.",
  },
  {
    id: "shadow",
    category: "OPERATIVE",
    code: "FM-03",
    title: "SHADOW PROTOCOL",
    clearance: "RESTRICTED",
    summary: "Black-ops build. Twin blades. Officially does not exist.",
    body: [
      "Shadow Protocol is the low-signature variant: near-black fur with violet telemetry, dual energy blades and a lowered ready pose. Of the four guardians he has the lowest sway amplitude and the slowest breath, so he holds still in a way the others do not.",
      "His palette is the hardest to read against a dark sector, which is the point. The visor and blade edges carry the silhouette; the body deliberately does not.",
    ],
    note: "If you can see him clearly, he has already decided you are not a threat.",
  },
  {
    id: "titan",
    category: "OPERATIVE",
    code: "FM-04",
    title: "TITAN BEAR / MK0",
    clearance: "ARCHIVE",
    summary: "The prototype the Grid was built behind — and the hologram that remembers it.",
    body: [
      "TITAN BEAR predates the MK1: a bronze exoskeleton frame with the titan hammer, scaled slightly larger than the other sentinels and animated with the slowest breath and the widest sway. He is the wall, not the patrol.",
      "MK0 is the same idea at the other end of the timeline. A wireframe hologram of the original procedural build drifts through the backdrop once per session, low and to the side, and leaves. It is a reference, not a teaser: the first bear was geometry, the current bear is a rig, and the project keeps both.",
    ],
    note: "Deploys the hammer rarely, which is usually enough.",
  },
  {
    id: "cyber-grid",
    category: "SECTOR",
    code: "FM-10",
    title: "CYBER GRID",
    clearance: "OPEN",
    summary: "Home sector. Cyan signal over an endless data floor.",
    body: [
      "The default theme: near-black void, cyan primary, amber key light, a hover field of particles and a slow debris drift. Every other sector is a re-parameterisation of this one — fog distances, light colours, particle motion, ground disc and dressing.",
      "The theme drives CSS variables as well as the 3D scene, so the UI, the arcade cabinet art and the HUD all change together. There is one palette at a time, on purpose.",
    ],
    note: "The grid does not sleep. It idles.",
  },
  {
    id: "frost-zone",
    category: "SECTOR",
    code: "FM-11",
    title: "FROST ZONE",
    clearance: "OPEN",
    summary: "Cold sector. Falling signal frost, pale light, blue everything.",
    body: [
      "Frost Zone cools the key light toward white-blue, pulls the fog closer and switches the particle field from a hover to a fall. Ice shards dress the floor. The ambience bed becomes filtered wind with a slow modulating cutoff.",
      "It is the clearest demonstration of the environment system working end to end: scene, shader uniforms, canvas palette, ambient audio and UI accent all move together in one selection.",
    ],
    note: "Handle the signal with gloves.",
  },
  {
    id: "shadow-domain",
    category: "SECTOR",
    code: "FM-12",
    title: "SHADOW DOMAIN",
    clearance: "RESTRICTED",
    summary: "Black-ops sector. Violet telemetry, low signature, flicker.",
    body: [
      "Shadow Domain drops the ambient light, moves the palette to violet and gives the particles a flicker instead of a drift. Arcs of light dress the space. It is the theme where the emissive parts of a sentinel do the most work, because almost nothing else is lit.",
      "The arcade reads differently here too — every sim samples the CSS palette at mount, so the cabinets, pipes and projectiles follow the sector you chose.",
    ],
    note: "Low signature. High consequence.",
  },
  {
    id: "titan-forge",
    category: "SECTOR",
    code: "FM-13",
    title: "TITAN FORGE",
    clearance: "OPEN",
    summary: "Foundry sector. Molten amber, heavy structures, heavier footsteps.",
    body: [
      "Titan Forge inverts the palette: amber becomes primary, cyan steps back, and the particle field rises like sparks instead of hovering. Pillars dress the floor and the ambience is machinery — filtered noise under a low saw and a periodic knock.",
      "Because the theme variables are shared, the foundry UI is genuinely amber, not a cyan interface with an orange background. That consistency is the whole visual system in one sentence.",
    ],
    note: "The Grid was built behind this wall.",
  },
  {
    id: "hostiles",
    category: "THREAT",
    code: "FM-20",
    title: "HOSTILE INDEX",
    clearance: "FIELD",
    summary: "Ten signatures, two bosses, and how the bestiary earns its entries.",
    body: [
      "The threat catalog is not a static list. Each hostile and boss has a sprite grid, a colour, a movement pattern and a score value, and its entry unlocks in the Sentinel Archive only after you have confirmed a kill in VOID SWEEPER. Until then the card reads SIGNAL LOST.",
      "That is the only unlock condition. There is no purchase, no timer and no alternate path: the archive is a record of what you actually cleared.",
    ],
    note: "Six catalogued signatures unlock the XENOLOGIST commendation.",
  },
  {
    id: "protocols",
    category: "PROTOCOL",
    code: "FM-21",
    title: "THE NINE PROTOCOLS",
    clearance: "FIELD",
    summary: "What each training sim actually trains, and how to survive it.",
    body: [
      "PACKET STORM is target priority under pressure: hold fire, aim, and let the datacore survive your accuracy. GRIDRUNNER is rhythm — tap to rise, hold for sustained thrust, bank shards, and do not clip the firewall. PURGE PROTOCOL is typing: the first key you press locks the nearest matching payload, and threat level changes the pressure.",
      "VOID SWEEPER is tracking under swarm pressure: ten hostiles, two bosses, ten pickups, with glyphs that mean different things. FIREWALL ROUTING is spatial reasoning against a clock: rotate the matrix until all three servers draw power from the core.",
      "DATA SERPENT is route planning: grow the worm on packets, bank gold before it decays, and never let the grid close your route. OVERCLOCK is rhythm under thermal pressure: strike the lanes on the beat, because every miss is heat and 100% is death. SIGNAL ECHO is pattern memory: watch the matrix speak, then say it back exactly. WALLBREACH is angles: one paddle, one pulse ball, and a wall whose amber cores take two hits.",
      "All nine share one 15-line contract, one keyboard/pointer input model, one score store and one pause path (P, or leaving the tab).",
    ],
    note: "Every sim is playable with keyboard alone — including the puzzle.",
  },
  {
    id: "promise",
    category: "PROTOCOL",
    code: "FM-30",
    title: "THE OFFLINE PROMISE",
    clearance: "OPEN",
    summary: "Zero requests, no backend, and what that costs.",
    body: [
      "The page makes no network request after it loads. Fonts are bundled in the build, every sound is synthesised with the Web Audio API, every game sprite is a grid of characters drawn to a canvas, and the only binary assets are the authored character models and two font files.",
      "There is no backend because there is nothing to protect: progression, high scores, achievements, bestiary entries and preferences live in this browser's localStorage. Clearing site data resets the operative. That is a design boundary, not an oversight — and it means scores are yours, not competition-grade.",
      "The static build runs from GitHub Pages under a repository subpath, and it is built offline-first: the same bundle works from a folder on disk.",
    ],
    note: "If it ever phones home, the project has failed.",
  },
];

export const MANUAL_BY_ID = new Map(MANUAL.map((e) => [e.id, e]));
