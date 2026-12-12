import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { gunzipSync } from "node:zlib";

const releaseDir = path.resolve("release");
const metadataPath = path.join(releaseDir, "latest.yml");
const metadata = await readFile(metadataPath, "utf8");
const artifactName = metadata.match(/^path:\s*(.+)$/m)?.[1]?.trim();
const expectedHash = metadata.match(/^sha512:\s*(.+)$/m)?.[1]?.trim();
if (!artifactName || !expectedHash) throw new Error("latest.yml is missing path or sha512.");

const artifactPath = path.resolve(releaseDir, artifactName);
if (!artifactPath.startsWith(`${releaseDir}${path.sep}`)) throw new Error("latest.yml points outside the release directory.");
const installer = await readFile(artifactPath);
const actualHash = createHash("sha512").update(installer).digest("base64");
if (actualHash !== expectedHash) throw new Error(`Installer hash does not match latest.yml for ${artifactName}.`);
const expectedSize = Number(metadata.match(/^\s*size:\s*(\d+)\s*$/m)?.[1]);
if (installer.length !== expectedSize) throw new Error("Installer size does not match latest.yml.");

const blockmapPath = path.join(releaseDir, `${artifactName}.blockmap`);
const { files } = JSON.parse(gunzipSync(await readFile(blockmapPath)).toString("utf8"));
const { offset, sizes, checksums } = files?.[0] ?? {};
if (files?.length !== 1 || offset !== 0 ||
    !Array.isArray(sizes) || !Array.isArray(checksums) || sizes.length !== checksums.length ||
    !checksums.every((checksum) => typeof checksum === "string" && checksum.length > 0) ||
    !sizes.every((size) => Number.isSafeInteger(size) && size > 0) ||
    sizes.reduce((sum, size) => sum + size, 0) !== installer.length) {
  throw new Error("Installer blockmap does not cover the full installer.");
}

console.log(`Verified ${artifactName} and its blockmap against latest.yml.`);
