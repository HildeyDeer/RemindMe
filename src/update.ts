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

  const windowsAsset =
    release.assets.find((asset) => /windows.*\.zip$/i.test(asset.name)) ??
    release.assets.find((asset) => /\.zip$/i.test(asset.name)) ??
    release.assets.find((asset) => /\.exe$/i.test(asset.name));

  return {
    currentVersion: APP_VERSION,
    version: latestVersion,
    title: release.name ?? `RemindMe ${latestVersion}`,
    notes: release.body ?? "",
    releaseUrl: release.html_url,
    downloadUrl: windowsAsset?.browser_download_url ?? release.html_url,
    publishedAt: release.published_at
  };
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
