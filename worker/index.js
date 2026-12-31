// SPDX-License-Identifier: Apache-2.0
/*
 * OpenWrt-PINN Download Proxy Worker (/dl/*)
 *
 * Routes:
 *   GET/HEAD /dl/latest.json           -> Normalized latest GitHub Release metadata (short edge cache)
 *   GET/HEAD /dl/<platform>            -> 302 redirect to /dl/<tag>/<filename> (short edge cache)
 *   GET/HEAD /dl/<tag>/<filename>      -> Streamed & immutable-cached proxy to GitHub Release asset
 *
 * All other paths fall through to Static Assets (ASSETS binding).
 */

const DEFAULT_REPO = "qybgh/mu5250-pinn-web";
const METADATA_TTL_SECONDS = 120;
const ASSET_TTL_SECONDS = 31536000;
const SAFE_SEGMENT_RE = /^[A-Za-z0-9._-]+$/;

export const PLATFORM_ALIASES = new Map([
  ["windows", "windows"],
  ["win", "windows"],
  ["win64", "windows"],
  ["mac-arm64", "mac-arm64"],
  ["darwin-arm64", "mac-arm64"],
  ["macos-arm64", "mac-arm64"],
  ["mac-amd64", "mac-amd64"],
  ["darwin-amd64", "mac-amd64"],
  ["macos-amd64", "mac-amd64"],
  ["mac-intel", "mac-amd64"],
  ["android", "android"],
  ["apk", "android"],
  ["sha256", "sha256"],
  ["sha256sums", "sha256"],
]);

export function normalizePlatformAlias(segment) {
  if (!segment) return null;
  return PLATFORM_ALIASES.get(String(segment).toLowerCase()) || null;
}

export function isSafeSegment(segment) {
  if (!segment || segment === "." || segment === "..") return false;
  return SAFE_SEGMENT_RE.test(segment);
}

export function guessContentType(filename) {
  const lower = String(filename || "").toLowerCase();
  if (lower.endsWith(".exe")) return "application/vnd.microsoft.portable-executable";
  if (lower.endsWith(".zip")) return "application/zip";
  if (lower.endsWith(".dmg")) return "application/x-apple-diskimage";
  if (lower.endsWith(".apk")) return "application/vnd.android.package-archive";
  if (lower === "sha256sums" || lower.endsWith(".txt") || lower.endsWith(".sha256")) {
    return "text/plain; charset=utf-8";
  }
  if (lower.endsWith(".json")) return "application/json; charset=utf-8";
  return "application/octet-stream";
}

function classifyAsset(name) {
  const lower = String(name || "").toLowerCase();
  if (lower === "sha256sums" || lower === "sha256sums.txt") return { key: "sha256", rank: 10 };
  if (lower.endsWith("-windows-amd64.exe")) return { key: "windows", rank: 10 };
  if (lower.endsWith(".exe")) return { key: "windows", rank: 5 };
  if (lower.includes("darwin-arm64") && (lower.endsWith(".zip") || lower.endsWith(".dmg"))) {
    return { key: "mac-arm64", rank: 10 };
  }
  if (lower.includes("darwin-arm64") && !lower.includes(".sha")) {
    return { key: "mac-arm64", rank: 4 };
  }
  if (lower.includes("darwin-amd64") && (lower.endsWith(".zip") || lower.endsWith(".dmg"))) {
    return { key: "mac-amd64", rank: 10 };
  }
  if (lower.includes("darwin-amd64") && !lower.includes(".sha")) {
    return { key: "mac-amd64", rank: 4 };
  }
  if (lower.endsWith(".apk")) return { key: "android", rank: 10 };
  return null;
}

