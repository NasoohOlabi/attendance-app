import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream, openAsBlob } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";

const { version } = JSON.parse(await readFile("package.json", "utf8"));
const tag = `v${version}`;
if (!/^v\d+\.\d+\.\d+$/.test(tag)) throw new Error("The production installer requires a release version.");
if (!process.env.GH_TOKEN) throw new Error("GH_TOKEN is required to publish a release.");

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const [head, tagged] = git("rev-parse", "HEAD", `${tag}^{commit}`).split(/\s+/);
if (head !== tagged) throw new Error(`Release tag ${tag} must point to the installer build commit.`);

const remote = git("config", "--get", "remote.origin.url");
const repository = remote.match(/github\.com[/:]([\w-]+)\/([\w-]+?)(?:\.git)?$/i);
if (!repository) throw new Error("Could not determine the GitHub repository from origin.");
const api = `https://api.github.com/repos/${repository[1]}/${repository[2]}/releases`;
const headers = {
  Accept: "application/vnd.github+json",
  Authorization: `Bearer ${process.env.GH_TOKEN}`,
  "X-GitHub-Api-Version": "2022-11-28",
};

async function request(url, { method = "GET", body, contentType = "application/json", allowMissing = false } = {}) {
  const response = await fetch(url, {
    method,
    body,
    headers: body ? { ...headers, "Content-Type": contentType } : headers,
    redirect: "error",
    signal: AbortSignal.timeout(180_000),
  });
  if (allowMissing && response.status === 404) return null;
  if (!response.ok) throw new Error(`GitHub release request failed: ${method} ${new URL(url).pathname} (HTTP ${response.status}).`);
  return response.status === 204 ? null : response.json();
}

await import("./verify-update-artifacts.mjs");
const names = ["Masjid-Attendance-Setup.exe", "Masjid-Attendance-Setup.exe.blockmap", "latest.yml"];
const files = await Promise.all(names.map(async (name) => {
  const file = path.join("release", name);
  const { size } = await stat(file);
  if (!size) throw new Error(`Release artifact is empty: ${name}`);
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return { file, name, size, digest: `sha256:${hash.digest("hex")}` };
}));

function matches(asset, file) {
  return asset?.state === "uploaded" && asset.size === file.size && asset.digest === file.digest;
}

let release = await request(`${api}/tags/${tag}`, { allowMissing: true });
if (!release) {
  // The tag endpoint can omit drafts. Reuse an interrupted upload for this tag.
  const recent = await request(`${api}?per_page=100`);
  release = recent.find((entry) => entry.draft && entry.tag_name === tag);
}
release ??= await request(api, {
  method: "POST",
  body: JSON.stringify({ tag_name: tag, name: version, draft: true }),
});
if (release.tag_name !== tag || release.prerelease) throw new Error(`Expected a production release for ${tag}.`);

if (release.draft) {
  const uploadUrl = new URL(release.upload_url.split("{")[0]);
  if (uploadUrl.origin !== "https://uploads.github.com") throw new Error("Unexpected GitHub upload host.");
  const uploads = await Promise.allSettled(files.map(async (file) => {
    const asset = release.assets.find((entry) => entry.name === file.name);
    if (matches(asset, file)) return;
    if (asset) await request(`${api}/assets/${asset.id}`, { method: "DELETE" });
    const url = new URL(uploadUrl);
    url.searchParams.set("name", file.name);
    await request(url, { method: "POST", body: await openAsBlob(file.file), contentType: "application/octet-stream" });
  }));
  const failure = uploads.find((result) => result.status === "rejected");
  if (failure) throw failure.reason;
  release = await request(`${api}/${release.id}`);
}

for (const file of files) {
  if (!matches(release.assets.find((asset) => asset.name === file.name), file)) {
    throw new Error(`GitHub release asset did not match the verified installer build: ${file.name}.`);
  }
}
if (release.draft) {
  await request(`${api}/${release.id}`, { method: "PATCH", body: JSON.stringify({ draft: false, make_latest: "legacy" }) });
}
console.log(`Verified and published ${files.length} assets for ${tag}.`);
