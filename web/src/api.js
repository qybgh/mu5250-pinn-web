/* SPDX-License-Identifier: Apache-2.0 */
/* PINN v3 Unified API Client (/cgi-bin/u60-api)
 * - HttpOnly/SameSite=Strict cookie auth + in-memory X-PINN-CSRF header (zero URL query secrets)
 * - config_rev optimistic locking (HTTP 409 conflict guard)
 * - Unknown-write read-only reconciliation (never auto-retries POST)
 * - Ephemeral in-memory reveal_secret cache (15s / navigation / blur auto-clear)
 */
(() => {
  'use strict';

  const API_BASE = '/cgi-bin/u60-api';
  const POLL_INTERVAL_MS = 3000;
  const DEFAULT_TIMEOUT_MS = 12000;
  const SECRET_TTL_MS = 15000;
  const NON_CONFIG_POST_ACTIONS = new Set([
    'login', 'logout', 'reveal_secret', 'luci_sso',
    'diag_ping', 'diag_traceroute', 'at',
    'ota_check', 'ota_mirror_test', 'ota_verify',
    'apk_mirror_speed', 'apk_lock_verify', 'apk_local_preflight', 'apk_sync', 'apk_search',
    'apk_install', 'apk_uninstall',
    'band_scan', 'speedtest_run', 'recovery_drill',
    'neighbors_sweep', 'refresh_ambr', 'time_sync', 'wisp_probe',
    'bark_test', 'bark_push_msg', 'sms_send',
    'voice_dial', 'voice_answer', 'voice_hangup', 'voice_mute', 'voice_dtmf', 'voice_volume', 'voice_divert_vm',
    'reboot', 'poweroff'
  ]);

  const READONLY_POST_PROBES = new Set([
    'logout', 'reveal_secret', 'luci_sso',
    'diag_ping', 'diag_traceroute', 'at',
    'ota_check', 'ota_mirror_test', 'ota_verify',
    'apk_mirror_speed', 'apk_lock_verify', 'apk_local_preflight', 'apk_sync', 'apk_search',
    'band_scan', 'speedtest_run', 'recovery_drill',
    'neighbors_sweep', 'refresh_ambr', 'time_sync', 'wisp_probe'
  ]);

  const ACTION_SLICE_MAP = {
    lan_set: { slice: 'lan', keys: ['lan_get', 'lan'], fallbackAction: 'lan_get' },
    ipv6_set: { slice: 'ipv6', keys: ['ipv6_get', 'ipv6'], fallbackAction: 'ipv6_get' },
    multiwan_set: { slice: 'multiwan', keys: ['multiwan_get', 'multiwan'], fallbackAction: 'multiwan_get' },
    ttl_set: { slice: 'ttl', keys: ['ttl_get', 'ttl', 'multiwan_get', 'multiwan'], fallbackAction: 'ttl_get' },
    firewall_set: { slice: 'firewall', keys: ['firewall_get', 'firewall'], fallbackAction: 'firewall_get' },
    upnp_lease_del: { slice: 'firewall', keys: ['firewall_get', 'firewall'], fallbackAction: 'firewall_get' },
    forward_set: { slice: 'forward', keys: ['forward_get', 'forward'], fallbackAction: 'forward_get' },
    qos_set: { slice: 'qos', keys: ['qos_get', 'qos'], fallbackAction: 'qos_get' },
    tasks_set: { slice: 'tasks', keys: ['tasks_get', 'tasks'], fallbackAction: 'tasks_get' },
    recovery_set: { slice: 'recovery', keys: ['recovery_get', 'recovery'], fallbackAction: 'recovery_get' },
    wifi_set: { slice: 'wifi', keys: ['wifi_status', 'wifi'], fallbackAction: 'wifi_status' },
    wifi_toggle: { slice: 'wifi', keys: ['wifi_status', 'wifi'], fallbackAction: 'wifi_status' },
    wifi_set_idle: { slice: 'wifi', keys: ['wifi_status', 'wifi'], fallbackAction: 'wifi_status' },
    wifi_idle_wake: { slice: 'wifi', keys: ['wifi_status', 'wifi'], fallbackAction: 'wifi_status' },
    repeater_toggle: { slice: 'wifi', keys: ['wifi_status', 'wifi'], fallbackAction: 'wifi_status' },
    repeater_set: { slice: 'wifi', keys: ['wifi_status', 'wifi'], fallbackAction: 'wifi_status' },
    repeater_forget: { slice: 'wifi', keys: ['wifi_status', 'wifi'], fallbackAction: 'wifi_status' },
    repeater_priority: { slice: 'wifi', keys: ['wifi_status', 'wifi'], fallbackAction: 'wifi_status' },
    nfc_set: { slice: 'wifi', keys: ['wifi_status', 'wifi'], fallbackAction: 'wifi_status' },
    wisp_set: { slice: 'wisp', keys: ['wisp_status', 'wisp'], fallbackAction: 'wisp_status' },
    wisp_probe: { slice: 'wisp', keys: ['wisp_status', 'wisp'], fallbackAction: 'wisp_status' },
    access_set: { slice: 'access', keys: ['access_get', 'access'], fallbackAction: 'access_get' },
    client_set: { slice: 'clients', keys: ['clients_get', 'clients'], fallbackAction: 'clients_get' },
    power_set: { slice: 'power', keys: ['power_status', 'power'], fallbackAction: 'power_status' },
    sim_set: { slice: 'sim', keys: ['sim_status', 'sim'], fallbackAction: 'sim_status' },
    set_sim: { slice: 'sim', keys: ['sim_status', 'sim'], fallbackAction: 'sim_status' },
    apn_set: { slice: 'apn', keys: ['apn_get', 'apn'], fallbackAction: 'apn_get' },
    roaming_set: { slice: 'roaming', keys: ['roaming_get', 'roaming'], fallbackAction: 'roaming_get' },
    hst_set: { slice: 'hst', keys: ['hst_status', 'hst'], fallbackAction: 'hst_status' },
    hst_preset: { slice: 'hst', keys: ['hst_status', 'hst'], fallbackAction: 'hst_status' },
    band_set: { slice: 'hst', keys: ['hst_status', 'hst'], fallbackAction: 'hst_status' },
    band_preset: { slice: 'hst', keys: ['hst_status', 'hst'], fallbackAction: 'hst_status' },
    band_undo: { slice: 'hst', keys: ['hst_status', 'hst'], fallbackAction: 'hst_status' },
    band_lock: { slice: 'hst', keys: ['hst_status', 'hst'], fallbackAction: 'hst_status' },
    traffic_set: { slice: 'traffic', keys: ['traffic_get', 'traffic'], fallbackAction: 'traffic_get' },
    notifs_sync: { slice: 'notifs', keys: ['notifs_get', 'notifs'], fallbackAction: 'notifs_get' },
    notifs_set: { slice: 'notifs', keys: ['notifs_get', 'notifs'], fallbackAction: 'notifs_get' },
    bark_set: { slice: 'bark', keys: ['bark_status', 'bark'], fallbackAction: 'bark_status' },
    voice_set: { slice: 'voice', keys: ['voice_status', 'voice'], fallbackAction: 'voice_status' },
    sip_set: { slice: 'voice', keys: ['voice_status', 'voice'], fallbackAction: 'voice_status' },
    voice_dial: { slice: 'voice', keys: ['voice_status', 'voice'], fallbackAction: 'voice_status' },
    voice_answer: { slice: 'voice', keys: ['voice_status', 'voice'], fallbackAction: 'voice_status' },
    voice_hangup: { slice: 'voice', keys: ['voice_status', 'voice'], fallbackAction: 'voice_status' },
    voice_mute: { slice: 'voice', keys: ['voice_status', 'voice'], fallbackAction: 'voice_status' },
    vm_greeting: { slice: 'voice', keys: ['voice_status', 'voice'], fallbackAction: 'voice_status' },
    vm_delete: { slice: 'voice', keys: ['voice_status', 'voice'], fallbackAction: 'voice_status' },
    contacts_add: { slice: 'contacts', keys: ['contacts_get', 'contacts'], fallbackAction: 'contacts_list' },
    contacts_delete: { slice: 'contacts', keys: ['contacts_get', 'contacts'], fallbackAction: 'contacts_list' },
    sms_send: { slice: 'sms', keys: ['sms_list', 'sms'], fallbackAction: 'sms_list' },
    sms_read: { slice: 'sms', keys: ['sms_list', 'sms'], fallbackAction: 'sms_list' },
    sms_delete: { slice: 'sms', keys: ['sms_list', 'sms'], fallbackAction: 'sms_list' },
    usb_set: { slice: 'usb', keys: ['usb_get', 'usb'], fallbackAction: 'usb_get' },
    screen_set: { slice: 'screen', keys: ['screen_get', 'screen'], fallbackAction: 'screen_get' },
    perf_set: { slice: 'perf', keys: ['perf_get', 'perf'], fallbackAction: 'perf_get' },
    ota_set: { slice: 'ota', keys: ['ota_status', 'ota'], fallbackAction: 'ota_status' },
    ota_apply: { slice: 'ota', keys: ['ota_status', 'ota'], fallbackAction: 'ota_status' },
    ota_rollback: { slice: 'ota', keys: ['ota_status', 'ota'], fallbackAction: 'ota_status' },
    return_stock: { slice: 'boot', keys: ['boot_status', 'boot'], fallbackAction: 'boot_status' },
    apk_sources_set: { slice: 'apk_sources', keys: ['apk_sources_get', 'apk_sources'], fallbackAction: 'apk_sources_get' },
    prefs_set: { slice: 'prefs', keys: ['prefs_get', 'prefs'], fallbackAction: 'prefs_get' },
    account_set: { slice: 'account', keys: ['account_get', 'account'], fallbackAction: 'account_get' },
    account_passwd: { slice: 'account', keys: ['account_get', 'account'], fallbackAction: 'account_get' },
    account_ssh_set: { slice: 'account', keys: ['account_get', 'account'], fallbackAction: 'account_get' },
    ssh_keys_add: { slice: 'ssh_keys', keys: ['ssh_keys_get', 'ssh_keys'], fallbackAction: 'ssh_keys_get' },
    ssh_keys_del: { slice: 'ssh_keys', keys: ['ssh_keys_get', 'ssh_keys'], fallbackAction: 'ssh_keys_get' },
    ca_ensure: { slice: 'ca', keys: ['ca_status', 'ca'], fallbackAction: 'ca_status' },
    time_sync: { slice: 'time', keys: ['time_status', 'time'], fallbackAction: 'time_status' },
    cell_lock: { slice: 'neighbors', keys: ['neighbors'], fallbackAction: 'neighbors' },
    band_scan: { slice: 'neighbors', keys: ['neighbors'], fallbackAction: 'neighbors' },
    neighbors_sweep: { slice: 'neighbors', keys: ['neighbors'], fallbackAction: 'neighbors' }
  };

  function getSliceSpecForAction(action) {
    const act = String(action || '');
    return ACTION_SLICE_MAP[act] || null;
  }

  function getSliceSpecByName(slice) {
    const s = String(slice || '');
    if (!s) return null;
    for (const spec of Object.values(ACTION_SLICE_MAP)) {
      if (spec.slice === s) return spec;
    }
    return null;
  }

  function hasSliceInBundle(bundle, spec) {
    if (!spec || !bundle || typeof bundle !== 'object') return false;
    return spec.keys.some(k => {
      const v = bundle[k];
      return Boolean(v && typeof v === 'object' && !Array.isArray(v));
    });
  }

  function isSliceOkInBundle(bundle, spec) {
    if (!spec) return true;
    if (!bundle || typeof bundle !== 'object') return false;
    let sawExplicitOk = false;
    for (const k of spec.keys) {
      const v = bundle[k];
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        if (v.ok === false) return false;
        if (v.ok === true) sawExplicitOk = true;
      }
    }
    return sawExplicitOk;
  }

  function buildUrl(action, params) {
    const qs = new URLSearchParams();
    qs.set('action', String(action || 'status'));
    if (params && typeof params === 'object') {
      for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== null && v !== '') {
          // Enforce zero URL query secrets on client side as well
          const lk = k.toLowerCase();
          if (['secret', 'token', 'session', 'sid', 'sysauth', 'csrf', 'password', 'passwd', 'auth'].includes(lk)) {
            continue;
          }
          qs.set(k, String(v));
        }
      }
    }
    return API_BASE + '?' + qs.toString();
  }

  function create(hooks = {}) {
    let csrfToken = '';
    let currentRev = 0;
    let revEpoch = 0;
    let authenticated = false;
    let reconciling = false;
    let offline = false;
    let pollTimer = null;
    let reconcileTimer = null;
    let reconcilePromise = null;
    let reconcileAction = '';
    let reconcileSlice = '';
    let inFlightGet = false;
    let inFlightMutations = 0;
    let lockoutUntil = 0;

    // Ephemeral unmasked secrets (auto-cleared on 15s / navigation / blur)
    const revealedSecrets = new Map();
    const secretTimers = new Map();

    const emitState = () => {
      hooks.onTransportChange?.({
        authenticated,
        reconciling,
        offline,
        currentRev,
        lockoutUntil
      });
    };

    function clearSecret(field) {
      if (secretTimers.has(field)) {
        clearTimeout(secretTimers.get(field));
        secretTimers.delete(field);
      }
      if (revealedSecrets.has(field)) {
        revealedSecrets.delete(field);
        hooks.onSecretsChanged?.();
      }
    }

    function clearAllSecrets() {
      for (const t of secretTimers.values()) clearTimeout(t);
      secretTimers.clear();
      if (revealedSecrets.size > 0) {
        revealedSecrets.clear();
        hooks.onSecretsChanged?.();
      }
    }

    function storeSecret(field, value) {
      clearSecret(field);
      revealedSecrets.set(field, String(value ?? ''));
      const timer = setTimeout(() => clearSecret(field), SECRET_TTL_MS);
      secretTimers.set(field, timer);
      hooks.onSecretsChanged?.();
    }

    window.addEventListener('blur', () => clearAllSecrets());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        clearAllSecrets();
      } else if (document.visibilityState === 'visible' && authenticated) {
        if (!reconciling) pollOnce();
      }
    });

    function updateMetaFromPayload(data, metaCtx = {}) {
      if (!data || typeof data !== 'object') return;
      if (metaCtx.epoch !== undefined && metaCtx.epoch !== revEpoch) return;
      if (typeof data.csrf_token === 'string' && data.csrf_token.length > 0) {
        csrfToken = data.csrf_token;
      }
      const rev = Number(data.config_rev ?? data.current_rev ?? data.rev);
      if (Number.isInteger(rev) && rev >= 1) {
        if (metaCtx.allowReset || rev > currentRev) {
          currentRev = rev;
        }
      }
    }

    async function rawFetch(url, fetchOpts = {}, timeoutMs = DEFAULT_TIMEOUT_MS) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const extSignal = fetchOpts.signal;
      const onExtAbort = () => controller.abort();
      if (extSignal) {
        if (extSignal.aborted) controller.abort();
        else extSignal.addEventListener('abort', onExtAbort, { once: true });
      }
      try {
        const res = await fetch(url, {
          credentials: 'same-origin',
          cache: 'no-store',
          ...fetchOpts,
          signal: controller.signal
        });
        const ctype = (res.headers.get('content-type') || '').toLowerCase();
        let data = null;
        if (ctype.includes('application/json') || ctype.includes('text/json') || !ctype) {
          const txt = await res.text();
          if (txt && txt.trim().startsWith('{')) {
            try {
              data = JSON.parse(txt);
            } catch {
              data = Object.defineProperty({ ok: false, raw: txt }, '__nonJson', { value: true });
            }
          } else if (txt) {
            data = Object.defineProperty({ ok: res.ok, raw: txt }, '__nonJson', { value: true });
          }
        }
        return { res, data };
      } finally {
        clearTimeout(timer);
        if (extSignal) extSignal.removeEventListener('abort', onExtAbort);
      }
    }

    function handleAuthLock(reason) {
      revEpoch += 1;
      currentRev = 0;
      authenticated = false;
      csrfToken = '';
      reconciling = false;
      reconcileAction = '';
      reconcileSlice = '';
      if (reconcileTimer) {
        clearInterval(reconcileTimer);
        reconcileTimer = null;
      }
      reconcilePromise = null;
      stopPolling();
      clearAllSecrets();
      emitState();
      hooks.onAuthRequired?.(reason);
    }

    async function get(action, params = {}, opts = {}) {
      const url = buildUrl(action, params);
      const reqEpoch = revEpoch;
      try {
        const { res, data } = await rawFetch(
          url,
          { method: 'GET', ...(opts.signal ? { signal: opts.signal } : {}) },
          opts.timeoutMs || DEFAULT_TIMEOUT_MS
        );
        if (!reconciling) offline = false;
        if (res.status === 401) {
          handleAuthLock(data?.error || 'auth_required');
          return { ok: false, status: 401, authRequired: true, data };
        }
        updateMetaFromPayload(data, { epoch: reqEpoch });
        emitState();
        if (!res.ok || (data && data.ok === false)) {
          return {
            ok: false,
            status: res.status,
            data,
            error: data?.error || data?.message || data?.detail || (res.ok ? 'request_failed' : ('HTTP ' + res.status))
          };
        }
        return { ok: true, status: res.status, data: data || {} };
      } catch (err) {
        if (opts.signal?.aborted) {
          return { ok: false, status: 0, aborted: true, error: 'aborted' };
        }
        if (!opts.ignoreOfflineOnError) {
          offline = true;
          emitState();
        }
        return { ok: false, status: 0, networkError: true, error: err?.name === 'AbortError' ? 'timeout' : 'network_error' };
      }
    }

    async function reconcileNow(failedAction) {
      if (reconcilePromise) return reconcilePromise;
      const targetAction = failedAction || reconcileAction;
      const targetSpec = getSliceSpecForAction(targetAction) || getSliceSpecByName(reconcileSlice);
      const targetSlice = (targetSpec && targetSpec.slice) || reconcileSlice || '';
      reconcilePromise = (async () => {
        const probe = await get('status', {}, { timeoutMs: 5000 });
        if (!probe.ok) return false;
        const fresh = await bootstrap({
          reconcileAction: targetAction,
          reconcileSlice: targetSlice,
          fromReconcile: true
        });
        if (!fresh || !fresh.ok || (typeof hooks.onBootstrap === 'function' && fresh.hookOk !== true)) {
          reconciling = true;
          offline = true;
          emitState();
          return false;
        }
        if (reconcileTimer) {
          clearInterval(reconcileTimer);
          reconcileTimer = null;
        }
        reconciling = false;
        offline = false;
        reconcileAction = '';
        reconcileSlice = '';
        emitState();
        hooks.onReconcileRecovered?.({
          failedAction: targetAction,
          reconcileSlice: targetSlice,
          status: probe.data,
          bootstrap: fresh
        });
        return true;
      })();
      try {
        return await reconcilePromise;
      } finally {
        reconcilePromise = null;
      }
    }

    function startReconcileLoop(failedAction) {
      if (failedAction) {
        reconcileAction = failedAction;
        const spec = getSliceSpecForAction(failedAction);
        reconcileSlice = spec ? spec.slice : '';
      }
      reconciling = true;
      offline = true;
      emitState();
      hooks.onReconcileStart?.(reconcileAction);
      if (reconcileTimer) return;
      reconcileTimer = setInterval(() => {
        reconcileNow(reconcileAction);
      }, 2000);
    }

    async function post(action, payload = {}, opts = {}) {
      if (reconciling && !opts.allowDuringReconcile) {
        return {
          ok: false,
          status: 0,
          reconciling: true,
          error: 'reconcile_in_progress'
        };
      }
      const url = buildUrl(action, opts.queryParams || {});
      const bodyObj = { ...(payload || {}) };
      const isConfigMutation = !NON_CONFIG_POST_ACTIONS.has(String(action || ''));
      const explicitRev = Number(opts.expectedRev ?? bodyObj.expected_rev);
      if (action !== 'login' && action !== 'logout' && action !== 'reveal_secret') {
        if (Number.isInteger(explicitRev) && explicitRev >= 1) {
          bodyObj.expected_rev = explicitRev;
        } else if ((isConfigMutation || opts.attachRev !== false) && currentRev >= 1 && bodyObj.expected_rev == null) {
          bodyObj.expected_rev = currentRev;
        }
      }
      const headers = {
        'Content-Type': 'application/json'
      };
      if (csrfToken) {
        headers['X-PINN-CSRF'] = csrfToken;
        headers['Authorization'] = 'PinnCsrf ' + csrfToken;
      } else {
        headers['X-PINN-CSRF'] = '1';
      }

      // Mutating POSTs MUST NEVER be auto-retried on unknown network failure or timeout.
      const reqEpoch = revEpoch;
      inFlightMutations += 1;
      try {
        const { res, data } = await rawFetch(
          url,
          { method: 'POST', headers, body: JSON.stringify(bodyObj) },
          opts.timeoutMs || DEFAULT_TIMEOUT_MS
        );
        if (!reconciling) offline = false;

        if (res.status === 401 && action !== 'login') {
          handleAuthLock(data?.error || 'auth_required');
          return { ok: false, status: 401, authRequired: true, data };
        }

        if (res.status === 413) {
          const isEn = (document.documentElement.lang || '').toLowerCase().startsWith('en');
          const msg = isEn
            ? 'Request payload too large (HTTP 413, max 512 KiB). Reduce payload size and try again.'
            : '请求内容过大（HTTP 413，单次提交上限 512 KiB），请精简后重试。';
          return {
            ok: false,
            status: 413,
            payloadTooLarge: true,
            data,
            error: msg
          };
        }

        if (res.status === 429) {
          const retrySec = Number(data?.retry_after || 60);
          lockoutUntil = Date.now() + retrySec * 1000;
          emitState();
          return { ok: false, status: 429, rateLimited: true, retryAfter: retrySec, data, error: data?.error || 'rate_limited' };
        }

        if ((res.status === 409 && data?.error !== 'rf_busy' && data?.error !== 'port_conflict') || (data?.conflict === true && data?.error !== 'port_conflict')) {
          const serverRev = Number(data?.current_rev || 0);
          if (reqEpoch === revEpoch && serverRev > currentRev) currentRev = serverRev;
          emitState();
          hooks.onConflict?.({
            action,
            currentRev: serverRev || currentRev,
            error: data?.error || 'config_revision_conflict',
            data
          });
          return { ok: false, status: 409, conflict: true, currentRev: serverRev || currentRev, data };
        }

        updateMetaFromPayload(data, { epoch: reqEpoch });
        emitState();

        const isValidJsonAck = Boolean(data && typeof data === 'object' && !data.__nonJson && data.ok === true);
        if (!res.ok || !isValidJsonAck) {
          const invalidAck200 = Boolean(res.ok && !isValidJsonAck);
          const isUntrackedOrUnknown = Boolean(
            data?.applied_with_untracked_rev === true ||
            data?.state === 'unknown' ||
            data?.rollback_failed === true ||
            invalidAck200
          );
          if (isUntrackedOrUnknown && action !== 'login' && !opts.noReconcile) {
            startReconcileLoop(action);
          }
          return {
            ok: false,
            status: res.status,
            unknownOutcome: isUntrackedOrUnknown,
            appliedWithUntrackedRev: Boolean(data?.applied_with_untracked_rev),
            rollbackFailed: Boolean(data?.rollback_failed),
            data,
            error: data?.error || data?.message || data?.detail || (invalidAck200 ? 'invalid_response_unknown' : (res.ok ? 'request_failed' : ('HTTP ' + res.status)))
          };
        }
        return { ok: true, status: res.status, data };
      } catch (err) {
        if (action === 'login' || READONLY_POST_PROBES.has(action)) {
          return {
            ok: false,
            status: 0,
            unknownOutcome: false,
            error: err?.name === 'AbortError' ? 'timeout' : 'network_error'
          };
        }
        // Network error or timeout during mutating POST: outcome is UNKNOWN.
        // Never retry automatically; enter read-only reconciliation unless caller handles its own reconciliation.
        if (!opts.noReconcile) {
          startReconcileLoop(action);
        }
        return {
          ok: false,
          status: 0,
          unknownOutcome: true,
          error: err?.name === 'AbortError' ? 'write_timeout_unknown' : 'write_network_unknown'
        };
      } finally {
        inFlightMutations = Math.max(0, inFlightMutations - 1);
      }
    }

    async function uploadApk(action, fileBlob, queryParams = {}, opts = {}) {
      if (reconciling && !opts.allowDuringReconcile) {
        return { ok: false, status: 0, reconciling: true, error: 'reconcile_in_progress' };
      }
      const maxBytes = Number(opts.maxBytes || 33554432);
      if (!fileBlob || !Number(fileBlob.size)) {
        return { ok: false, status: 400, error: 'missing_file' };
      }
      if (Number(fileBlob.size) > maxBytes) {
        return { ok: false, status: 413, payloadTooLarge: true, error: maxBytes > 33554432 ? 'File exceeds upload size limit' : 'APK file exceeds 32 MiB limit' };
      }
      const url = buildUrl(action, queryParams);
      const headers = { 'Content-Type': 'application/octet-stream' };
      if (csrfToken) {
        headers['X-PINN-CSRF'] = csrfToken;
        headers['Authorization'] = 'PinnCsrf ' + csrfToken;
      } else {
        headers['X-PINN-CSRF'] = '1';
      }
      if (opts.headers && typeof opts.headers === 'object') {
        Object.assign(headers, opts.headers);
      }
      const reqEpoch = revEpoch;
      inFlightMutations += 1;
      try {
        const { res, data } = await rawFetch(
          url,
          { method: 'POST', headers, body: fileBlob },
          opts.timeoutMs || 60000
        );
        if (!reconciling) offline = false;
        if (res.status === 401) {
          handleAuthLock(data?.error || 'auth_required');
          return { ok: false, status: 401, authRequired: true, data };
        }
        if (res.status === 413) {
          return { ok: false, status: 413, payloadTooLarge: true, data, error: data?.detail || data?.error || 'payload_too_large' };
        }
        updateMetaFromPayload(data, { epoch: reqEpoch });
        emitState();
        if (!res.ok || !data || data.ok !== true) {
          return {
            ok: false,
            status: res.status,
            data,
            error: data?.error || data?.detail || ('HTTP ' + res.status)
          };
        }
        return { ok: true, status: res.status, data };
      } catch (err) {
        return {
          ok: false,
          status: 0,
          error: err?.name === 'AbortError' ? 'write_timeout_unknown' : 'write_network_unknown'
        };
      } finally {
        inFlightMutations = Math.max(0, inFlightMutations - 1);
      }
    }

    async function login(password) {
      const res = await post('login', { username: 'root', password: String(password || '') }, {
        attachRev: false,
        noReconcile: true,
        allowDuringReconcile: true
      });
      if (res.ok) {
        revEpoch += 1;
        currentRev = 0;
        authenticated = true;
        lockoutUntil = 0;
        reconciling = false;
        offline = false;
        reconcileAction = '';
        reconcileSlice = '';
        if (reconcileTimer) {
          clearInterval(reconcileTimer);
          reconcileTimer = null;
        }
        reconcilePromise = null;
        updateMetaFromPayload(res.data, { epoch: revEpoch, allowReset: true });
        emitState();
      }
      return res;
    }

    async function logout() {
      const res = await post('logout', {}, { attachRev: false, noReconcile: true, allowDuringReconcile: true });
      handleAuthLock('logged_out');
      return res;
    }

    async function checkAuthStatus() {
      const r = await get('auth_status');
      if (r.ok && r.data) {
        if (r.data.authenticated === false) {
          handleAuthLock('auth_required');
          return { authenticated: false };
        }
        authenticated = true;
        updateMetaFromPayload(r.data);
        emitState();
        return { authenticated: true, data: r.data };
      }
      if (r.status === 401) {
        return { authenticated: false };
      }
      // Graceful compatibility if backend returns 400 unknown action: auth_status
      if (r.status === 400 && String(r.error || '').includes('unknown action')) {
        const probe = await get('status');
        if (probe.ok) {
          authenticated = true;
          updateMetaFromPayload(probe.data);
          emitState();
          return { authenticated: true, data: probe.data };
        }
        if (probe.status === 401) return { authenticated: false };
      }
      if (r.networkError) {
        return { authenticated: false, networkError: true };
      }
      return { authenticated: false };
    }

    async function bootstrap(opts = {}) {
      const targetAction = String(opts.reconcileAction || '');
      const targetSpec = getSliceSpecForAction(targetAction) || getSliceSpecByName(opts.reconcileSlice);
      const targetSlice = (targetSpec && targetSpec.slice) || String(opts.reconcileSlice || '');
      const b = await get('bootstrap');
      if (b.ok && b.data && typeof b.data === 'object' && !('raw' in b.data) && b.data.ok === true && b.data.status) {
        if (targetSpec) {
          if (!hasSliceInBundle(b.data, targetSpec)) {
            const sr = await get(targetSpec.fallbackAction, {}, { timeoutMs: 5000 });
            if (!sr.ok || !sr.data || typeof sr.data !== 'object' || 'raw' in sr.data || sr.data.ok !== true) {
              return { ok: false, error: 'slice_readback_failed', slice: targetSlice };
            }
            b.data[targetSpec.keys[0]] = sr.data;
            if (targetSpec.keys[1]) b.data[targetSpec.keys[1]] = sr.data;
          } else if (!isSliceOkInBundle(b.data, targetSpec)) {
            return { ok: false, error: 'slice_readback_failed', slice: targetSlice };
          }
        }
        const hookOut = typeof hooks.onBootstrap === 'function'
          ? await hooks.onBootstrap(b.data, {
              reconcileAction: targetAction,
              reconcileSlice: targetSlice,
              fromReconcile: Boolean(opts.fromReconcile)
            })
          : { ok: true };
        const hookOk = Boolean(hookOut && typeof hookOut === 'object' && hookOut.ok === true);
        if (opts.fromReconcile && typeof hooks.onBootstrap === 'function' && !hookOk) {
          return {
            ok: false,
            hookOk: false,
            error: (hookOut && hookOut.error) || 'bootstrap_hook_failed',
            data: b.data
          };
        }
        return { ok: true, hookOk, data: b.data };
      }
      // Graceful fallback aggregation if backend does not yet provide single-shot bootstrap
      const [statusR, concR, lanR, powerR, simR, hstR, ttlR, wispR, timeR, notifsR, wifiR, voiceR, smsR, barkR, trafficR, apnR, caR, speedR] =
        await Promise.all([
          get('status'),
          get('conclusion'),
          get('lan_get'),
          get('power_status'),
          get('sim_status'),
          get('hst_status'),
          get('ttl_get'),
          get('wisp_status'),
          get('time_status'),
          get('notifs_get'),
          get('wifi_status'),
          get('voice_status'),
          get('sms_list'),
          get('bark_status'),
          get('traffic_get'),
          get('apn_get'),
          get('ca_status'),
          get('speedtest_get')
        ]);

      if (statusR.status === 401) return { ok: false, authRequired: true };
      if (!statusR.ok) return { ok: false, error: statusR.error || 'bootstrap_failed' };
      const bundle = {
        ok: true,
        config_rev: currentRev,
        status: statusR.ok ? statusR.data : null,
        conclusion: concR.ok ? concR.data : (statusR.data?.conclusion || null),
        lan: lanR.ok ? lanR.data : { ok: false },
        lan_get: lanR.ok ? lanR.data : { ok: false },
        power: powerR.ok ? powerR.data : { ok: false },
        power_status: powerR.ok ? powerR.data : { ok: false },
        sim: simR.ok ? simR.data : { ok: false },
        sim_status: simR.ok ? simR.data : { ok: false },
        hst: hstR.ok ? hstR.data : { ok: false },
        hst_status: hstR.ok ? hstR.data : { ok: false },
        ttl: ttlR.ok ? ttlR.data : { ok: false },
        ttl_get: ttlR.ok ? ttlR.data : { ok: false },
        wisp: wispR.ok ? wispR.data : { ok: false },
        wisp_status: wispR.ok ? wispR.data : { ok: false },
        time: timeR.ok ? timeR.data : { ok: false },
        time_status: timeR.ok ? timeR.data : { ok: false },
        notifs: notifsR.ok ? notifsR.data : { ok: false },
        notifs_get: notifsR.ok ? notifsR.data : { ok: false },
        wifi: wifiR.ok ? wifiR.data : { ok: false },
        wifi_status: wifiR.ok ? wifiR.data : { ok: false },
        voice: voiceR.ok ? voiceR.data : { ok: false },
        voice_status: voiceR.ok ? voiceR.data : { ok: false },
        sms: smsR.ok ? smsR.data : { ok: false },
        sms_list: smsR.ok ? smsR.data : { ok: false },
        bark: barkR.ok ? barkR.data : { ok: false },
        bark_status: barkR.ok ? barkR.data : { ok: false },
        traffic: trafficR.ok ? trafficR.data : { ok: false },
        traffic_get: trafficR.ok ? trafficR.data : { ok: false },
        apn: apnR.ok ? apnR.data : { ok: false },
        apn_get: apnR.ok ? apnR.data : { ok: false },
        ca: caR.ok ? caR.data : { ok: false },
        ca_status: caR.ok ? caR.data : { ok: false },
        speedtest: speedR.ok ? speedR.data : { ok: false },
        speedtest_status: speedR.ok ? speedR.data : { ok: false }
      };
      if (b.ok && b.data && typeof b.data === 'object' && !('raw' in b.data)) {
        Object.assign(bundle, b.data);
      }
      if (targetSpec) {
        if (!hasSliceInBundle(bundle, targetSpec)) {
          const sr = await get(targetSpec.fallbackAction, {}, { timeoutMs: 5000 });
          if (!sr.ok || !sr.data || typeof sr.data !== 'object' || 'raw' in sr.data || sr.data.ok !== true) {
            return { ok: false, error: 'slice_readback_failed', slice: targetSlice };
          }
          bundle[targetSpec.keys[0]] = sr.data;
          if (targetSpec.keys[1]) bundle[targetSpec.keys[1]] = sr.data;
        } else if (!isSliceOkInBundle(bundle, targetSpec)) {
          return { ok: false, error: 'slice_readback_failed', slice: targetSlice };
        }
      }
      const hookOut = typeof hooks.onBootstrap === 'function'
        ? await hooks.onBootstrap(bundle, {
            reconcileAction: targetAction,
            reconcileSlice: targetSlice,
            fromReconcile: Boolean(opts.fromReconcile)
          })
        : { ok: true };
      const hookOk = Boolean(hookOut && typeof hookOut === 'object' && hookOut.ok === true);
      if (opts.fromReconcile && typeof hooks.onBootstrap === 'function' && !hookOk) {
        return {
          ok: false,
          hookOk: false,
          error: (hookOut && hookOut.error) || 'bootstrap_hook_failed',
          data: bundle
        };
      }
      return { ok: true, hookOk, data: bundle };
    }

    async function pollOnce() {
      if (!authenticated || reconciling || inFlightGet || inFlightMutations > 0 || document.visibilityState !== 'visible') return;
      inFlightGet = true;
      try {
        const res = await get('status', {}, { timeoutMs: 5000 });
        if (res.ok) {
          hooks.onStatusPoll?.(res.data);
          const extraActions = hooks.getActiveSectionActions?.() || [];
          if (extraActions.length) {
            const extras = {};
            await Promise.all(extraActions.map(async act => {
              const r = await get(act, {}, { timeoutMs: 5000, ignoreOfflineOnError: true });
              if (r.ok) extras[act] = r.data;
            }));
            if (Object.keys(extras).length) {
              hooks.onSectionPoll?.(extras);
            }
          }
        } else if (res.networkError) {
          hooks.onPollError?.(res);
        }
      } finally {
        inFlightGet = false;
      }
    }

    function startPolling() {
      if (pollTimer) return;
      pollTimer = setInterval(() => {
        if (document.visibilityState === 'visible') pollOnce();
      }, POLL_INTERVAL_MS);
    }

    function stopPolling() {
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
    }

    async function revealSecret(field, cacheKey = field) {
      if (revealedSecrets.has(cacheKey)) {
        clearSecret(cacheKey);
        return { ok: true, revealed: false };
      }
      const res = await post('reveal_secret', { field }, { attachRev: false, noReconcile: true });
      if (res.ok && res.data && res.data.value !== undefined) {
        storeSecret(cacheKey, res.data.value);
        return { ok: true, revealed: true, value: res.data.value };
      }
      return res;
    }

    async function uploadOtaVerify(archiveBlob, sigB64 = '', queryParams = {}, opts = {}) {
      const hdrs = sigB64 ? { 'X-Pinn-Ota-Sig-B64': String(sigB64) } : {};
      const qp = { upload: '1', filename: String(archiveBlob?.name || queryParams.filename || 'bundle.tar.gz'), ...queryParams };
      if (sigB64) qp.sig_b64 = String(sigB64);
      return uploadApk(
        'ota_verify',
        archiveBlob,
        qp,
        { maxBytes: 268435456, timeoutMs: 180000, headers: hdrs, ...opts }
      );
    }

    return {
      buildUrl,
      get,
      post,
      uploadApk,
      uploadOtaVerify,
      login,
      logout,
      checkAuthStatus,
      bootstrap,
      pollOnce,
      startPolling,
      stopPolling,
      revealSecret,
      clearSecret,
      clearAllSecrets,
      getRevealedSecret: key => revealedSecrets.get(key),
      hasRevealedSecret: key => revealedSecrets.has(key),
      isAuthenticated: () => authenticated,
      isReconciling: () => reconciling,
      getReconcileSlice: () => reconcileSlice,
      isOffline: () => offline,
      getRev: () => currentRev,
      getLockoutUntil: () => lockoutUntil
    };
  }

  window.PinnApi = { create, buildUrl };
})();
