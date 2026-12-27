// BotArena entry program (Node 22, standard library only): copies the
// static app in game/ and the screenshots in screenshots/ to /output and
// writes /output/dossier.json with buildDossier from the vendored
// make.fun game library (vendor/makefun-game.ts), unchanged, so the
// gate's rebuilt dossier matches byte for byte.
// Local run: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DOSSIER_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The gate's caps: dossier source text 160 KiB, at most 4 screenshots of
// at most 256 KiB, game/ at most 993 entries and 48 MiB, paths at most
// 1000 UTF-8 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const dossier = buildDossier(out, caps);
if (Buffer.byteLength(dossier, 'utf8') > DOSSIER_MAX_BYTES) {
  console.error(`dossier.json would exceed ${DOSSIER_MAX_BYTES} bytes`);
  process.exit(1);
}
writeFileSync(join(out, 'dossier.json'), dossier);
console.log(`BotArena handed in: game/ + screenshots/ + dossier.json -> ${out}`);