export function parseReleasePayload(release, repo = DEFAULT_REPO) {
  const tag = String(release?.tag_name || "").trim();
  if (!tag) return null;
  const version = tag.replace(/^v/i, "");
  const assets = Array.isArray(release?.assets) ? release.assets : [];

  const picked = new Map();
  for (const asset of assets) {
    const filename = String(asset?.name || "").trim();
    if (!filename || !isSafeSegment(filename)) continue;
    const match = classifyAsset(filename);
    if (!match) continue;
    const prev = picked.get(match.key);
    if (!prev || match.rank > prev.rank) {
      picked.set(match.key, {
        rank: match.rank,
        data: {
          filename,
          size: Number(asset?.size || 0),
          url: `/dl/${encodeURIComponent(tag)}/${encodeURIComponent(filename)}`,
          github_url:
            String(asset?.browser_download_url || "").trim() ||
            `https://github.com/${repo}/releases/download/${encodeURIComponent(tag)}/${encodeURIComponent(filename)}`,
          updated_at: asset?.updated_at || release?.published_at || "",
        },
      });
    }
  }

  const platforms = {};
  for (const key of ["windows", "mac-arm64", "mac-amd64", "android", "sha256"]) {
    const entry = picked.get(key);
    if (entry) platforms[key] = entry.data;
  }

  return {
    schema_version: 1,
    repo,
    tag,
    version,
    name: String(release?.name || tag),
    published_at: String(release?.published_at || ""),
    html_url:
      String(release?.html_url || "").trim() ||
      `https://github.com/${repo}/releases/tag/${encodeURIComponent(tag)}`,
    body: String(release?.body || ""),
    platforms,
  };
}

function buildGithubHeaders(env, accept = "application/vnd.github+json") {
  const headers = new Headers({
    Accept: accept,
    "User-Agent": "pinn-download-worker/1.0 (+https://pinn.luoran.cc)",
  });
  if (env && env.GITHUB_TOKEN) {
    headers.set("Authorization", `Bearer ${env.GITHUB_TOKEN}`);
  }
  return headers;
}

async function fetchLatestRelease(repo, env, fetchImpl) {
  const apiUrl = `https://api.github.com/repos/${repo}/releases/latest`;
  const resp = await fetchImpl(apiUrl, {
    headers: buildGithubHeaders(env),
    cf: { cacheEverything: true, cacheTtl: METADATA_TTL_SECONDS },
  });

  if (resp.status === 404) {
    return { status: 404, error: "no_release_published" };
  }
  if (!resp.ok) {
    return { status: 502, error: `github_api_${resp.status}` };
  }

  const raw = await resp.json();
  const parsed = parseReleasePayload(raw, repo);
  if (!parsed) {
    return { status: 502, error: "invalid_release_payload" };
  }
  return { status: 200, data: parsed };
}

async function getLatestReleaseCached(request, repo, env, ctx, fetchImpl) {
  const cache = typeof caches !== "undefined" ? caches.default : null;
  const cacheKey = new Request(`https://pinn-dl-cache.internal/latest/${repo}`, {
    method: "GET",
  });

  if (cache) {
    const hit = await cache.match(cacheKey);
    if (hit) {
      const data = await hit.json();
      return { status: 200, data, cached: true };
    }
  }

  const fresh = await fetchLatestRelease(repo, env, fetchImpl);
  if (fresh.status === 200 && cache) {
    const toStore = new Response(JSON.stringify(fresh.data), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": `public, max-age=${METADATA_TTL_SECONDS}`,
      },
    });
    if (ctx && typeof ctx.waitUntil === "function") {
      ctx.waitUntil(cache.put(cacheKey, toStore));
    } else {
      await cache.put(cacheKey, toStore);
    }
  }
  return fresh;
}

function jsonResponse(payload, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(payload, null, 2) + "\n", {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
      "X-Content-Type-Options": "nosniff",
      ...extraHeaders,
    },
  });
}

async function proxyReleaseAsset(request, repo, tag, filename, env, fetchImpl) {
  const upstreamUrl = `https://github.com/${repo}/releases/download/${encodeURIComponent(tag)}/${encodeURIComponent(filename)}`;
  const reqHeaders = new Headers({
    "User-Agent": "pinn-download-worker/1.0 (+https://pinn.luoran.cc)",
  });

  for (const h of ["Range", "If-None-Match", "If-Modified-Since"]) {
    const val = request.headers.get(h);
    if (val) reqHeaders.set(h, val);
  }

  const upstream = await fetchImpl(upstreamUrl, {
    method: request.method === "HEAD" ? "HEAD" : "GET",
    headers: reqHeaders,
    redirect: "follow",
    cf: {
      cacheEverything: true,
      cacheTtlByStatus: {
        "200-299": ASSET_TTL_SECONDS,
        "404": 60,
        "500-599": 0,
      },
    },
  });

  if (upstream.status === 404) {
    return jsonResponse(
      { error: "asset_not_found", tag, filename },
      404,
      { "Cache-Control": "public, max-age=60" }
    );
  }
  if (!upstream.ok && upstream.status !== 206 && upstream.status !== 304) {
    return jsonResponse(
      { error: "upstream_error", status: upstream.status },
      502,
      { "Cache-Control": "no-store" }
    );
  }

  const headers = new Headers();
  const isSha = filename.toLowerCase() === "sha256sums" || filename.toLowerCase() === "sha256sums.txt";
  headers.set("Content-Type", guessContentType(filename));
  headers.set(
    "Content-Disposition",
    isSha ? `inline; filename="${filename}"` : `attachment; filename="${filename}"`
  );
  headers.set("Cache-Control", `public, max-age=${ASSET_TTL_SECONDS}, immutable`);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Access-Control-Allow-Origin", "*");

  for (const h of ["Content-Length", "Content-Range", "Accept-Ranges", "ETag", "Last-Modified"]) {
    const val = upstream.headers.get(h);
    if (val) headers.set(h, val);
  }

  return new Response(request.method === "HEAD" ? null : upstream.body, {
    status: upstream.status,
    headers,
  });
}

