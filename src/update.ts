import { APP_VERSION } from "./version";

const RELEASES_API =
  "https://api.github.com/repos/HildeyDeer/RemindMe/releases/latest";

interface GitHubReleaseAsset {
  name: string;
  browser_download_url: string;
}

interface GitHubRelease {
  tag_name: string;
  name: string | null;
  body: string | null;
  html_url: string;
  published_at: string;
  assets: GitHubReleaseAsset[];
}

export type UpdateErrorCode = "rateLimited" | "httpError";

export class UpdateCheckError extends Error {
  constructor(
    readonly code: UpdateErrorCode,
    readonly status?: number
  ) {
    super(code);
  }
}

export interface AvailableUpdate {
  currentVersion: string;
  version: string;
  title: string;
  notes: string;
  releaseUrl: string;
  downloadUrl: string;
  publishedAt: string;
}

export async function checkForUpdate(): Promise<AvailableUpdate | null> {
  const response = await fetch(RELEASES_API, {
    headers: {
      Accept: "application/vnd.github+json"
    },
    cache: "no-store"
  });

  if (!response.ok) {
    throw new UpdateCheckError(
      response.status === 403 ? "rateLimited" : "httpError",
      response.status
    );
  }

  const release = (await response.json()) as GitHubRelease;
  const latestVersion = normalizeVersion(release.tag_name);

  if (!latestVersion || compareVersions(latestVersion, APP_VERSION) <= 0) {
    return null;
  }

  const downloadUrl =
    pickAsset(release.assets, detectPlatform())?.browser_download_url ??
    release.html_url;

  return {
    currentVersion: APP_VERSION,
    version: latestVersion,
    title: release.name ?? `RemindMe ${latestVersion}`,
    notes: release.body ?? "",
    releaseUrl: release.html_url,
    downloadUrl,
    publishedAt: release.published_at
  };
}

type Platform = "windows" | "macos" | "linux" | "other";

function detectPlatform(): Platform {
  const agent = navigator.userAgent.toLowerCase();
  if (agent.includes("windows")) {
    return "windows";
  }
  if (agent.includes("android")) {
    return "other";
  }
  if (agent.includes("linux")) {
    return "linux";
  }
  if (agent.includes("mac os") || agent.includes("macintosh")) {
    return "macos";
  }
  return "other";
}

function pickAsset(
  assets: GitHubReleaseAsset[],
  platform: Platform
): GitHubReleaseAsset | undefined {
  const patterns: RegExp[] =
    platform === "windows"
      ? [/windows.*\.zip$/i, /\.zip$/i, /\.exe$/i, /\.msi$/i]
      : platform === "linux"
        ? [/\.appimage$/i, /linux.*\.zip$/i, /\.deb$/i, /\.rpm$/i, /\.zip$/i]
        : platform === "macos"
          ? [/\.dmg$/i, /macos.*\.zip$/i, /\.zip$/i]
          : [/\.zip$/i, /\.appimage$/i, /\.exe$/i, /\.dmg$/i];

  for (const pattern of patterns) {
    const match = assets.find((asset) => pattern.test(asset.name));
    if (match) {
      return match;
    }
  }
  return undefined;
}

export function normalizeVersion(value: string): string {
  return value.trim().replace(/^v/i, "");
}

export function compareVersions(left: string, right: string): number {
  const a = parseVersion(left);
  const b = parseVersion(right);
  const length = Math.max(a.length, b.length);

  for (let index = 0; index < length; index += 1) {
    const partA = a[index] ?? 0;
    const partB = b[index] ?? 0;
    if (partA !== partB) {
      return partA > partB ? 1 : -1;
    }
  }
  return 0;
}

function parseVersion(value: string): number[] {
  return normalizeVersion(value)
    .split(/[.+-]/)
    .map((part) => Number.parseInt(part, 10))
    .filter((part) => Number.isFinite(part));
}
