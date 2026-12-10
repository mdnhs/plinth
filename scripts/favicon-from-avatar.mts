import { writeFileSync } from "node:fs";
import sharp from "sharp";
import { readPublishedProfile } from "../src/features/profile/server/queries";
import { createDb } from "../src/server/db/client";

// Builds public/favicon.ico (16, 32 and 48 px, PNG-embedded) from the published profile picture.
// Read-only on the database. Usage: pnpm favicon:generate (loads .env.local)
const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
const { db, pool } = createDb(url);
try {
  const avatarUrl = (await readPublishedProfile(db))?.avatarUrl;
  if (!avatarUrl)
    throw new Error("No published profile picture (or storage public base URL) found");
  const response = await fetch(avatarUrl);
  if (!response.ok) throw new Error(`Could not download the profile picture (${response.status})`);
  const source = Buffer.from(await response.arrayBuffer());
  const sizes = [16, 32, 48];
  const images = await Promise.all(
    sizes.map((size) =>
      sharp(source).resize(size, size, { fit: "cover" }).png({ compressionLevel: 9 }).toBuffer(),
    ),
  );
  const header = Buffer.alloc(6);
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(images.length, 4);
  let offset = 6 + 16 * images.length;
  const entries = images.map((image, index) => {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(sizes[index]!, 0);
    entry.writeUInt8(sizes[index]!, 1);
    entry.writeUInt16LE(1, 4); // colour planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(image.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += image.length;
    return entry;
  });
  writeFileSync("public/favicon.ico", Buffer.concat([header, ...entries, ...images]));
  console.log(`wrote public/favicon.ico from ${new URL(avatarUrl).host}`);
} finally {
  await pool.end();
}
