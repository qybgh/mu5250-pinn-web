/* PINN material study. Original implementation. No device/network API calls. */
(() => {
  'use strict';
  const Radio = window.PinnRadio;
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const paths = window.PinnIcons;
  const icon = name => {
    const symbol=Object.hasOwn(paths,name)?name:'grid';
    return '<svg class="icon" data-symbol="'+symbol+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="'+paths[symbol]+'"/></svg>';
  };
  function hydrateIcons(root = document) { $$('[data-icon]', root).forEach(el => { el.innerHTML = icon(el.dataset.icon); }); }
  const params = new URLSearchParams(location.search);
  const SCENE_ALIAS = {
    connection:'cellular', apn:'sim', esim:'sim', network:'usage', history:'usage', bands:'tuning', celllock:'neighbors',
    main:'wifi', nfc:'wifi', connected:'clients', messages:'sms', comms:'sms', charging:'power', device:'power',
    display:'screen', sleep:'performance', cooling:'performance', versions:'update', maintenance:'update',
    apps:'store', plugins:'store', files:'store', terminal:'installed', 'lost-card':'installed', settings:'appearance'
  };
  function resolveScene(raw) {
    if (!raw) return 'overview';
    const str = String(raw).trim();
    const groups = window.PinnCatalog.navigation.groups.flatMap(g => g.destinations);
    if (str.includes('#')) {
      const hashPart = str.split('#').pop();
      let byHash = SCENE_ALIAS[hashPart] || hashPart;
      for (const d of groups) {
        const sec = d.sections.find(s => s.id === hashPart);
        if (sec && sec.scenes[0]) { byHash = sec.scenes[0]; break; }
      }
      if (window.PinnCatalog.features.some(f => f.scene === byHash)) return byHash;
    }
    const clean = str.replace(/^\/+/, '');
    const mapped = SCENE_ALIAS[clean] || clean;
    if (window.PinnCatalog.features.some(f => f.scene === mapped)) return mapped;
    const dest = groups.find(d => d.id === mapped);
    if (dest) return dest.sections[0]?.scenes[0] || 'overview';
    return 'overview';
  }
  const choice = (key, values, fallback) => values.includes(params.get(key)) ? params.get(key) : fallback;
  const state = {
    focus:params.get('focus') !== '0', topologyExpanded:null, material:choice('material',['A','B','C'],'A'), theme:choice('theme',['light','dark'],'light'),
    radioProfile:choice('radio',Radio.profiles,'sa_v3'),
    viewport:choice('viewport',['auto','phone'],'auto'), background:choice('background',['contour','plain'],'contour'),
    status:choice('state',['normal','empty','missing','stale','offline','error','readonly','busy','unknown'],'normal'),
    scope:choice('scope',['target','b29'],'target'), locale:choice('locale',['zh-CN','en'],'zh-CN'),
    scene:resolveScene(params.get('scene') || 'overview'), reduced:params.get('reduced') === '1', noBlur:params.get('noBlur') === '1',
    loading:true, band:'6', wifiBusy:false, dictionary:{}, dictionaryReady:false,
    wifi:{enabled:true,radio1On:true,radio2On:true,broadcast:true,isolate:false,advOpen:false,nfc:false,idleSleep:true,dualMac:'24+6',coverage:'100',pwRevealed:false,demoPassword:'PinnDemo#2026',current:{combo:'2g_6g',ssid:'PINN-DEMO',ssid2g:'PINN-DEMO-2.4G',security:'wpa3',password:'',country:'US',txpower:'23',idleMin:'10',ch24:'auto',w24:'40',ch5:'auto',w5:'160',ch6:'auto',w6:'320'}},
    form:null
  };
  state.form={...state.wifi.current};
  // 终端数据：支持在线与历史离线、USB NCM 1.2Gbps、Wi-Fi 7 6GHz、限速与按客户端代理分流。
  const clients = [
    {id:'01',name:'示例 MacBook Pro',kind:'laptop',medium:'USB NCM · 1.2 Gbps',band:'USB NCM',signal:'—',ip:'192.0.2.20',ipv6:'2001:db8:2::20',mac:'02:00:5E:10:00:01',access:'今天 08:30',note:'',paused:false,reserved:true,limitDl:0,limitUl:0,routePolicy:'proxy',online:true,targetId:'client-a'},
    {id:'02',name:'示例手机',kind:'phone',medium:'Wi-Fi 7 · 6 GHz 320MHz',band:'6 GHz',signal:'−49 dBm',ip:'192.0.2.21',ipv6:'2001:db8:2::21',mac:'02:00:5E:10:00:02',access:'今天 09:12',note:'',paused:false,reserved:false,limitDl:0,limitUl:0,routePolicy:'proxy',online:true,targetId:'client-b'},
    {id:'03',name:'示例笔记本',kind:'laptop',medium:'Wi-Fi · 5 GHz',band:'5 GHz',signal:'−54 dBm',ip:'192.0.2.22',ipv6:'2001:db8:2::22',mac:'02:00:5E:10:00:03',access:'今天 09:45',note:'',paused:false,reserved:true,limitDl:0,limitUl:0,routePolicy:'direct',online:true,targetId:'client-c'},
    {id:'04',name:'示例工作站',kind:'laptop',medium:'Wi-Fi · 5 GHz',band:'5 GHz',signal:'−61 dBm',ip:'192.0.2.23',ipv6:'2001:db8:2::23',mac:'02:00:5E:10:00:04',access:'今天 10:05',note:'',paused:false,reserved:false,limitDl:50,limitUl:20,routePolicy:'follow',online:true,targetId:'client-d'},
    {id:'05',name:'示例平板',kind:'tablet',medium:'Wi-Fi · 2.4 GHz',band:'2.4 GHz',signal:'—',ip:'192.0.2.24',ipv6:'2001:db8:2::24',mac:'02:00:5E:10:00:05',access:'昨天 21:05',note:'',paused:false,reserved:false,limitDl:0,limitUl:0,routePolicy:'follow',online:false,targetId:'client-e'}
  ];
  // 访问名单：黑白名单二选一，同一张表分别维护（2026-11-25 用户反馈）。
  const accessLists = {mode:'deny',scope:'all',rows:{deny:[],allow:[]}};
  // 记住口令：只在这个演示会话内存里保留，刷新即失效（2026-11-26 用户反馈）。
  const rememberPassword = {on:false,value:''};
  // 记住密码：只记账号名与勾选状态，口令永不保存（2026-11-26 用户反馈）。
  const preview = $('#preview'), main = $('#main'), dialog = $('#overlay');
  let loadTimer, toastTimer, lensTimer, returnFocus, afterClose, dialogKind = '', pendingTab = null, clientNote = null;
  const confirmDialog = $('#confirm-dialog');
  // 统一交互层（PRODUCT 5.5）：确认弹窗、开关、事务条、原位反馈都只有这一套实现。
  const ui = window.PinnInteraction.create({esc:escape,locale:()=>state.locale,dictionary:()=>dictionary,position:d=>positionDialog(d),onLock:()=>{products.sync();refreshWifi();},onReconnect:()=>renderMain()});
  let dictionary={};
  let dictionaryReady=false;
  const products = window.PinnProducts.create({state,dictionary:()=>dictionary,esc:escape,icon,banner,showDialog,closeDialog,toast,ui,
    refresh:()=>renderMain(), navigate:scene=>navigate(scene),
    preferences:d=>{if(['light','dark'].includes(d.theme))state.theme=d.theme;if(['zh-CN','en'].includes(d.locale))state.locale=d.locale;if(typeof d.reduced==='boolean')state.reduced=d.reduced;updateMaterial();},
    clientList:opts=>clientRows(opts), demoName, radioSummary:()=>radioSummary(),
    accessLists, clients, rememberPassword, carrierDetail
  });
  const renderNavigation=()=>{$('#product-navigation').innerHTML=products.nav();};
  const mediaMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const mediaTransparency = matchMedia('(prefers-reduced-transparency: reduce)');
  const blurSupported = CSS.supports('backdrop-filter','blur(1px)') || CSS.supports('-webkit-backdrop-filter','blur(1px)');
  // CSS.supports alone incorrectly reports SVG backdrop support on WebKit.
  // This conservative gate does not claim that every Chromium build renders it.
  const refractionSupported = /(?:Chrome|Chromium|Edg)\//.test(navigator.userAgent) && !/(?:CriOS|FxiOS)/.test(navigator.userAgent) && CSS.supports('backdrop-filter','url("#x")');

  function syncURL() {
    const q = new URLSearchParams({material:state.material,theme:state.theme,scene:state.scene,viewport:state.viewport,background:state.background,state:state.status,radio:state.radioProfile,focus:state.focus?'1':'0',scope:state.scope,locale:state.locale});
    if (state.reduced) q.set('reduced','1');
    if (state.noBlur) q.set('noBlur','1');
    const apn=new URLSearchParams(location.search).get('apn');
    if (apn==='manual') q.set('apn','manual');
    const section=state.scene==='overview'?'':products.sectionOf(state.scene);
    history.replaceState({...history.state,pinnMaterialScene:state.scene},'',location.pathname + '?' + q + (section?'#'+section:''));
  }
  function updateMaterial() {
    document.body.classList.toggle('focus-preview',state.focus);
    $$('[data-review-toggle]').forEach(el=>el.setAttribute('aria-label',state.focus?'打开评审工具':'进入独立预览'));
    // 语言切换：按钮上直接写目标语言，读屏标签说明动作（2026-11-26 用户反馈）。
    $$('[data-locale-toggle]').forEach(el=>{
      el.textContent=state.locale==='en'?'中':'EN';
      el.setAttribute('lang',state.locale==='en'?'zh-CN':'en');
      // 可见文字必须包含在无障碍名称里（axe label-content-name-mismatch）。
      el.setAttribute('aria-label',state.locale==='en'?'中 · 切换到中文':'EN · Switch to English');
    });
    preview.dataset.material = state.material; preview.dataset.theme = state.theme; preview.dataset.background = state.background;
    // 评审外壳与预览共用同一主题轴（2026-11-27）：<html> 与 #preview 同步。
    if (document.documentElement.dataset.theme !== state.theme) document.documentElement.dataset.theme = state.theme;
    // 深浅色按钮显示“点下去会变成什么”：浅色显示月亮，深色显示太阳（2026-11-26 用户反馈）。
    $$('[data-theme-toggle]').forEach(el=>{
      el.innerHTML=icon(state.theme==='light'?'moon':'sun');
      el.setAttribute('aria-label',state.theme==='light'?'切换到深色':'切换到浅色');
    });
    preview.dataset.reduced = String(state.reduced); preview.dataset.noBlur = String(state.noBlur);
    preview.classList.toggle('phone-preview',state.viewport === 'phone');
    preview.classList.toggle('no-native-blur',!blurSupported);
    $$('[data-material]').filter(el => el.tagName === 'BUTTON').forEach(el => el.setAttribute('aria-pressed',String(el.dataset.material === state.material)));
    ['theme','viewport','background','scope','locale'].forEach(key => { if ($('#' + key)) $('#' + key).value = state[key]; });
    $('#state').value = state.status; $('#radio-profile').value = state.radioProfile; $('#reduced').checked = state.reduced; $('#no-blur').checked = state.noBlur;
    if ($('#v3-hst')) $('#v3-hst').checked = products.v3.state.hstActive;
    if ($('#v3-portal')) $('#v3-portal').checked = products.v3.state.portalPending;
    if ($('#v3-bypass')) $('#v3-bypass').checked = products.v3.state.bypassActive;
    products.v3.applyAccentPalette();
    const notes = {
      A:'A / 首期基线：较厚磨砂与清晰阅读层。B/C 保留为后续可选材质；外观、配色与材质独立。',
      B:'B / 分层通透：导航薄、卡片适中、内容厚。观察滚动时不同表面的层次与阅读舒适度。',
      C:'C / 局部液态：在 B 的基础上，只增强导航、分段选择与工具栏边缘；文字和数据不变形。'
    };
    $('#material-description').textContent = notes[state.material];
    const opaque = state.reduced || mediaTransparency.matches;
    const enhanced = state.material === 'C' && refractionSupported && !opaque && !state.noBlur && blurSupported;
    preview.classList.toggle('liquid-ready',enhanced);
    $('#engine-status').textContent = opaque ? '无透明度 · 实色模式' : state.noBlur || !blurSupported ? '无模糊 · 高不透明度降级' : state.material === 'C' ? enhanced ? 'Chromium · SVG 边缘折射' : '当前浏览器 · 磨砂降级' : 'CSS 背景虚化';
    syncDictionary(); syncURL(); renderNavigation(); products.localize(); products.v3.syncScreenFrame(); scheduleLenses(); updateTopology();
    if (dialog.open) positionDialog();
    if (confirmDialog.open) positionDialog(confirmDialog);
  }
  function connection() {
    const signal = radioSummary();
    const top = products.v3.topbarConclusion(signal);
    const pill = $('#connection-pill');
    pill.classList.toggle('offline', top.tone === 'offline');
    pill.classList.toggle('is-warn', top.tone === 'warn');
    pill.classList.toggle('is-hst', top.tone === 'hst');
    pill.innerHTML = '<i></i>' + escape(top.text);
  }
  function radioSummary() { const p=Radio.profile(state.radioProfile);p.slot=products?.v3?.state?.sim?.activeSlot||p.slot;return Radio.summarize(p,['stale','offline'].includes(state.status)?'offline':state.status==='missing'?'error':state.status,state.locale,dictionary); }
  function bars(value) {
    return '<span class="signal-bars" role="img" aria-label="' + (value===null?'信号格数未知':value+' 格信号（设备上报）') + '">' +
      [1,2,3,4,5].map(n=>'<i class="' + (value!==null&&n<=value?'lit':'') + '"></i>').join('') + '</span>';
  }
  function signalMetric(label,m,unit,primary=false) {
    return '<div class="radio-metric' + (primary?' radio-metric-primary':'') + '" data-radio-metric="' + label + '" data-fold="' + (label==='RSRP'?'rsrp':label==='RSRQ'?'rsrq':'noise') + '"><span class="radio-label">' + label +
      '</span><strong>' + m.display + '<small>' + unit + '</small></strong><span class="radio-hint">' +
      (state.status==='offline'?T('上次读数','Previous'):m.hint) + '</span></div>';
  }
  function signalCard() {
    const s=radioSummary();
    const simSlot=products.v3.state.sim.activeSlot;
    const simBadge=simSlot===1?T('SIM 1 外置','SIM 1 External'):T('SIM 2 贴片','SIM 2 Embedded');
    const carrierName=simSlot===1?T('中国移动','China Mobile'):T('中国联通','China Unicom');
    const hstOn=products.v3.state.hstActive || products.v3.state.tuning.hstEnhance;
    const hstPill=hstOn?'<span class="v3-capsule is-hst">'+icon('train')+(products.v3.state.hstActive?'HST':T('HST 就绪','HST Ready'))+'</span>':'';
    const aggLine=state.radioProfile==='sa_v3'&&!s.failed&&!s.stale
      ? 'PCC n78 100MHz + SCC n41 100MHz · 5QI 9 · AMBR 1000/300 Mbps'
      : s.primaryBand + (s.primaryWidth===null?T(' · 主带宽未知',' · Primary unknown'):(state.locale==='en'?' · Primary ':' · 主 ')+s.primaryWidth+' MHz') + ' / ' + s.bandwidth;
    return '<section class="signal-summary glass content-surface" aria-label="蜂窝连接与载波聚合"><header class="signal-head"><h2 class="sr-only">蜂窝连接</h2><div class="radio-identity" data-fold="connection"><div class="radio-mode"><strong data-radio-rat>' + s.mode + '</strong>' + bars(s.bars) + hstPill + '</div><div class="radio-context"><span data-sample>' + escape(s.operator?carrierName:s.operator||'—') + ' · ' + escape(simBadge) + '</span><span>' + s.registration + (s.roaming===T('漫游','Roaming')?' · '+T('漫游','Roaming'):'') + '</span></div></div><button class="help-button" type="button" data-help="radio" aria-label="怎样理解无线指标">' + icon('help') + '</button></header>' +
      '<div class="signal-main">' + signalMetric('RSRP',s.metrics.rsrp,'dBm',true) + signalMetric('RSRQ',s.metrics.rsrq,'dB') + signalMetric(s.noiseKind,s.metrics.noise,'dB') + '</div>' +
      '<div class="radio-assessment" data-radio-tone="' + s.tone + '">' + icon(s.tone==='warn'?'alert':'help') + '<p data-radio-message>' + s.message + '</p></div>' +
      '<footer class="radio-aggregation"><div data-fold="aggregation"><strong data-radio-aggregation>' + s.aggregation + '</strong><span data-radio-bandwidth>' + escape(aggLine) + '</span></div></footer></section>';
  }
  // 连接页的载波明细：内联卡片（2026-11-26 用户反馈），不再提供概览/弹窗入口。
  function carrierDetail() {
    const s=radioSummary();
    const states={active:T('活动','Active'),configured:T('已配置 · 待调度','Configured, idle'),inactive:T('未活动','Inactive'),unknown:T('状态未知','Unknown')};
    const head='<header class="panel-header"><h2>'+T('载波明细','Carriers')+'</h2><span class="carrier-total">'+escape(s.aggregation)+' · '+escape(s.bandwidth)+'</span></header>';
    const body=s.failed
      ? '<p class="task-empty">'+T('读取失败，暂不显示旧载波列表。','Read failed; the previous carrier list is not shown.')+'</p>'
      : s.rows.length
        ? '<ul class="carrier-list">'+s.rows.map(c=>'<li><div><strong>'+escape(c.rat+' '+c.role)+'</strong><span>'+escape(c.band)+' · '+(c.width===null?T('带宽未知','Width unknown'):c.width+' MHz')+'</span></div><span class="carrier-state'+(c.status==='active'?' is-active':'')+'">'+(s.stale?T('上次：','Previously: '):'')+states[c.status]+'</span></li>').join('')+'</ul>'
        : '<p class="task-empty">'+T('尚未取得载波摘要，不能据此判断未启用聚合。','No carrier summary yet; aggregation cannot be ruled out.')+'</p>';
    const anchor=s.anchor?'<p class="carrier-anchor">'+T('LTE 锚点单列 · RSRP ','LTE anchor · RSRP ')+s.anchor.rsrp.display+' dBm · '+s.noiseKind+' '+s.anchor.noise.display+' dB</p>':'';
    return '<section class="panel glass content-surface task-content carrier-card">'+head+body+anchor+'<p class="field-note">'+T('同一频段可能包含多条载波；已配置不等于当前活动，带宽合计不等于实际网速。','One band can carry several carriers; configured is not active, and added bandwidth is not actual speed.')+'</p></section>';
  }
  function banner() {
    const statuses = {
      empty:['这里没有记录','这是成功读取后的空结果，不是读取失败。',''],
      missing:['数据未上报','尚未取得此项观测，不能把它当作零或关闭。',''],
      stale:['陈旧','当前显示的是上次读数，请先恢复连接。','恢复连接'],
      busy:['示例正在处理','操作仅在本页内存中模拟，可取消等待。','取消等待'],
      offline:['连接已中断','下面保留的是上次示例读数，不能代表设备当前状态。','恢复连接'],
      error:['部分内容读取失败','概览仍可查看；客户端和配置暂时没有新的结果。','重新读取'],
      readonly:['当前为只读模式','可以查看状态；更改设置的入口不可用。',''],
      unknown:['上次提交结果未知','不会自动重新提交。请查询结果，确认后再继续。','查询结果']
    };
    if (!statuses[state.status]) return '';
    const [title,body,action] = statuses[state.status];
    return '<section class="state-banner" role="status">' + icon('alert') + '<div><strong>' + title + '</strong><p>' + body + '</p></div>' + (action ? '<button type="button" class="text-button" data-recover>' + action + '</button>' : '') + '</section>';
  }
  function metric(label,value,unit,note,name,key) {
    return '<article class="metric glass" data-fold="' + key + '"><div class="metric-top"><span>' + label + '</span>' + icon(name) + '</div><div class="metric-number">' + value + '<small>' + unit + '</small></div><p class="metric-note">' + note + '</p></article>';
  }
  function node(position,label,kind,action,extra,linkKind='') {
    return '<button type="button" class="topology-node '+position+'" data-link-kind="'+linkKind+'" '+action+'><span class="node-symbol">'+icon(kind)+'</span><strong>'+label+'</strong>'+(extra?'<small>'+extra+'</small>':'')+'</button>';
  }
  // 终端行与真实实现同一结构：左名称+地址，右在线状态+接入方式（2026-11-25 用户反馈）。
  // 接入介质：数据保存中文原值，英文界面按同一词表显示（2026-11-28）。
  function mediumLabel(medium) {
    return {'有线网络':'Wired','有线':'Wired','USB NCM · 1.2 Gbps':'USB NCM · 1.2 Gbps','USB NCM':'USB NCM','Wi-Fi 7 · 6 GHz 320MHz':'Wi-Fi 7 · 6 GHz 320MHz','6 GHz':'6 GHz','Wi-Fi · 5 GHz':'Wi-Fi · 5 GHz','Wi-Fi · 2.4 GHz':'Wi-Fi · 2.4 GHz','5 GHz':'5 GHz','2.4 GHz':'2.4 GHz','有线网络 · 1 Gbps':'Wired · 1 Gbps'}[medium] || medium;
  }
  // 合成终端名：数据保存中文原值，英文界面用同一套示例名（2026-11-28）。
  function demoName(name) {
    if (state.locale !== 'en') return name;
    return {'示例 MacBook Pro':'Example MacBook Pro','示例笔记本':'Example laptop','示例工作站':'Example workstation','示例手机':'Example phone','示例平板':'Example tablet','测试发件人 A':'Test sender A','测试发件人 B':'Test sender B'}[name] || name;
  }
  function clientTag(c) {
    const tags=[];
    if(c.routePolicy==='proxy')tags.push('<span class="v3-client-tag is-proxy">'+T('代理','Proxy')+'</span>');
    else if(c.routePolicy==='direct')tags.push('<span class="v3-client-tag">'+T('直连','Direct')+'</span>');
    if(c.limitDl>0||c.limitUl>0)tags.push('<span class="v3-client-tag is-limit">'+T('限速 ','Limit ')+(c.limitDl||c.limitUl)+'M</span>');
    return tags.join('');
  }
  function clientRowMarkup(c) {
    const online = c.online && !c.paused;
    return '<button type="button" class="client-row-button" data-client="' + c.id + '" aria-haspopup="dialog">' +
      '<span class="client-label"><strong data-user' + (c.note ? '' : ' data-sample') + '>' + escape(c.note || demoName(c.name)) + '</strong><small>' + c.ip + '</small></span>' +
      '<span class="client-row-state"><span class="v3-client-badges">' + clientTag(c) + '<span class="' + (online ? 'client-online' : 'client-offline') + '">' + (c.paused ? T('已暂停', 'Paused') : online ? T('在线', 'Online') : T('离线', 'Offline')) + '</span></span><span class="client-band">' + T(escape(c.medium), mediumLabel(c.medium)) + '</span></span>' +
      icon('arrow') + '</button>';
  }
  function clientRows(opts = {}) {
    if (state.status === 'empty') return '';
    const filter = opts.filter || 'all';
    const q = (opts.query || '').trim().toLowerCase();
    const list = clients.filter(c => {
      if (opts.onlineOnly && !c.online) return false;
      if (filter === 'online' && (!c.online || c.paused)) return false;
      if (filter === 'offline' && c.online && !c.paused) return false;
      if (filter === 'proxy' && c.routePolicy !== 'proxy') return false;
      if (q && !(c.name + ' ' + (c.note || '') + ' ' + c.ip + ' ' + c.mac + ' ' + c.medium).toLowerCase().includes(q)) return false;
      return true;
    });
    return list.map(c => '<div class="client-row" data-client-row="' + c.id + '">' + clientRowMarkup(c) + '</div>').join('');
  }
  function asyncContent(content) {
    if (state.loading) return '<div class="loading-panel" role="status"><p>正在读取示例状态…</p><span class="skeleton"></span></div>';
    if (state.status === 'error') return '<div class="error-panel"><strong>暂时无法读取</strong><p>没有把读取失败当成空列表。你可以重试，其他页面仍然可用。</p><button class="button" type="button" data-recover>' + icon('refresh') + '重新读取</button></div>';
    return content;
  }
  function overview() {
    const radio=radioSummary();
    const v3=products.v3.state;
    const wispActive=Boolean(v3.wisp?.enabled && !v3.portalPending && v3.wisp.saved?.[0]?.state==='connected');
    const wispNet=v3.wisp?.saved?.[0];
    const topologyOpen=state.topologyExpanded ?? preview.clientWidth>580;
    const fact=(key,label,value)=>'<div data-fold="'+key+'"><dt>'+label+'</dt><dd>'+value+'</dd></div>';
    const bypassOn=v3.bypassActive;
    const onlineClients=clients.filter(c=>c.online&&!c.paused);
    const batNote=bypassOn?T('真旁路保电 · 0 mA','0 mA Bypass'):T('PD 快充中 · +3.4A','PD Fast Charge');
    const dl=products.v3.fmtRateParts(342.8,'Mb/s'),ul=products.v3.fmtRateParts(68.4,'Mb/s');
    const qDay=products.v3.fmtQuotaParts(12.7),qMon=products.v3.fmtQuotaParts(68.2),qRem=products.v3.fmtQuotaParts(231.8),qCap=products.v3.fmtQuota(300);
    const wispCard=wispActive&&wispNet
      ? '<section class="panel glass content-surface wisp-upstream-card"><header class="panel-header"><h2>'+T('无线中继出口已接管','Smart WISP Active Upstream')+'</h2><button type="button" class="text-button" data-route="relay">'+T('中继管理','Manage WISP')+'</button></header><dl class="wisp-upstream-grid"><div><dt>'+T('上游热点','Upstream SSID')+'</dt><dd>'+escape(T(wispNet.ssid,wispNet.ssidEn||wispNet.ssid))+'</dd></div><div><dt>'+T('频段与信道','Band & Channel')+'</dt><dd>'+escape(wispNet.band)+' · -54 dBm</dd></div><div><dt>'+T('中继 WAN 地址','WISP WAN IP')+'</dt><dd>192.168.31.108</dd></div><div><dt>'+T('蜂窝状态','Cellular Standby')+'</dt><dd>'+T('5G 热备待命','5G Hot Standby')+'</dd></div></dl></section>'
      : '';
    return products.v3.conclusionStrip('overview') + banner() + '<div class="overview-summary">' + signalCard() +
      '<section class="metric-grid overview-live" aria-label="'+T('实时链路与电量','Live link and battery')+'">' +
      metric(T('下载','Download'),dl.num,dl.unit,wispActive?T('WISP 无线中继','WISP relay'):T('IPAv5.5 卸载','IPAv5.5 offload'),'down','download') + metric(T('上传','Upload'),ul.num,ul.unit,'','up','upload') +
      metric(T('电量','Battery'),'80','%',batNote,'battery','battery') + metric(T('在线终端','Online clients'),String(onlineClients.length),T('台',''),T('USB NCM + 6G/5G','USB NCM + 6G/5G'),'devices','clients') + '</section>' +
      '<section class="device-vitals glass content-surface" aria-label="'+T('设备运行指标','Device vitals')+'"><h2 class="sr-only">'+T('设备运行指标','Device vitals')+'</h2><dl>'+fact('temperature',T('CPU / 电池温度','CPU / Battery'),'41.0<small>/ 35.2°C</small>')+fact('cpu',T('CPU 使用率','CPU load'),'12<small>%</small>')+fact('memory',T('内存使用率','Memory'),'34<small>%</small>')+fact('uptime',T('运行时间','Uptime'),'6天4时')+'</dl></section>' +
      '<section class="traffic-vitals glass content-surface" aria-label="'+T('流量用量','Traffic usage')+'"><h2 class="sr-only">'+T('流量用量','Traffic usage')+'</h2><dl>'+fact('day',T('今日用量','Today'),qDay.num+'<small>'+qDay.unit+'</small>')+fact('month',T('本月用量','This month'),qMon.num+'<small>'+qMon.unit+'</small>')+fact('remaining',T('本月剩余','Remaining'),qRem.num+'<small>'+qRem.unit+'</small>')+'</dl><div class="quota-compact"><progress value="68.2" max="300" aria-label="'+T('本月已用 68.2 GB，共 300 GB','Used 68.2 GB of 300 GB this month')+'"></progress><span>'+T('额度 ','Quota ')+qCap+T(' · 1 日重置',' · Day 1 reset')+'</span></div></section></div>' +
      products.v3.overviewPluginStrip() +
      '<div class="overview-secondary">'+wispCard+'<details class="panel glass topology-disclosure"'+(topologyOpen?' open':'')+'><summary><h2>'+T('网络拓扑','Network topology')+'</h2><span>'+onlineClients.length+T(' 台在线终端',' online clients')+'</span>'+icon('arrow')+'</summary><div class="topology" data-topology aria-label="'+T('互联网连接到 MU5250，再连接在线终端','Internet to MU5250 to connected clients')+'"><svg class="connections" aria-hidden="true"></svg>' +
      node('upstream',wispActive&&wispNet?'WISP · '+escape(T(wispNet.ssid,wispNet.ssidEn||wispNet.ssid)):T('互联网','Internet'),wispActive?'wifi':'cloud','data-open="internet"',wispActive?escape((wispNet?.band||'5 GHz')+' · -54 dBm'):radio.mode) + node('router','MU5250','router','data-open="router"','v3.0-rc1') +
      '<div class="topology-branches">'+onlineClients.map(c => node('',demoName(c.name),c.kind,'data-client="' + c.id + '"',mediumLabel(c.band),c.band.includes('2.4')?'secondary':'')).join('')+'</div>'+
      '</div><div class="topology-caption"><span class="legend"><span>6G / 5G / NCM</span><span>2.4 GHz</span></span><span>'+T('点击节点查看详情','Select any node for details')+'</span></div></details>' +
      '<section class="panel glass content-surface overview-clients"><header class="panel-header"><h2>'+T('已连终端','Connected clients')+'</h2><button type="button" class="text-button" data-route="clients">'+T('全部终端','All clients')+'</button></header>' + asyncContent('<div class="client-list">' + clientRows({onlineOnly:true}) + '</div>') + '</section></div>';
  }
  function updateTopology() {
    window.PinnTopology?.mount($('[data-topology]'));
    const details=$('.topology-disclosure');
    if(details && state.topologyExpanded===null)details.open=preview.clientWidth>580;
  }
  const selected = (a,b) => a === b ? ' selected' : '';
  // ---- Wi-Fi 主网络（WCN7851 双物理 MAC 硬件实态架构 + 断连提示） ----
  const T=(zh,fb)=>products.t(zh,fb);
  const WIFI_COMBOS=[
    ['2g_5g',['2.4G + 5G 双频合一（推荐兼容）','2.4G + 5G Smart Connect (Recommended)']],
    ['2g_5g_mlo',['2.4G + 5G Wi-Fi 7 MLO（双频多链路聚合）','2.4G + 5G Wi-Fi 7 MLO (Multi-Link)']],
    ['2g_5g_split',['2.4G + 5G 双频分立（独立名称）','2.4G + 5G Separate SSIDs']],
    ['2g_6g',['2.4G + 6G 双频合一（320MHz + RNR 引导）','2.4G + 6G Smart Connect (320MHz + RNR)']],
    ['2g_6g_mlo',['2.4G + 6G Wi-Fi 7 MLO（320MHz 极速聚合）','2.4G + 6G Wi-Fi 7 MLO (320MHz)']],
    ['2g_6g_split',['2.4G + 6G 双频分立（独立名称）','2.4G + 6G Separate SSIDs']],
    ['5g',['仅 5 GHz（160MHz 纯净高速）','5 GHz Only (160MHz Pure)']],
    ['6g',['仅 6 GHz（320MHz Wi-Fi 7 专频）','6 GHz Only (320MHz Wi-Fi 7)']],
    ['2g',['仅 2.4 GHz（穿墙覆盖 / IoT 兼容）','2.4 GHz Only (Long Range / IoT)']]
  ];
  const WIFI_COUNTRIES=[
    ['CN',['中国 (CN)','China (CN)']],
    ['US',['美国 (US · 支持 6GHz 320M)','United States (US · 6 GHz 320M)']],
    ['HK',['中国香港 (HK)','Hong Kong (HK)']],
    ['JP',['日本 (JP)','Japan (JP)']],
    ['DE',['德国 (DE)','Germany (DE)']]
  ];
  const WIFI_LABELS={combo:['射频工作模式','Radio mode'],ssid:['网络名称','Network name'],ssid2g:['2.4 GHz 网络名称','2.4 GHz network name'],security:['安全方式','Security'],password:['密码','Password'],country:['国家/地区码','Country code'],txpower:['发射功率','Transmit power'],ch24:['2.4 GHz 信道','2.4 GHz channel'],w24:['2.4 GHz 带宽','2.4 GHz width'],ch5:['5 GHz 信道','5 GHz channel'],w5:['5 GHz 带宽','5 GHz width'],ch6:['6 GHz 信道','6 GHz channel'],w6:['6 GHz 带宽','6 GHz width']};
  const WIFI_NOTICE=['combo','ssid','ssid2g','security','password','country','ch24','w24','ch5','w5','ch6','w6'];
  const SECURITY={wpa2wpa3:['WPA2/WPA3 混合','WPA2/WPA3 mixed'],wpa3:'WPA3-SAE',wpa2:'WPA2-PSK',none:['开放（不加密）','Open (none)']};
  function wifiValue(k,v,after){
    if(k==='password')return after?T('新密码（不显示）','New password (hidden)'):T('已设置（不显示）','Set (hidden)');
    if(k==='combo'){const f=WIFI_COMBOS.find(x=>x[0]===v);return f?products.pair(f[1]):String(v);}
    if(k==='country')return String(v);
    if(k==='txpower')return v+' dBm';
    if(k==='security'){const s=SECURITY[v];return Array.isArray(s)?products.pair(s):(s||String(v));}
    if(k.startsWith('ch'))return v==='auto'?T('自动','Automatic'):T('信道 ','Channel ')+v;
    if(k==='w24'||k==='w5'||k==='w6')return v+' MHz'+(v==='320'?' (EHT)':'');
    if(typeof v==='boolean')return ui.stateText(v);
    return String(v);
  }
  const wifiLabel=k=>products.pair(WIFI_LABELS[k]);
  const wifiSummary=(values,keys)=>keys.map(k=>wifiLabel(k)+' '+wifiValue(k,values[k],false)).join(T('、',', '));
  function wifiDirtyKeys(){
    const c=state.wifi.current,f=state.form;
    return Object.keys(WIFI_LABELS).filter(k=>{
      if(k==='password')return !!f.password && f.password!==state.wifi.demoPassword;
      if(k==='ssid2g'&&!comboBands(f.combo).split&&!comboBands(c.combo).split)return false;
      return f[k]!==c[k];
    });
  }
  function comboBands(combo){
    if(combo==='6g')return {r1:'6g',r2:null,bands:['6'],mlo:false,split:false,bandSteering:false};
    if(combo==='5g')return {r1:'5g',r2:null,bands:['5'],mlo:false,split:false,bandSteering:false};
    if(combo==='2g')return {r1:null,r2:'2g',bands:['24'],mlo:false,split:false,bandSteering:false};
    if(combo==='2g_6g_mlo')return {r1:'6g',r2:'2g',bands:['6','24'],mlo:true,split:false,bandSteering:true};
    if(combo==='2g_6g_split')return {r1:'6g',r2:'2g',bands:['6','24'],mlo:false,split:true,bandSteering:false};
    if(combo==='2g_6g')return {r1:'6g',r2:'2g',bands:['6','24'],mlo:false,split:false,bandSteering:true};
    if(combo==='2g_5g_mlo')return {r1:'5g',r2:'2g',bands:['5','24'],mlo:true,split:false,bandSteering:true};
    if(combo==='2g_5g_split')return {r1:'5g',r2:'2g',bands:['5','24'],mlo:false,split:true,bandSteering:false};
    return {r1:'5g',r2:'2g',bands:['5','24'],mlo:false,split:false,bandSteering:true};
  }
  function wifi() {
    const blocked = state.status !== 'normal' || state.loading, ro = blocked;
    const c=state.wifi.current, f=state.form, dis=ro?' disabled':'';
    const liveCb=comboBands(c.combo);
    const cb=comboBands(f.combo);
    const b = cb.r1 === '6g' ? '6' : (cb.r1 === '5g' ? '5' : '24');
    state.band = b;
    const reason=T('设备未就绪或处于只读模式，暂不能修改；输入会保留。','Device not ready or read-only; your input is kept.');
    const row=(key,label,control,note)=>'<div class="form-row" data-key="'+key+'"><div class="field-label">'+label+'</div><div class="form-field">'+control+(note?'<p class="field-note">'+note+'</p>':'')+'<p class="field-error" id="err-'+key.replace(/\d+$/,'')+'" hidden></p></div></div>';
    const wifiClients=clients.filter(x=>x.online&&!x.paused&&!String(x.band||'').includes('USB'));
    const cntOf=bandTag=>wifiClients.filter(x=>String(x.band||'').toLowerCase().includes(bandTag)).length;
    const liveR1BandLbl=liveCb.r1==='6g'?'6 GHz':liveCb.r1==='5g'?'5 GHz':'';
    const liveR1Width=liveCb.r1==='6g'?c.w6:c.w5;
    const liveR1Ch=liveCb.r1==='6g'?c.ch6:c.ch5;
    const liveR1On=state.wifi.enabled && !!liveCb.r1;
    const liveR2On=state.wifi.enabled && !!liveCb.r2;
    const liveDual=liveCb.bands.length>1;
    const wispActive=Boolean(products.v3.state.wisp?.enabled && !products.v3.state.portalPending && products.v3.state.wisp.saved?.[0]?.state==='connected');
    const liveSecVal=liveCb.r1==='6g'?'wpa3':c.security;
    const liveSecSummary=wifiValue('security',liveSecVal);
    const liveComboLbl=products.pair((WIFI_COMBOS.find(x=>x[0]===c.combo)||WIFI_COMBOS[0])[1]);
    const idleOpts=[['0',['关闭（常开）','Off (always on)']],['10',['10 分钟','10 minutes']],['15',['15 分钟','15 minutes']],['30',['30 分钟','30 minutes']]];
    const modeNote=liveCb.mlo
      ? T('Wi-Fi 7 MLO 多链路聚合已生效','Wi-Fi 7 MLO multi-link active')
      : (liveCb.bandSteering ? T('多频合一已生效（双频同名称）','Smart Connect active (unified SSID)') : (liveCb.split ? T('双频分立广播（独立 2.4G 名称）','Separate 2.4G/High SSIDs') : T('单频专注广播','Single-band broadcast')));

    const statusPanel='<section class="panel glass content-surface task-content" aria-label="'+T('WCN7851 实时射频状态','WCN7851 live radio status')+'">'+
      '<div class="v3-card-head"><div><h2>'+T('WCN7851 实时射频状态','WCN7851 live radio status')+'</h2><p class="hint">'+escape(state.wifi.enabled ? (T('当前模式：','Active mode: ') + liveComboLbl) : T('无线总开关已关闭，所有射频广播已暂停。','Wi-Fi switch is off; all radio broadcasts are paused.'))+'</p></div>'+
      '<button type="button" class="text-button" data-route="clients">'+T('已连终端','Connected')+' ('+String(wifiClients.length)+') →</button></div>'+
      '<dl class="v3-stat-grid">'+
        '<div><dt>'+(liveCb.mlo?T('MLO 高频链路','MLO high link'):T('主高频射频 (wlan2)','Primary high-band (wlan2)'))+'</dt><dd>'+(!liveR1On ? T('未启用','Inactive') : escape(liveR1BandLbl+' · '+liveR1Width+' MHz')+'<br><small class="v3-mono">'+(liveR1Ch==='auto'?T('自动信道','Auto ch'):T('信道 ','Ch ')+liveR1Ch)+' · '+c.txpower+' dBm · '+cntOf(liveCb.r1==='6g'?'6':'5')+T(' 台终端',' clients')+'</small>')+'</dd></div>'+
        '<div><dt>'+(liveCb.mlo?T('MLO 2.4G 链路','MLO 2.4G link'):T('辅射频 (wlan0)','Secondary radio (wlan0)'))+'</dt><dd>'+(wispActive ? T('WISP 上游中继占用','Used by Smart WISP STA') : (!liveR2On ? T('单频模式未启用','Inactive in single-band') : escape('2.4 GHz · '+c.w24+' MHz')+'<br><small class="v3-mono">'+(c.ch24==='auto'?T('自动信道','Auto ch'):T('信道 ','Ch ')+c.ch24)+' · '+c.txpower+' dBm · '+cntOf('2.4')+T(' 台终端',' clients')+'</small>'))+'</dd></div>'+
        '<div><dt>'+T('安全加密与地区域','Security & domain')+'</dt><dd>'+escape(liveSecSummary+' · '+c.country)+'<br><small>'+escape(modeNote)+'</small></dd></div>'+
      '</dl></section>';

    const switchesCard='<section class="panel glass content-surface switch-card wifi-switches" aria-label="'+T('全局无线控制','Global wireless controls')+'">'+
      '<div class="switch-row" data-audit="action.wifi.radio.set"><div><strong>'+T('Wi-Fi 总开关','Wi-Fi switch')+'</strong><p class="hint">'+T('一键开启或暂停 WCN7851 无线广播，USB-C 管理连接不受影响。','Enables or pauses WCN7851 radios; USB-C admin access stays online.')+'</p></div>'+ui.switchHtml({key:'wifi:enabled',on:state.wifi.enabled,label:T('Wi-Fi 总开关','Wi-Fi switch'),disabled:blocked,notice:true,describedBy:'fb-wifi-enabled'})+'</div>'+
      '<p class="feedback" id="fb-wifi-enabled" data-feedback="wifi:enabled" aria-live="polite"></p>'+
      '<div class="switch-row" data-audit="action.wifi.broadcast.set"><div><strong>'+T('广播网络名称 (SSID)','Broadcast network name (SSID)')+'</strong><p class="hint">'+T('关闭后隐藏所有启用频段的网络名称，需手动输入方能连接。','Hides SSID broadcast across active bands; clients must enter SSID manually.')+'</p></div>'+ui.switchHtml({key:'wifi:broadcast',on:state.wifi.broadcast,label:T('广播网络名称','Broadcast name'),disabled:blocked,notice:true,describedBy:'fb-wifi-broadcast'})+'</div>'+
      '<p class="feedback" id="fb-wifi-broadcast" data-feedback="wifi:broadcast" aria-live="polite"></p>'+
      '<div class="switch-row" data-audit="action.wifi.isolate.set"><div><strong>'+T('无线终端隔离 (AP Isolation)','Wireless AP isolation')+'</strong><p class="hint">'+T('开启后接入同一热点的手机与电脑之间互不可达，仅访问公网与网关。','Blocks direct peer-to-peer traffic between wireless clients.')+'</p></div>'+ui.switchHtml({key:'wifi:isolate',on:state.wifi.isolate,label:T('无线终端隔离','AP isolation'),disabled:blocked,notice:true,describedBy:'fb-wifi-isolate'})+'</div>'+
      '<p class="feedback" id="fb-wifi-isolate" data-feedback="wifi:isolate" aria-live="polite"></p>'+
      '<div class="switch-row" data-audit="action.wifi.nfc.set"><div><strong>'+T('NFC 一碰连配网','NFC tap-to-join')+'</strong><p class="hint">'+T('手机轻触机身即可免输密码接入主网络。','NFC phones tap body to join without typing password.')+'</p></div>'+ui.switchHtml({key:'wifi:nfc',on:state.wifi.nfc,label:T('NFC 一碰连配网','NFC tap-to-join'),disabled:blocked,notice:true,describedBy:'fb-wifi-nfc'})+'</div>'+
      '<p class="feedback" id="fb-wifi-nfc" data-feedback="wifi:nfc" aria-live="polite"></p>'+
      '<div class="switch-row is-select" data-audit="planned.wifi.idle_sleep"><div><strong>'+T('空闲无终端自动休眠','Idle Wi-Fi auto-sleep')+'</strong><p class="hint">'+T('连续指定分钟无无线客户端连接时挂起射频省电。','Suspends radios after N idle minutes with zero wireless clients.')+'</p></div>'+
      '<select class="pref-select" id="wifi-idle-min" name="idleMin" aria-label="'+T('空闲无终端自动休眠','Idle Wi-Fi auto-sleep')+'"'+dis+'>'+idleOpts.map(([v,lbl])=>'<option value="'+v+'"'+selected(state.wifi.current.idleMin,v)+'>'+products.pair(lbl)+'</option>').join('')+'</select></div>'+
      '<p class="feedback" id="fb-wifi-sleep" data-feedback="wifi:idle_sleep" aria-live="polite"></p>'+
      (blocked?'<p class="disabled-reason">'+reason+'</p>':'')+'<p class="disabled-reason" data-saving-reason hidden></p></section>';

    const r1BandLbl=cb.r1==='6g'?'6 GHz':cb.r1==='5g'?'5 GHz':'';
    const r1Width=cb.r1==='6g'?f.w6:f.w5;
    const r1Ch=cb.r1==='6g'?f.ch6:f.ch5;
    const secKeys = (b==='6'||(cb.mlo&&cb.bands.includes('6'))) ? ['wpa3'] : (cb.mlo ? ['wpa2wpa3','wpa3'] : Object.keys(SECURITY));
    const secVal = secKeys.includes(f.security) ? f.security : secKeys[0];
    const hiKey = cb.r1==='6g' ? '6' : '5';
    const hiChans = hiKey==='6' ? ['37','69','101'] : ['36','44','149'];
    const hiWidths = hiKey==='6' ? [['80','80 MHz'],['160','160 MHz'],['320','320 MHz EHT (Wi-Fi 7)']] : [['40','40 MHz'],['80','80 MHz'],['160','160 MHz']];
    const show2gSsid = !!(cb.split && cb.r1 && cb.r2==='2g' && !wispActive);
    const pwVal = state.wifi.pwRevealed ? (f.password || state.wifi.demoPassword) : f.password;
    const bandHeaderCtrl = '<span class="v3-capsule">' + (liveDual ? (liveCb.mlo ? T('Wi-Fi 7 MLO 并发', 'Wi-Fi 7 MLO') : T('Dual-MAC 并发', 'Dual-MAC')) : ((c.combo==='2g'?'2.4 GHz':(c.combo==='6g'?'6 GHz':'5 GHz')) + ' ' + T('单频', 'Single-Band'))) + '</span>';
    const advMeta = [
      f.country,
      f.txpower + ' dBm',
      cb.r1 ? (r1BandLbl + ' ' + (r1Ch==='auto' ? T('自动','Auto') : ('Ch ' + r1Ch)) + '/' + r1Width + 'M') : null,
      (cb.r2==='2g' && !wispActive) ? ('2.4G ' + (f.ch24==='auto' ? T('自动','Auto') : ('Ch ' + f.ch24)) + '/' + f.w24 + 'M') : null
    ].filter(Boolean).join(' · ');

    const hiRows = cb.r1 ? (
      row('ch'+hiKey,'<label for="wifi-channel">'+r1BandLbl+' '+T('信道','channel')+'</label><button class="help-button" type="button" data-help="channel" aria-label="关于信道">'+icon('help')+'</button>','<select id="wifi-channel" name="chHigh" data-audit="planned.wifi.channel"'+dis+'><option value="auto"'+selected(f['ch'+hiKey],'auto')+'>'+T('自动选择（建议）','Automatic (recommended)')+'</option>'+hiChans.map(v=>'<option value="'+v+'"'+selected(f['ch'+hiKey],v)+'>'+T('信道 ','Channel ')+v+(hiKey==='6'?' (PSC)':'')+'</option>').join('')+'</select>','') +
      row('w'+hiKey,'<label for="wifi-width">'+r1BandLbl+' '+T('信道带宽','channel width')+'</label>','<select id="wifi-width" name="wHigh" data-audit="planned.wifi.width"'+dis+'>'+hiWidths.map(([v,lbl])=>'<option value="'+v+'"'+selected(f['w'+hiKey],v)+'>'+lbl+'</option>').join('')+'</select>',hiKey==='6'?T('320 MHz EHT 超宽频信道需配合支持 Wi-Fi 7 的终端发挥峰值吞吐。','320 MHz EHT delivers multi-gigabit speeds with Wi-Fi 7 clients.'):'')
    ) : '';
    const r2Rows = (cb.r2==='2g' && !wispActive) ? (
      row('ch24','<label for="'+(cb.r1?'wifi-channel-2g':'wifi-channel')+'">2.4 GHz '+T('信道','channel')+'</label>','<select id="'+(cb.r1?'wifi-channel-2g':'wifi-channel')+'" name="ch24"'+dis+'><option value="auto"'+selected(f.ch24,'auto')+'>'+T('自动选择（建议）','Automatic (recommended)')+'</option>'+['1','6','11'].map(v=>'<option value="'+v+'"'+selected(f.ch24,v)+'>'+T('信道 ','Channel ')+v+'</option>').join('')+'</select>','') +
      row('w24','<label for="'+(cb.r1?'wifi-width-2g':'wifi-width')+'">2.4 GHz '+T('信道带宽','channel width')+'</label>','<select id="'+(cb.r1?'wifi-width-2g':'wifi-width')+'" name="w24"'+dis+'><option value="20"'+selected(f.w24,'20')+'>20 MHz</option><option value="40"'+selected(f.w24,'40')+'>40 MHz</option></select>','')
    ) : '';
    const comboNote = f.combo === '6g'
      ? T('注意：仅 6 GHz 频段要求客户端硬件支持 Wi-Fi 6E/7 且地区码未被限制；未支持 6 GHz 的设备将无法搜到此热点。','Note: 6 GHz-only requires Wi-Fi 6E/7 clients without regional 6 GHz restrictions; Wi-Fi 6 or CN devices will not see it.')
      : (cb.mlo
        ? T('Wi-Fi 7 MLO 模式将双频绑定为同一 MLD 节点（需 WPA2/WPA3 或 WPA3），支持 Wi-Fi 7 手机/电脑双频聚合与非 MLO 设备兼容回落。','Wi-Fi 7 MLO binds dual bands under one MLD AP (WPA2/WPA3 or WPA3) with backward compatibility.')
        : T('切换射频工作模式不会立即中断当前连接，点击底部「保存并应用」后生效。','Changing mode edits draft only; click Save & apply below to activate.'));

    const form='<form id="wifi-form" class="wifi-form" novalidate><fieldset'+(blocked?' disabled':'')+'><legend class="sr-only">'+T('主网络与频段参数','Main network & band settings')+'</legend>'+
      row('combo','<label for="wifi-combo">'+T('射频工作模式','Radio mode')+'</label>','<select id="wifi-combo" name="combo"'+dis+'>'+WIFI_COMBOS.map(([v,lbl])=>'<option value="'+v+'"'+selected(f.combo,v)+'>'+products.pair(lbl)+'</option>').join('')+'</select>',comboNote)+
      row('ssid','<label for="wifi-name">'+T('网络名称','Network name')+'</label>','<input id="wifi-name" name="ssid" type="text" maxlength="32" value="'+escape(f.ssid)+'" autocomplete="off" aria-describedby="err-ssid"'+dis+'>',T('1–32 个字符；主高频（5G/6G）及多频合一共用此名称。','1–32 characters for main SSID.'))+
      (show2gSsid?row('ssid2g','<label for="wifi-name-2g">'+T('2.4 GHz 独立名称','2.4 GHz SSID')+'</label>','<input id="wifi-name-2g" name="ssid2g" type="text" maxlength="32" value="'+escape(f.ssid2g||f.ssid)+'" autocomplete="off"'+dis+'>',T('双频分立模式下可为 2.4 GHz 单独指定兼容性网络名。','Separate SSID for 2.4 GHz compatibility in split mode.')):'')+
      row('security','<label for="wifi-security">'+T('安全方式','Security')+'</label>','<select id="wifi-security" name="security" data-audit="planned.wifi.security"'+dis+'>'+secKeys.map(v=>'<option value="'+v+'"'+selected(secVal,v)+'>'+wifiValue('security',v)+'</option>').join('')+'</select>',b==='6'?T('6 GHz Wi-Fi 7 频段按规范强制使用 WPA3-SAE 与管理帧保护。','6 GHz Wi-Fi 7 requires WPA3-SAE and Protected Management Frames.'):T('混合模式兼容较旧的终端。','Mixed mode keeps older clients working.'))+
      row('password','<label for="wifi-password">'+T('密码','Password')+'</label>','<div class="wifi-pw-wrap"><input id="wifi-password" name="password" type="'+(state.wifi.pwRevealed?'text':'password')+'" maxlength="63" value="'+escape(pwVal)+'" placeholder="' + T('已设置，点击右侧图标查看或输入新密码','Set; tap eye to reveal or type new password') + '" autocomplete="new-password" data-audit="planned.wifi.password" aria-describedby="err-password"'+dis+'><button type="button" class="icon-button wifi-pw-reveal" data-wifi-pw-reveal aria-label="'+T('显示或隐藏密码','Show or hide password')+'"'+dis+'>'+icon(state.wifi.pwRevealed?'eyeOff':'eye')+'</button></div>',T('8–63 个字符；默认遮蔽，可按需受控显隐。','8–63 characters; masked by default.'))+
      '</fieldset><details class="advanced" id="wifi-advanced"'+(state.wifi.advOpen?' open':'')+'><summary><span>'+T('高级射频与信道参数','Advanced radio & channel settings')+'</span><span class="adv-summary-meta v3-mono">'+escape(advMeta)+'</span></summary><fieldset'+(blocked?' disabled':'')+'>'+
      row('country','<label for="wifi-country">'+T('国家 / 地区码','Country code')+'</label>','<select id="wifi-country" name="country"'+dis+'>'+WIFI_COUNTRIES.map(([c,lbl])=>'<option value="'+c+'"'+selected(f.country,c)+'>'+T(lbl[0],lbl[1])+'</option>').join('')+'</select>',b==='6'&&f.country==='CN'?T('提示：开启 6 GHz 320 MHz 频宽需选择美国 (US) 或中国香港 (HK) 地区码。','Tip: US or HK regulatory domain is required for 6 GHz 320 MHz.'):T('调节各国合法可用信道与最高发射功率规范。','Sets legal Wi-Fi channels and TX power limits.'))+
      row('txpower','<label for="wifi-txpower">'+T('发射功率','TX power')+'</label>','<select id="wifi-txpower" name="txpower"'+dis+'><option value="24"'+selected(f.txpower,'24')+'>'+T('满血 · 24 dBm','Max · 24 dBm')+'</option><option value="23"'+selected(f.txpower,'23')+'>'+T('高 · 23 dBm（穿墙优先）','High · 23 dBm')+'</option><option value="19"'+selected(f.txpower,'19')+'>'+T('中 · 19 dBm（平衡散热）','Balanced · 19 dBm')+'</option><option value="14"'+selected(f.txpower,'14')+'>'+T('低 · 14 dBm（桌面节能）','Low · 14 dBm')+'</option></select>',T('近场桌面使用降低发射功率可有效降低机身温度。','Lower TX power saves power and reduces heat on a desk.'))+
      hiRows+r2Rows+
      '</fieldset></details>'+
      '<div class="form-footer"><p class="feedback" data-feedback="wifi:form" aria-live="polite"></p><div class="footer-actions"><span class="dirty-count" hidden></span><button type="button" class="text-button" data-discard hidden>'+T('放弃改动','Discard changes')+'</button><button id="wifi-submit" class="button primary" type="submit" disabled data-own-disabled="'+(ro?'1':'')+'">'+T('保存并应用','Save & apply')+'</button></div>'+(ro?'<p class="disabled-reason">'+reason+'</p>':'')+'<p class="disabled-reason" data-saving-reason hidden></p></div></form>';

    return products.sectionNavigation('wifi')+products.v3.conclusionStrip('wifi')+banner()+
      '<div class="task-page-stack">'+asyncContent(statusPanel)+
      '<div class="wifi-layout"><div class="wifi-main"><section class="panel glass content-surface"><header class="panel-header"><h2>'+T('主网络与频段参数','Main network & band settings')+'</h2>'+bandHeaderCtrl+'</header>'+
      asyncContent(form)+'</section></div><aside class="wifi-side">'+asyncContent(switchesCard)+'</aside></div></div>';
  }
  function readForm() {
    const form = $('#wifi-form'); if(!form)return;
    const e=form.elements;
    const cb=comboBands(e.combo?e.combo.value:state.form.combo);
    if(e.combo)state.form.combo=e.combo.value;
    state.form.ssid=e.ssid.value;
    if(e.ssid2g)state.form.ssid2g=e.ssid2g.value;
    if(e.security)state.form.security=e.security.value;
    state.form.password=e.password.value;
    if(e.country)state.form.country=e.country.value;
    if(e.txpower)state.form.txpower=e.txpower.value;
    if(cb.r1){const hk=cb.r1==='6g'?'6':'5';if(e.chHigh)state.form['ch'+hk]=e.chHigh.value;if(e.wHigh)state.form['w'+hk]=e.wHigh.value;}
    if(e.ch24)state.form.ch24=e.ch24.value;
    if(e.w24)state.form.w24=e.w24.value;
  }
  function refreshWifi(){
    const form=$('#wifi-form');if(!form)return;
    const keys=wifiDirtyKeys();
    $$('.form-row[data-key]',form).forEach(r=>r.classList.toggle('is-dirty',keys.includes(r.dataset.key)));
    if(!state.wifiBusy)ui.footer(form,{count:keys.length,notice:keys.some(k=>WIFI_NOTICE.includes(k))});
  }
  function wifiErrors(){
    const f=state.form,e=[],n=[...f.ssid].length;
    if(n<1||n>32)e.push(['ssid',T('网络名称需为 1–32 个字符','Network name must be 1–32 characters')]);
    if(f.password&&(f.password.length<8||f.password.length>63))e.push(['password',T('密码需为 8–63 个字符','Password must be 8–63 characters')]);
    return e;
  }
  function showWifiErrors(errors){
    $$('#wifi-form .field-error').forEach(el=>{el.hidden=true;el.textContent='';});
    $$('#wifi-form [aria-invalid]').forEach(el=>el.removeAttribute('aria-invalid'));
    errors.forEach(([k,msg],i)=>{const out=$('#err-'+k),input=$('#wifi-form [name='+k+']');if(out){out.hidden=false;out.textContent=msg;}if(input){input.setAttribute('aria-invalid','true');if(!i)input.focus();}});
  }
  function wifiCommit(values){
    state.wifi.current={...values,password:''};state.form={...state.wifi.current};
    const pw=$('#wifi-password');if(pw)pw.value='';
    refreshWifi();
  }
  async function wifiSubmit(){
    readForm();
    const keys=wifiDirtyKeys();if(!keys.length||state.wifiBusy)return;
    const errors=wifiErrors();
    if(errors.length){showWifiErrors(errors);ui.feedback('wifi:form','fail',T('未生效：','Not applied: ')+errors.map(e=>e[1]).join(T('；','; ')));return;}
    showWifiErrors([]);
    const notice=keys.some(k=>WIFI_NOTICE.includes(k)),before={...state.wifi.current},after={...state.form};
    const changes=keys.map(k=>({label:wifiLabel(k),before:wifiValue(k,before[k],false),after:wifiValue(k,after[k],true)}));
    const renamed=keys.includes('ssid'),newPassword=keys.includes('password');
    if(notice){
      if(ui.isSaving())return;
      // PRODUCT 5.1「断连提示」：说明会断开什么、大约多久、怎么恢复；确认后按普通写提交，不自动恢复。
      const next=renamed?(newPassword?T('之后请连接到新网络，并输入新密码。'):T('之后请连接到新网络。')):newPassword?T('之后请用新密码重新连接。','Then reconnect with the new password.'):T('之后终端会自动重连。','Clients then reconnect automatically.');
      const ok=await ui.confirm({title:T('应用无线设置？','Apply Wi-Fi settings?'),body:'<p>'+T('应用后 Wi-Fi 会重启，使用此网络的终端（可能包括你）会断开约 1 分钟。','Wi-Fi restarts; clients on this network (possibly you) disconnect for about 1 minute.')+'</p><p>'+escape(next+T('如果连不回来，可以在设备屏幕上查看网络名称，或用 USB 连接管理。',' If you cannot reconnect, check the network name on the device screen or manage it over USB.'))+'</p>',changes,ok:T('应用','Apply')});
      if(!ok)return;
    }
    ui.clear('wifi:form');
    state.wifiBusy=true;if(notice)ui.beginSave('wifi:form');
    const done=ui.busyButton($('#wifi-submit'),notice?T('应用中…','Applying…'):T('保存中…','Saving…'));
    await ui.wait(notice?1200:1000);
    state.wifiBusy=false;done();
    const r=ui.scenario();
    const retry=()=>$('#wifi-form')?.requestSubmit(),revert=()=>{state.form={...state.wifi.current};ui.clear('wifi:form');if(state.scene==='wifi')renderMain();};
    if(r==='fail'){if(notice)ui.endSave('wifi:form');ui.feedback('wifi:form','fail',T('未生效：设备拒绝了这组无线设置，原设置保持不变。请换一个信道或带宽后再试。','Not applied: the device rejected these settings; nothing changed. Try another channel or width.'),[[T('重试','Retry'),retry],[T('改回','Revert'),revert]]);return;}
    wifiCommit(after);
    if(notice)await ui.afterApply('wifi:form',{wifi:true,reconnect:true,extra:renamed?T('。请连接到新网络。'):''});
    if(notice)ui.endSave('wifi:form');
    if(r==='ok')ui.feedback('wifi:form','ok',T('已保存','Saved'));
    else if(r==='mismatch'){state.wifi.current={...before,password:''};refreshWifi();ui.feedback('wifi:form','warn',T('设备已接受，但当前显示为“','The device accepted it, but now shows "')+wifiSummary(before,keys)+T('”，可能需要稍后刷新。','". Refresh later.'),[[T('重试','Retry'),retry],[T('改回','Revert'),revert]]);}
    else{state.wifi.current={...before,password:''};refreshWifi();ui.feedback('wifi:form','unknown',T('结果未知，请查看当前状态后再操作（不会自动重发）。','Result unknown. Check the current state before acting again (nothing is resent).'),[[T('刷新核对','Check state'),()=>{wifiCommit(after);ui.feedback('wifi:form','ok',T('已核对：设置已生效','Checked: the settings are in effect'));}]]);}
  }
  function wifiSwitch(){
    ui.commitSwitch({key:'wifi:enabled',label:T('Wi-Fi 总开关','Wi-Fi switch'),current:state.wifi.enabled,wifi:true,reconnect:true,
      notice:on=>on?{title:T('开启 Wi-Fi？','Turn on Wi-Fi?'),body:'<p>'+T('开启后 2.4 GHz、5 GHz 与 6 GHz 同时恢复广播，约 1 分钟后终端可以连接。','2.4 GHz, 5 GHz and 6 GHz bands resume broadcasting; clients can join in about 1 minute.')+'</p>'}
        :{title:T('关闭 Wi-Fi？','Turn off Wi-Fi?'),body:'<p>'+T('你正通过 Wi-Fi 连接，关闭后这个页面会断开。之后可以在设备屏幕上重新打开 Wi-Fi，或用 USB 连接管理。','You are connected over Wi-Fi; this page will disconnect. Afterwards, turn Wi-Fi back on from the device screen, or manage it over USB.')+'</p>'},
      failReason:()=>T('设备拒绝了该操作，Wi-Fi 保持原状态。请稍后重试。','the device rejected it; Wi-Fi is unchanged. Try again shortly.'),
      apply:on=>{state.wifi.enabled=on;$$('[data-wifi-state]',main).forEach(el=>{el.textContent=ui.stateText(on);});}});
  }
  function broadcastSwitch(){
    ui.commitSwitch({key:'wifi:broadcast',label:T('广播网络名称','Broadcast name'),current:state.wifi.broadcast,wifi:true,reconnect:true,
      notice:on=>on?{title:T('恢复广播网络名称？','Broadcast SSID?'),body:'<p>'+T('所有启用频段将恢复公开广播 SSID，终端可在无线列表直接扫描接入。','Active bands resume broadcasting SSID publicly.')+'</p>'}
        :{title:T('隐藏网络名称？','Hide SSID?'),body:'<p>'+T('隐藏后附近设备扫描列表不可见该热点，重连需手动输入网络名称。','Hides SSID from public Wi-Fi scans; clients must type SSID manually.')+'</p>'},
      failReason:()=>T('设备拒绝了该操作，SSID 广播状态未变。请稍后重试。','the device rejected it; broadcast state is unchanged.'),
      apply:on=>{state.wifi.broadcast=on;}});
  }
  function isolateSwitch(){
    ui.commitSwitch({key:'wifi:isolate',label:T('无线终端隔离','AP isolation'),current:state.wifi.isolate,wifi:true,reconnect:true,
      notice:on=>on?{title:T('开启无线终端隔离？','Enable AP isolation?'),body:'<p>'+T('同一热点下的无线设备之间将无法相互通信（管理网关与公网访问不受影响）。','Blocks peer-to-peer traffic between wireless clients.')+'</p>'}
        :{title:T('关闭无线终端隔离？','Disable AP isolation?'),body:'<p>'+T('允许同一热点下的无线设备之间在局域网内相互通信（如投屏、局域网共享）。','Allows LAN traffic between wireless clients.')+'</p>'},
      failReason:()=>T('设备拒绝了该操作，终端隔离状态未变。请稍后重试。','the device rejected it; AP isolation is unchanged.'),
      apply:on=>{state.wifi.isolate=on;}});
  }
  // NFC 配网：普通写；不读取或回显 Wi-Fi 凭据，只切换配网能力。
  function nfcSwitch(){
    ui.commitSwitch({key:'wifi:nfc',label:T('NFC 配网','NFC onboarding'),current:state.wifi.nfc,
      notice:on=>on?{title:T('开启 NFC 配网？','Turn on NFC onboarding?'),body:'<p>'+T('开启后，支持 NFC 的手机碰一碰就能连上主网络，配网信息只写入 NFC 标签，不在页面显示。','When on, an NFC phone can join the main network with a tap; onboarding data goes to the tag and is not shown here.')+'</p>'}
        :{title:T('关闭 NFC 配网？','Turn off NFC onboarding?'),body:'<p>'+T('关闭后，碰一碰将不能再自动配网；已连接的终端不受影响。','After this, a tap no longer joins the network automatically; connected clients stay online.')+'</p>'},
      failReason:()=>T('设备拒绝了该操作，NFC 配网保持原状态。请稍后重试。','the device rejected it; NFC onboarding is unchanged. Try again shortly.'),
      apply:on=>{state.wifi.nfc=on;}});
  }
  // 发射功率与覆盖：普通写 + 断连提示（应用时终端可能短暂断开）。
  async function wifiCoverage(value){
    const before=state.wifi.coverage+'%',after=value+'%';
    const ok=await ui.confirm({title:T('应用发射功率？','Apply transmit power?'),body:'<p>'+T('两个频段一起调整；应用时无线服务会重载，终端和管理连接可能短暂断开。之后可在这里改回原来的覆盖范围。','Both bands change together; the wireless service reloads and clients may drop briefly. You can set the previous coverage back here afterwards.')+'</p>',changes:[{label:T('覆盖范围','Coverage'),before,after}],ok:T('应用','Apply')});
    if(!ok){const sel=$('#wifi-coverage');if(sel)sel.value=state.wifi.coverage;return;}
    ui.beginSave('wifi:coverage');
    await ui.wait(900);
    const r=ui.scenario();
    ui.endSave('wifi:coverage');
    if(r==='ok'){state.wifi.coverage=value;ui.feedback('wifi:coverage','ok',T('已保存','Saved'));}
    else if(r==='fail'){const sel=$('#wifi-coverage');if(sel)sel.value=state.wifi.coverage;ui.feedback('wifi:coverage','fail',T('未生效：设备拒绝了该功率，原设置保持不变。','Not applied: the device refused; the previous setting is unchanged.'),[[T('重试','Retry'),()=>wifiCoverage(value)]]);}
    else if(r==='mismatch'){ui.feedback('wifi:coverage','warn',T('设备已接受，但读回仍为原功率，可能需要稍后刷新。','The device accepted it, but power still reads back as before. Refresh later.'));}
    else ui.feedback('wifi:coverage','unknown',T('结果未知，请查看当前功率后再操作（不会自动重发）。','Result unknown. Check the current power before acting again (nothing is resent).'));
  }
  // 顶栏显示到分区粒度：入口 · 分区；概览与单分区入口只显示入口名。
  function breadcrumbTitle(scene){
    const entry=products.title(scene),page=products.destination(scene);
    if(!page||scene==='overview')return entry;
    const section=page.sections.find(s=>s.scenes.includes(scene));
    const many=page.sections.filter(s=>s.scenes.some(sc=>products.find(sc))).length>1;
    if(!section||!many)return entry;
    return entry+' · '+products.pair(section.title);
  }
  function renderMain() {
    window.PinnTopology?.unmount($('[data-topology]'));
    preview.dataset.scene=state.scene;
    main.innerHTML = ['wifi','nfc'].includes(state.scene) ? wifi() : state.scene==='overview'?overview():products.render(state.scene);
    wrapSectionPanel();
    $('#breadcrumb-page').textContent = breadcrumbTitle(state.scene);
    $$('.sidebar [data-route]').forEach(el => {
      if (el.classList.contains('brand')) return;
      if (el.dataset.route === state.scene) el.setAttribute('aria-current','page'); else el.removeAttribute('aria-current');
    });
    renderNavigation();connection(); hydrateIcons(main);products.bindCore();updateTopology();
    products.localize();products.after(main);refreshWifi();fitBackground();scheduleLenses();
    if(pendingTab&&!state.loading){const tab=$('[role=tab][data-section="'+pendingTab+'"]',main);pendingTab=null;tab?.focus({preventScroll:true});}
    preview.dataset.ready = String(!state.loading && (state.locale!=='en'||dictionaryReady));
  }
  // 5.5 第 11 条：分区选项卡之后的内容即当前分区面板；选中项滚入可见。
  function wrapSectionPanel(){
    const tabs=$('.section-tabs',main);if(!tabs)return;
    const sel=$('[aria-selected=true]',tabs),panel=document.createElement('div');
    panel.id='section-panel';panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby',sel?.id||'');
    while(tabs.nextSibling)panel.append(tabs.nextSibling);
    tabs.after(panel);
    if(sel)requestAnimationFrame(()=>{tabs.scrollLeft=Math.max(0,sel.offsetLeft-tabs.offsetLeft-(tabs.clientWidth-sel.offsetWidth)/2);ui.tabEdges(tabs);});
  }
  // 共享字典（2026-11-30）：中文模式不加载；英文模式才注入。用 <script> 而非 fetch，
  // 因为直接打开 index.html（file://）时 fetch 会被浏览器拦截，而 <script> 不受限。
  let dictionaryRequest=null;
  function loadDictionary(){
    if(dictionaryReady||dictionaryRequest)return;
    const script=document.createElement('script');
    script.src='../../web/locale-en.js';
    dictionaryRequest=new Promise(resolve=>{
      script.onload=()=>{
        dictionary=window.PinnLocaleEn||{};
        dictionaryReady=Object.keys(dictionary).length>0;
        state.dictionary=dictionary;state.dictionaryReady=dictionaryReady;
        renderMain();resolve();
      };
      script.onerror=()=>{/* 回落中文：保持 dictionaryReady=false */resolve();};
      document.head.append(script);
    }).finally(()=>{dictionaryRequest=null;});
  }
  function syncDictionary(){
    if(state.locale==='en'){ if(!dictionaryReady)loadDictionary(); }
  }
  function loadScene() {
    clearTimeout(loadTimer); state.loading = true; renderMain();
    loadTimer = setTimeout(() => {state.loading = false; renderMain();},260);
  }
  function wifiDirty(){return state.scene==='wifi' && wifiDirtyKeys().length>0;}
  // 5.5 第 7 条：未保存离开用同一确认弹窗：［继续编辑］［放弃改动］。
  async function leaveScene(next){
    if(products.dirty())return products.leave(next);
    if(wifiDirty()){
      if(!await ui.discardConfirm(T('主网络设置','Main network'),wifiDirtyKeys().map(wifiLabel)))return;
      state.form={...state.wifi.current};ui.clear('wifi:form');
    }
    next();
  }
  function navigate(scene,bypass=false) {
    scene = resolveScene(scene);
    if(!products.visible().some(f=>f.scene===scene))scene='overview';
    if(!bypass && scene!==state.scene)return leaveScene(()=>navigate(scene,true));
    products.resetSelection();
    if(state.scene !== scene)history.pushState({pinnMaterialScene:scene},'',location.href);
    state.scene = scene; preview.scrollTop = 0;
    syncURL(); loadScene(); main.focus({preventScroll:true});
  }
  function toast(text) {
    clearTimeout(toastTimer); $('#toast').textContent = text; $('#toast').hidden = false;
    toastTimer = setTimeout(() => {$('#toast').hidden = true;},3500);
  }
  function positionDialog(d = dialog) {
    const r = preview.getBoundingClientRect();
    const bottom = Math.min(innerHeight - 12,r.bottom - 12);
    const top = Math.min(Math.max(12,r.top + 12),Math.max(12,bottom - 160));
    const space = Math.max(160,bottom - top);
    const drawer = d.classList.contains('drawer'), sheet = d.classList.contains('sheet');
    d.style.position = 'fixed'; d.style.margin = '0'; d.style.inset = 'auto';
    if (sheet) {
      // 5.5 第 10 条：详情抽屉桌面在右侧，窄屏从底部弹出。
      const narrow = r.width < 700;
      d.classList.toggle('bottom',narrow);
      if (narrow) {
        const left = Math.max(0,r.left), width = Math.min(r.right,innerWidth) - left;
        d.style.width = width + 'px'; d.style.left = left + 'px'; d.style.top = 'auto';
        d.style.bottom = Math.max(0,innerHeight - Math.min(innerHeight,r.bottom)) + 'px';
        d.style.height = 'auto'; d.style.maxHeight = Math.round(space * .85) + 'px';
      } else {
        const width = Math.min(400,r.width - 24);
        d.style.width = width + 'px'; d.style.left = (Math.min(innerWidth,r.right) - width - 12) + 'px';
        d.style.top = top + 'px'; d.style.bottom = 'auto'; d.style.height = space + 'px'; d.style.maxHeight = space + 'px';
      }
      return;
    }
    const width = Math.min(drawer ? 310 : d.classList.contains('confirm-dialog') ? 440 : 520,r.width - 24,innerWidth - 24);
    d.style.bottom = 'auto';
    d.style.width = width + 'px'; d.style.left = Math.max(12,Math.min(innerWidth - width - 12,drawer ? r.left + 12 : r.left + (r.width - width) / 2)) + 'px';
    d.style.top = (top + (drawer ? 0 : Math.min(24,space * .04))) + 'px';
    d.style.maxHeight = (space - (drawer ? 0 : 24)) + 'px'; d.style.height = drawer ? space + 'px' : 'auto';
  }
  function showDialog(kind,title,body,footer = '',drawer = false) {
    const alreadyOpen = dialog.open;
    dialogKind = kind;
    dialog.classList.toggle('drawer',drawer===true);
    dialog.classList.toggle('sheet',drawer==='sheet');
    dialog.innerHTML = '<header class="dialog-header"><h2 id="dialog-title">' + title + '</h2><button class="icon-button" type="button" data-close aria-label="关闭对话框">' + icon('close') + '</button></header><div class="dialog-body">' + body + '</div>' + (footer ? '<footer class="dialog-footer">' + footer + '</footer>' : '');
    if (!alreadyOpen) {
      returnFocus = document.activeElement;
      history.pushState({pinnMaterialDialog:true},'',location.href);
      dialog.showModal();
    }
    products.localize(dialog);positionDialog(); scheduleLenses();
    const focus = kind === 'search' ? $('#search-query',dialog) : $('[data-close]',dialog);
    if (!alreadyOpen || !dialog.contains(document.activeElement)) focus?.focus({preventScroll:true});
  }
  async function closeDialog(callback,force = false) {
    if (!force && dialog.open) {
      const guard = products.sheetGuard() || noteGuard();
      if (guard && !await ui.discardConfirm(guard.where,guard.labels)) return;
    }
    afterClose = callback;
    if (history.state?.pinnMaterialDialog) history.back(); else finishClose();
  }
  function finishClose() {
    products.closed(dialogKind);
    if (dialogKind.startsWith('client:')) clientNote = null;
    if (dialog.open) dialog.close();
    dialogKind = '';
    if (returnFocus?.isConnected) returnFocus.focus({preventScroll:true});
    else if (returnFocus?.id) document.getElementById(returnFocus.id)?.focus({preventScroll:true});
    const callback = afterClose; afterClose = null;
    if (callback) callback();
  }
  window.addEventListener('popstate',e => {
    if(dialog.open){finishClose();return;}
    if(e.state?.pinnMaterialScene && state.scene!==e.state.pinnMaterialScene){
      if(products.dirty()||wifiDirty()){const next=e.state.pinnMaterialScene;history.pushState({pinnMaterialScene:state.scene},'',location.href);syncURL();leaveScene(()=>navigate(next,true));return;}
      state.scene=e.state.pinnMaterialScene;

      preview.scrollTop=0;loadScene();main.focus({preventScroll:true});
      $('#breadcrumb-page').textContent=breadcrumbTitle(state.scene);
    }
  });
  dialog.addEventListener('cancel',e => {e.preventDefault(); closeDialog();});
  $('.sidebar').addEventListener('keydown',e=>{
    if(e.target!==e.currentTarget||e.altKey||e.ctrlKey||e.metaKey)return;
    const panel=e.currentTarget,step={ArrowDown:44,ArrowUp:-44,PageDown:panel.clientHeight*.8,PageUp:-panel.clientHeight*.8}[e.key];
    if(step===undefined&&!['Home','End'].includes(e.key))return;
    e.preventDefault();
    panel.scrollTop=e.key==='Home'?0:e.key==='End'?panel.scrollHeight:panel.scrollTop+step;
  });
  // Native dialog is inert outside, but Safari's system tab preference may
  // skip buttons and send focus to browser chrome. Traverse visible controls
  // explicitly so the prototype has the same keyboard contract everywhere.
  dialog.addEventListener('keydown',e => {
    if(e.key !== 'Tab')return;
    const items=$$('button:not(:disabled),input:not(:disabled),select:not(:disabled),summary,a[href],[tabindex="0"]',dialog).filter(el=>el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
    if(!items.length)return;
    e.preventDefault();
    const i=items.indexOf(document.activeElement);
    const item=items[(i+(e.shiftKey?-1:1)+items.length)%items.length];
    item.focus({preventScroll:true});
    if(dialog.classList.contains('drawer')&&!item.closest('.dialog-header')){
      const box=item.getBoundingClientRect(),top=$('.dialog-header',dialog).getBoundingClientRect().bottom+8,bottom=dialog.getBoundingClientRect().bottom-16;
      if(box.top<top)dialog.scrollTop+=box.top-top;
      else if(box.bottom>bottom)dialog.scrollTop+=box.bottom-bottom;
    }
  });
  dialog.addEventListener('click',e => {if(e.target === dialog) {const r=dialog.getBoundingClientRect(); if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeDialog();}});
  function openClients() {
    showDialog('clients','已连终端','<p>'+T('点任意一行查看详情；以下均为匿名示例。','Select a row for details; all entries are anonymous examples.')+'</p><div class="client-list client-task-list">' + clients.map(c=>'<div class="client-row" data-client-row="'+c.id+'">'+clientRowMarkup(c)+'</div>').join('') + '</div>','','sheet');
  }
  // 5.5 第 10 条：点行打开详情抽屉；名称、绑定地址与拉黑都在详情里。
  function openClient(id) {
    const c = clients.find(c => c.id === id); if(!c)return;
    clientNote={id,base:c.note||'',reserved:!!c.reserved,limitDl:c.limitDl||0,limitUl:c.limitUl||0,routePolicy:c.routePolicy||'follow'};
    const facts=[
      [T('在线状态','Status'), c.paused?T('已暂停','Paused'):c.online?T('在线','Online'):T('离线','Offline')],
      [T('IPv4 地址','IPv4 address'), c.ip],
      [T('IPv6 地址','IPv6 address'), c.ipv6],
      [T('MAC 地址','MAC address'), c.mac],
      [T('接入方式','Connection'), c.medium + (c.signal && c.signal !== '—' ? ' (' + c.signal + ')' : '')],
      [T('接入时间','Connected since'), c.access]
    ].map(([k,v])=>'<div><dt>'+k+'</dt><dd data-user data-sample>'+escape(v)+'</dd></div>').join('');
    const mode=accessLists.mode;
    const listed=accessLists.rows[mode].some(r=>r.target===c.targetId);
    const accessAction=mode==='deny'
      ? (listed?T('已加入黑名单','In blocklist'):T('加入黑名单','Block'))
      : (listed?T('移出白名单','Remove'):T('加入白名单','Add'));
    const routeOpts=[['follow',T('跟随全局分流规则','Follow global rules')],['proxy',T('强制走代理隧道','Force proxy tunnel')],['direct',T('强制直连（绕过代理）','Force direct (bypass proxy)')]];
    showDialog('client:' + id,escape(c.note||demoName(c.name)),'<dl class="info-list">'+facts+'</dl>'+
      '<div class="switch-row"><div><strong>'+T('暂停上网','Pause internet')+'</strong><p class="hint">'+T('暂停后该终端无法访问外网，局域网保留','Blocks WAN access while keeping LAN visibility')+'</p></div>'+ui.switchHtml({key:'client:'+id+':paused',on:c.paused,label:T('暂停上网','Pause internet'),disabled:state.status!=='normal',describedBy:'fb-client-paused'})+'</div><p class="feedback" id="fb-client-paused" data-feedback="client:'+id+':paused" aria-live="polite"></p>'+
      '<form class="sheet-form" data-client-note="'+id+'" novalidate><div class="task-field"><label for="client-note">'+T('自定义备注名称','Custom alias')+'</label><input id="client-note" type="text" maxlength="32" autocomplete="off" value="'+escape(c.note||'')+'" data-user aria-describedby="client-note-help"><p class="field-note" id="client-note-help">'+T('留空改用设备上报的主机名。','Leave blank to use the device hostname.')+'</p></div>'+
      '<div class="task-field"><label for="client-reserve">'+T('DHCP 静态 IP 绑定','Bind static DHCP IP')+'</label><label class="switch-label"><input id="client-reserve" type="checkbox"'+(c.reserved?' checked':'')+'><span>'+ui.stateText(c.reserved)+'</span></label><p class="field-note">'+T('固定保留当前 IPv4 地址 ', 'Reserve IPv4 ')+c.ip+'。</p></div>'+
      '<div class="task-field-grid"><div class="task-field"><label for="client-limit-dl">'+T('下行限速','Download limit')+' <small>Mb/s</small></label><input id="client-limit-dl" type="number" min="0" max="2000" value="'+(c.limitDl||0)+'"><p class="field-note">'+T('0 表示不限速','0 = unlimited')+'</p></div>'+
      '<div class="task-field"><label for="client-limit-ul">'+T('上行限速','Upload limit')+' <small>Mb/s</small></label><input id="client-limit-ul" type="number" min="0" max="500" value="'+(c.limitUl||0)+'"></div></div>'+
      '<div class="task-field"><label for="client-route-pol">'+T('代理分流策略','Proxy routing policy')+'</label><select id="client-route-pol">'+routeOpts.map(([k,lbl])=>'<option value="'+k+'"'+((c.routePolicy||'follow')===k?' selected':'')+'>'+lbl+'</option>').join('')+'</select></div>'+
      '<p class="feedback" data-feedback="client-note" aria-live="polite"></p><div class="sheet-actions">'+
      (!c.online?'<button type="button" class="button danger-outline" data-delete-client="'+id+'">'+T('删除离线记录','Delete offline record')+'</button>':'<span></span>')+
      '<div class="footer-actions"><button type="button" class="text-button" data-block-client="'+id+'"'+(listed&&mode==='deny'?' disabled':'')+'>'+accessAction+'</button><button type="button" class="text-button" data-discard-note hidden>'+T('放弃改动','Discard changes')+'</button><button type="submit" class="button primary" disabled>'+T('保存','Save')+'</button></div></div></form>','','sheet');
    products.after(dialog);refreshNote();
  }
  function noteDirty(){
    const input=$('#client-note'),reserve=$('#client-reserve'),dl=$('#client-limit-dl'),ul=$('#client-limit-ul'),pol=$('#client-route-pol');
    if(!input||!clientNote)return false;
    return input.value.trim()!==clientNote.base ||
      (reserve&&reserve.checked!==clientNote.reserved) ||
      (dl&&Number(dl.value||0)!==clientNote.limitDl) ||
      (ul&&Number(ul.value||0)!==clientNote.limitUl) ||
      (pol&&pol.value!==clientNote.routePolicy);
  }
  function noteGuard(){return noteDirty()?{where:T('终端设置','Client settings'),labels:[T('备注与策略','Alias, limits & routing')]}:null;}
  function refreshNote(){
    const d=noteDirty(),form=$('[data-client-note]');if(!form)return;
    $('[type=submit]',form).disabled=!d;$('[data-discard-note]',form).hidden=!d;
    const reserve=$('#client-reserve');if(reserve)reserve.nextElementSibling.textContent=ui.stateText(reserve.checked);
  }
  async function saveNote(form){
    const c=clients.find(x=>x.id===form.dataset.clientNote),v=$('#client-note').value.trim();
    const reserved=$('#client-reserve').checked;
    const limitDl=Math.max(0,Number($('#client-limit-dl')?.value)||0);
    const limitUl=Math.max(0,Number($('#client-limit-ul')?.value)||0);
    const routePolicy=$('#client-route-pol')?.value||'follow';
    const btn=$('[type=submit]',form);
    const done=ui.busyButton(btn,T('保存中…','Saving…'));await ui.wait(450);done();
    c.note=v;c.reserved=reserved;c.limitDl=limitDl;c.limitUl=limitUl;c.routePolicy=routePolicy;
    clientNote={id:c.id,base:v,reserved,limitDl,limitUl,routePolicy};
    refreshNote();
    $('#dialog-title').textContent=v||demoName(c.name);
    renderMain();
    ui.feedback('client-note','ok',T('终端备注、限速与代理分流策略已保存','Client alias, limits and routing saved'));
  }
  // 退出登录：确认后回到登录页，并清空密码框（2026-11-26 用户反馈）。
  async function signOut(){
    const ok=await ui.confirm({title:T('退出登录？','Sign out?'),body:'<p>'+T('退出后需要重新登录才能查看和管理设备。','You will need to sign in again to view or manage the device.')+'</p>',ok:T('退出','Sign out')});
    if(!ok)return;
    products.resetAuthDraft();
    navigate('auth',true);
  }
  function open(kind) {
    if (kind === 'clients') return openClients();
    if (kind === 'menu') return showDialog('menu',T('OpenWrt · PINN 导航','OpenWrt · PINN Menu'),products.nav(),'',true);
    if (kind === 'search') {
      showDialog('search','搜索','<label for="search-query" class="sr-only">搜索页面与终端</label><input id="search-query" class="search-input" type="search" placeholder="搜索页面或终端，例如 Wi-Fi" autocomplete="off"><div class="search-results" id="search-results"></div>');
      return search('');
    }
    if (kind === 'router') {const r=radioSummary();return showDialog('router','MU5250','<p>'+T('PINN v3 · M0 主原型','PINN v3 · M0 Master Prototype')+'</p><dl class="info-list"><div><dt>'+T('运行槽位','Active slot')+'</dt><dd>C = B (trial=true · OpenWrt 25.12.6)</dd></div><div><dt>'+T('保护槽位','Protected slot')+'</dt><dd>'+T('P = A (原厂 B29 零污染)','P = A (Stock B29 untouched)')+'</dd></div><div><dt>'+T('网络制式','Network mode')+'</dt><dd>'+r.mode+'</dd></div><div><dt>'+T('供电状态','Power state')+'</dt><dd>'+(products.v3.state.bypassActive?T('80% · 真零流旁路 0 mA','80% · 0 mA Bypass'):T('80% · 充电中','80% · Charging'))+'</dd></div><div><dt>'+T('CPU / 电池温度','CPU / Battery temp')+'</dt><dd>41.0 °C / 35.2 °C</dd></div></dl>');}
    if (kind === 'internet') {
      const s=radioSummary(),v3=products.v3.state;
      const wispOn=Boolean(v3.wisp?.enabled&&!v3.portalPending&&v3.wisp.saved?.[0]?.state==='connected');
      const wNet=v3.wisp?.saved?.[0];
      return showDialog('internet',T('互联网连接','Internet connection'),'<p>'+(wispOn&&wNet?T('默认出口已切换至无线中继：','Default route via Smart WISP: ')+escape(T(wNet.ssid,wNet.ssidEn||wNet.ssid)):s.message)+'</p><dl class="info-list">'+(wispOn?'<div><dt>'+T('中继 WAN 地址','WISP WAN IP')+'</dt><dd>192.168.31.108 · GW 192.168.31.1</dd></div>':'')+'<div><dt>'+T('蜂窝 WAN 地址','Cellular WAN IP')+'</dt><dd>198.51.100.42 / 2001:db8:800::42</dd></div><div><dt>'+T('制式','Network mode')+'</dt><dd>'+s.mode+(wispOn?T('（热备待命）',' (Hot standby)'):'')+'</dd></div><div><dt>'+T('注册状态','Registration')+'</dt><dd>'+s.registration+'</dd></div><div><dt>'+T('数据连接','Data session')+'</dt><dd>'+(s.dataConnected?T('已连接 (rmnet_data0)','Connected (rmnet_data0)'):T('当前未确认','Unconfirmed'))+'</dd></div></dl>');
    }
    if (kind === 'material') return showDialog('material','同一界面，三种表面','<p>A 更厚、更均匀；B 让导航、卡片和内容形成不同层次；C 仅在部分控制层尝试边缘折射。</p><p>把背景切换为纯色，观察玻璃材质是否仍然有清楚的边缘。再滚动内容、打开抽屉和确认框，对比阅读与操作。</p><p class="note">当前表现：' + escape($('#engine-status').textContent) + '。C 的浏览器标记是保守能力判断；Safari/WebKit 使用磨砂版本。</p>');
  }
  function search(query) {
    const q = query.trim().toLowerCase();
    const entries = [
      ...products.visible().filter(f=>f.nav!==false&&products.destination(f.scene)).map(f=>{
        const dest=products.destination(f.scene),sec=products.sectionOf(f.scene);
        return {
          title:products.pair(dest.title)+' · '+products.pair(f.title),
          hint:'#'+sec,
          route:f.scene,
          terms:[...f.title,...f.page_title,...dest.title,f.scene,sec,products.v3.searchAliases(f.scene)].join(' ')
        };
      }),
      ...clients.map(c => ({title:(c.note||demoName(c.name))+' ('+c.ip+')',hint:c.band,client:c.id,terms:'终端 '+c.id+' '+c.name+' '+(c.note||'')+' '+c.ip+' '+c.mac+' client '+c.kind+' '+c.medium}))
    ];
    const matches = entries.filter(x => !q || x.terms.toLowerCase().includes(q));
    $('#search-results').innerHTML = matches.length ? matches.slice(0, 14).map(x => '<button class="search-result" type="button" ' + (x.route ? 'data-route="' + x.route + '"' : 'data-client="' + x.client + '"') + '>' + icon(x.route ? products.destination(x.route).icon : 'devices') + '<strong>' + escape(x.title) + '</strong><span>' + escape(x.hint) + '</span></button>').join('') : '<p class="empty-search">'+T('没有匹配结果。试试“旁路”、“高铁”、“6GHz”、“IMEI”或“OTA”。','No matches. Try “bypass”, “HST”, “6GHz”, “IMEI” or “OTA”.')+'</p>';
  }
  function recover() {
    state.status = 'normal'; $('#state').value = 'normal'; syncURL();
    if (dialog.open) closeDialog(loadScene,true); else loadScene();
  }
  document.addEventListener('click',e => {
    const summary=e.target.closest('.topology-disclosure>summary');
    if(summary)state.topologyExpanded=!summary.parentElement.open;
    const clientRow=e.target.closest('[data-client-row]');
    if(clientRow&&!e.target.closest('button,a')){openClient(clientRow.dataset.clientRow);return;}
    const el = e.target.closest('button,a'); if(!el)return;
    // Safari does not focus buttons on a pointer click. Record an actual
    // opener, rather than returning a closed dialog's focus to the body.
    if(el.tagName==='BUTTON' && el.closest('#preview'))el.focus({preventScroll:true});
    if (el.hasAttribute('data-review-toggle')) {state.focus=!state.focus;updateMaterial();return;}
    if (el.matches('.switch[data-switch-key]')) {
      const key=el.dataset.switchKey;
      if(key==='wifi:enabled'){wifiSwitch();return;}
      if(key==='wifi:radio1'){ui.commitSwitch({key,label:T('射频 1 开关','Radio 1 switch'),current:state.wifi.radio1On,wifi:true,reconnect:true,notice:on=>({title:on?T('开启射频 1？','Enable Radio 1?'):T('关闭射频 1？','Disable Radio 1?'),body:'<p>'+T('切换射频广播会短时重连无线终端。','Toggling radio broadcasts briefly reconnects wireless clients.')+'</p>'}),apply:on=>{state.wifi.radio1On=on;renderMain();}});return;}
      if(key==='wifi:radio2'){ui.commitSwitch({key,label:T('射频 2 开关','Radio 2 switch'),current:state.wifi.radio2On,wifi:true,reconnect:true,notice:on=>({title:on?T('开启射频 2？','Enable Radio 2?'):T('关闭射频 2？','Disable Radio 2?'),body:'<p>'+T('切换射频广播会短时重连无线终端。','Toggling radio broadcasts briefly reconnects wireless clients.')+'</p>'}),apply:on=>{state.wifi.radio2On=on;renderMain();}});return;}
      if(key==='wifi:broadcast'){broadcastSwitch();return;}
      if(key==='wifi:isolate'){isolateSwitch();return;}
      if(key==='wifi:nfc'){nfcSwitch();return;}
      if(key==='wifi:idle_sleep'){ui.commitSwitch({key,label:T('空闲无终端自动休眠','Auto-sleep Wi-Fi'),current:state.wifi.idleSleep,apply:on=>{state.wifi.idleSleep=on;}});return;}
      if(key.startsWith('client:')){const c=clients.find(x=>x.id===key.split(':')[1]);ui.commitSwitch({key,label:T('暂停上网','Pause internet'),current:c.paused,apply:on=>{c.paused=on;renderMain();}});return;}
    }
    if (el.hasAttribute('data-delete-client')) {
      const idx=clients.findIndex(x=>x.id===el.dataset.deleteClient);
      if(idx>=0){const [removed]=clients.splice(idx,1);closeDialog(()=>{renderMain();toast(T('已删除离线记录：','Deleted offline record: ')+(removed.note||removed.name));},true);}
      return;
    }
    if (el.hasAttribute('data-discard')&&el.closest('#wifi-form')) {state.form={...state.wifi.current};ui.clear('wifi:form');renderMain();$('#wifi-name')?.focus({preventScroll:true});return;}
    if (el.hasAttribute('data-block-client')) {
      const c=clients.find(x=>x.id===el.dataset.blockClient);if(!c)return;
      const mode=accessLists.mode,rows=accessLists.rows[mode];
      const at=rows.findIndex(r=>r.target===c.targetId);
      if(mode==='deny'){
        if(at<0)rows.push({id:'deny-'+(rows.length+1),name:c.note||c.name,mac:c.mac,target:c.targetId});
        el.disabled=true;el.textContent=T('已加入黑名单','In blocklist');
        ui.feedback('client-note','ok',T('已加入黑名单；可在“客户端 · 访问管理”查看','Added to the blocklist; see Clients · access filter'));
      }else{
        if(at<0){ui.feedback('client-note','warn',T('该终端不在白名单里；白名单模式下它无法访问网络，需要先在访问管理中把它加入。','This client is not on the allowlist; under the allowlist it has no access. Add it in the access filter first.'));return;}
        rows.splice(at,1);
        el.textContent=T('已移出白名单','Removed from allowlist');
        ui.feedback('client-note','ok',T('已移出白名单，该终端将无法访问网络','Removed from the allowlist; the client loses access'));
      }
      return;
    }
    if (el.hasAttribute('data-discard-note')) {
      $('#client-note').value=clientNote.base;
      if($('#client-reserve'))$('#client-reserve').checked=clientNote.reserved;
      if($('#client-limit-dl'))$('#client-limit-dl').value=clientNote.limitDl;
      if($('#client-limit-ul'))$('#client-limit-ul').value=clientNote.limitUl;
      if($('#client-route-pol'))$('#client-route-pol').value=clientNote.routePolicy;
      refreshNote();$('#client-note').focus();return;
    }
    if (el.getAttribute('role')==='tab') pendingTab=el.dataset.section;
    if(products.click(el))return;
    if (el.matches('button[data-material]')) {state.material=el.dataset.material; updateMaterial(); return;}
    if (el.hasAttribute('data-theme-toggle')) {state.theme=state.theme==='light'?'dark':'light';updateMaterial();return;}
    if (el.hasAttribute('data-locale-toggle')) {
      state.locale=state.locale==='en'?'zh-CN':'en';
      $('#locale').value=state.locale;updateMaterial();renderMain();
      $('[data-locale-toggle]')?.focus({preventScroll:true});
      return;
    }
    if (el.hasAttribute('data-signout')) {signOut();return;}
    if (el.dataset.route) {e.preventDefault();const next=()=>navigate(el.dataset.route);dialog.open?closeDialog(next):next();return;}
    if (el.dataset.open) {open(el.dataset.open);return;}
    if (el.dataset.client) {openClient(el.dataset.client);return;}
    if (el.hasAttribute('data-close')) {closeDialog();return;}

    if (el.dataset.help==='radio') {
      // 2026-11-30 用户反馈：原文案太绕。改为四句短句，中英逐句入库。
      showDialog('radio-help',T('信号怎么看'),
        '<p>'+T('RSRP 是信号强度（dBm），RSRQ 是信号质量（dB）。')+'</p>'+
        '<p>'+T('强度高不等于质量好：噪声、干扰和小区负载都会拉低质量。')+'</p>'+
        '<p>'+T('SNR 与 SINR 按数据源定义标注；PINN 字段为 snr_db，未核实前不改名。')+'</p>'+
        '<p class="note">'+T('分级只是产品提示，不是 3GPP 评分，也不预测网速。')+'</p>'+
        '<p>'+T('信号格数取设备上报，不重算；载波合计、实际速率与套餐容量是三件事。')+'</p>');return;
    }
    if (el.dataset.help) {showDialog('help','怎样选择信道？','<p>信道是 Wi-Fi 使用的一段无线频率。相邻网络使用同一信道时，可能互相干扰。</p><p>通常建议使用自动选择。固定信道更适合已经确认环境、且能够恢复连接的情况。</p><p class="note">这是示例字段帮助，不会启动扫描或修改设置。</p>');return;}
    if (el.hasAttribute('data-wifi-pw-reveal')) {
      readForm();
      state.wifi.pwRevealed = !state.wifi.pwRevealed;
      renderMain();
      $('#wifi-password')?.focus({preventScroll:true});
      return;
    }
    if (el.hasAttribute('data-recover')) recover();
  });
  main.addEventListener('toggle', e => {
    if (e.target && e.target.id === 'wifi-advanced') {
      state.wifi.advOpen = !!e.target.open;
    }
  }, true);
  document.addEventListener('submit',e => {
    if(e.target.id==='wifi-form'){e.preventDefault();wifiSubmit();return;}
    if(e.target.hasAttribute?.('data-client-note')){e.preventDefault();saveNote(e.target);return;}
    products.submit(e);
  });
  document.addEventListener('change',e => {
    if(e.target.type==='file')products.input(e.target);
    if(e.target.id==='wifi-idle-min'){
      state.wifi.current.idleMin=e.target.value;
      state.form.idleMin=e.target.value;
      ui.feedback('wifi:idle_sleep','ok',T('空闲休眠策略已保存','Idle auto-sleep updated'));
    }
  });
  document.addEventListener('input',e => {
    products.input(e.target);
    if(e.target.id==='search-query')search(e.target.value);
    if(e.target.closest('#wifi-form')){
      const advEl=$('#wifi-advanced');
      if(advEl)state.wifi.advOpen=!!advEl.open;
      readForm();
      if(e.target.id==='wifi-combo'){
        const cb=comboBands(state.form.combo);
        state.band=cb.r1==='6g'?'6':(cb.r1==='5g'?'5':'24');
        if(cb.bands.includes('6')&&state.form.country==='CN')state.form.country='US';
        if(cb.r1==='6g')state.form.security='wpa3';
        else if(cb.mlo&&(state.form.security==='wpa2'||state.form.security==='none'))state.form.security='wpa2wpa3';
        if(cb.split&&(!state.form.ssid2g||state.form.ssid2g===state.form.ssid))state.form.ssid2g=(state.form.ssid||'MU5250')+'-2.4G';
        renderMain();
        refreshWifi();
        $('#wifi-combo')?.focus({preventScroll:true});
        return;
      }
      if(e.target.id==='wifi-security'){
        renderMain();
        refreshWifi();
        $('#wifi-security')?.focus({preventScroll:true});
        return;
      }
      if(e.target.type==='checkbox')e.target.nextElementSibling.textContent=ui.stateText(e.target.checked);
      if(e.target.hasAttribute('aria-invalid')){e.target.removeAttribute('aria-invalid');const out=$('#err-'+e.target.name);if(out){out.hidden=true;out.textContent='';}}
      if($('[data-feedback="wifi:form"].ok'))ui.clear('wifi:form');
      refreshWifi();
    }
    if(['client-note','client-reserve','client-limit-dl','client-limit-ul','client-route-pol'].includes(e.target.id))refreshNote();
  });
  $('#simulate-drop').addEventListener('click',()=>ui.disconnect());
  $('.lab-controls').addEventListener('change',e => {
    const id=e.target.id;
    if(id==='v3-hst'){products.v3.state.hstActive=e.target.checked;products.v3.syncScreenFrame();renderMain();return;}
    if(id==='v3-portal'){products.v3.state.portalPending=e.target.checked;products.v3.syncScreenFrame();renderMain();return;}
    if(id==='v3-bypass'){products.v3.state.bypassActive=e.target.checked;products.v3.syncScreenFrame();renderMain();return;}
    if(id==='scope'){const next=e.target.value;e.target.value=state.scope;leaveScene(()=>{state.scope=next;if(!products.visible().some(f=>f.scene===state.scene))state.scene='overview';updateMaterial();loadScene();});return;}
    if(id==='locale'){state.locale=e.target.value;updateMaterial();renderMain();return;}
    if(['outcome','reconnect-demo'].includes(id))return;
    if(id==='pin-demo'){products.pinReset();renderMain();return;}
    if(id==='state'){readForm();state.status=e.target.value;loadScene();}
    else if(id==='radio-profile'){state.radioProfile=e.target.value;renderMain();}
    else if(id==='reduced')state.reduced=e.target.checked;
    else if(id==='no-blur')state.noBlur=e.target.checked;
    else if(['theme','viewport','background'].includes(id))state[id]=e.target.value;
    updateMaterial();
  });
  document.addEventListener('keydown',e => {
    if(e.target.closest?.('.section-tabs')&&ui.tabKeys(e,tab=>{pendingTab=tab.dataset.section;navigate(tab.dataset.route);}))return;
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();open('search');}
  });
  window.addEventListener('resize',() => {if(dialog.open)positionDialog();if(confirmDialog.open)positionDialog(confirmDialog);updateTopology();scheduleLenses();});

  // An independently generated rounded-edge displacement map. Interior pixels
  // are neutral (R=G=128); only the rim bends the backdrop, never text nodes.
  function lensMap(w,h,radius) {
    const scale=Math.min(1,320/w,160/h),cw=Math.max(8,Math.round(w*scale)),ch=Math.max(8,Math.round(h*scale));
    const canvas=document.createElement('canvas');canvas.width=cw;canvas.height=ch;
    const ctx=canvas.getContext('2d');const image=ctx.createImageData(cw,ch),rad=Math.min(radius*scale,cw/2,ch/2),edge=Math.max(3,10*scale);
    for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){
      const px=x+.5,py=y+.5,qx=Math.abs(px-cw/2)-(cw/2-rad),qy=Math.abs(py-ch/2)-(ch/2-rad);
      const ox=Math.max(qx,0),oy=Math.max(qy,0),outside=Math.hypot(ox,oy);
      const dist=outside+Math.min(Math.max(qx,qy),0)-rad;
      let nx=0,ny=0;
      if(outside>0){nx=ox/outside*Math.sign(px-cw/2);ny=oy/outside*Math.sign(py-ch/2);}
      else if(qx>qy)nx=Math.sign(px-cw/2);else ny=Math.sign(py-ch/2);
      const t=Math.max(0,Math.min(1,-dist/edge));
      const bend=dist<=0 && -dist<edge ? Math.sin(t*Math.PI)*100 : 0;
      const i=(y*cw+x)*4;image.data[i]=128+nx*bend;image.data[i+1]=128+ny*bend;image.data[i+2]=128;image.data[i+3]=255;
    }
    ctx.putImageData(image,0,0);return canvas.toDataURL('image/png');
  }
  // 背景层高度跟随内容：按 app-shell 的实际高度铺设，内容结束后不再留下大片空白（2026-11-26 用户反馈）。
  function fitBackground(){
    const shell=$('.app-shell',preview);if(!shell)return;
    const h=Math.max(shell.offsetTop+shell.offsetHeight,preview.clientHeight);
    $$('.scene-background,.scene-grain',preview).forEach(el=>{el.style.height=h+'px';});
  }
  function scheduleLenses(){clearTimeout(lensTimer);lensTimer=setTimeout(installLenses,80);}
  function installLenses(){
    const defs=$('#optical-defs defs');defs.replaceChildren();
    if(!preview.classList.contains('liquid-ready'))return;
    $$('.optic',preview).forEach((el,i)=>{
      const r=el.getBoundingClientRect();if(r.width<1||r.height<1)return;
      const id='pinn-edge-'+i,ns='http://www.w3.org/2000/svg',filter=document.createElementNS(ns,'filter');
      filter.id=id;filter.setAttribute('x','0%');filter.setAttribute('y','0%');filter.setAttribute('width','100%');filter.setAttribute('height','100%');filter.setAttribute('color-interpolation-filters','sRGB');
      const map=document.createElementNS(ns,'feImage');map.setAttribute('href',lensMap(r.width,r.height,parseFloat(getComputedStyle(el).borderRadius)||16));map.setAttribute('x','0');map.setAttribute('y','0');map.setAttribute('width','100%');map.setAttribute('height','100%');map.setAttribute('preserveAspectRatio','none');map.setAttribute('result','edgeMap');
      const displacement=document.createElementNS(ns,'feDisplacementMap');displacement.setAttribute('in','SourceGraphic');displacement.setAttribute('in2','edgeMap');displacement.setAttribute('scale','16');displacement.setAttribute('xChannelSelector','R');displacement.setAttribute('yChannelSelector','G');
      filter.append(map,displacement);defs.append(filter);el.style.setProperty('--lens-filter','url("#'+id+'")');
    });
  }
  // One short press response, only on control elements. No perpetual RAF loop.
  preview.addEventListener('pointerdown',e=>{
    if(!preview.classList.contains('liquid-ready')||mediaMotion.matches)return;
    const button=e.target.closest('.icon-button,.search-button,.segmented button,.nav-link');
    if(button)button.animate([{transform:'scale(1)'},{transform:'scale(.96)'},{transform:'scale(1)'}],{duration:180,easing:'ease-out'});
  });
  mediaTransparency.addEventListener('change',updateMaterial);
  new ResizeObserver(()=>{updateTopology();fitBackground();scheduleLenses();}).observe(preview);
  if(location.protocol==='file:')$('#capture-gallery').href='../../build/web-materials/gallery.html';
  const hash=decodeURIComponent(location.hash.slice(1)),hashScene=products.sceneForHash(hash)||(SCENE_ALIAS[hash]&&products.find(SCENE_ALIAS[hash])?SCENE_ALIAS[hash]:null);
  if(hashScene&&products.sectionOf(state.scene)!==hash&&(!params.get('scene')||products.destination(hashScene)===products.destination(state.scene)))state.scene=hashScene;
  if(!products.visible().some(f=>f.scene===state.scene))state.scene='overview';
  hydrateIcons();updateMaterial();loadScene();
})();
