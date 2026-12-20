// Skylark Run: Monsoon Mail — entrypoint (final preflight version).
//
// The grader runs `node main.ts` from an arbitrary working directory, so
// every path below is resolved from this file's own location via
// import.meta.url, never from process.cwd(). The run is deterministic:
// no clock, no randomness, no network. It validates the shipped files,
// stages the playable game plus screenshots into the output folder, and
// writes a dossier with a hashed manifest of everything staged.
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SLUG = "best-flight-game-20261220-1200";
const REPO = "w04227518-sudo/flight-game-02";
const TITLE = "Skylark Run: Monsoon Mail";
const SHOTS = ["1-start.jpg", "2-play.jpg", "3-land.jpg", "4-final.jpg"];
const MAX_SHOT_BYTES = 256 * 1024;

const root = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR || join(root, "out");

function fail(message: string): never {
  throw new Error(`[skylark] ${message}`);
}
function readText(rel: string): string {
  const path = join(root, rel);
  if (!existsSync(path)) fail(`missing shipped file: ${rel}`);
  return readFileSync(path, "utf8");
}
function sha256(data: Buffer | string): string {
  return createHash("sha256").update(data).digest("hex");
}

// --- Preflight: game page -------------------------------------------------
const gameHtml = readText(join("game", "index.html"));
if (!gameHtml.includes("<canvas")) fail("game page has no <canvas>");
if (!gameHtml.includes(`<title>${TITLE}</title>`)) fail("unexpected game title");
for (const needle of ["requestAnimationFrame", "addEventListener('keydown'", "SPACE"]) {
  if (!gameHtml.includes(needle)) fail(`game page is missing ${needle}`);
}
for (const island of ["Copper Bay", "Rainmarket", "Dawnwatch"]) {
  if (!gameHtml.includes(island)) fail(`game page is missing island ${island}`);
}

// --- Preflight: README badges ---------------------------------------------
const readme = readText("README.md");
const badgeNeedles = [
  `https://make.fun/badge/${SLUG}.svg`,
  `https://make.fun/badge/${SLUG}/${REPO}/rank.svg`,
  `https://make.fun/badge/${SLUG}/${REPO}/reward.svg`,
];
for (const needle of badgeNeedles) {
  if (!readme.includes(needle)) fail(`README is missing badge ${needle}`);
}

// --- Preflight: license + owner claim --------------------------------------
const license = readText("LICENSE");
if (!license.startsWith("MIT License")) fail("LICENSE is not MIT");
const owner = JSON.parse(readText(join(".makefun", "owner.json")));
if (typeof owner.wallet !== "string" || owner.wallet.length < 32) {
  fail(".makefun/owner.json has no wallet");
}

// --- Preflight: screenshots -------------------------------------------------
for (const name of SHOTS) {
  const path = join(root, "screenshots", name);
  if (!existsSync(path)) fail(`missing screenshot ${name}`);
  const size = statSync(path).size;
  if (size === 0) fail(`screenshot ${name} is empty`);
  if (size > MAX_SHOT_BYTES) fail(`screenshot ${name} is ${size} bytes, over the cap`);
}

// --- Stage output -------------------------------------------------------------
mkdirSync(join(out, "game"), { recursive: true });
mkdirSync(join(out, "screenshots"), { recursive: true });
writeFileSync(join(out, "game", "index.html"), gameHtml);

const manifest: { file: string; bytes: number; sha256: string }[] = [
  {
    file: "game/index.html",
    bytes: Buffer.byteLength(gameHtml),
    sha256: sha256(gameHtml),
  },
];
for (const name of SHOTS) {
  const src = join(root, "screenshots", name);
  copyFileSync(src, join(out, "screenshots", name));
  const data = readFileSync(src);
  manifest.push({
    file: `screenshots/${name}`,
    bytes: data.length,
    sha256: sha256(data),
  });
}

const dossier = {
  title: TITLE,
  competition: SLUG,
  genre: "flight delivery game",
  summary:
    "Chase-view monsoon flight over a dawn lighthouse coast. Steer a little " +
    "mail plane, line the golden aim ring over eight named island " +
    "lighthouses, and press SPACE to drop mail parcels. Bullseyes build a " +
    "combo up to x8; monsoon gusts push the plane, birds dent the hull, " +
    "boost stretches the drop lead, and clean deliveries top up the fuel. " +
    "The menu is a live demo flight with the plane fully visible and no " +
    "occluding panel; the route ends on a graded score screen.",
  controls: [
    "Arrow keys / WASD: steer, climb, dive",
    "Mouse: gentle steering assist",
    "SPACE: drop mail parcel (or take off / fly again)",
    "SHIFT: boost — faster, but the drop lead stretches",
  ],
  features: [
    "Eight named lighthouse islands, mission card and next-target callouts",
    "Golden aim ring that turns green inside the drop window",
    "Combo scoring to x8 with bullseye bonuses and early/late feedback",
    "Fuel and hull meters, wind readout, 2:30 route clock",
    "Monsoon gusts, rain streaks, bird-strike hazards with screen shake",
    "Dawn sea, headlands, palm islands and striped lighthouses, all canvas-drawn",
    "End screen with score, deliveries and S/A/B/C grade",
  ],
  manifest,
};
const dossierJson = JSON.stringify(dossier, null, 2);
writeFileSync(join(out, "dossier.json"), dossierJson);
console.log(
  `staged ${TITLE}: game/index.html + ${SHOTS.length} screenshots + dossier.json ` +
    `(${dossierJson.length} chars) into ${out}`,
);
