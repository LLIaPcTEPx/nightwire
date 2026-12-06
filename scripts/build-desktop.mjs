import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import pngToIco from "png-to-ico";

const root = process.cwd();
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const npx = process.platform === "win32" ? "npx.cmd" : "npx";

function run(command, args) {
  const result = spawnSync(command, args, { cwd: root, stdio: "inherit", shell: process.platform === "win32" });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status || 1);
}

const icon = join(root, "build", "icon.ico");
if (!existsSync(icon)) {
  mkdirSync(join(root, "build"), { recursive: true });
  const image = await pngToIco(join(root, "public", "icon-512.png"));
  const { writeFileSync } = await import("node:fs");
  writeFileSync(icon, image);
}

run(npm, ["run", "build"]);
const builderArgs = ["electron-builder", "--win", "portable", "--x64", "--config", "electron-builder.yml"];
if (process.platform !== "win32") builderArgs.push("-c.win.signAndEditExecutable=false");
run(npx, builderArgs);

// `prebuild` pulls the executable directly from release/ into public/release/.
// Building again copies it into dist/release/ for the site's download button.
run(npm, ["run", "build"]);

// This second HTML lives in downloads/, one directory below the published exe.
const standalone = readFileSync(join(root, "dist", "index.html"), "utf8")
  .replaceAll('"release/NIGHTWIRE-NET.exe"', '"../release/NIGHTWIRE-NET.exe"');
for (const directory of [join(root, "public", "downloads"), join(root, "dist", "downloads")]) {
  mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, "NIGHTWIRE.html"), standalone);
}
console.log("Ready: release/NIGHTWIRE-NET.exe and dist/release/NIGHTWIRE-NET.exe");