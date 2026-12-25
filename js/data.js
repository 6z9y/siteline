"use strict";

/* ---------- data ---------- */
const ROLE = {
  D: { n: "Duelist", i: "dbe8757e" },
  I: { n: "Initiator", i: "1b47567f" },
  C: { n: "Controller", i: "4ee40330" },
  S: { n: "Sentinel", i: "5fc02f99" },
};
const SLOTS = [
  ["Ability1", "Q"],
  ["Ability2", "E"],
  ["Grenade", "C"],
  ["Ultimate", "X"],
];
const SI = { Grenade: 0, Ability1: 1, Ability2: 2, Ultimate: 3 };
// id, name, role, [C,Q,E,X] names, approx. shapes in metres (c=area, s=smoke, w=wall, r=ray, k=cone, n=lane, x=cross)
const AG = [
  ["add6443a", "Jett", "D", ["Cloudburst", "Updraft", "Tailwind", "Blade Storm"], ["s3.35", "", "r7,1.5", ""]],
  ["a3bfb853", "Reyna", "D", ["Leer", "Devour", "Dismiss", "Empress"], ["c3", "", "", ""]],
  ["eb93336a", "Phoenix", "D", ["Blaze", "Curveball", "Hot Hands", "Run It Back"], ["w18", "", "c4.5", ""]],
  ["f94c3b30", "Raze", "D", ["Boom Bot", "Blast Pack", "Paint Shells", "Showstopper"], ["r25,1.5", "c3", "c7", "c7"]],
  ["7f94d92c", "Yoru", "D", ["Fakeout", "Blindside", "Gatecrash", "Dimensional Drift"], ["r20,1", "", "r30,1", ""]],
  ["bb2a4828", "Neon", "D", ["Fast Lane", "Relay Bolt", "High Gear", "Overdrive"], ["n40,4.5", "c6.5", "", ""]],
  ["0e38b510", "Iso", "D", ["Contingency", "Undercut", "Double Tap", "Kill Contract"], ["r25,7", "r30,2", "", "r40,7"]],
  [
    "df1cb487",
    "Waylay",
    "D",
    ["Saturate", "Lightspeed", "Refract", "Convergent Paths"],
    ["c5", "r12,1.5", "", "r40,10"],
  ],
  ["ddd5a15c", "Hush", "D", ["Flow", "Flashbulb", "Displacement", "Suspension"], ["", "", "c5", "c8"]],
  ["320b2a48", "Sova", "I", ["Owl Drone", "Shock Bolt", "Recon Bolt", "Hunter's Fury"], ["", "c4", "c30", "r66,2.5"]],
  [
    "5f8d3a7f",
    "Breach",
    "I",
    ["Aftershock", "Flashpoint", "Fault Line", "Rolling Thunder"],
    ["c3.5", "", "r56,6", "k32,60"],
  ],
  ["6f2a04ca", "Skye", "I", ["Regrowth", "Trailblazer", "Guiding Light", "Seekers"], ["c18", "", "", ""]],
  ["601dbbe7", "KAY/O", "I", ["FRAG/ment", "FLASH/drive", "ZERO/point", "NULL/cmd"], ["c4", "", "c30", "c42.5"]],
  ["dade69b4", "Fade", "I", ["Prowler", "Seize", "Haunt", "Nightfall"], ["", "c6.5", "c30", "r56,36"]],
  ["e370fa57", "Gekko", "I", ["Mosh Pit", "Wingman", "Dizzy", "Thrash"], ["c6", "", "", "c7.5"]],
  [
    "b444168c",
    "Tejo",
    "I",
    ["Stealth Drone", "Special Delivery", "Guided Salvo", "Armageddon"],
    ["", "c5", "c6", "r50,12"],
  ],
  [
    "9f0d8ba9",
    "Brimstone",
    "C",
    ["Stim Beacon", "Incendiary", "Sky Smoke", "Orbital Strike"],
    ["c6", "c4.5", "s4.15", "c9"],
  ],
  ["8e253930", "Omen", "C", ["Shrouded Step", "Paranoia", "Dark Cover", "From the Shadows"], ["", "r30,5", "s4.1", ""]],
  [
    "707eab51",
    "Viper",
    "C",
    ["Snake Bite", "Poison Cloud", "Toxic Screen", "Viper's Pit"],
    ["c4.5", "s4.5", "w60", "s22"],
  ],
  [
    "41fb69c1",
    "Astra",
    "C",
    ["Gravity Well", "Nova Pulse", "Nebula", "Cosmic Divide"],
    ["c4.75", "c4.75", "s4.75", "w200"],
  ],
  ["95b78ed7", "Harbor", "C", ["Cascade", "Cove", "High Tide", "Reckoning"], ["r30,10", "s4.5", "w60", "r35,13"]],
  ["1dbf2edd", "Clove", "C", ["Pick-Me-Up", "Meddle", "Ruse", "Not Dead Yet"], ["", "c6", "s4.5", ""]],
  ["7c8a4701", "Miks", "C", ["M-Pulse", "Harmonize", "Waveform", "Bassquake"], ["c7", "", "s4.5", "r30,12"]],
  ["569fdd95", "Sage", "S", ["Barrier Orb", "Slow Orb", "Healing Orb", "Resurrection"], ["w12", "c7", "", ""]],
  ["117ed9e3", "Cypher", "S", ["Trapwire", "Cyber Cage", "Spycam", "Neural Theft"], ["w13", "s3.7", "", ""]],
  ["1e58de9c", "Killjoy", "S", ["Nanoswarm", "Alarmbot", "Turret", "Lockdown"], ["c4.5", "c5.5", "k40,100", "c32.5"]],
  ["22697a3d", "Chamber", "S", ["Trademark", "Headhunter", "Rendezvous", "Tour de Force"], ["c10", "", "c13", ""]],
  [
    "cc8b64c8",
    "Deadlock",
    "S",
    ["GravNet", "Sonic Sensor", "Barrier Mesh", "Annihilation"],
    ["c6.5", "k8,90", "x10", "r40,2"],
  ],
  ["efba5359", "Vyse", "S", ["Razorvine", "Shear", "Arc Rose", "Steel Garden"], ["c6", "w12", "", "c32"]],
  ["92eeef5d", "Veto", "S", ["Crosscut", "Chokehold", "Interceptor", "Evolution"], ["", "c7", "c10", ""]],
].map(([id, name, role, ab, sh]) => ({ id, name, role, ab, sh }));
const AGM = Object.fromEntries(AG.map(a => [a.id, a]));
// id, name, minimap width in metres (from Riot's map scale), in current ranked pool (patch 13.09)
const MAPS = [
  ["224b0a95", "Abyss", 123.5, 1],
  ["2c9d57ec", "Bind", 169.5, 1],
  ["1c18ab1f", "Corrode", 142.9, 1],
  ["2bee0dc9", "Haven", 133.3, 1],
  ["2fe4ed3a", "Lotus", 138.9, 1],
  ["756da597", "Summit", 133.3, 1],
  ["92584fbe", "Sunset", 128.2, 1],
  ["7eaecc1b", "Ascent", 142.9, 0],
  ["2fb9a4fd", "Breeze", 142.9, 0],
  ["b529448b", "Fracture", 128.2, 0],
  ["e2ad5c54", "Icebox", 138.9, 0],
  ["fd267378", "Pearl", 128.2, 0],
  ["d960549e", "Split", 128.2, 0],
].map(([id, name, m, pool]) => ({ id, name, m, pool: !!pool }));
const MAPM = Object.fromEntries(MAPS.map(m => [m.id, m]));
// attacker (t) / defender (ct) spawn and site positions on each minimap, from Riot's map callouts
const SP = {
  "7eaecc1b": { t: [817, 569], ct: [132, 434], s: { A: [350, 142], B: [285, 737] } },
  d960549e: { t: [847, 549], ct: [143, 530], s: { A: [315, 184], B: [354, 867] } },
  b529448b: { t: [483, 817], ct: [504, 442], s: { A: [820, 522], B: [93, 518] } },
  "2c9d57ec": { t: [582, 958], ct: [517, 104], s: { A: [734, 333], B: [292, 312] } },
  "2fb9a4fd": { t: [434, 873], ct: [712, 210], s: { A: [908, 495], B: [70, 382] } },
  "224b0a95": { t: [901, 423], ct: [73, 423], s: { A: [484, 152], B: [405, 858] } },
  "2fe4ed3a": { t: [511, 817], ct: [577, 220], s: { A: [855, 361], B: [503, 459], C: [148, 437] } },
  "92584fbe": { t: [469, 940], ct: [500, 72], s: { A: [750, 438], B: [44, 562] } },
  fd267378: { t: [434, 959], ct: [510, 51], s: { A: [915, 400], B: [258, 464] } },
  "756da597": { t: [490, 945], ct: [511, 73], s: { A: [917, 403], B: [151, 338] } },
  e2ad5c54: { t: [140, 587], ct: [970, 575], s: { A: [691, 765], B: [646, 180] } },
  "1c18ab1f": { t: [923, 502], ct: [124, 499], s: { A: [398, 258], B: [444, 690] } },
  "2bee0dc9": { t: [895, 512], ct: [140, 422], s: { A: [402, 170], B: [401, 501], C: [418, 821] } },
};
// rotation (90° steps) that puts the chosen side's spawn at the bottom of the screen
function sideRot(map, side) {
  const p = SP[map];
  if (!p) return 0;
  const a = (Math.atan2(p.t[1] - p.ct[1], p.t[0] - p.ct[0]) * 180) / Math.PI;
  let r = 90 - a + (side === "def" ? 180 : 0);
  return (((Math.round(r / 90) * 90) % 360) + 360) % 360;
}
const BUYS = ["Pistol", "Eco", "Force", "Full buy", "Anti-eco", "Retake"];
const COLORS = ["#d8b46a", "#ecebe8", "#5cc8bd", "#e8776f", "#8fb3ff", "#b79cf2"];
const ICONS = { spike: 1, danger: 1, eye: 1, flag: 1 };
const asset = {
  ag: id => `assets/agents/${id}.webp`,
  ab: (id, s) => `assets/abilities/${id}_${s}.webp`,
  map: id => `assets/maps/${id}.webp`,
  mapL: id => `assets/maps/${id}_l.webp`,
  role: id => `assets/roles/${id}.webp`,
};
