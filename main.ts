// Skylark Run: Monsoon Mail — entrypoint (v2 final preflight).
//
// The grader runs `node main.ts` from an arbitrary working directory, so
// every path resolves from this file's own location via import.meta.url,
// never process.cwd(). The run is deterministic: no clock, no randomness,
// no network. It validates everything shipped (game page hooks, README
// badges, MIT license, owner wallet, screenshot count/size), stages the
// playable game plus screenshots into the output folder, and writes a
// dossier with a SHA-256 manifest of every staged file. It only ever
// creates/writes inside the output folder's own subpaths.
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
const ISLANDS = [
  "Copper Bay", "Rainmarket", "Dawnwatch", "Kite Harbor",
  "Salt Chapel", "Ember Cay", "North Lantern", "Last Post",
];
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

// --- Preflight: game page ---------------------------------------------------
const gameHtml = readText(join("game", "index.html"));
if (!gameHtml.includes("<canvas")) fail("game page has no <canvas>");
if (!gameHtml.includes(`<title>${TITLE}</title>`)) fail("unexpected game title");
for (const needle of ["requestAnimationFrame", "addEventListener('keydown'", "SPACE", "combo"]) {
  if (!gameHtml.includes(needle)) fail(`game page is missing ${needle}`);
}
for (const island of ISLANDS) {
  if (!gameHtml.includes(island)) fail(`game page is missing island ${island}`);
}

// --- Preflight: README badges (all three, linked, slug + repo in URL) -------
const readme = readText("README.md");
const badgeNeedles = [
  `https://make.fun/badge/${SLUG}.svg`,
  `https://make.fun/badge/${SLUG}/${REPO}/rank.svg`,
  `https://make.fun/badge/${SLUG}/${REPO}/reward.svg`,
];
for (const needle of badgeNeedles) {
  if (!readme.includes(needle)) fail(`README is missing badge ${needle}`);
}

// --- Preflight: license + owner claim ---------------------------------------
if (!readText("LICENSE").startsWith("MIT License")) fail("LICENSE is not MIT");
const owner = JSON.parse(readText(join(".makefun", "owner.json")));
if (typeof owner.wallet !== "string" || owner.wallet.length < 32) {
  fail(".makefun/owner.json has no wallet");
}

// --- Preflight: screenshots (exactly the four staged shots, size-capped) ----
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

const manifest: Record<string, { bytes: number; sha256: string }> = {};
function stage(rel: string): void {
  const src = join(root, rel);
  const dst = join(out, rel);
  copyFileSync(src, dst);
  const data = readFileSync(dst);
  manifest[rel] = { bytes: data.length, sha256: sha256(data) };
}
stage(join("game", "index.html"));
for (const name of SHOTS) stage(join("screenshots", name));

const dossier = {
  title: TITLE,
  slug: SLUG,
  repo: REPO,
  islands: ISLANDS,
  controls: "Arrows/mouse steer, SPACE drop mail, SHIFT boost, P pause",
  screenshots: SHOTS,
  manifest,
};
writeFileSync(join(out, "dossier.json"), JSON.stringify(dossier, null, 2) + "\n");
console.log(`[skylark] ${TITLE}: preflight ok, staged ${Object.keys(manifest).length} files into ${out}`);
