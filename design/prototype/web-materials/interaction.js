/* PINN 原型统一交互层（PRODUCT 5.1–5.5，2026-11-20 取消定时确认）。行为与 components.js 参考实现一致；只用合成数据，不连接设备。 */
(() => {
  'use strict';
  window.PinnInteraction = {
    create(host) {
      const $ = (s, r = document) => r.querySelector(s);
      const $$ = (s, r = document) => [...r.querySelectorAll(s)];
      const esc = host.esc;
      // 单一词典（2026-11-30）：查共享字典，第二参仅作开发期校验依据。
      const getDict = () => { const d = typeof host.dictionary === 'function' ? host.dictionary() : host.dictionary; return d || {}; };
      const dictText = () => window.PinnI18nText.create(getDict);
      const t = zh => (host.locale() === 'en' ? dictText()(zh) : zh);
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const scenario = () => $('#outcome')?.value || 'ok';

      // ---------- 原位反馈（5.5 第 8 条）：状态存表，重绘后恢复 ----------
      const notes = new Map();
      function paintOne(el, n) {
        clearTimeout(el._fade);
        if (!n) { el.className = 'feedback'; el.textContent = ''; return; }
        el.className = 'feedback show ' + n.kind;
        el.innerHTML = '<span>' + esc(n.text) + '</span>';
        for (const [label, fn] of n.actions) {
          const b = document.createElement('button');
          b.type = 'button'; b.className = 'text-button'; b.textContent = label;
          b.addEventListener('click', e => { e.stopPropagation(); fn(); });
          el.append(b);
        }
        if (n.kind === 'ok') {
          const left = Math.max(0, n.until - Date.now());
          el._fade = setTimeout(() => { el.classList.add('fade'); setTimeout(() => { if (el.classList.contains('fade')) { el.className = 'feedback'; el.textContent = ''; } }, 220); }, left);
        }
      }
      function feedback(key, kind, text, actions = []) {
        const n = kind ? { kind, text, actions, until: Date.now() + 3000 } : null;
        if (n) notes.set(key, n); else notes.delete(key);
        if (n && kind === 'ok') setTimeout(() => { if (notes.get(key) === n) notes.delete(key); }, 3300);
        $$('[data-feedback]').filter(el => el.dataset.feedback === key).forEach(el => paintOne(el, n));
      }
      const clear = key => feedback(key, null);
      function paint(root = document) {
        $$('[data-feedback]', root).forEach(el => {
          const n = notes.get(el.dataset.feedback);
          if (n && n.kind === 'ok' && n.until < Date.now()) { notes.delete(el.dataset.feedback); paintOne(el, null); }
          else paintOne(el, n);
        });
        $$('.switch[data-switch-key]', root).forEach(el => {
          const s = switches.get(el.dataset.switchKey);
          if (s) setSwitch(el, s.target, s.status);
        });
        lockSaving(root);
        $$('[role=tablist]', root).forEach(tabEdges);
      }

      // ---------- 唯一确认弹窗（5.5 第 6、7 条） ----------
      function confirm({ title, body = '', changes = [], ok, danger = false, cancel }) {
        const d = $('#confirm-dialog');
        const trigger = document.activeElement;
        const list = changes.length
          ? '<ul class="change-list">' + changes.map(c => '<li><span>' + esc(c.label) + '</span><span class="change"><s>' + esc(c.before) + '</s><b aria-hidden="true">→</b><span class="sr-only">' + t('改为', 'to') + '</span>' + esc(c.after) + '</span></li>').join('') + '</ul>'
          : '';
        d.innerHTML = '<form method="dialog"><header class="dialog-header"><h2 id="confirm-title">' + esc(title) + '</h2></header><div class="dialog-body" id="confirm-body">' + body + list + '</div><footer class="dialog-footer"><button value="cancel" class="button" data-confirm-cancel>' + esc(cancel || t('取消', 'Cancel')) + '</button><button value="ok" class="button ' + (danger ? 'danger' : 'primary') + '" data-confirm-ok>' + esc(ok) + '</button></footer></form>';
        d.classList.toggle('is-danger', danger);
        d.returnValue = 'cancel';
        d.showModal();
        host.position(d);
        $('[data-confirm-cancel]', d).focus({ preventScroll: true });
        return new Promise(resolve => {
          d.addEventListener('close', () => {
            const yes = d.returnValue === 'ok';
            if (trigger?.isConnected) trigger.focus({ preventScroll: true });
            resolve(yes);
          }, { once: true });
        });
      }
      function bindConfirmDialog() {
        const d = $('#confirm-dialog');
        d.addEventListener('click', e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close('cancel'); } });
        d.addEventListener('cancel', e => { e.preventDefault(); d.close('cancel'); });
        d.addEventListener('keydown', e => {
          if (e.key !== 'Tab') return;
          const items = $$('button:not(:disabled)', d);
          e.preventDefault();
          const i = items.indexOf(document.activeElement);
          items[(i + (e.shiftKey ? -1 : 1) + items.length) % items.length].focus({ preventScroll: true });
        });
      }
      bindConfirmDialog();
      function discardConfirm(where, labels) {
        return confirm({
          title: t('放弃未保存的改动？', 'Discard unsaved changes?'),
          body: '<p>' + esc(t('有未保存的改动：') + labels.join(t('、')) + t('。')) + '</p>',
          ok: t('放弃改动', 'Discard changes'), cancel: t('继续编辑', 'Keep editing')
        });
      }

      // ---------- 开关（5.5 第 2、3 条） ----------
      const switches = new Map();
      const stateText = on => (on ? t('已开启', 'On') : t('已关闭', 'Off'));
      function switchHtml({ key, on, label, disabled = false, notice = false, describedBy = '' }) {
        const s = switches.get(key);
        const shown = s ? s.target : on;
        const cls = s?.status === 'pending' ? ' is-pending' : s?.status === 'unknown' ? ' is-unknown' : '';
        const text = s?.status === 'pending' ? (notice ? t('应用中…', 'Applying…') : t('生效中…', 'Applying…')) : s?.status === 'unknown' ? t('状态未知', 'Unknown') : stateText(shown);
        return '<button type="button" class="switch' + cls + '" role="switch" aria-checked="' + shown + '" data-switch-key="' + esc(key) + '"' + (notice ? ' data-notice-control' : '') + ' data-own-disabled="' + (disabled ? '1' : '') + '" aria-label="' + esc(label) + '"' + (describedBy ? ' aria-describedby="' + esc(describedBy) + '"' : '') + (disabled || s?.status === 'pending' || s?.status === 'applying' ? ' disabled' : '') + '><span class="switch-track" aria-hidden="true"><span class="switch-thumb"></span></span><span class="switch-state">' + text + '</span></button>';
      }
      function setSwitch(el, on, status) {
        el.classList.toggle('is-pending', status === 'pending');
        el.classList.toggle('is-unknown', status === 'unknown');
        el.setAttribute('aria-checked', String(on));
        if (status === 'pending' || status === 'applying') el.disabled = true;
        $('.switch-state', el).textContent = status === 'pending' ? (el.hasAttribute('data-notice-control') ? t('应用中…', 'Applying…') : t('生效中…', 'Applying…')) : status === 'unknown' ? t('状态未知', 'Unknown') : stateText(on);
      }
      function paintSwitch(key, on, status) {
        if (status) switches.set(key, { target: on, status }); else switches.delete(key);
        $$('.switch[data-switch-key]').filter(el => el.dataset.switchKey === key).forEach(el => {
          setSwitch(el, on, status);
          if (!status) el.disabled = el.dataset.ownDisabled === '1' || (el.hasAttribute('data-notice-control') && saving.size > 0);
        });
      }

      // ---------- 同类写入互斥：断连类写入进行中时，其他断连类控件禁用并写明原因 ----------
      const saving = new Set();
      const beginSave = key => { saving.add(key); lockSaving(); };
      const endSave = key => { saving.delete(key); lockSaving(); };
      const reasonText = () => t('另一项设置正在保存，完成后可修改', 'Another setting is being saved; try again afterwards');
      const ownBusy = el => [...saving].some(k => el.closest('form,section')?.querySelector('[data-feedback="' + k + '"]'));
      function lockSaving(root = document) {
        $$('[data-notice-control]', root).forEach(el => {
          if (el.classList.contains('switch') && switches.get(el.dataset.switchKey)) return;
          if (el.dataset.ownDisabled === undefined) el.dataset.ownDisabled = el.disabled ? '1' : '';
          el.disabled = (saving.size > 0 && !ownBusy(el)) || el.dataset.ownDisabled === '1';
        });
        // 表单里的提示由 footer() 按“是否有断连字段改动”决定；卡片里的开关提示随保存状态显示。
        $$('[data-saving-reason]', root).forEach(el => {
          if (el.closest('form')?.querySelector('[type=submit]')) return;
          const show = saving.size > 0 && !ownBusy(el);
          el.hidden = !show; if (show) el.textContent = reasonText();
        });
        host.onLock?.(saving.size > 0);
      }

      // ---------- 顶部连接条（5.2；5.5 第 9 条）：只在与设备断开时出现 ----------
      let reconnecting = null;
      function disconnect(ms = 3500) {
        if (reconnecting) return reconnecting;
        const bar = $('#conn-bar'), live = $('#conn-live');
        if (!bar) return wait(ms);
        $('#conn-text').textContent = t('与设备的连接已断开，正在重新连接…', 'Connection to the device lost; reconnecting…');
        bar.hidden = false;
        if (live) live.textContent = t('与设备的连接已断开', 'Connection lost');
        reconnecting = wait(ms).then(() => {
          bar.hidden = true; reconnecting = null;
          if (live) live.textContent = t('已重新连接', 'Reconnected');
          host.onReconnect?.();
        });
        return reconnecting;
      }
      const demoReconnect = () => $('#reconnect-demo') ? $('#reconnect-demo').checked : true;
      // 断连类写入被接受后：先显示“已应用，正在生效”，Wi-Fi/LAN 类可演示一次断开重连。
      async function afterApply(key, { wifi = false, reconnect = false, extra = '' } = {}) {
        feedback(key, 'pending', (wifi ? t('已应用，Wi-Fi 正在重启，约 1 分钟', 'Applied; Wi-Fi is restarting, about 1 minute') : t('已应用，正在生效…', 'Applied; taking effect…')) + extra);
        if (reconnect && demoReconnect()) await disconnect(); else await wait(wifi ? 2500 : 1500);
      }

      /**
       * opts: key, label, current, apply(target), validate?(target)->string,
       *       notice?(target)->{title, body}（断连提示）, wifi?, reconnect?, failReason?(target)
       */
      async function commitSwitch(opts) {
        const { key, label } = opts;
        const st = switches.get(key)?.status;
        if (st) return;
        const before = opts.current, target = !before;
        const error = opts.validate?.(target);
        if (error) { feedback(key, 'fail', t('未生效：', 'Not applied: ') + error); return; }
        if (opts.notice) {
          if (saving.size) return;
          const c = opts.notice(target);
          const yes = await confirm({ title: c.title, body: c.body, changes: [{ label, before: stateText(before), after: stateText(target) }], ok: t('应用', 'Apply') });
          if (!yes) return;
        }
        clear(key);
        paintSwitch(key, target, 'pending');
        if (opts.notice) beginSave(key);
        await wait(opts.notice ? 1200 : 900);
        const r = scenario();
        const retry = () => { paintSwitch(key, before, null); commitSwitch({ ...opts, current: before }); };
        const done = () => { if (opts.notice) endSave(key); };
        if (r === 'fail') {
          paintSwitch(key, before, null); done();
          feedback(key, 'fail', t('未生效：', 'Not applied: ') + (opts.failReason?.(target) || t('设备暂未就绪，设置保持不变。请稍后重试。')), [[t('重试', 'Retry'), retry]]);
          return;
        }
        if (opts.notice) { paintSwitch(key, target, 'applying'); await afterApply(key, { wifi: opts.wifi, reconnect: opts.reconnect }); }
        if (r === 'ok') {
          opts.apply(target); paintSwitch(key, target, null); done();
          feedback(key, 'ok', t('已保存', 'Saved'));
        } else if (r === 'mismatch') {
          paintSwitch(key, before, null); done();
          feedback(key, 'warn', t('设备已接受，但当前显示为“' + stateText(before) + '”，可能需要稍后刷新。', 'The device accepted it, but now shows "' + stateText(before) + '". Refresh later.'), [[t('重试', 'Retry'), retry]]);
        } else {
          paintSwitch(key, target, 'unknown'); done();
          feedback(key, 'unknown', t('结果未知，请查看当前状态后再操作（不会自动重发）。', 'Result unknown. Check the current state before acting again (nothing is resent).'), [[t('刷新核对', 'Check state'), () => { opts.apply(target); paintSwitch(key, target, null); feedback(key, 'ok', t('已核对当前状态。')); }]]);
        }
      }

      // ---------- 选项卡溢出：不显示滚动条，两端渐隐（5.5 第 11 条） ----------
      function tabEdges(list) {
        const max = list.scrollWidth - list.clientWidth;
        list.classList.toggle('overflow-start', list.scrollLeft > 2);
        list.classList.toggle('overflow-end', list.scrollLeft < max - 2);
        if (!list._edges) {
          list._edges = true;
          list.addEventListener('scroll', () => tabEdges(list), { passive: true });
          new ResizeObserver(() => tabEdges(list)).observe(list);
        }
      }
      function tabKeys(e, onSelect) {
        const tab = e.target.closest('[role=tab]'); if (!tab) return false;
        const tabs = $$('[role=tab]', tab.closest('[role=tablist]'));
        const i = tabs.indexOf(tab);
        const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
        if (next === undefined) return false;
        e.preventDefault();
        const target = tabs[(next + tabs.length) % tabs.length];
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        onSelect(target);
        return true;
      }

      // ---------- 多字段表单页脚（5.5 第 4、5 条） ----------
      function footer(root, { count, notice, busy = false, label }) {
        if (!root) return;
        const n = $('.dirty-count', root), discard = $('[data-discard]', root), submit = $('[type=submit]', root);
        if (n) { n.hidden = !count; n.textContent = t(count + ' 项改动', count + (count > 1 ? ' changes' : ' change')); }
        if (discard) discard.hidden = !count || busy;
        if (submit && !busy && !submit.classList.contains('is-loading')) {
          submit.textContent = label || t('保存', 'Save');
          const blocked = notice && saving.size > 0 && !ownBusy(submit);
          submit.disabled = !count || blocked || submit.dataset.ownDisabled === '1';
          const reason = $('[data-saving-reason]', root); if (reason) { reason.hidden = !blocked; if (blocked) reason.textContent = reasonText(); }
        }
      }
      function busyButton(btn, text) {
        if (!btn) return () => {};
        const old = btn.textContent;
        btn.textContent = text; btn.classList.add('is-loading'); btn.setAttribute('aria-busy', 'true'); btn.disabled = true;
        const form = btn.closest('form');
        const locked = form ? $$('input,select,textarea,button', form).filter(el => el !== btn && !el.disabled) : [];
        locked.forEach(el => { el.disabled = true; });
        return () => { btn.textContent = old; btn.classList.remove('is-loading'); btn.removeAttribute('aria-busy'); btn.disabled = false; locked.forEach(el => { if (el.isConnected) el.disabled = false; }); };
      }

      return { t, wait, scenario, feedback, clear, paint, confirm, discardConfirm, switchHtml, commitSwitch, stateText, beginSave, endSave, isSaving: () => saving.size > 0, lockSaving, disconnect, afterApply, demoReconnect, tabKeys, tabEdges, footer, busyButton };
    }
  };
})();
