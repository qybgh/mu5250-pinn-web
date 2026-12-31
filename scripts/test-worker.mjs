#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import test from "node:test";
import {
  handleRequest,
  normalizePlatformAlias,
  parseReleasePayload,
} from "../worker/index.js";

const SAMPLE_RELEASE = {
  tag_name: "v2.0.7",
  name: "OpenWrt-PINN安装器 v2.0.7",
  published_at: "2026-12-31T02:00:00Z",
  html_url: "https://github.com/qybgh/mu5250-pinn-web/releases/tag/v2.0.7",
  body: "- 首个公开 CDN 分发版本\n- 支持四端一键下载",
  assets: [
    {
      name: "OpenWrt-PINN-Installer-2.0.7-windows-amd64.exe",
      size: 19912345,
      browser_download_url:
        "https://github.com/qybgh/mu5250-pinn-web/releases/download/v2.0.7/OpenWrt-PINN-Installer-2.0.7-windows-amd64.exe",
    },
    {
      name: "OpenWrt-PINN-Installer-2.0.7-darwin-arm64.zip",
      size: 17812345,
      browser_download_url:
        "https://github.com/qybgh/mu5250-pinn-web/releases/download/v2.0.7/OpenWrt-PINN-Installer-2.0.7-darwin-arm64.zip",
    },
    {
      name: "OpenWrt-PINN-Installer-2.0.7-darwin-amd64.zip",
      size: 19112345,
      browser_download_url:
        "https://github.com/qybgh/mu5250-pinn-web/releases/download/v2.0.7/OpenWrt-PINN-Installer-2.0.7-darwin-amd64.zip",
    },
    {
      name: "OpenWrt-PINN-Installer-2.0.7-android-arm64.apk",
      size: 8812345,
      browser_download_url:
        "https://github.com/qybgh/mu5250-pinn-web/releases/download/v2.0.7/OpenWrt-PINN-Installer-2.0.7-android-arm64.apk",
    },
    {
      name: "SHA256SUMS",
      size: 420,
      browser_download_url:
        "https://github.com/qybgh/mu5250-pinn-web/releases/download/v2.0.7/SHA256SUMS",
    },
  ],
};

