// PINN 交互组件规范（PRODUCT 5.5）。与主原型同一套 interaction.js，只用合成数据。
(function(){
  'use strict';
  var $ = function(s, r){ return (r || document).querySelector(s); };
  var $$ = function(s, r){ return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function(s){ return String(s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); };
  var wait = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
  var paths = window.PinnIcons || {};
  var icon = function(name){
    var key = Object.prototype.hasOwnProperty.call(paths, name) ? name : 'help';
    return '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="' + paths[key] + '"/></svg>';
  };

  var ui = window.PinnInteraction.create({
    esc: esc,
    locale: function(){ return 'zh-CN'; },
    position: function(d){
      // 规范页没有预览框，对话框固定在视口内。
      var r = d.getBoundingClientRect(), w = Math.min(d.classList.contains('confirm-dialog') ? 440 : 520, innerWidth - 24);
      d.style.width = w + 'px';
      d.style.left = Math.max(12, (innerWidth - w) / 2) + 'px';
      d.style.top = Math.max(12, (innerHeight - Math.min(r.height || 240, innerHeight - 24)) / 2) + 'px';
      d.style.maxHeight = (innerHeight - 24) + 'px';
    },
    onLock: function(){},
    onReconnect: function(){}
  });

  // ---------- 开关：全部经由 interaction.js 的状态机 ----------
  var switches = {
    data:    { current: true },
    roam:    { current: false },
    wifi:    { current: true,  notice: true },
    steering:{ current: false, notice: true },
    nfc:     { current: false, notice: true }
  };
  var labels = { data:'移动数据', roam:'漫游', wifi:'Wi-Fi 总开关', steering:'多频合一', nfc:'NFC 配网' };
  function paintSwitch(key){
    var slot = $('[data-switch-slot="' + key + '"]');
    if (!slot) return;
    slot.innerHTML = ui.switchHtml({
      key: key,
      on: switches[key].current,
      label: labels[key],
      notice: !!switches[key].notice,
      describedBy: 'fb-' + key
    });
  }
  function wireSwitch(key){
    var sw = switches[key];
    ui.commitSwitch({
      key: key,
      label: labels[key],
      current: sw.current,
      wifi: !!sw.notice,
      reconnect: !!sw.notice,
      notice: sw.notice ? function(target){
        return target
          ? { title: '开启' + labels[key] + '?', body: '<p>开启后约 1 分钟生效,期间相关网络会重新启动。</p>' }
          : { title: '关闭' + labels[key] + '?', body: '<p>你正通过 Wi-Fi 连接,关闭后这个页面会断开。之后可以在设备屏幕上重新打开 Wi-Fi,或用 USB 连接管理。</p>' };
      } : null,
      apply: function(v){ sw.current = v; }
    });
  }
  document.addEventListener('click', function(e){
    var btn = e.target.closest && e.target.closest('.switch[data-switch-key]');
    if (!btn) return;
    var key = btn.getAttribute('data-switch-key');
    if (Object.prototype.hasOwnProperty.call(switches, key)) wireSwitch(key);
  });
  Object.keys(switches).forEach(paintSwitch);

  // ---------- 多字段表单：脏检查 + 页脚 ----------
  var form = $('#quota-form');
  var read = function(){ return { limit: form.limit.value.trim(), ratio: form.ratio.value, alert: form.alert.checked }; };
  var baseline = read();
  var labelsByField = { limit: '每月额度', ratio: '提醒比例', alert: '超出后提醒' };
  function dirtyKeys(){ var cur = read(); return Object.keys(cur).filter(function(k){ return cur[k] !== baseline[k]; }); }
  function refresh(){
    form.querySelector('[type=submit]') .setAttribute('data-save-label', '保存');
    var keys = dirtyKeys();
    $$('.task-field', form).forEach(function(row){
      var input = row.querySelector('[name]');
      row.classList.toggle('is-dirty', input ? keys.indexOf(input.name) >= 0 : false);
    });
    ui.footer(form, { count: keys.length });
  }
  form.addEventListener('input', function(){ refresh(); if (dirtyKeys().length) ui.clear('quota'); });
  $('[data-discard]', form).addEventListener('click', function(){ form.limit.value = baseline.limit; form.ratio.value = baseline.ratio; form.alert.checked = baseline.alert; ui.clear('quota'); refresh(); });
  form.addEventListener('submit', function(e){
    e.preventDefault();
    var cur = read(), n = Number(cur.limit);
    if (!Number.isInteger(n) || n < 1 || n > 9999) { ui.feedback('quota', 'fail', '未生效:每月额度需为 1–9999 的整数。'); form.limit.focus(); return; }
    var btn = $('[type=submit]', form);
    var done = ui.busyButton(btn, '保存中...');
    wait(900).then(function(){
      done();
      var r = ui.scenario(), before = Object.assign({}, baseline);
      if (r === 'ok') { baseline = cur; refresh(); ui.feedback('quota', 'ok', '已保存'); }
      else if (r === 'fail') { refresh(); ui.feedback('quota', 'fail', '未生效:设备当前不接受修改额度,请稍后再试。', [['重试', function(){ form.requestSubmit(); }], ['改回', function(){ baseline = before; form.limit.value = before.limit; form.ratio.value = before.ratio; form.alert.checked = before.alert; ui.clear('quota'); refresh(); }]]); }
      else if (r === 'mismatch') { refresh(); ui.feedback('quota', 'warn', '设备已接受,但当前显示为 ' + before.limit + ' GB,可能需要稍后刷新。', [['重试', function(){ form.requestSubmit(); }]]); }
      else { refresh(); ui.feedback('quota', 'unknown', '结果未知,请查看当前状态后再操作(不会自动重发)。', [['刷新核对', function(){ baseline = cur; refresh(); ui.feedback('quota', 'ok', '已核对:当前为 ' + cur.limit + ' GB'); }]]); }
    });
  });
  refresh();

  // ---------- 不可逆 ----------
  $('#reboot').addEventListener('click', function(){
    ui.confirm({
      title: '重启设备?',
      body: '<p>重启约需 60 秒,期间网络和管理页面都会断开。恢复后页面会自动重新连接。</p>',
      ok: '重启', danger: true
    }).then(function(yes){
      if (!yes) return;
      ui.feedback('reboot', 'pending', '正在重启,约 60 秒...');
      return ui.disconnect(2500);
    }).then(function(){
      ui.feedback('reboot', 'ok', '设备已恢复,页面已重新连接');
    });
  });

  // ---------- 选项卡：键盘 + hash + 未保存离开 ----------
  var tabs = $$('[role=tab]');
  function select(tab, focus){
    var current = tabs.filter(function(t){ return t.getAttribute('aria-selected') === 'true'; })[0];
    if (tab === current) return Promise.resolve();
    var proceed = current && dirtyKeys().length
      ? ui.discardConfirm('流量额度', dirtyKeys().map(function(k){ return labelsByField[k]; })).then(function(yes){
          if (!yes) { current.focus(); return false; }
          form.limit.value = baseline.limit; form.ratio.value = baseline.ratio; form.alert.checked = baseline.alert; refresh();
          return true;
        })
      : Promise.resolve(true);
    return proceed.then(function(ok){
      if (!ok) return;
      tabs.forEach(function(t){
        var on = t === tab;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
      });
      history.replaceState(null, '', '#' + tab.getAttribute('aria-controls').replace('panel-', ''));
      if (focus) tab.focus();
      tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
  }
  tabs.forEach(function(t){
    t.addEventListener('click', function(){ select(t, true); });
    t.addEventListener('keydown', function(e){ ui.tabKeys(e, function(target){ select(target, false); }); });
    t.addEventListener('keyup', function(e){
      if (['ArrowRight','ArrowLeft','Home','End'].indexOf(e.key) >= 0) {
        var active = tabs.filter(function(x){ return x.getAttribute('aria-selected') === 'true'; })[0];
        if (active && active !== t) select(t, false);
      }
    });
  });
  var tablist = $('[role=tablist]');
  if (tablist) { ui.tabEdges(tablist); }
  var fromHash = tabs.filter(function(t){ return t.getAttribute('aria-controls') === 'panel-' + location.hash.slice(1); })[0];
  if (fromHash) select(fromHash, false);

  // ---------- 列表与抽屉 ----------
  var clients = [
    { name:'工作笔记本', online:true, ip:'192.0.2.101', band:'5GHz', mac:'02:00:5E:10:00:01', note:'' },
    { name:'手机', online:true, ip:'192.0.2.102', band:'2.4GHz', mac:'02:00:5E:10:00:02', note:'' },
    { name:'平板', online:true, ip:'192.0.2.103', band:'5GHz', mac:'02:00:5E:10:00:03', note:'' },
    { name:'电视盒子', online:false, last:'昨天 21:40', mac:'02:00:5E:10:00:04', note:'' },
    { name:'未命名设备', online:false, last:'3 天前', mac:'02:00:5E:10:00:05', note:'' }
  ];
  var list = $('#client-list');
  function renderList(){
    list.innerHTML = clients.map(function(c, i){
      return '<li class="client-row"><button type="button" class="client-row-button" data-client="' + i + '">' +
        '<span class="client-label"><strong>' + esc(c.note || c.name) + '</strong><small>' + esc(c.ip || '上次在线 ' + c.last) + '</small></span>' +
        '<span class="client-row-state"><span class="' + (c.online ? 'client-online' : 'client-offline') + '">' + (c.online ? '在线' : '离线') + '</span><span class="client-band">' + esc(c.online ? 'Wi-Fi · ' + c.band : '—') + '</span></span>' +
        icon('arrow') + '</button></li>';
    }).join('');
    var on = clients.filter(function(c){ return c.online; }).length;
    $('#client-count').textContent = '在线 ' + on + ' · 离线 ' + (clients.length - on);
  }
  renderList();
  var overlay = $('#overlay');
  var openIndex = -1;
  function openDrawer(i){
    openIndex = i;
    var c = clients[i];
    overlay.innerHTML = '<form method="dialog" class="sheet-form"><header class="dialog-header"><h2 id="dialog-title">' + esc(c.note || c.name) + '</h2><button type="button" class="icon-button" data-close aria-label="关闭">' + icon('close') + '</button></header>' +
      '<div class="dialog-body"><dl class="info-list">' +
        '<div><dt>状态</dt><dd>' + (c.online ? '在线' : '离线') + '</dd></div>' +
        (c.online ? '<div><dt>地址</dt><dd>' + esc(c.ip) + '</dd></div><div><dt>频段</dt><dd>' + esc(c.band) + '</dd></div>' : '<div><dt>上次在线</dt><dd>' + esc(c.last) + '</dd></div>') +
        '<div><dt>MAC</dt><dd>' + esc(c.mac) + '</dd></div></dl>' +
      '<div class="task-field"><label for="note">本地备注</label><input id="note" type="text" maxlength="32" autocomplete="off" value="' + esc(c.note) + '"></div>' +
      '<p class="feedback" data-feedback="note" aria-live="polite"></p>' +
      '<div class="sheet-actions">' + (c.online ? '' : '<button type="button" class="button danger-outline" data-delete>删除离线记录</button>') +
      '<button type="submit" class="button primary" data-save disabled>保存</button></div></div></form>';
    overlay.classList.add('sheet');
    overlay.showModal();
    var note = $('#note');
    var save = $('[data-save]');
    note.addEventListener('input', function(){ save.disabled = note.value.trim() === c.note; });
    $('[data-close]').addEventListener('click', function(){ overlay.close(); });
    overlay.querySelector('form').addEventListener('submit', function(e){
      e.preventDefault();
      var done = ui.busyButton(save, '保存中...');
      wait(500).then(function(){
        done(); c.note = note.value.trim(); renderList();
        $('#dialog-title').textContent = c.note || c.name;
        save.disabled = true; ui.feedback('note', 'ok', '已保存');
      });
    });
    var del = $('[data-delete]');
    if (del) del.addEventListener('click', function(){
      overlay.close();
      clients.splice(i, 1); renderList();
      var t = $('#toast'); t.textContent = '已删除离线记录:' + (c.note || c.name); t.hidden = false;
      clearTimeout(del._t); del._t = setTimeout(function(){ t.hidden = true; }, 3200);
    });
  }
  list.addEventListener('click', function(e){
    var b = e.target.closest('.client-row-button');
    if (b) openDrawer(Number(b.getAttribute('data-client')));
  });

  // ---------- 即时生效 ----------
  $$('[data-theme-set]').forEach(function(b){
    b.addEventListener('click', function(){
      var theme = b.getAttribute('data-theme-set');
      document.documentElement.dataset.theme = theme;
      $('#theme').value = theme;
      $$('[data-theme-set]').forEach(function(x){ x.setAttribute('aria-pressed', String(x === b)); });
    });
  });
  $$('[data-accent]').forEach(function(b){
    b.addEventListener('click', function(){
      var v = b.getAttribute('data-accent'), root = document.documentElement.style;
      if (v) { root.setProperty('--accent', v); root.setProperty('--accent-fill', v); } else { root.removeProperty('--accent'); root.removeProperty('--accent-fill'); }
      $$('[data-accent]').forEach(function(x){ x.setAttribute('aria-checked', String(x === b)); });
    });
  });
  var reduce = $('[data-local=reduce]');
  reduce.addEventListener('click', function(){
    var on = reduce.getAttribute('aria-checked') !== 'true';
    reduce.setAttribute('aria-checked', String(on));
    $('.switch-state', reduce).textContent = ui.stateText(on);
    document.documentElement.dataset.reducedTransparency = String(on);
  });

  // ---------- 原型控制 ----------
  $('#phone').addEventListener('change', function(e){ document.body.classList.toggle('phone', e.target.checked); });
  $('#theme').addEventListener('change', function(e){
    document.documentElement.dataset.theme = e.target.value;
    $$('[data-theme-set]').forEach(function(x){ x.setAttribute('aria-pressed', String(x.getAttribute('data-theme-set') === e.target.value)); });
  });
  $('#material').addEventListener('change', function(e){ document.documentElement.dataset.material = e.target.value; });
})();