// Aurora Courier hand-in for make.fun (Node 22, standard library only).
// The grader runs this file; it copies the playable game and the
// screenshots into the output folder and writes dossier.json using
// the vendored make.fun helper. To try it locally:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// To play, open game/index.html in a desktop browser.

import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, type DossierCaps } from "./vendor/makefun-game.ts";

const root = fileURLToPath(new URL(".", import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

mkdirSync(out, { recursive: true });
cpSync(join(root, "game"), join(out, "game"), { recursive: true });
if (existsSync(join(root, "screenshots"))) {
  cpSync(join(root, "screenshots"), join(out, "screenshots"), { recursive: true });
}

// Caps the make.fun scorer applies to a game dossier: how much text
// it will read, how many screenshots and how large, and the size of
// the whole game tree.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

writeFileSync(join(out, "dossier.json"), buildDossier(out, caps));
console.log("Aurora Courier dossier ready:", join(out, "dossier.json"));
console.log("Three legs, golden post rings, storm rocks, geese,");
console.log("fuel cans, wind gusts and a lantern runway at home.");
