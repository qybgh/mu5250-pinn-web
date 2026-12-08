/* SPDX-License-Identifier: Apache-2.0 */
/* PINN v3 5G VoNR WebAudio / WebSocket Voice Client & HTTPS/Root CA Wizard */
(() => {
  'use strict';

  const TARGET_RATE = 8000;
  const FRAME_SAMPLES = 160; // 20 ms @ 8 kHz

  function create(deps) {
    const { api, esc, icon, maskedValue, t, ui, toast, onStateChange } = deps;

    let ws = null;
    let audioCtx = null;
    let micStream = null;
    let micSource = null;
    let procNode = null;
    let gainNode = null;
    let nextPlayTime = 0;
    let uplinkQueue = [];
    let micPermission = 'unknown'; // 'granted' | 'prompt' | 'denied' | 'insecure' | 'unavailable' | 'unknown'
    let wsConnected = false;
    let muted = false;
    let volume = 85;
    let switchingHttps = false;

    async function refreshMicPermission() {
      if (!window.isSecureContext || location.protocol !== 'https:') {
        micPermission = 'insecure';
        return micPermission;
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        micPermission = 'unavailable';
        return micPermission;
      }
      if (navigator.permissions && navigator.permissions.query) {
        try {
          const st = await navigator.permissions.query({ name: 'microphone' });
          micPermission = st.state || 'prompt';
          st.onchange = () => {
            micPermission = st.state || 'prompt';
            onStateChange?.();
          };
          return micPermission;
        } catch {
          micPermission = micStream ? 'granted' : 'prompt';
          return micPermission;
        }
      }
      micPermission = micStream ? 'granted' : 'prompt';
      return micPermission;
    }

    function downsampleToInt16(floatSamples, srcRate) {
      if (srcRate === TARGET_RATE) {
        const out = new Int16Array(floatSamples.length);
        for (let i = 0; i < floatSamples.length; i++) {
          const s = Math.max(-1, Math.min(1, floatSamples[i]));
          out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
        }
        return out;
      }
      const ratio = srcRate / TARGET_RATE;
      const outLen = Math.floor(floatSamples.length / ratio);
      const out = new Int16Array(outLen);
      for (let i = 0; i < outLen; i++) {
        const start = Math.floor(i * ratio);
        const end = Math.min(floatSamples.length, Math.floor((i + 1) * ratio));
        let sum = 0;
        let cnt = 0;
        for (let j = start; j < end; j++) {
          sum += floatSamples[j];
          cnt++;
        }
        const avg = cnt > 0 ? sum / cnt : 0;
        const s = Math.max(-1, Math.min(1, avg));
        out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
      }
      return out;
    }

    function playPcmFrame(arrayBuf) {
      if (!audioCtx || audioCtx.state === 'closed') return;
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      const int16 = new Int16Array(arrayBuf);
      if (int16.length === 0) return;
      const buf = audioCtx.createBuffer(1, int16.length, TARGET_RATE);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < int16.length; i++) {
        ch[i] = int16[i] / 32768.0;
      }
      const src = audioCtx.createBufferSource();
      src.buffer = buf;
      if (!gainNode) {
        gainNode = audioCtx.createGain();
        gainNode.gain.value = Math.max(0, Math.min(1, volume / 100));
        gainNode.connect(audioCtx.destination);
      }
      src.connect(gainNode);
      const now = audioCtx.currentTime;
      if (nextPlayTime < now || nextPlayTime > now + 0.25) {
        nextPlayTime = now + 0.04;
      }
      src.start(nextPlayTime);
      nextPlayTime += buf.duration;
    }

    function flushUplink(int16Chunk) {
      if (!ws || ws.readyState !== WebSocket.OPEN || muted) return;
      for (let i = 0; i < int16Chunk.length; i++) {
        uplinkQueue.push(int16Chunk[i]);
      }
      while (uplinkQueue.length >= FRAME_SAMPLES) {
        const frame = new Int16Array(FRAME_SAMPLES);
        for (let i = 0; i < FRAME_SAMPLES; i++) {
          frame[i] = uplinkQueue[i];
        }
        uplinkQueue = uplinkQueue.slice(FRAME_SAMPLES);
        try {
          ws.send(frame.buffer);
        } catch {
          break;
        }
      }
    }

    async function ensureAudioPipeline() {
      if (!window.isSecureContext || location.protocol !== 'https:') {
        micPermission = 'insecure';
        return false;
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        micPermission = 'unavailable';
        return false;
      }
      try {
        if (!micStream) {
          micStream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true
            }
          });
        }
        micPermission = 'granted';
        if (!audioCtx || audioCtx.state === 'closed') {
          const Ctx = window.AudioContext || window.webkitAudioContext;
          audioCtx = new Ctx();
          nextPlayTime = 0;
        }
        if (audioCtx.state === 'suspended') {
          await audioCtx.resume();
        }
        if (!gainNode) {
          gainNode = audioCtx.createGain();
          gainNode.gain.value = Math.max(0, Math.min(1, volume / 100));
          gainNode.connect(audioCtx.destination);
        }
        if (!procNode) {
          micSource = audioCtx.createMediaStreamSource(micStream);
          procNode = audioCtx.createScriptProcessor(2048, 1, 1);
          procNode.onaudioprocess = ev => {
            if (muted || !ws || ws.readyState !== WebSocket.OPEN) return;
            const input = ev.inputBuffer.getChannelData(0);
            const pcm16 = downsampleToInt16(input, audioCtx.sampleRate);
            flushUplink(pcm16);
          };
          const silentGain = audioCtx.createGain();
          silentGain.gain.value = 0;
          micSource.connect(procNode);
          procNode.connect(silentGain);
          silentGain.connect(audioCtx.destination);
        }
        onStateChange?.();
        return true;
      } catch (err) {
        micPermission = (err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')) ? 'denied' : 'unavailable';
        onStateChange?.();
        return false;
      }
    }

    function stopMicCapture() {
      muted = true;
      uplinkQueue = [];
      if (procNode) {
        try { procNode.disconnect(); } catch {}
        procNode.onaudioprocess = null;
        procNode = null;
      }
      if (micSource) {
        try { micSource.disconnect(); } catch {}
        micSource = null;
      }
      if (micStream) {
        micStream.getTracks().forEach(tr => tr.stop());
        micStream = null;
      }
    }

    function stopAudioPipeline() {
      stopMicCapture();
      nextPlayTime = 0;
    }

    function connectWebSocket(voiceStatus = {}) {
      if (location.protocol !== 'https:' || !window.isSecureContext) return;
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return;
      const wssPort = Number(voiceStatus.wss_port || 8444);
      const url = 'wss://' + location.hostname + ':' + wssPort + '/ws-voice';
      try {
        ws = new WebSocket(url);
        ws.binaryType = 'arraybuffer';
        ws.onopen = () => {
          wsConnected = true;
          onStateChange?.();
        };
        ws.onmessage = ev => {
          if (ev.data instanceof ArrayBuffer) {
            playPcmFrame(ev.data);
          } else if (typeof ev.data === 'string') {
            try {
              const msg = JSON.parse(ev.data);
              if (msg && typeof msg === 'object') {
                deps.onVoiceSocketMessage?.(msg);
              }
            } catch {}
          }
        };
        ws.onclose = () => {
          wsConnected = false;
          ws = null;
          onStateChange?.();
        };
        ws.onerror = () => {
          wsConnected = false;
          onStateChange?.();
        };
      } catch {
        wsConnected = false;
      }
    }

    function disconnectWebSocket() {
      if (ws) {
        try { ws.close(); } catch {}
        ws = null;
      }
      wsConnected = false;
    }

    async function switchToHttps() {
      if (switchingHttps) return;
      switchingHttps = true;
      onStateChange?.();
      try {
        const ca = await api.get('ca_status');
        const hasCert = !!(ca.ok && ca.data && (ca.data.ready || ca.data.ca_exists || ca.data.server_cert_exists));
        if (!hasCert) {
          const ensureRes = await api.post('ca_ensure', { lan_ip: location.hostname });
          if (!ensureRes.ok) {
            toast(t('证书准备失败：', 'Certificate setup failed: ') + (ensureRes.error || 'ca_ensure_failed'));
            return;
          }
        }
        const targetUrl = 'https://' + location.hostname + '/#calls';
        location.href = targetUrl;
      } finally {
        switchingHttps = false;
        onStateChange?.();
      }
    }

    function micBadgeHtml() {
      const secure = window.isSecureContext && location.protocol === 'https:';
      if (!secure) {
        return '<span class="v3-vonr-mic-badge is-blocked">' + icon('lock') + t('麦克风不可用（需 HTTPS）', 'Mic blocked (HTTPS required)') + '</span>';
      }
      if (micPermission === 'granted') {
        return '<span class="v3-vonr-mic-badge is-ready">' + icon('check') + t('麦克风权限已授权 · 8kHz PCM', 'Mic authorized · 8kHz PCM') + (wsConnected ? ' · WSS' : '') + '</span>';
      }
      if (micPermission === 'denied') {
        return '<span class="v3-vonr-mic-badge is-blocked">' + icon('alert') + t('麦克风权限被浏览器拒绝', 'Mic permission denied') + '</span>';
      }
      return '<span class="v3-vonr-mic-badge">' + icon('call') + t('麦克风待授权（通话时自动请求）', 'Mic ready to request') + '</span>';
    }

    function renderCalls(ctxState) {
      const { v3, edit, caStatus, voiceStatus } = ctxState;
      const isHttps = window.isSecureContext && location.protocol === 'https:';
      const wssPort = Number(voiceStatus?.wss_port || 8444);
      const caReady = !!(caStatus && (caStatus.ready || caStatus.ca_exists));
      const hostName = location.hostname || '192.168.0.1';
      const httpsUrl = 'https://' + hostName + '/#calls';

      const ACTIVE_CALL_STATES = new Set(['dialing', 'alerting', 'incoming', 'ringing', 'connected', 'active', 'incall', 'conversation']);
      const curCallState = String(v3.calls.callState || 'disabled').toLowerCase();
      const hasActiveCall = ACTIVE_CALL_STATES.has(curCallState);

      const httpsBanner = !isHttps
        ? '<div class="v3-security-bar is-warn" role="status">' +
            '<div class="v3-security-copy">' + icon('alert') +
              '<div><strong>' + t('HTTP 明文模式 · 浏览器已禁用网页麦克风', 'Plain HTTP · WebRTC mic disabled') + '</strong>' +
              '<span>' + t('先下载并信任本机 CA 证书，再手动前往 HTTPS 通话页。', 'Download and trust this device’s CA certificate, then open the HTTPS call page.') + '</span></div>' +
            '</div>' +
            '<div class="v3-inline-actions">' +
              '<button type="button" class="button primary" data-vonr-action="switch-https"' + (switchingHttps ? ' disabled' : '') + '>' + icon('lock') + (switchingHttps ? t('准备证书并跳转…', 'Preparing HTTPS…') : t('前往 HTTPS 通话页', 'Open HTTPS call page')) + '</button>' +
              '<button type="button" class="button" data-v3-action="calls-ca-guide">' + t('下载并安装本机 CA 证书', 'Download and install local CA') + '</button>' +
            '</div></div>'
        : '<div class="v3-security-bar is-ok" role="status">' +
            '<div class="v3-security-copy">' + icon('shield') +
              '<div><strong>' + t('HTTPS 安全上下文就绪', 'HTTPS Secure Context ready') + '</strong>' +
              '<span class="v3-mono">https://' + esc(hostName) + ' · WSS :' + wssPort + (caReady ? ' · Root CA' : '') + '</span></div>' +
            '</div>' +
            '<div class="v3-inline-actions">' +
              micBadgeHtml() +
              '<button type="button" class="button" data-vonr-action="request-mic">' + t('授权麦克风', 'Authorize mic') + '</button>' +
              '<button type="button" class="button" data-v3-action="calls-ca-guide">' + t('信任证书向导', 'CA trust guide') + '</button>' +
            '</div></div>';

      const mins = String(Math.floor((v3.calls.callSeconds || 0) / 60)).padStart(2, '0');
      const secs = String((v3.calls.callSeconds || 0) % 60).padStart(2, '0');
      const callBanner = hasActiveCall
        ? '<div class="v3-alert-box is-ok" role="status">' +
            '<div><strong>' + ((curCallState === 'incoming' || curCallState === 'ringing')
              ? t('5G VoNR 外部来电振铃中…', 'Incoming 5G VoNR call ringing…')
              : (curCallState === 'dialing' || curCallState === 'alerting')
                ? t('正在通过 IMS VoNR 呼叫…', 'Dialing over 5G VoNR…')
                : t('VoNR 超清通话中 · ', 'VoNR HD call connected · ') + mins + ':' + secs) + '</strong>' +
            '<p>' + t('对端号码：', 'Peer: ') + maskedValue('call-active-peer', v3.calls.callPeer, v3.calls.callPeerMasked || v3.calls.callPeer, '通话号码', 'Caller number') + ' · 8kHz PCM · WSS :' + wssPort + '</p>' +
            '<div class="v3-vonr-controls">' +
              '<button type="button" class="button' + (muted ? ' primary' : '') + '" data-vonr-action="mute">' + (muted ? t('取消静音', 'Unmute') : t('静音', 'Mute')) + '</button>' +
              '<label class="v3-vonr-volume"><span>' + t('音量', 'Volume') + '</span><input type="range" min="0" max="100" value="' + volume + '" data-vonr-volume aria-label="' + t('通话音量', 'Call volume') + '"><span class="v3-mono">' + volume + '%</span></label>' +
            '</div></div>' +
            '<div class="v3-inline-actions">' +
              ((curCallState === 'incoming' || curCallState === 'ringing')
                ? '<button type="button" class="button primary" data-vonr-action="answer">' + icon('call') + t('接听', 'Answer') + '</button>' +
                  '<button type="button" class="button" data-vonr-action="divert-vm">' + t('挂起 / 转语音留言', 'Hold / Divert to voicemail') + '</button>'
                : '<button type="button" class="button" data-vonr-action="divert-vm">' + t('转语音留言', 'Divert to voicemail') + '</button>') +
              '<button type="button" class="button danger" data-vonr-action="hangup">' + t('挂断', 'Hang up') + '</button>' +
            '</div></div>'
        : '';

      const contactsHtml = (v3.calls.contacts || []).map(c => {
        const displayName = c.name || c.nameZh || '—';
        const nameMarkup = c.userAdded
          ? '<span data-user>' + esc(displayName) + '</span>'
          : esc(t(displayName, c.nameEn || displayName));
        const maskedNum = c.phone_masked || c.masked || c.phone || '—';
        const isMasked = !!(c.phone_masked || c.masked || String(maskedNum).includes('•'));
        return '<div class="apn-item"><div><strong>' + nameMarkup + '</strong>' +
          '<p>' + (isMasked ? maskedValue('contact:' + c.id, c.phone || maskedNum, maskedNum, '联系人号码', 'Contact phone') : '<span class="v3-mono">' + esc(maskedNum) + '</span>') + '</p></div>' +
          '<div class="apn-item-actions">' +
            '<button type="button" class="button" data-v3-action="dial-fill" data-peer="' + esc(c.phone || maskedNum) + '" data-reveal="contact:' + esc(c.id) + '"' + (!edit || v3.calls.iotDataOnly ? ' disabled' : '') + '>' + t('填入拨号', 'Dial') + '</button>' +
            '<button type="button" class="text-button danger-text" data-vonr-action="contact-del" data-id="' + esc(c.id) + '"' + (edit ? '' : ' disabled') + '>' + t('删除', 'Delete') + '</button>' +
          '</div></div>';
      }).join('');

      const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];
      const dialDisabled = !edit || v3.calls.iotDataOnly || !isHttps || hasActiveCall;
      const imsText = v3.calls.iotDataOnly
        ? t('当前处于物联卡纯流量模式，IMS 语音已关闭。关闭上方开关即可恢复 VoNR 通话。', 'IMS voice is suspended in IoT data-only mode.')
        : (voiceStatus?.ims_registered === true
          ? t('IMS 状态：已注册 (5G VoNR / VoLTE) · /data 原始语音 NV 备份已校验', 'IMS: Registered (5G VoNR / VoLTE) · /data voice NV backup verified')
          : (voiceStatus?.ims_registered === false
            ? t('IMS 状态：等待注册 · 请确认当前 SIM 卡已开通 VoNR/VoLTE', 'IMS: Waiting for registration · check VoNR/VoLTE provisioning')
            : t('IMS 状态：未上报 · 等待 u60-voiced 返回实时注册态', 'IMS: Status unreported · awaiting u60-voiced state')));

      const dialCard = '<section class="panel glass content-surface task-content">' +
        '<div class="v3-card-head"><div><h2>' + t('5G VoNR 网页电话 (WebAudio + WSS)', '5G VoNR Web Phone (WebAudio + WSS)') + '</h2>' +
        '<p class="hint">' + esc(imsText) + '</p></div>' +
        (isHttps ? micBadgeHtml() : '') + '</div>' +
        httpsBanner +
        callBanner +
        '<div class="v3-dialer-grid">' +
          '<div class="v3-dialer-pad">' +
            '<div class="v3-dial-screen"><label for="v3-dial-num" class="sr-only">' + t('拨号号码', 'Phone number') + '</label>' +
            '<input id="v3-dial-num" class="v3-mono" type="tel" maxlength="20" placeholder="' + esc(t('输入号码，如 10086', 'Number, e.g. 10086')) + '" value="' + esc(v3.calls.dialInput || '') + '"' + (!edit || v3.calls.iotDataOnly ? ' disabled' : '') + '>' +
            '<button type="button" class="button" data-v3-action="dial-clear"' + (!v3.calls.dialInput ? ' disabled' : '') + '>' + t('清空', 'Clear') + '</button></div>' +
            '<div class="v3-keypad">' + keys.map(k => '<button type="button" class="button v3-key v3-mono" data-vonr-action="keypad" data-key="' + k + '"' + (!edit || v3.calls.iotDataOnly ? ' disabled' : '') + '>' + k + '</button>').join('') + '</div>' +
            '<button type="button" class="button primary v3-dial-go" data-vonr-action="dial"' + (dialDisabled ? ' disabled' : '') + '>' + icon('call') + t('发起 VoNR 呼叫', 'Place VoNR call') + '</button>' +
            (v3.calls.iotDataOnly
              ? '<p class="disabled-reason">' + t('纯流量物联卡兼容模式已开启，拨号与 IMS 语音已禁用。', 'Dialing and IMS voice are disabled in IoT data-only mode.') + '</p>'
              : (!isHttps ? '<p class="disabled-reason">' + t('请先点击上方「一键切换 HTTPS」解锁浏览器语音采集。', 'Switch to HTTPS above first to unlock browser microphone capture.') + '</p>' : '')) +
            '<p class="feedback" data-feedback="v3:vonr_call" aria-live="polite"></p>' +
          '</div>' +
          '<div class="v3-call-history">' +
            '<div class="v3-contacts-head"><h3>' + t('常用联系人', 'Contacts') + '</h3>' +
            '<button type="button" class="button" data-v3-action="contact-add-open"' + (edit ? '' : ' disabled') + '>' + t('+ 添加联系人', '+ Add contact') + '</button></div>' +
            '<div class="apn-list">' + (contactsHtml || '<p class="task-empty">' + t('暂无常用联系人。', 'No contacts saved.') + '</p>') + '</div>' +
            '<h3 class="v3-top-sep">' + t('最近通话记录', 'Recent calls') + '</h3>' +
            ((v3.calls.logs && v3.calls.logs.length)
              ? v3.calls.logs.map(l => '<div class="apn-item"><div><strong>' +
                  (l.dir === 'missed' ? '<span class="danger-text">' + t('未接来电', 'Missed') + '</span> · ' : l.dir === 'in' ? t('呼入', 'Inbound') + ' · ' : t('呼出', 'Outbound') + ' · ') +
                  (l.masked || l.peer_masked ? maskedValue('call_log:' + l.id, l.peer || l.peer_masked, l.masked || l.peer_masked, '号码', 'Number') : '<span class="v3-mono">' + esc(l.peer || '—') + '</span>') +
                  '</strong><p>' + esc((l.time || '') + ' · ' + (l.duration === '转语音留言' ? t('转语音留言', 'Sent to voicemail') : (l.duration || '')) + (l.codec ? ' · ' + l.codec : '')) + '</p></div>' +
                  '<button type="button" class="button" data-v3-action="dial-fill" data-peer="' + esc(l.peer || l.peer_masked || '') + '" data-reveal="call_log:' + esc(l.id) + '"' + (!edit || v3.calls.iotDataOnly ? ' disabled' : '') + '>' + t('回拨', 'Redial') + '</button></div>'
                ).join('')
              : '<p class="task-empty">' + t('暂无通话记录。', 'No recent calls.') + '</p>') +
          '</div></div></section>';

      return dialCard;
    }

    async function handleAction(act, el, v3, voiceStatus, refresh) {
      if (act === 'switch-https') {
        await switchToHttps();
        return true;
      }
      if (act === 'request-mic') {
        const done = ui.busyButton(el, t('授权中…', 'Authorizing…'));
        const ok = await ensureAudioPipeline();
        done();
        connectWebSocket(voiceStatus);
        toast(ok ? t('麦克风授权成功，WebAudio 通道就绪', 'Microphone authorized & WebAudio ready') : t('未能获取麦克风权限，请检查浏览器站点设置', 'Could not authorize microphone'));
        refresh();
        return true;
      }
      if (act === 'keypad') {
        const digit = el.dataset.key || '';
        if (v3.calls.callState === 'connected') {
          const r = await api.post('voice_dtmf', { digit }, { attachRev: false });
          if (r && r.ok) toast('DTMF ' + digit);
          else toast(t('DTMF 发送失败：', 'DTMF failed: ') + (r?.error || 'failed'));
        } else {
          v3.calls.dialInput = (String(v3.calls.dialInput || '') + digit).slice(0, 20);
          const inp = document.querySelector('#v3-dial-num');
          if (inp) inp.value = v3.calls.dialInput;
          const clr = document.querySelector('[data-v3-action="dial-clear"]');
          if (clr) clr.disabled = !v3.calls.dialInput;
        }
        return true;
      }
      if (act === 'dial') {
        const num = (document.querySelector('#v3-dial-num')?.value || v3.calls.dialInput || '').trim();
        if (!num) {
          ui.feedback('v3:vonr_call', 'fail', t('请输入拨号号码', 'Enter a phone number'));
          return true;
        }
        const done = ui.busyButton(el, t('呼叫中…', 'Dialing…'));
        try {
          muted = false;
          const micOk = await ensureAudioPipeline();
          if (!micOk) {
            ui.feedback('v3:vonr_call', 'fail', t('需要麦克风权限才能发起 VoNR 语音通话', 'Microphone permission is required for VoNR calls'));
            return true;
          }
          connectWebSocket(voiceStatus);
          const r = await api.post('voice_dial', { number: num }, { attachRev: false });
          if (r && r.ok) {
            v3.calls.dialInput = num;
            v3.calls.callPeer = num;
            v3.calls.callPeerMasked = num.length >= 7 ? num.slice(0, 3) + '••••' + num.slice(-4) : num;
            v3.calls.callState = 'dialing';
            ui.feedback('v3:vonr_call', 'ok', t('已发起 VoNR 呼叫', 'VoNR call initiated'));
          } else {
            ui.feedback('v3:vonr_call', 'fail', t('呼叫失败：', 'Dial failed: ') + (r?.error || 'failed'));
          }
        } finally {
          done();
        }
        refresh();
        return true;
      }
      if (act === 'answer') {
        const done = ui.busyButton(el, t('接听中…', 'Answering…'));
        try {
          muted = false;
          await ensureAudioPipeline();
          connectWebSocket(voiceStatus);
          const r = await api.post('voice_answer', {}, { attachRev: false });
          if (r && r.ok) {
            v3.calls.callState = 'connected';
            toast(t('已接听 VoNR 来电', 'Answered VoNR call'));
          } else {
            toast(t('接听失败：', 'Answer failed: ') + (r?.error || 'failed'));
          }
        } finally {
          done();
        }
        refresh();
        return true;
      }
      if (act === 'hangup') {
        // Stop local mic capture and clear uplink queue immediately before network POST
        stopMicCapture();
        const done = ui.busyButton(el, t('挂断中…', 'Hanging up…'));
        try {
          const r = await api.post('voice_hangup', {}, { attachRev: false, allowDuringReconcile: true });
          if (r && r.ok) {
            stopAudioPipeline();
            disconnectWebSocket();
            v3.calls.callState = 'idle';
            v3.calls.callSeconds = 0;
          } else {
            const st = await api.get('voice_status', {}, { timeoutMs: 3000, ignoreOfflineOnError: true });
            if (st?.ok && ['idle', 'disabled'].includes(st.data?.call_state)) {
              stopAudioPipeline();
              disconnectWebSocket();
              v3.calls.callState = 'idle';
              v3.calls.callSeconds = 0;
            } else {
              toast(t('本地麦克风已关闭，远端挂断未确认，请重试挂断', 'Local mic stopped; remote hangup unconfirmed — retry hangup'));
            }
          }
        } finally {
          done();
        }
        refresh();
        return true;
      }
      if (act === 'mute') {
        const nextMuted = !muted;
        const done = ui.busyButton(el, t('切换中…', 'Updating…'));
        if (nextMuted) {
          muted = true;
          uplinkQueue = [];
        }
        try {
          const r = await api.post('voice_mute', { muted: nextMuted }, { attachRev: false, allowDuringReconcile: nextMuted === true });
          if (r && r.ok) {
            if (nextMuted) {
              if (r.data?.muted === false) muted = false;
            } else {
              muted = r.data?.muted !== undefined ? !!r.data.muted : false;
            }
            toast(muted ? t('麦克风已静音', 'Microphone muted') : t('已取消静音', 'Microphone unmuted'));
          } else {
            if (nextMuted) {
              muted = true;
              uplinkQueue = [];
            }
            toast(t('静音切换失败：', 'Mute failed: ') + (r?.error || 'failed'));
          }
        } finally {
          done();
        }
        refresh();
        return true;
      }
      if (act === 'divert-vm') {
        const done = ui.busyButton(el, t('转接中…', 'Diverting…'));
        const r = await api.post('voice_divert_vm', {}, { attachRev: false });
        done();
        if (r && r.ok) {
          stopAudioPipeline();
          disconnectWebSocket();
          v3.calls.callState = 'idle';
          toast(t('已转入本机语音留言箱', 'Diverted to voicemail'));
        } else {
          toast(t('转语音留言失败：', 'Divert failed: ') + (r?.error || 'failed'));
        }
        refresh();
        return true;
      }
      if (act === 'contact-del') {
        const id = el.dataset.id;
        const done = ui.busyButton(el, t('删除中…', 'Deleting…'));
        const r = await api.post('contacts_delete', { id });
        done();
        if (r && r.ok) {
          v3.calls.contacts = (v3.calls.contacts || []).filter(c => c.id !== id);
          toast(t('联系人已删除', 'Contact removed'));
        } else {
          toast(t('删除联系人失败：', 'Delete contact failed: ') + (r?.error || 'failed'));
        }
        refresh();
        return true;
      }
      return false;
    }

    async function setVolume(nextVol) {
      volume = Math.max(0, Math.min(100, Number(nextVol) || 0));
      if (gainNode) {
        gainNode.gain.value = volume / 100;
      }
      await api.post('voice_volume', { volume }, { attachRev: false });
    }

    return {
      refreshMicPermission,
      ensureAudioPipeline,
      stopMicCapture,
      stopAudioPipeline,
      connectWebSocket,
      disconnectWebSocket,
      switchToHttps,
      renderCalls,
      handleAction,
      setVolume,
      getState: () => ({ micPermission, wsConnected, muted, volume })
    };
  }

  window.PinnAudioVonr = { create };
})();
