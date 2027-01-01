#!/usr/bin/env node
// Mirrors a prepared, immutable asset tree (default: the live https://tilawa.dev/v6/) into a local
// directory the server serves as-is (default: dist/v3, the ASSETS_V3_DIR slot):
//
//   node scripts/fetch-assets.mjs [--mirror https://tilawa.dev/v6/] [--out dist/v3]
//
// The mirror's manifest.json lists every file with its bytes and sha256; each download is checked
// against both before it lands, and a file already present with the right hash is kept (idempotent,
// safe to re-run). Usage in the Dockerfile builds /v3/ into the image without the old
// models-v1/v2/v3 registries @tilawa/core 3.x no longer ships.
import { createHash } from "node:crypto";
import { createWriteStream, existsSync } from "node:fs";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const frontend = resolve(here, "..");

class AssetError extends Error {}

const args = process.argv.slice(2);
const arg = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const mirror = (arg("mirror") ?? "https://tilawa.dev/v6/").replace(/\/?$/, "/");
const out = resolve(frontend, arg("out") ?? "dist/v3");

async function sha256File(path) {
  const { createReadStream } = await import("node:fs");
  const { createHash } = await import("node:crypto");
  const h = createHash("sha256");
  for await (const chunk of createReadStream(path)) h.update(chunk);
  return h.digest("hex");
}

async function download(url, path, bytes, sha256) {
  const res = await fetch(url);
  if (!res.ok) throw new AssetError(`${res.status} fetching ${url}`);
  const tmp = `${path}.download`;
  await mkdir(dirname(path), { recursive: true });
  await pipeline(Readable.fromWeb(res.body), createWriteStream(tmp));
  const size = (await readFile(tmp)).length;
  if (bytes != null && size !== bytes) {
    await rm(tmp, { force: true });
    throw new AssetError(`${url}: ${size} bytes, manifest says ${bytes}`);
  }
  const hash = await sha256File(tmp);
  if (sha256 != null && hash !== sha256) {
    await rm(tmp, { force: true });
    throw new AssetError(`${url}: sha256 ${hash}, manifest says ${sha256}`);
  }
  await rename(tmp, path);
}

const manifestUrl = `${mirror}manifest.json`;
const res = await fetch(manifestUrl);
if (!res.ok) throw new AssetError(`${res.status} fetching ${manifestUrl}`);
const manifest = await res.json();
if (manifest.schema !== 1 || !Array.isArray(manifest.files))
  throw new AssetError(`${manifestUrl}: unknown manifest schema ${manifest.schema}`);

let kept = 0;
for (const file of manifest.files) {
  const path = join(out, file.path);
  if (existsSync(path)) {
    const hash = await sha256File(path);
    if (hash === file.sha256) {
      kept++;
      continue;
    }
    console.warn(`fetch-assets: ${file.path} exists with the wrong hash; re-downloading`);
  }
  process.stdout.write(`fetch-assets: ${file.path} (${Math.round(file.bytes / 1e6 * 10) / 10} MB)\n`);
  await download(`${mirror}${file.path}`, path, file.bytes, file.sha256);
}

await writeFile(join(out, "manifest.json"), JSON.stringify(manifest, null, 1));
console.log(`fetch-assets: ${manifest.files.length - kept} downloaded, ${kept} already up to date -> ${out}`);
