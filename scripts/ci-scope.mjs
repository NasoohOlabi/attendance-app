import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";

const full = { node: "all", typecheck: true, e2e: ["1/3", "2/3", "3/3"], specs: [] };
const docs = /^(?:[^/]+\.md|(?:docs|plans)\/.+\.md|test\/.+\.md|scanner\/AGENTS\.md|\.agents\/.+|\.github\/pull_request_template\.md|favicon\.svg|LICENSE)$/;
const releaseTools = /^(?:\.github\/workflows\/release\.yml|scripts\/(?:build-installer|publish-verified|release|verify-package|verify-release|verify-update-artifacts)\.(?:cjs|mjs))$/;
const screenSpecs = {
  AttendancePanels: ["course-roster", "scanner", "window", "ui-evidence"],
  AttendanceScreen: ["course-roster", "scanner", "window", "ui-evidence"],
  DashboardScreen: ["course-roster", "session", "ui-evidence"],
  EnrollmentScreen: ["course-roster", "enrollment", "scanner", "ui-evidence"],
  FingerCue: ["scanner", "ui-evidence"],
  FingerprintsScreen: ["enrollment", "window", "ui-evidence"],
  SettingsScreen: ["settings", "ashbal-sign-in", "local-environment", "ui-evidence"],
};

export function classify(paths, exists = existsSync) {
  const tests = new Set();
  const specs = new Set();
  let typecheck = false;
  for (const file of paths) {
    if (docs.test(file)) continue;
    if (releaseTools.test(file)) {
      tests.add("test/integration/release-verifier.test.mjs");
      continue;
    }
    if (/^test\/(?:core|integration\/[\w-]+)\.test\.mjs$/.test(file) && exists(file)) {
      tests.add(file);
      continue;
    }
    if (/^test\/e2e\/[\w-]+\.spec\.mjs$/.test(file) && exists(file)) {
      specs.add(file.split("/").at(-1));
      continue;
    }
    if (file === "test/e2e/coverage.json") {
      specs.add("smoke.spec.mjs");
      continue;
    }
    const screen = /^src\/renderer\/screens\/(\w+)\.(?:jsx|tsx)$/.exec(file)?.[1];
    if (screen && Object.hasOwn(screenSpecs, screen) && exists(file)) {
      typecheck = true;
      for (const spec of screenSpecs[screen]) specs.add(`${spec}.spec.mjs`);
      continue;
    }
    if (file === "src/update.mjs") {
      tests.add("test/core.test.mjs");
      specs.add("scanner.spec.mjs");
      continue;
    }
    // Shared app, test infrastructure, deletes and new paths need the complete suite.
    return full;
  }
  return { node: [...tests].sort().join(" "), typecheck, e2e: specs.size ? ["1/1"] : [], specs: [...specs].sort() };
}

function isVersionOnly(base, git) {
  try {
    const before = JSON.parse(git("show", `${base}:package.json`));
    const after = JSON.parse(git("show", "HEAD:package.json"));
    delete before.version;
    delete after.version;
    return JSON.stringify(before) === JSON.stringify(after);
  } catch {
    return false;
  }
}

export function scopeForBase(base) {
  if (!/^[0-9a-f]{40}$/i.test(base ?? "") || /^0+$/.test(base)) return full;
  const git = (...args) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  try {
    git("merge-base", "--is-ancestor", base, "HEAD");
    // Count both sides of renames so a move out of an app path cannot hide it.
    const paths = git("diff", "--name-only", "-z", "--no-renames", "--no-ext-diff", base, "HEAD", "--").split("\0").filter(Boolean);
    if (paths.includes("package.json") && isVersionOnly(base, git)) {
      return classify(paths.filter((file) => file !== "package.json"));
    }
    return classify(paths);
  } catch {
    return full;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { node, typecheck, e2e, specs } = scopeForBase(process.argv[2]);
  console.log(`node=${node}\ntypecheck=${typecheck}\ne2e=${JSON.stringify(e2e)}\nspecs=${specs.join(" ")}`);
}
