import { readdirSync, mkdirSync, statSync } from "node:fs";
import sharp from "sharp";

const src = "/private/tmp/claude-501/-Users-nazmulhasansourab-nazmulhsourab-plinth/a8d0b788-25db-4241-8186-95956f6dfd70/scratchpad/pat";
const out = "public/design-system/project-patterns";
mkdirSync(out, { recursive: true });
let total = 0;
for (const file of readdirSync(src).filter((f) => f.endsWith(".png"))) {
  const name = file.replace(".png", "");
  await sharp(`${src}/${file}`).resize(720, 480).webp({ quality: 80 }).toFile(`${out}/${name}.webp`);
  total += statSync(`${out}/${name}.webp`).size;
}
console.log(readdirSync(out).length, "files", Math.round(total / 1024), "KB");
