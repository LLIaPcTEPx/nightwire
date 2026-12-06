import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const source = join(root, "release", "NIGHTWIRE-NET.exe");
const publishedDir = join(root, "public", "release");
const published = join(publishedDir, "NIGHTWIRE-NET.exe");
const checksum = join(publishedDir, "NIGHTWIRE-NET.sha256.txt");

mkdirSync(publishedDir, { recursive: true });

if (!existsSync(source)) {
  // A new checkout has no executable yet; never offer an outdated download.
  rmSync(published, { force: true });
  rmSync(checksum, { force: true });
  console.log("No release/NIGHTWIRE-NET.exe yet; build it with npm run dist:win.");
} else {
  const original = statSync(source);
  const copyIsCurrent = existsSync(published) &&
    statSync(published).size === original.size &&
    statSync(published).mtimeMs >= original.mtimeMs;

  if (!copyIsCurrent) copyFileSync(source, published);

  const hash = createHash("sha256").update(readFileSync(source)).digest("hex");
  writeFileSync(checksum, `${hash}  NIGHTWIRE-NET.exe\n`);
  console.log(`Published release/NIGHTWIRE-NET.exe (${(original.size / 1024 / 1024).toFixed(1)} MiB).`);
}