function makeMockFetch() {
  return async (url, init = {}) => {
    const u = String(url);
    if (u === "https://api.github.com/repos/qybgh/mu5250-pinn-web/releases/latest") {
      return new Response(JSON.stringify(SAMPLE_RELEASE), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (
      u ===
      "https://github.com/qybgh/mu5250-pinn-web/releases/download/v2.0.7/OpenWrt-PINN-Installer-2.0.7-windows-amd64.exe"
    ) {
      const range = init.headers && init.headers.get("Range");
      if (range === "bytes=0-3") {
        return new Response(new Uint8Array([0x4d, 0x5a, 0x90, 0x00]), {
          status: 206,
          headers: {
            "Content-Length": "4",
            "Content-Range": "bytes 0-3/19912345",
            "Accept-Ranges": "bytes",
          },
        });
      }
      return new Response(new Uint8Array([0x4d, 0x5a, 0x90, 0x00]), {
        status: 200,
        headers: {
          "Content-Length": "4",
          "Accept-Ranges": "bytes",
          ETag: '"abc123"',
        },
      });
    }
    if (
      u ===
      "https://github.com/qybgh/mu5250-pinn-web/releases/download/v2.0.7/SHA256SUMS"
    ) {
      return new Response("deadbeef  OpenWrt-PINN-Installer-2.0.7-windows-amd64.exe\n", {
        status: 200,
        headers: { "Content-Length": "56" },
      });
    }
    return new Response("Not Found", { status: 404 });
  };
}

test("normalizePlatformAlias resolves all supported aliases", () => {
  assert.equal(normalizePlatformAlias("windows"), "windows");
  assert.equal(normalizePlatformAlias("WIN64"), "windows");
  assert.equal(normalizePlatformAlias("mac-arm64"), "mac-arm64");
  assert.equal(normalizePlatformAlias("mac-intel"), "mac-amd64");
  assert.equal(normalizePlatformAlias("apk"), "android");
  assert.equal(normalizePlatformAlias("SHA256SUMS"), "sha256");
  assert.equal(normalizePlatformAlias("linux"), null);
});

test("parseReleasePayload maps all 4 platforms + SHA256SUMS", () => {
  const parsed = parseReleasePayload(SAMPLE_RELEASE);
  assert.equal(parsed.tag, "v2.0.7");
  assert.equal(parsed.version, "2.0.7");
  assert.equal(
    parsed.platforms.windows.url,
    "/dl/v2.0.7/OpenWrt-PINN-Installer-2.0.7-windows-amd64.exe"
  );
  assert.equal(
    parsed.platforms["mac-arm64"].url,
    "/dl/v2.0.7/OpenWrt-PINN-Installer-2.0.7-darwin-arm64.zip"
  );
  assert.equal(
    parsed.platforms["mac-amd64"].url,
    "/dl/v2.0.7/OpenWrt-PINN-Installer-2.0.7-darwin-amd64.zip"
  );
  assert.equal(
    parsed.platforms.android.url,
    "/dl/v2.0.7/OpenWrt-PINN-Installer-2.0.7-android-arm64.apk"
  );
  assert.equal(parsed.platforms.sha256.url, "/dl/v2.0.7/SHA256SUMS");
});

test("GET /dl/latest.json returns normalized JSON with short cache", async () => {
  const req = new Request("https://pinn.luoran.cc/dl/latest.json");
  const resp = await handleRequest(req, {}, null, makeMockFetch());
  assert.equal(resp.status, 200);
  assert.match(resp.headers.get("Cache-Control"), /s-maxage=120/);
  assert.equal(resp.headers.get("Access-Control-Allow-Origin"), "*");
  const data = await resp.json();
  assert.equal(data.tag, "v2.0.7");
  assert.equal(data.platforms.android.size, 8812345);
});

test("GET /dl/windows 302 redirects to versioned asset path", async () => {
  const req = new Request("https://pinn.luoran.cc/dl/windows");
  const resp = await handleRequest(req, {}, null, makeMockFetch());
  assert.equal(resp.status, 302);
  assert.equal(
    resp.headers.get("Location"),
    "/dl/v2.0.7/OpenWrt-PINN-Installer-2.0.7-windows-amd64.exe"
  );
  assert.match(resp.headers.get("Cache-Control"), /max-age=60/);
});

test("GET /dl/v2.0.7/<asset> streams binary with immutable cache and Range support", async () => {
  const req = new Request(
    "https://pinn.luoran.cc/dl/v2.0.7/OpenWrt-PINN-Installer-2.0.7-windows-amd64.exe",
    { headers: { Range: "bytes=0-3" } }
  );
  const resp = await handleRequest(req, {}, null, makeMockFetch());
  assert.equal(resp.status, 206);
  assert.match(resp.headers.get("Cache-Control"), /immutable/);
  assert.equal(resp.headers.get("Content-Range"), "bytes 0-3/19912345");
  assert.equal(
    resp.headers.get("Content-Disposition"),
    'attachment; filename="OpenWrt-PINN-Installer-2.0.7-windows-amd64.exe"'
  );
  const buf = new Uint8Array(await resp.arrayBuffer());
  assert.deepEqual([...buf], [0x4d, 0x5a, 0x90, 0x00]);
});

test("GET /dl/v2.0.7/SHA256SUMS serves inline text/plain", async () => {
  const req = new Request("https://pinn.luoran.cc/dl/v2.0.7/SHA256SUMS");
  const resp = await handleRequest(req, {}, null, makeMockFetch());
  assert.equal(resp.status, 200);
  assert.equal(resp.headers.get("Content-Type"), "text/plain; charset=utf-8");
  assert.equal(resp.headers.get("Content-Disposition"), 'inline; filename="SHA256SUMS"');
});

test("GET /dl/../secret rejects invalid path segments", async () => {
  const req = new Request("https://pinn.luoran.cc/dl/v2.0.7/..%2Fsecret");
  const resp = await handleRequest(req, {}, null, makeMockFetch());
  assert.equal(resp.status, 400);
});

test("GET /dl/ redirects to /download/", async () => {
  const req = new Request("https://pinn.luoran.cc/dl/");
  const resp = await handleRequest(req, {}, null, makeMockFetch());
  assert.equal(resp.status, 302);
  assert.equal(resp.headers.get("Location"), "/download/");
});
