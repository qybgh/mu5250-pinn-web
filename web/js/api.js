// SPDX-License-Identifier: Apache-2.0
/*
 * OpenWrt-PINN Web Console — HTTP/JSON API Client & State Resilience Layer
 *
 * Security & Contract Invariants (work/M3_CONTRACT.md §4):
 * - Cookie Mode: Authorization: PinnCsrf <64hex> on all mutating POST requests.
 * - Memory-token mode: PinnToken credentials survive reloads in this tab only.
 * - Query-secret ban: never sends secrets/tokens/passwords in query parameters.
 * - Mutation CAS: every write carries expected_rev + unique op_id; HTTP 409 enters conflict
 *   state with 1-click reload; network/timeout errors enter unknownWrite reconciliation mode
 *   with ZERO blind POST retry.
 * - Ephemeral secret wiper: auto-clears revealed Wi-Fi QR & SIM/IMEI identity after 15s,
 *   on window blur, tab hidden, or hash route change.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(require("./mock.js"));
  } else {
    root.PinnApi = factory(root.PinnMock);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (PinnMock) {
  "use strict";

  const FORBIDDEN_QUERY_KEYS = new Set([
    "secret", "token", "password", "passwd", "csrf", "session", "key",
  ]);

  let mockServer = null;
  let mockMode = false;
  let mockParams = {};

  const SESSION_KEY = "pinn.web.session";
  const validToken = (value) => typeof value === "string" && /^[a-f0-9]{64}$/i.test(value);
  let cookieCsrf = "";
  let authTransport = typeof window !== "undefined" && window.location?.protocol === "http:"
    ? "memory_token" : "cookie";
  let csrfToken = "";
  let sessionToken = "";
  let authenticated = false;
  let hasCustomPassword = false;
  let recommendedOrigin = "https://pinn.lan:8443";
  let caSha256 = "";

  // Live snapshot & resilience state
  let snapshot = null;
  let lastSnapshotAt = 0;
  let mutating = false;
  let snapshotEpoch = 0;
  let currentRev = 0;
  let conflictActive = false;
  let offlineActive = false;
  let bgSnapshotFailures = 0;
  let unknownWriteOp = null; // { opId, cmd, ts }
  let opCounter = 0;
  let stateListeners = [];

  // Ephemeral secret cleanups (15s / blur / visibility / route change)
  let secretCleanups = new Set();

  function notify() {
    const state = getState();
    for (const fn of stateListeners) {
      try {
        fn(state);
      } catch (_err) {
        // isolate subscriber errors
      }
    }
  }

  function subscribe(fn) {
    stateListeners.push(fn);
    return () => {
      stateListeners = stateListeners.filter((x) => x !== fn);
    };
  }

  function nextOpId(cmd) {
    opCounter += 1;
    const rand = Math.floor(Math.random() * 1e6).toString(36);
    const clean = String(cmd || "op").replace(/[^a-z0-9]/gi, "").slice(0, 12);
    return `w_${clean}_${Date.now().toString(36)}_${opCounter}_${rand}`;
  }

  function assertNoQuerySecrets(url) {
    const idx = String(url || "").indexOf("?");
    if (idx < 0) return;
    const qs = new URLSearchParams(url.slice(idx + 1));
    for (const key of qs.keys()) {
      if (FORBIDDEN_QUERY_KEYS.has(key.toLowerCase())) {
        throw new Error(`query_secret_forbidden:${key}`);
      }
    }
  }

  function restoreSession() {
    if (mockMode || typeof window === "undefined") return;
    try {
      const saved = JSON.parse(window.sessionStorage.getItem(SESSION_KEY));
      if (saved && validToken(saved.sessionToken) && validToken(saved.csrfToken)) {
        sessionToken = saved.sessionToken;
        csrfToken = saved.csrfToken;
        authTransport = "memory_token";
      }
    } catch (_err) {
      // Storage may be blocked or contain invalid JSON.
    }
  }

  function updateTokens(body = {}) {
    const memory = authenticated && authTransport === "memory_token";
    sessionToken = memory ? (body.session_token || sessionToken) : "";
    csrfToken = memory ? (body.csrf_token || "") : "";
    // Cookie sessions still need the server's current CSRF value for writes.
    cookieCsrf = authenticated && authTransport === "cookie" ? (body.csrf_token || "") : "";
    if (mockMode || typeof window === "undefined") return;
    try {
      if (memory && validToken(sessionToken) && validToken(csrfToken)) {
        window.sessionStorage.setItem(SESSION_KEY, JSON.stringify({ sessionToken, csrfToken }));
      } else {
        window.sessionStorage.removeItem(SESSION_KEY);
      }
    } catch (_err) {
      // Keep the current in-memory session usable when storage is unavailable.
    }
  }

  function clearSession() {
    authenticated = false;
    conflictActive = false;
    unknownWriteOp = null;
    updateTokens();
    snapshot = null;
    lastSnapshotAt = 0;
    snapshotEpoch++;
    wipeAllSecrets();
    notify();
  }

  function buildAuthHeaders(method, statusProbe = false) {
    const headers = { Accept: "application/json" };
    if (method !== "GET" && method !== "HEAD") {
      headers["Content-Type"] = "application/json";
    }
    if (authenticated || statusProbe) {
      if (authTransport === "memory_token" && sessionToken && csrfToken) {
        headers.Authorization = `PinnToken ${sessionToken}.${csrfToken}`;
      } else if (authTransport === "cookie" && cookieCsrf && method !== "GET" && method !== "HEAD") {
        headers.Authorization = `PinnCsrf ${cookieCsrf}`;
      }
    }
    return headers;
  }

  async function rawFetch(method, path, body, timeoutMs) {
    assertNoQuerySecrets(path);
    const headers = buildAuthHeaders(method, path === "/api/v1/session/status");

    if (mockMode && mockServer) {
      const res = await mockServer.request(method, path, body, headers);
      if (res.status === 401 && !(path === "/api/v1/session/password" && res.body && res.body.error === "invalid_credentials")) {
        clearSession();
      }
      return res;
    }

    const opts = {
      method,
      headers,
      credentials: authTransport === "cookie" ? "same-origin" : "omit",
      cache: "no-store",
    };
    if (body !== undefined && method !== "GET" && method !== "HEAD") {
      opts.body = JSON.stringify(body);
    }

    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const ms = typeof timeoutMs === "number" && timeoutMs > 0 ? timeoutMs : 30000;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), ms) : null;
    if (ctrl) opts.signal = ctrl.signal;

    try {
      const res = await fetch(path, opts);
      let parsed = null;
      try {
        parsed = await res.json();
      } catch (_e) {
        parsed = { ok: false, error: "invalid_json" };
      }
      if (res.status === 401 && !(path === "/api/v1/session/password" && parsed && parsed.error === "invalid_credentials")) {
        clearSession();
      }
      return { status: res.status, ok: res.ok, body: parsed };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function loadMockScriptLazy() {
    if (PinnMock) return Promise.resolve(PinnMock);
    if (typeof window !== "undefined" && window.PinnMock) {
      PinnMock = window.PinnMock;
      return Promise.resolve(PinnMock);
    }
    if (typeof document === "undefined") return Promise.resolve(null);
    return new Promise((resolve) => {
      const s = document.createElement("script");
      s.src = "./js/mock.js";
      s.async = false;
      s.onload = () => {
        PinnMock = window.PinnMock || null;
        resolve(PinnMock);
      };
      s.onerror = () => resolve(null);
      document.head.appendChild(s);
    });
  }

  let eventsBound = false;

  async function initFromLocation(searchStr) {
    const raw = typeof searchStr === "string"
      ? searchStr
      : (typeof window !== "undefined" && window.location ? window.location.search : "");
    const params = new URLSearchParams(raw);
    const isMock = params.get("mock") === "1" || (typeof window !== "undefined" && window.__PINN_MOCK__ === true);
    mockMode = isMock;
    mockParams = {
      authed: params.get("authed") === "1",
      authMode: params.get("auth_mode") || "cookie",
      scenario: params.get("scenario") || "default",
    };
    if (mockMode) {
      const mod = await loadMockScriptLazy();
      if (mod) mockServer = mod.createMockServer(mockParams);
    }
    if (typeof window !== "undefined" && !eventsBound) {
      eventsBound = true;
      window.addEventListener("blur", wipeAllSecrets);
      window.addEventListener("hashchange", wipeAllSecrets);
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) wipeAllSecrets();
      });
    }
  }

  function registerEphemeralSecret(clearFn, ttlMs) {
    const ms = ttlMs || 15000;
    let cleared = false;
    const wrapped = () => {
      if (cleared) return;
      cleared = true;
      clearTimeout(timer);
      secretCleanups.delete(wrapped);
      try {
        clearFn();
      } catch (_err) {
        // ignore cleanup error
      }
    };
    const timer = setTimeout(wrapped, ms);
    secretCleanups.add(wrapped);
    return wrapped;
  }

  function wipeAllSecrets() {
    for (const fn of Array.from(secretCleanups)) {
      fn();
    }
  }

  async function bootstrapAuth() {
    try {
      restoreSession();
      const res = await rawFetch("GET", "/api/v1/session/status");
      if (res.ok && res.body && res.body.ok) {
        offlineActive = false;
        authTransport = res.body.auth_transport || "cookie";
        authenticated = Boolean(res.body.authenticated);
        hasCustomPassword = Boolean(res.body.has_custom_password);
        recommendedOrigin = res.body.recommended_origin || recommendedOrigin;
        caSha256 = res.body.ca_sha256 || "";
        updateTokens(res.body);
        // In ?mock=1&authed=1&auth_mode=memory_token, bootstrap session token cleanly via demo login
        if (mockMode && mockParams.authed && authTransport === "memory_token" && !sessionToken) {
          await login("pinn-demo");
          return getState();
        }
        if (authenticated) {
          await fetchSnapshot(false);
        }
        notify();
        return getState();
      }
      offlineActive = true;
      notify();
      return getState();
    } catch (_err) {
      offlineActive = true;
      notify();
      return getState();
    }
  }

  async function login(password) {
    try {
      const res = await rawFetch("POST", "/api/v1/session/login", { password: String(password || "") });
      if (res.ok && res.body && res.body.ok) {
        authenticated = true;
        offlineActive = false;
        authTransport = res.body.auth_transport || authTransport;
        updateTokens(res.body);
        hasCustomPassword = Boolean(res.body.has_custom_password);
        await fetchSnapshot(true);
        notify();
        return { ok: true };
      }
      return {
        ok: false,
        status: res.status,
        error: (res.body && res.body.error) || "login_failed",
        retryAfterSec: (res.body && res.body.retry_after_sec) || 0,
      };
    } catch (_err) {
      return { ok: false, status: 0, error: "network_error", retryAfterSec: 0 };
    }
  }

  async function logout() {
    // Capture the request headers before clearing credentials, even if the server stalls.
    const request = authenticated ? rawFetch("POST", "/api/v1/session/logout", {}) : null;
    clearSession();
    if (request) await request.catch(() => {});
  }

  async function changePassword(payload) {
    const res = await rawFetch("POST", "/api/v1/session/password", payload);
    if (res.ok && res.body && res.body.ok) {
      hasCustomPassword = Boolean(res.body.has_custom_password);
      updateTokens(res.body);
      notify();
      return { ok: true, has_custom_password: hasCustomPassword };
    }
    return { ok: false, error: (res.body && res.body.error) || "password_change_failed" };
  }

  async function fetchSnapshot(force) {
    if (!authenticated) return null;
    const epoch = ++snapshotEpoch;
    const url = force ? "/api/v1/snapshot?force=1" : "/api/v1/snapshot";
    try {
      const res = await rawFetch("GET", url);
      if (epoch !== snapshotEpoch) return null;
      if (res.status === 401) {
        return null;
      }
      if (res.ok && res.body && res.body.ok && res.body.data) {
        snapshot = res.body.data;
        lastSnapshotAt = Date.now();
        currentRev = typeof res.body.rev === "number" ? res.body.rev : (snapshot.rev || currentRev);
        bgSnapshotFailures = 0;
        offlineActive = false;
        conflictActive = false;
        notify();
        return snapshot;
      }
      if (res.status === 503) {
        offlineActive = true;
        notify();
      }
      return null;
    } catch (_err) {
      bgSnapshotFailures += 1;
      if (force || bgSnapshotFailures >= 2) {
        offlineActive = true;
        notify();
      }
      return null;
    }
  }

  // Read-only RPC call (no expected_rev; 10s bounded timeout for maintenance.check_update)
  async function rpcRead(cmd, params) {
    const timeoutMs = cmd === "maintenance.check_update" ? 10000 : 30000;
    try {
      const res = await rawFetch("POST", "/api/v1/rpc", {
        cmd,
        id: nextOpId(cmd),
        params: params || {},
      }, timeoutMs);
      if (res.ok && res.body && res.body.ok) {
        bgSnapshotFailures = 0;
        if (offlineActive) {
          offlineActive = false;
          notify();
        }
      }
      return res.body || { ok: false, error: "rpc_failed" };
    } catch (_err) {
      return { ok: false, error: "network_error" };
    }
  }

  // Mutating RPC call (strict snapshot guard + expected_rev + unique op_id, 409 conflict guard, ZERO blind POST retry)
  async function rpcMutate(cmd, params) {
    if (unknownWriteOp) {
      return { ok: false, state: "blocked", error: "reconcile_required" };
    }
    if (!snapshot) {
      return { ok: false, state: "failed", error: "snapshot_not_ready" };
    }
    if (conflictActive) return { ok: false, error: "rev_mismatch" };
    if (mutating) return { ok: false, error: "busy" };
    mutating = true;
    snapshotEpoch++;
    const opId = nextOpId(cmd);
    const payload = {
      cmd,
      id: opId,
      expected_rev: currentRev,
      params: params || {},
    };
    try {
      const res = await rawFetch("POST", "/api/v1/rpc", payload, cmd === "wifi.set_country" ? 60000 : 30000);
      if (res.status === 401) {
        return { ok: false, error: "unauthorized" };
      }
      if (res.status >= 500 || res.body?.state === "unknown" || res.body?.error === "write_outcome_unknown") {
        // HTTP 5xx (incl. 503 agent_unavailable/timeout): write outcome is unknown; forbid blind retry
        offlineActive = true;
        unknownWriteOp = { opId, cmd, ts: Date.now() };
        notify();
        return { ok: false, state: "unknown", error: (res.body && res.body.error) || "write_outcome_unknown", opId };
      }
      if (res.status === 409 || (res.body && res.body.state === "conflict")) {
        conflictActive = true;
        if (res.body && typeof res.body.rev === "number") currentRev = res.body.rev;
        notify();
        return res.body || { ok: false, state: "conflict", error: "rev_mismatch" };
      }
      if (res.ok && res.body && res.body.ok) {
        offlineActive = false;
        conflictActive = false;
        if (typeof res.body.rev === "number") currentRev = res.body.rev;
        if (res.body.data && res.body.data.overview && res.body.data.maintenance) {
          snapshot = res.body.data;
          lastSnapshotAt = Date.now();
        } else if (res.body.state !== "verifying") {
          await fetchSnapshot(true);
        }
        notify();
        return { ...res.body, id: res.body.id || opId };
      }
      return res.body || { ok: false, state: "failed", error: "rpc_failed" };
    } catch (_err) {
      // Network/timeout on write: NEVER blindly retry POST! Mark unknownWrite for read-only reconciliation.
      offlineActive = true;
      unknownWriteOp = { opId, cmd, ts: Date.now() };
      notify();
      return { ok: false, state: "unknown", error: "write_outcome_unknown", opId };
    } finally {
      mutating = false;
    }
  }

  // Read-only reconciliation after unknown write result — returns honest outcome
  async function reconcileUnknownWrite() {
    const pending = unknownWriteOp;
    const snap = await fetchSnapshot(true);
    if (!snap) return { ok: false, outcome: "offline", opInfo: null, snapshot: null };

    let opInfo = null;
    let outcome = "not_recorded";
    let errCode = "";
    if (pending) {
      opInfo = await rpcRead("op.status", { op_id: pending.opId });
      if (unknownWriteOp !== pending || (!opInfo?.ok && opInfo?.error !== "op_not_found"))
        return { ok: false, outcome: "offline" };
      if (opInfo && opInfo.ok && opInfo.data && opInfo.data.state) {
        outcome = opInfo.data.state;
        errCode = opInfo.data.error || "";
      }
    }

    unknownWriteOp = null;
    offlineActive = false;
    notify();
    return { ok: true, outcome, error: errCode, opInfo, snapshot: snap };
  }

  function getDownloadHeaders() {
    return buildAuthHeaders("GET");
  }

  async function downloadDiagArchive(diagId) {
    if (mockMode) return mockServer.downloadDiagArchive(diagId);
    const url = diagId
      ? `/api/v1/diag/download?id=${encodeURIComponent(String(diagId))}`
      : "/api/v1/diag/download";
    assertNoQuerySecrets(url);
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 30000) : null;
    try {
      const res = await fetch(url, {
        method: "GET",
        headers: getDownloadHeaders(),
        credentials: authTransport === "cookie" ? "same-origin" : "omit",
        cache: "no-store",
        signal: ctrl ? ctrl.signal : undefined,
      });
      if (res.status === 401) {
        clearSession();
        return { ok: false, error: "unauthorized" };
      }
      if (!res.ok) {
        let err = "diag_not_ready";
        try {
          const j = await res.json();
          if (j && j.error) err = j.error;
        } catch (_e) {
          // ignore
        }
        return { ok: false, error: err };
      }
      const blob = await res.blob();
      return { ok: true, blob, filename: "pinn-diag-redacted.tar.gz" };
    } catch (_err) {
      return { ok: false, error: "network_error" };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function getState() {
    return {
      mockMode,
      authenticated,
      authTransport,
      hasCustomPassword,
      recommendedOrigin,
      caSha256,
      snapshot,
      lastSnapshotAt,
      mutating,
      rev: currentRev,
      conflictActive,
      offlineActive,
      unknownWriteOp,
    };
  }

  return {
    initFromLocation,
    bootstrapAuth,
    login,
    logout,
    changePassword,
    fetchSnapshot,
    rpcRead,
    rpcMutate,
    reconcileUnknownWrite,
    registerEphemeralSecret,
    wipeAllSecrets,
    downloadDiagArchive,
    subscribe,
    getState,
    _getMockServer: () => mockServer,
  };
});