export async function handleRequest(request, env = {}, ctx = null, fetchImpl = fetch) {
  const url = new URL(request.url);
  const pathname = url.pathname;

  if (!pathname.startsWith("/dl/") && pathname !== "/dl") {
    if (env && env.ASSETS && typeof env.ASSETS.fetch === "function") {
      return env.ASSETS.fetch(request);
    }
    return new Response("Not Found", { status: 404 });
  }

  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
        "Access-Control-Max-Age": "86400",
      },
    });
  }

  if (request.method !== "GET" && request.method !== "HEAD") {
    return jsonResponse({ error: "method_not_allowed" }, 405, {
      Allow: "GET, HEAD, OPTIONS",
    });
  }

  if (pathname === "/dl" || pathname === "/dl/") {
    return new Response(null, {
      status: 302,
      headers: {
        Location: "/download/",
        "Cache-Control": "public, max-age=300",
      },
    });
  }

  const repo = String((env && env.GITHUB_REPO) || DEFAULT_REPO).trim();
  const segments = pathname
    .slice("/dl/".length)
    .split("/")
    .filter(Boolean)
    .map((s) => {
      try {
        return decodeURIComponent(s);
      } catch {
        return "";
      }
    });

  // 1. /dl/latest.json
  if (segments.length === 1 && segments[0] === "latest.json") {
    const result = await getLatestReleaseCached(request, repo, env, ctx, fetchImpl);
    if (result.status !== 200) {
      return jsonResponse(
        { error: result.error, repo },
        result.status,
        { "Cache-Control": "public, max-age=30" }
      );
    }
    const resp = jsonResponse(result.data, 200, {
      "Cache-Control": `public, max-age=60, s-maxage=${METADATA_TTL_SECONDS}, stale-while-revalidate=300`,
    });
    return request.method === "HEAD" ? new Response(null, { status: 200, headers: resp.headers }) : resp;
  }

  // 2. /dl/<platform> -> 302 to /dl/<tag>/<filename>
  if (segments.length === 1) {
    const platformKey = normalizePlatformAlias(segments[0]);
    if (!platformKey) {
      return jsonResponse(
        {
          error: "unknown_platform",
          supported: ["windows", "mac-arm64", "mac-amd64", "android", "sha256"],
        },
        404,
        { "Cache-Control": "public, max-age=60" }
      );
    }

    const result = await getLatestReleaseCached(request, repo, env, ctx, fetchImpl);
    if (result.status !== 200) {
      return jsonResponse(
        { error: result.error, repo },
        result.status,
        { "Cache-Control": "public, max-age=30" }
      );
    }

    const asset = result.data.platforms[platformKey];
    if (!asset) {
      return jsonResponse(
        { error: "platform_asset_missing", platform: platformKey, tag: result.data.tag },
        404,
        { "Cache-Control": "public, max-age=60" }
      );
    }

    return new Response(null, {
      status: 302,
      headers: {
        Location: asset.url,
        "Cache-Control": `public, max-age=60, s-maxage=${METADATA_TTL_SECONDS}`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  // 3. /dl/<tag>/<filename> -> streamed CDN proxy
  if (segments.length === 2) {
    const [tag, filename] = segments;
    if (!isSafeSegment(tag) || !isSafeSegment(filename)) {
      return jsonResponse({ error: "invalid_path" }, 400, { "Cache-Control": "no-store" });
    }
    return proxyReleaseAsset(request, repo, tag, filename, env, fetchImpl);
  }

  return jsonResponse({ error: "not_found" }, 404, { "Cache-Control": "public, max-age=60" });
}

export default {
  async fetch(request, env, ctx) {
    return handleRequest(request, env, ctx, fetch);
  },
};
