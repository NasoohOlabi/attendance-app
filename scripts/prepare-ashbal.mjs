import { createHash } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Compile just the website modules we use. No web app install, server code or
// network dependency at runtime. Update the source digest with the revision.
const revision = "805ca3296452c1b771148172a373331c497d498e";
const digest = "23c58a84692a72d073a97b68d2aab47ace02b3554d9c001478462366bbe4abbb";
const files = [
  "shared/studentSearch.ts",
  "shared/workspaceSync.ts",
  "src/accountRequest.ts",
  "src/rankedStudentSearch.ts",
  "src/studentSearch.ts",
  "src/studentSearchSync.ts",
  "src/useStudentSearchLearning.ts",
];
const root = await mkdtemp(join(tmpdir(), "ashbal-source-"));
try {
  const sources = await Promise.all(files.map(async file => {
    const response = await fetch(`https://raw.githubusercontent.com/NasoohOlabi/Ashbal/${revision}/${file}`, {
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) throw new Error(`Cannot read Ashbal ${file} (${response.status})`);
    return response.text();
  }));
  if (createHash("sha256").update(sources.join("")).digest("hex") !== digest) {
    throw new Error("Ashbal source verification failed");
  }
  await Promise.all(files.map((file, i) => Bun.write(join(root, file), sources[i])));
  await Bun.build({
    entrypoints: ["src/studentSearch.ts", "src/rankedStudentSearch.ts", "src/useStudentSearchLearning.ts",
      "shared/workspaceSync.ts"].map(file => join(root, file)),
    outdir: "src/.generated",
    naming: { entry: "[name].mjs", chunk: "[hash].mjs" },
    splitting: true,
    packages: "external",
  });
} finally {
  await rm(root, { recursive: true, force: true });
}
