import semver from "semver";

export function updaterShouldOffer({ currentVersion, nextVersion } = {}) {
  const current = semver.parse(String(currentVersion || ""));
  const next = semver.parse(String(nextVersion || ""));
  if (!current || !next || !semver.gt(next, current)) return false;
  return next.prerelease.length === 0;
}

export function updaterErrorDetails(error) {
  const rawMessage = error?.message || (typeof error === "string" ? error : "") || "Unknown updater error";
  return {
    message: String(rawMessage)
      .split(/\r?\n/, 1)[0]
      .slice(0, 600),
    code: error?.code || "",
    statusCode: error?.statusCode || 0,
  };
}

export function updaterInfoDetails(info) {
  return {
    version: String(info?.version || ""),
    releaseName: String(info?.releaseName || "").slice(0, 200),
    files: Array.isArray(info?.files) ? info.files.length : 0,
  };
}
