/* Independent, in-memory task simulator. No fetch, file IO, eval or shell. */
(() => {
  'use strict';  window.PinnProducts = {
    create(host) {
      const ui=host.ui;
      const all=window.PinnCatalog.features.filter(f=>f.scene), data=new Map(), drafts=new Map(), lists=new Map();
      let sheet=null;
      const apnView={mode:new URLSearchParams(location.search).get('apn')==='manual'?'manual':'auto'};
      const fileStack=[];
      const find=id=>all.find(f=>f.scene===id);
      const en=()=>host.state.locale==='en';
      // 单一词典（2026-11-30）：一律查共享字典；第二参只作开发期校验依据，运行时不读。
      const getDict=()=>{const d=typeof host.dictionary==='function'?host.dictionary():host.dictionary;return d||{};};
      const text=window.PinnI18nText.create(getDict);
      const t=(zh,fb)=>en()?((getDict()[zh]!==undefined)?getDict()[zh]:(fb!==undefined?fb:text(zh))):zh;
      // UI 字段双语对：字典优先（改中文后键变了也能命中），否则回落到第二参。
      const pair=a=>en()?((getDict()[a[0]]!==undefined)?getDict()[a[0]]:a[1]):a[0];
      const options={auto:['自动','Automatic'],manual:['手动','Manual'],dual:['双栈','Dual stack'],nr_sa:['5G SA','5G SA'],nr_nsa:['5G NSA','5G NSA'],lte:['4G LTE','4G LTE'],personal:['个人终端','Personal'],guest:['访客','Guest'],deny:['拒绝','Deny'],allow:['允许','Allow'],temporary:['临时','Temporary'],persistent:['持久','Persistent'],failover:['故障切换','Failover'],balance:['负载均衡','Balance'],cellular:['蜂窝','Cellular'],ethernet:['以太网','Ethernet'],wisp:['无线中继 WISP','Smart WISP'],all:['全部','All'],success:['成功','Success'],failed:['失败','Failed'],unknown:['未知','Unknown'],valid:['有效示例包','Valid example'], 'bad-signature':['签名错误示例','Invalid signature'],incompatible:['不兼容示例','Incompatible example'],restart:['定时重启','Restart'],poweroff:['关机','Power off'],slow_charge:['夜间静默慢充时段','Silent slow-charge window'],wifi_off:['定时开关 Wi-Fi','Scheduled Wi-Fi'],airplane:['定时飞行模式','Scheduled airplane mode'],switch_sim:['切换活动 SIM 卡槽','Switch active SIM slot'],'https://dns.alidns.com/dns-query':['阿里加密 DoH (dns.alidns.com)','AliDNS DoH'],'https://doh.pub/dns-query':['腾讯加密 DoH (doh.pub)','DNSPod DoH'],'https://cloudflare-dns.com/dns-query':['Cloudflare DoH','Cloudflare DoH'],'update-policy':['自动更新策略','Auto-update policy'],enable:['启用','Enable'],download:['下载','Download'],delete:['删除','Delete'],light:['浅色','Light'],dark:['深色','Dark']};
      const esc=host.esc;
      Object.assign(options,{verify:['校验','Verify'],trial:['试运行','Trial'],commit:['提交版本','Commit version'],rollback:['回退版本','Roll back']});
      Object.assign(options,{ipv4:['仅 IPv4','IPv4 only'],ipv6:['仅 IPv6','IPv6 only'],both:['双频一起','Both bands'],'2g':['仅2.4 GHz','2.4 GHz only'],'5g':['仅5 GHz','5 GHz only'],none:['无','None'],pap:['PAP','PAP'],chap:['CHAP','CHAP'],smtp:['邮件','Email'],webhook:['Webhook','Webhook'],dingtalk:['钉钉','DingTalk'],sms:['短信','SMS'],unlimited:['不限时','Unlimited']});
      Object.assign(options,{install:['安装','Install'],start:['启动','Start'],stop:['停止','Stop'],remove:['卸载','Remove'],configure:['保存配置','Save configuration'],connect:['连接','Connect'],disconnect:['断开','Disconnect'],signal:['蜂窝信号','Cellular signal'],ping:['连通性','Connectivity'],dns:['DNS解析','DNS lookup'],nat:['NAT探测','NAT detection'],speedtest:['测速','Speed test'],wan:['外部网络','WAN'],lan:['局域网','LAN'],router:['设备本身','Router'],tcp:['TCP','TCP'],udp:['UDP','UDP'],tcp_udp:['TCP和UDP','TCP and UDP'],reject:['拒绝并响应','Reject'],icmp:['ICMP','ICMP'],server:['服务端模式','Server mode'],disabled:['已停用','Disabled']});
      const trType=value=>({success:t('已完成','Completed'),failed:t('失败','Failed'),unknown:t('结果未知','Unknown'),ready:t('就绪','Ready')})[value]||value;

      // ---- PRODUCT 5.1 写入分档（原型实现决定，见回报） ----
      // 断连提示写（PRODUCT 5.1 档 1+；Wi-Fi 主网络在 materials.js）。
      const NOTICE={lan:'*',guest:['enabled'],cellular:['mode'],bands:'*',celllock:'*'};
      const PREFS={settings:['theme','locale','advanced']};
      const ACK={forward:'acknowledge',plugins:'reviewed',quarantine:'confirmed'};
      const ACTION=new Set(['diagnostics','update','plugins','vpn','maintenance','esim','auth','quarantine','sms']);
      const LIST=['crud','clients','files','sms','messages','log'], SHEET_FORM=['crud','clients','files'];
      const isNotice=(f,id)=>NOTICE[f.scene]==='*'||!!NOTICE[f.scene]?.includes(id);
      const isPref=(f,x)=>!!PREFS[f.scene]?.includes(x.id);
      const isAck=(f,x)=>ACK[f.scene]===x.id;
      // 页面级开关点击即生效（2026-11-25 用户决定）：表单页里的布尔项不再随“保存”提交。
      const isInstant=(f,x)=>x.type==='boolean'&&!isPref(f,x)&&!isAck(f,x)&&f.kind==='form';
      const isAction=f=>ACTION.has(f.scene);
      // 只有口令类字段只写不回显；名称、SSID、短信正文等业务值按 PRODUCT 5.4 直接显示。
      const secret=x=>!!x.secret&&(x.type==='password'||x.id==='destination');
      const fresh=f=>{const v={...init(f).values};for(const x of f.fields)if(secret(x))v[x.id]='';return v;};
      const withAck=(f,d)=>ACK[f.scene]?{...d,[ACK[f.scene]]:true}:d;
      // 即时开关的状态存在 saved 值里，表单草稿里没有，校验前须合并。
      const withSwitchState=(f,d)=>{const v={...d};for(const x of f.fields)if(isInstant(f,x)||isPref(f,x))v[x.id]=init(f).values[x.id];return v;};

      function init(f) {
        if(!data.has(f.scene)){
          const values=Object.fromEntries(f.fields.map(x=>[x.id,x.value]));
          const rows=(host.state.status==='empty'?[]:f.rows).map((r,i)=>({id:'row-'+i,cells:r.slice(),read:r[2]==='已读',values:{...values,...(values.name?{name:r[0]}:{}),...(f.kind==='files'?{type:r[1]}:{})}}));
          if(f.scene==='apn'&&rows[0]){rows[0].isDefault=true;rows[0].isBuiltin=true;}
          data.set(f.scene,{values,rows,log:[],revision:1});
        }
        if(!drafts.has(f.scene)){const v={...data.get(f.scene).values};for(const x of f.fields)if(secret(x))v[x.id]='';drafts.set(f.scene,v);}
        return data.get(f.scene);
      }
      function visible(){return all.filter(f=>(host.state.scope==='target'||f.b29)&&f.scene);}
      const destinations=window.PinnCatalog.navigation.groups.flatMap(g=>g.destinations);
      const destination=scene=>destinations.find(p=>p.sections.some(s=>s.scenes.includes(scene)));
      const allowed=scene=>visible().some(f=>f.scene===scene&&f.nav!==false);
      const sectionScenes=s=>s.scenes.filter(allowed);
      const sectionOf=scene=>destination(scene)?.sections.find(s=>s.scenes.includes(scene))?.id||'';
      function sceneForHash(hash){
        if(!hash)return null;
        for(const p of destinations)for(const s of p.sections)if(s.id===hash&&sectionScenes(s).length)return sectionScenes(s)[0];
        return null;
      }
      // 5.5 第 11 条：同页分区用选项卡；相关任务是跳转链接，不伪装成选项卡。
      function sectionNavigation(scene){
        const page=destination(scene);if(!page||scene==='overview')return '';
        const sections=page.sections.filter(s=>sectionScenes(s).length),active=page.sections.find(s=>s.scenes.includes(scene));
        const siblings=active.id==='sim'?active.scenes.filter(s=>s==='esim'&&allowed(s)):active.scenes.filter(s=>allowed(s)||s===scene);
        return '<div class="section-navigation section-tabs" role="tablist" aria-label="'+esc(pair(page.title))+t('分区',' sections')+'">'+sections.map(s=>'<button type="button" role="tab" class="section-link" id="tab-'+s.id+'" data-section="'+s.id+'" data-route="'+(s===active?scene:sectionScenes(s)[0])+'" aria-controls="section-panel" aria-selected="'+(s===active)+'" tabindex="'+(s===active?0:-1)+'">'+esc(pair(s.title))+'</button>').join('')+'</div>'+(siblings.length>1?'<nav class="related-tasks" aria-label="'+t('相关任务','Related tasks')+'">'+siblings.map(id=>'<button type="button" class="text-button" data-route="'+id+'"'+(id===scene?' aria-current="page"':'')+'>'+esc(pair(find(id).title))+'</button>').join('')+'</nav>':'');
      }
      function contextFor(scene){
        const f=find(scene),context=f?.context;if(!context)return '';
        const d=init(f),missing=['missing','error'].includes(host.state.status);
        return '<section class="task-context" aria-label="'+t('当前观测与任务边界','Observations and task scope')+'"><dl class="context-stats">'+context.stats.map(s=>{
          let value=Array.isArray(s.value)?pair(s.value):s.value;
          if(scene==='lan'&&s.label[1]==='Gateway')value=d.values.address;
          if(scene==='network'&&s.label[1]==='This month')value=usage.month.toFixed(1)+' GB';
          if(scene==='network'&&s.label[1]==='Remaining')value=Math.max(0,Number(d.values.limit)-usage.month).toFixed(1)+' GB';
          if(scene==='network'&&s.label[1]==='Billing cycle')value=state.locale==='en'?('Day '+d.values.day):('每月'+d.values.day+'日');
          if(scene==='sim'&&s.label[1]==='PIN state')value=pin.mode==='ok'?t('已解锁','Unlocked'):pin.mode==='puk'?t('需要 PUK','PUK required'):t('需要 PIN','PIN required');
          if(scene==='forwarding'&&s.label[1]==='Forwarding')value=d.values.enabled?t('已启用','Enabled'):t('未启用','Disabled');
          if(scene==='plugins'){
            if(s.label[1]==='Install state')value=d.pluginState&&d.pluginState!=='absent'?t('已安装','Installed'):t('未安装','Not installed');
            if(s.label[1]==='Runtime')value=d.pluginState==='running'?t('运行中','Running'):t('未运行','Stopped');
            if(s.label[1]==='Resources')value=d.values.memory+' MiB';
            if(s.label[1]==='Persistent data')value=d.pluginData?t('保留','Retained'):t('无示例数据','No example data');
          }
          if(scene==='vpn'&&s.label[1]==='Configuration')value=d.vpnState?t('已保存','Saved'):t('未配置','Not configured');
          if(scene==='vpn'&&s.label[1]==='Connection')value=d.vpnState==='connected'?t('已连接','Connected'):t('未连接','Disconnected');
          if(scene==='diagnostics'&&s.label[1]==='Registration')value=window.PinnRadio.summarize(window.PinnRadio.profile(host.state.radioProfile)).mode;
          if(scene==='diagnostics'&&s.label[1]==='Last check'&&d.lastCheck)value=options[d.lastCheck]?pair(options[d.lastCheck]):d.lastCheck;
          if(scene==='diagnostics'&&s.label[1]==='DNS check'&&d.lastCheck==='dns')value=t('模拟完成','Simulation complete');
          if(en()&&/[一-鿿]/.test(value)){value=value.includes(' / ')?value.split(' / ').at(-1):value.replace('运行中','Running').replace('上游默认','upstream default').replace('未确认','unknown').replace('参考限制','reference limit');}
          return '<div data-audit="'+s.binding+'"><dt>'+esc(pair(s.label))+'</dt><dd>'+esc(missing?'—':value)+'</dd></div>';
        }).join('')+'</dl>'+(scene==='cellular'||!context.note?'':'<p>'+esc(pair(context.note))+'</p>')+'</section>';
      }
      function refreshContext(f){const el=document.querySelector('main .task-context');if(el&&host.state.scene===f.scene)el.outerHTML=contextFor(f.scene);}
      function activeField(f,x,d=drafts.get(f.scene)){return !x.when||Object.entries(x.when).every(([key,values])=>values.includes(d?.[key]));}
      // 只有已接线的写（action.*）与已规划写（planned.*）可编辑；其余读取类绑定一律只读。
      const isReadOnlyField=field=>!!field&&!/^(action|planned)\./.test(field.binding);
      function canEdit(f,field,d) {
        if(!['normal','empty'].includes(host.state.status))return false;
        if(field&&!activeField(f,field,d))return false;
        if(isReadOnlyField(field))return false;
        if(host.state.scope==='target')return !['metrics','log','messages','apps','history','radio'].includes(f.kind);
        if(field?.b29_readonly_reason)return false;
        if(['settings','auth'].includes(f.scene))return true;
        return !!field && f.b29Actions.some(a=>field.binding==='action.'+a);
      }
      function canAny(f){return f.fields.some(x=>canEdit(f,x));}
      // 5.4 / 5.5 第 12 条：禁用原因固定写在控件下方一行。
      function lockReason(f,field){
        const s=host.state.status;
        if(!['normal','empty'].includes(s))return ({readonly:t('只读模式：可以查看，不能修改','Read-only mode: you can view but not change settings'),offline:t('设备未连接，暂不能修改；输入会保留','Device disconnected; changes are kept until it reconnects'),stale:t('设备未连接，暂不能修改；输入会保留','Device disconnected; changes are kept until it reconnects'),busy:t('设备正在处理其他操作，完成后可修改','The device is busy; try again when it finishes'),unknown:t('上次结果未知，核对当前状态后再修改','The last result is unknown; check the current state first')})[s]||t('设备未就绪，暂不能修改','Device not ready; changes are unavailable');
        if(host.state.scope==='b29'&&field?.b29_readonly_reason)return pair(field.b29_readonly_reason);
        if(isReadOnlyField(field))return t('由设备上报，只能查看','Reported by the device; view only');
        if(host.state.scope==='b29')return t('当前 B29 范围仅可查看，尚未开放写入','View only in the B29 scope; writes are not available yet');
        return t('设备不支持修改此项','The device does not support changing this');
      }
      // 已批准范围内没有写接口的字段不进表单与校验。
      const UNSCOPED={cellular:['family']};
      // 有费用或中断影响的即时开关在控件下方带一句后果说明（PRODUCT 5.3/5.4）。
      const SWITCH_NOTES={'cellular:roaming':['漫游时可能产生额外费用，能否使用取决于运营商。','Roaming may incur extra charges; availability depends on the carrier.']};
      // 单字段即时提交（2026-11-25 用户决定）：本页只剩一个下拉、且不是动作表单时，改动即生效，不设保存。
      const plainFields=(f,d=drafts.get(f.scene))=>f.fields.filter(x=>activeField(f,x,d)&&!isInstant(f,x)&&!isPref(f,x)&&!isAck(f,x)&&!UNSCOPED[f.scene]?.includes(x.id));
      const isCompletion=(f,x)=>x.type==='select'&&!isAction(f)&&plainFields(f).filter(y=>y!==x).length===0;
      const isImmediate=(f,x)=>isInstant(f,x)||isPref(f,x)||isCompletion(f,x);
      function formFields(f,d=drafts.get(f.scene)){return plainFields(f,d).filter(x=>!isCompletion(f,x));}
      function dirtyKeys(f,d=drafts.get(f.scene),base=init(f).values){
        return formFields(f,d).filter(x=>canEdit(f,x,d)&&(secret(x)?!!d[x.id]:JSON.stringify(d[x.id])!==JSON.stringify(base[x.id]))).map(x=>x.id);
      }
      function dirty(scene=host.state.scene) {
        const f=find(scene);if(!f||!drafts.has(scene)||SHEET_FORM.includes(f.kind))return false;
        if(f.scene==='sms')return !!String(drafts.get(scene).body||'').trim();
        if(isAction(f))return false;
        return dirtyKeys(f).length>0;
      }
      function display(x,v,after){
        if(secret(x))return after?t('新值（不显示）','New value (hidden)'):t('已设置（不显示）','Set (hidden)');
        if(x.type==='boolean')return ui.stateText(!!v);
        if(x.type==='select')return options[v]?pair(options[v]):String(v);
        return String(v??'')+(x.unit?' '+x.unit:'');
      }
      const label=(f,id)=>pair(f.fields.find(x=>x.id===id).label);
      function summary(f,values,keys){return keys.map(k=>label(f,k)+' '+display(f.fields.find(x=>x.id===k),values[k],false)).join(t('、',', '));}
      function nav() {
        let html='';
        for(const group of window.PinnCatalog.navigation.groups){
          const list=group.destinations.filter(p=>p.sections.some(s=>sectionScenes(s).length));if(!list.length)continue;
          html+='<div class="nav-group" data-nav-group="'+group.id+'"><p>'+esc(pair(group.title))+'</p>'+list.map(p=>{
            const scene=p.sections.flatMap(sectionScenes)[0],active=destination(host.state.scene)===p;
            return '<button type="button" tabindex="0" class="nav-link" data-destination="'+p.id+'" data-route="'+scene+'" data-audit="feature.'+scene+'"'+(active?' aria-current="page"':'')+'>'+host.icon(p.icon)+esc(pair(p.title))+'</button>';
          }).join('')+'</div>';
        }
        return html;
      }
      // 原型对齐最终实机呈现：不显示“未接设备 / 评审依据”标记条。
      function badge(f){return '';}
      // 原型按最终实机呈现，不加“实验”标记。
      const expBadge=()=>'';
      function fieldHtml(f,x,d=drafts.get(f.scene),prefix='task') {
        const value=d[x.id]??'',editable=canEdit(f,x,d),id=prefix+'-'+f.scene+'-'+x.id;
        const attrs=' id="'+id+'" name="'+x.id+'" data-task-field="'+x.id+'" data-audit="'+x.binding+'" aria-describedby="'+id+'-note '+id+'-error"'+(!editable?' disabled':'');
        let input;
        if(x.type==='boolean')input='<label class="switch-label"><input type="checkbox"'+attrs+(value?' checked':'')+'><span>'+ui.stateText(!!value)+'</span></label>';
        else if(x.type==='select')input='<select'+attrs+'>'+x.options.map(v=>'<option value="'+esc(v)+'"'+(String(value)===String(v)?' selected':'')+'>'+esc(options[v]?pair(options[v]):v)+'</option>').join('')+'</select>';
        else if(x.type==='textarea')input='<textarea'+attrs+' maxlength="500" rows="3" data-user>'+esc(value)+'</textarea>';
        else input='<input'+attrs+' type="'+(x.type==='number'?'number':x.type==='time'?'time':x.type==='password'?'password':'text')+'" value="'+esc(secret(x)?(x.type==='password'&&f.scene==='auth'?value:''):value)+'"'+(x.min!==null?' min="'+x.min+'"':'')+(x.max!==null?' max="'+x.max+'"':'')+(x.type==='number'?' step="any"':' maxlength="80"')+' autocomplete="off">';
        const saved=init(f);
        const note=!editable?'<p class="disabled-reason" id="'+id+'-note">'+esc(lockReason(f,x))+'</p>':'<p class="field-note" id="'+id+'-note">'+(x.help?esc(pair(x.help)):secret(x)?(saved.secretsSet?.[x.id]||saved.values[x.id]?t('已设置，留空则保持不变；不回显。','Already set. Leave blank to keep; never echoed.'):t('敏感值不回显，不保存到浏览器存储。','Never echoed or saved to browser storage.')):'')+'</p>';
        return '<div class="task-field" data-key="'+x.id+'"><label for="'+id+'">'+esc(pair(x.label))+(x.unit?' <small>'+esc(x.unit)+'</small>':'')+'</label>'+input+note+'<p class="field-error" id="'+id+'-error" hidden></p></div>';
      }
      function table(f) {
        const d=init(f),view=lists.get(f.scene)||{page:1,query:''};lists.set(f.scene,view);
        const rows=(host.state.status==='empty'?[]:d.rows).filter(row=>row.cells.join(' ').toLowerCase().includes(view.query.toLowerCase()));
        const pages=Math.max(1,Math.ceil(rows.length/5));view.page=Math.min(view.page,pages);
        const creatable=SHEET_FORM.includes(f.kind);
        return '<h2 class="task-card-title">'+esc(pair(f.title))+expBadge(f)+'</h2><div class="task-list-tools"><label>'+t('筛选记录','Filter records')+'<input type="search" data-list-filter value="'+esc(view.query)+'" placeholder="'+t('按名称或状态筛选','Filter by name or status')+'"></label>'+(creatable?'<button type="button" class="button" data-product="new"'+(!canAny(f)?' disabled':'')+'>'+t('新增','Add')+'</button>':'')+'</div>'+(creatable&&!canAny(f)?'<p class="disabled-reason">'+esc(lockReason(f))+'</p>':'')+(rows.length?'<ul class="task-rows">'+rows.slice((view.page-1)*5,view.page*5).map(row=>{
          const status=f.scene==='apn'?(row.isDefault?t('默认','Default'):''):f.kind==='sms'?(row.read?t('已读','Read'):t('未读','Unread')):f.scene==='tasks'?(row.enabled===false?t('已暂停','Paused'):t('已启用','Enabled')):'';
          return '<li><button type="button" class="task-row task-row-button" data-product="detail" data-id="'+row.id+'"><div><strong data-user data-sample>'+esc(row.cells[0])+'</strong><p data-user data-sample>'+esc(row.cells.slice(1).join(' · '))+'</p>'+(status?'<small>'+status+'</small>':'')+'</div><span class="chev" aria-hidden="true">›</span></button></li>';
        }).join('')+'</ul>':'<p class="task-empty">'+(creatable?t('暂无记录。可新增；空列表不代表读取失败。','No records. You can add one; an empty result is not a read error.'):t('暂无记录；空列表不代表读取失败。','No records; an empty result is not a read error.'))+'</p>')+'<div class="history-range" role="group" aria-label="'+t('列表分页','List pages')+'"><button class="button" data-product="page" data-step="-1"'+(view.page<=1?' disabled':'')+'>'+t('上一页','Previous')+'</button><span>'+view.page+' / '+pages+' · '+rows.length+'</span><button class="button" data-product="page" data-step="1"'+(view.page>=pages?' disabled':'')+'>'+t('下一页','Next')+'</button></div><p data-filter-empty'+(rows.length||!view.query?' hidden':'')+'>'+t('没有匹配记录','No matching records')+'</p>';
      }
      function metrics(f){
        const d=init(f);
        return '<dl class="task-metrics">'+f.fields.map(x=>'<div data-audit="'+x.binding+'"><dt>'+esc(pair(x.label))+'</dt><dd data-sample>'+esc(host.state.status==='missing'?'—':d.values[x.id])+' <small>'+esc(x.unit)+'</small></dd></div>').join('')+'</dl>';
      }
      // 一页一张开关卡：本页所有点击即生效的开关、本地偏好与单字段下拉并进同一张卡片（2026-11-25 用户决定）。
      const FIRST_SWITCH={cellular:'data_enabled'};
      function switchRows(f){
        const rows=[],d=init(f).values;
        for(const x of f.fields.filter(x=>isImmediate(f,x)&&activeField(f,x,d)))rows.push({g:f,x});
        const first=FIRST_SWITCH[f.scene],i=rows.findIndex(r=>r.x.id===first);
        if(i>0)rows.unshift(rows.splice(i,1)[0]);
        return rows;
      }
      // 二次确认已经说明后果，卡片里不再重复风险文案（2026-11-25 用户决定）。
      function switchRow(g,x,{describedBy,reason}={}){
        const d=init(g).values,key=g.scene+':'+x.id,editable=canEdit(g,x),pref=isPref(g,x),notice=isNotice(g,x.id);
        const hint=pref?t('本地偏好，改动立即生效','Local preference; applies immediately'):notice?'':(SWITCH_NOTES[key]?pair(SWITCH_NOTES[key]):x.help?pair(x.help):'');
        const control=x.type==='boolean'?ui.switchHtml({key,on:!!d[x.id],label:pair(x.label),disabled:!editable,notice,describedBy:describedBy||'fb-'+g.scene+'-'+x.id}).replace('class="switch','class="switch'+(pref?' local':'')):'<select class="pref-select" data-switch-select="'+key+'" aria-label="'+esc(pair(x.label))+'" data-audit="'+x.binding+'"'+(!editable?' disabled':'')+'>'+x.options.map(v=>'<option value="'+esc(v)+'"'+(String(d[x.id])===String(v)?' selected':'')+'>'+esc(options[v]?pair(options[v]):v)+'</option>').join('')+'</select>';
        return '<div class="switch-row'+(x.type==='boolean'?'':' is-select')+'" data-audit="'+x.binding+'"><div><strong>'+esc(pair(x.label))+'</strong>'+(hint?'<p class="hint">'+hint+'</p>':'')+'</div>'+control+'</div>'+(editable?'':'<p class="disabled-reason">'+esc(reason||lockReason(g,x))+'</p>')+'<p class="feedback" id="fb-'+g.scene+'-'+x.id+'" data-feedback="'+key+'" aria-live="polite"></p>';
      }
      function instantCard(f){
        const rows=switchRows(f);
        if(!rows.length)return '';
        return '<section class="panel glass content-surface switch-card" aria-label="'+esc(pair(f.scene==='wifi'?['无线开关','Wireless switches']:f.title))+'">'+rows.map(({g,x})=>switchRow(g,x)).join('')+'</section>';
      }
      // ---- 无线调优：频段锁定与小区锁定（E13；官方支持集合来自设备 default_*_band_lock）----
      // supported = 设备可锁定的频段集合；locked = 当前锁定，null 表示未锁定（自动）。
      const BAND_RATS=[
        {id:'nr',label:['5G NR','5G NR'],supported:[1,3,5,8,20,28,40,41,77,78,79],locked:[41,78]},
        {id:'lte',label:['4G LTE','4G LTE'],supported:[1,3,5,8,34,38,39,40,41],locked:[3,41]}
      ];
      const CELLS={nr:[
        {pci:412,arfcn:632628,band:78,rat:['5G NR SA','5G NR SA'],rsrp:-82.2,rsrq:-10.6,sinr:17.3,serving:true},
        {pci:298,arfcn:632628,band:78,rat:['5G NR SA','5G NR SA'],rsrp:-96.4,rsrq:-14.2,sinr:6.1,serving:false},
        {pci:117,arfcn:632640,band:78,rat:['5G NR SA','5G NR SA'],rsrp:-104.8,rsrq:-16.8,sinr:1.4,serving:false}
      ],lte:[
        {pci:102,earfcn:1650,band:3,rat:['4G LTE','4G LTE'],rsrp:-84.7,rsrq:-11.1,sinr:14.6,serving:true},
        {pci:331,earfcn:38950,band:41,rat:['4G LTE','4G LTE'],rsrp:-101.2,rsrq:-15.4,sinr:3.7,serving:false}
      ]};
      const bandLock={rat:'nr',cellKind:'nr',sel:new Map(BAND_RATS.map(r=>[r.id,new Set(r.locked||[])]))};
      const cellLock={locked:null};
      function bandLockPanel(f){
        const editable=canAny(f),rat=BAND_RATS.find(r=>r.id===bandLock.rat),sel=bandLock.sel.get(rat.id);
        const chips=rat.supported.map(b=>{const on=sel.has(b);return '<label class="band-chip'+(on?' is-on':'')+(editable?'':' is-locked')+'"><input type="checkbox" name="band" value="'+b+'"'+(on?' checked':'')+(editable?'':' disabled')+'><span>B'+b+'</span></label>';}).join('');
        const cur=rat.locked;const summary=cur?.length?Array.from(cur).sort((a,b)=>a-b).map(b=>'B'+b).join(' · '):t('未锁定（自动）','Not locked (automatic)');
        return '<section class="panel glass content-surface task-content band-lock-card" data-feature="'+f.auditId+'"><header class="lock-head"><div><h2>'+t('频段锁定','Band lock')+expBadge(f)+'</h2><p>'+t('勾选要使用的频段；不勾选任何频段表示交给网络自动选择。','Tick the bands to use; clearing every band leaves the choice to the network.')+'</p></div></header>'+
          '<div class="segmented glass lock-rat" role="group" aria-label="'+t('制式','Radio type')+'">'+BAND_RATS.map(r=>'<button type="button" data-product="band-rat" data-rat="'+r.id+'" aria-pressed="'+(r.id===rat.id)+'">'+esc(pair(r.label))+'</button>').join('')+'</div>'+
          '<div class="band-current"><span>'+t('当前锁定','Currently locked')+'</span><strong>'+esc(summary)+'</strong></div>'+
          '<fieldset class="band-grid"'+(editable?'':' disabled')+'><legend class="sr-only">'+t('可锁定的频段','Lockable bands')+'</legend>'+chips+'</fieldset>'+
          (!editable?'<p class="disabled-reason">'+esc(lockReason(f))+'</p>':'')+
          '<div class="lock-footer"><p class="feedback" data-feedback="bands:form" aria-live="polite"></p><div class="footer-actions"><button type="button" class="button" data-product="band-unlock"'+(!editable||!sel.size?' disabled':'')+'>'+t('解锁','Unlock')+'</button><button type="button" class="button primary" data-product="band-apply"'+(!editable?' disabled':'')+'>'+t('保存','Save')+'</button></div></div></section>';
      }
      function cellLockPanel(f){
        const editable=canAny(f),kind=('nr'===bandLock.cellKind?'nr':'lte');
        const list=CELLS[kind],cur=cellLock.locked;
        const rows=list.map(c=>{
          const isLocked=cur&&cur.pci===c.pci&&cur.band===c.band;
          return '<div class="cell-row'+(c.serving?' is-serving':'')+'"><div class="cell-id"><strong>PCI '+c.pci+(c.serving?' <small>'+t('服务小区','Serving')+'</small>':'')+(isLocked?' <small class="cell-locked">'+t('已锁定','Locked')+'</small>':'')+'</strong><p>'+esc(pair(c.rat))+' · B'+c.band+' · '+t('频点')+' '+(c.arfcn??c.earfcn??'—')+'</p></div>'+
            '<dl class="cell-metrics"><div><dt>RSRP</dt><dd>'+c.rsrp.toFixed(1)+' dBm</dd></div><div><dt>RSRQ</dt><dd>'+c.rsrq.toFixed(1)+' dB</dd></div><div><dt>SINR</dt><dd>'+c.sinr.toFixed(1)+' dB</dd></div></dl>'+
            '<button type="button" class="button" data-product="cell-lock" data-pci="'+c.pci+'" data-band="'+c.band+'" data-kind="'+kind+'"'+(!editable||isLocked?' disabled':'')+'>'+(isLocked?t('已锁定','Locked'):t('锁定','Lock'))+'</button></div>';
        }).join('');
        return '<section class="panel glass content-surface task-content cell-lock-card" data-feature="'+f.auditId+'"><header class="lock-head"><div><h2>'+t('小区锁定','Cell lock')+expBadge(f)+'</h2><p>'+t('从当前可接入的小区中选择；当前小区也可直接锁定。','Pick from the cells visible now; the serving cell can be locked too.')+'</p></div></header>'+
          '<div class="cell-current"><span>'+t('当前小区','Serving cell')+'</span><strong>'+(isCurLocked(cur,kind)?'PCI '+cur.pci+' · B'+cur.band:t('未锁定（由网络选择）','Not locked (chosen by the network)'))+'</strong></div>'+
          '<div class="segmented glass lock-rat" role="group" aria-label="'+t('制式','Radio type')+'"><button type="button" data-product="cell-kind" data-kind="nr" aria-pressed="'+(kind==='nr')+'">5G NR</button><button type="button" data-product="cell-kind" data-kind="lte" aria-pressed="'+(kind==='lte')+'">4G LTE</button></div>'+
          '<div class="cell-list">'+rows+'</div>'+
          (!editable?'<p class="disabled-reason">'+esc(lockReason(f))+'</p>':'')+
          '<div class="lock-footer"><p class="feedback" data-feedback="celllock:form" aria-live="polite"></p><div class="footer-actions"><button type="button" class="button" data-product="cell-unlock"'+(!editable||!cur?' disabled':'')+'>'+t('解锁','Unlock')+'</button></div></div></section>';
      }
      function isCurLocked(cur,kind){return !!cellLock.locked&&cellLock.locked.kind===kind;}
      // ---- 登录页：独立全屏，不显示导航与顶栏；只要求口令，可勾选记住（2026-11-26 用户反馈） ----
      function authPage(f){
        // 勾选“记住口令”时，下次打开登录页自动预填（只在草稿为空时填一次，避免覆盖正在输入的内容）。
        const draft=drafts.get(f.scene);
        if(host.rememberPassword.on&&host.rememberPassword.value&&!draft.password)draft.password=host.rememberPassword.value;
        setTimeout(()=>syncAuthSubmit(),0);
        const password=f.fields.find(x=>x.id==='password'),saved=init(f).values,remember=host.rememberPassword;
        return host.banner()+'<div class="login-shell"><section class="panel glass content-surface login-card" data-feature="'+f.auditId+'">'+
          '<div class="login-brand"><span class="login-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.15" stroke-linecap="round"><path d="M5.6 15.8a9 9 0 1 1 12.8 0"/><path d="M8.5 13.3a5 5 0 1 1 7 0"/><circle cx="12" cy="12" r="1.75" fill="currentColor" stroke="none"/><path d="M12 13.8V20"/></svg></span><div><span class="brand-row"><strong>OpenWrt</strong><span class="brand-tag">PINN</span></span><p>MU5250 · 25.12.6 · Qualcomm SDX75</p></div></div>'+
          '<form class="task-form" novalidate data-task-form="auth"><div class="task-field-grid">'+
          fieldHtml(f,password,drafts.get(f.scene),'auth')+
          '</div>'+
          '<label class="check-inline login-remember"><input type="checkbox" data-auth-remember'+(remember.on?' checked':'')+'><span>'+t('记住口令','Remember password')+'</span></label>'+
          formFooter(f)+'</form></section></div>';
      }
      // ---- 已连终端：与真实实现同一行样式，点击进详情（2026-11-25 用户反馈） ----
      let clientFilter = 'all', clientQuery = '';
      function clientsPage(f){
        const head = sectionNavigation('clients') + v3.conclusionStrip('clients') + host.banner();
        if(['error','missing'].includes(host.state.status))return head+'<section class="panel glass content-surface task-content"><p class="task-empty">'+t('终端列表暂时无法读取，请稍后重试。','The client list is unavailable. Try again shortly.')+'</p></section>';
        const list=host.clientList?host.clientList({filter:clientFilter,query:clientQuery}):'';
        const filterBtns=[['all',t('全部','All')],['online',t('在线','Online')],['offline',t('历史离线','Offline')],['proxy',t('走代理','Proxied')]].map(([k,lbl])=>'<button type="button" data-client-filter="'+k+'" aria-pressed="'+(clientFilter===k)+'">'+lbl+'</button>').join('');
        return head+'<div class="task-page-stack"><section class="panel glass content-surface task-content" data-feature="'+f.auditId+'"><header class="panel-header"><h2>'+esc(pair(f.title))+'</h2><div class="segmented" role="group" aria-label="'+t('终端筛选','Client filter')+'">'+filterBtns+'</div></header><div class="v3-client-search"><label for="v3-client-q" class="sr-only">'+t('搜索终端','Search clients')+'</label><input id="v3-client-q" type="search" placeholder="'+esc(t('按设备名称、IP、MAC 或接入介质搜索…','Filter by name, IP, MAC or medium…'))+'" value="'+esc(clientQuery)+'"></div><div class="client-list client-task-list">'+(list||'<p class="task-empty">'+t('没有匹配的终端记录。','No matching clients.')+'</p>')+'</div></section></div>';
      }

      // ---- 访问管理：黑白名单二选一，分别维护列表（2026-11-25 用户反馈） ----
      // 名单与终端同属一份内存数据，由 materials.js 持有（含终端详情里的“加入黑名单”）。
      const accessLists=host.accessLists,knownClients=host.clients;
      function accessPage(f){
        const head = sectionNavigation('access') + v3.conclusionStrip('access') + host.banner();
        if(['error','missing'].includes(host.state.status))return head+'<section class="panel glass content-surface task-content"><p class="task-empty">'+t('黑白名单暂时无法读取，请稍后重试。','Access lists are unavailable. Try again shortly.')+'</p></section>';
        const editable=canAny(f),mode=accessLists.mode,rows=accessLists.rows[mode];
        const items=rows.length?rows.map(row=>{
          const client=knownClients.find(c=>c.targetId===row.target);
          const detail=client?client.ip:(row.mac?(row.online?t('已接入','Connected'):t('尚未接入','Not connected yet')):t('地址未知','Address unavailable'));
          return '<div class="apn-item"><div><strong data-user data-sample>'+esc(row.name||client?.name||'')+'</strong><p data-user data-sample>'+esc(row.mac?row.mac+' · '+detail:detail)+'</p></div><button type="button" class="button" data-product="access-remove" data-id="'+row.id+'"'+(!editable?' disabled':'')+'>'+t('移除','Remove')+'</button></div>';
        }).join(''):'<p class="task-empty">'+(mode==='deny'?t('黑名单为空，所有终端都可以访问。','The blocklist is empty; every client has access.'):t('白名单为空，所有终端都无法访问。','The allowlist is empty; no client has access.'))+'</p>';
        const listName=mode==='deny'?t('黑名单','Blocklist'):t('白名单','Allowlist');
        // 官方新增只填主机名与 MAC，没有生效范围一项（2026-11-26 实机核对）。
        const rule=mode==='deny'
          ? t('当前生效：黑名单 · 列出的终端无法访问网络','Active: blocklist · listed clients cannot reach the network')
          : t('当前生效：白名单 · 只有列出的终端可以访问网络','Active: allowlist · only listed clients can reach the network');
        return head+'<div class="task-page-stack">'+
          '<section class="panel glass content-surface task-content apn-section" data-feature="'+f.auditId+'"><div class="apn-section-head"><div><h2>'+t('接入过滤（Wi-Fi）','Wi-Fi access filter')+'</h2><p>'+rule+'</p></div></div>'+
          '<div class="mode-row"><div><strong>'+t('名单模式','List mode')+'</strong><p class="hint">'+t('默认黑名单；切到白名单后，当前已接入的终端会自动纳入。','Blocklist by default; switching to the allowlist adds the clients connected now.')+'</p></div>'+
          '<div class="segmented" role="group" aria-label="'+t('名单模式','List mode')+'"><button type="button" data-product="access-mode" data-mode="deny" aria-pressed="'+(mode==='deny')+'">'+t('黑名单','Blocklist')+'</button><button type="button" data-product="access-mode" data-mode="allow" aria-pressed="'+(mode==='allow')+'">'+t('白名单','Allowlist')+'</button></div></div>'+
          '<p class="feedback" data-feedback="access:mode" aria-live="polite"></p>'+
          '<div class="apn-list-head"><h3>'+listName+' · '+rows.length+'</h3><button type="button" class="button" data-product="access-new"'+(editable?'':' disabled')+'>'+t('新增','Add')+'</button></div>'+
          '<div class="apn-list">'+items+'</div>'+
          (!editable?'<p class="disabled-reason">'+esc(lockReason(f))+'</p>':'')+'</section></div>';
      }
      // 官方新增只有“主机名 + MAC 地址”必填项（2026-11-26 实机核对）。
      // 白名单闭环：外网设备接入前不会出现在终端列表里，必须能手填；黑名单同样支持手填。
      function openAccessSheet(preset){
        const f=find('access'),editable=canAny(f),mode=accessLists.mode;
        const taken=new Set(accessLists.rows[mode].map(r=>r.mac||r.target));
        const quick=knownClients.filter(c=>!taken.has(c.mac));
        const field=(id,label,value,type,hint)=>
          '<div class="task-field"><label for="access-'+id+'">'+label+'</label><input id="access-'+id+'" name="'+id+'" type="'+(type||'text')+'" maxlength="'+(id==='mac'?17:32)+'" autocomplete="off"'+(value?' value="'+esc(value)+'"':'')+(editable?'':' disabled')+'><p class="field-note">'+hint+'</p><p class="field-error" hidden></p></div>';
        const quickList=quick.length
          ? '<div class="access-quick"><p class="field-note">'+t('或从已接入的终端中选择，自动填好名称与 MAC。','Or pick a connected client to fill in the name and MAC.')+'</p><div class="access-quick-list">'+quick.map(c=>'<button type="button" class="button" data-product="access-preset" data-name="'+esc(c.note||c.name)+'" data-mac="'+esc(c.mac)+'">'+esc((c.note||c.name)+' · '+c.mac)+'</button>').join('')+'</div></div>'
          : '';
        host.showDialog('sheet:access',t('新增','Add')+' · '+esc(pair(f.title)),'<form class="task-form sheet-form" novalidate data-access-add><div class="task-field-grid">'+
          field('name',t('主机名','Host name'),preset?.name||'',null,t('1–32 个字符；仅用于识别，不参与匹配。','1–32 characters; used for identification only.'))+
          field('mac',t('MAC 地址','MAC address'),preset?.mac||'',null,t('格式 02:00:5E:10:00:04；设备凭它匹配名单。','Format 02:00:5E:10:00:04; this is what the list matches.'))+
          '</div>'+quickList+'<p class="feedback" data-feedback="sheet" aria-live="polite"></p><div class="sheet-actions"><div class="footer-actions"><button type="button" class="text-button" data-close>'+t('取消','Cancel')+'</button><button type="submit" class="button primary"'+(editable?'':' disabled')+'>'+t('保存','Save')+'</button></div></div></form>','','sheet');
        after(document.querySelector('#overlay'));
        document.querySelector('#access-name')?.focus({preventScroll:true});
      }
      async function submitAccess(form){
        const mode=accessLists.mode,btn=form.querySelector('[type=submit]');
        const nameInput=form.querySelector('#access-name'),macInput=form.querySelector('#access-mac');
        const name=nameInput.value.trim(),rawMac=macInput.value.trim();
        // MAC 是名单的匹配键，格式必须正确；名称只用于识别。
        const mac=rawMac.toLowerCase().replace(/-/g,'');
        const valid=/^([0-9a-f]{2}:){5}[0-9a-f]{2}$/.test(mac);
        const rows=accessLists.rows[mode];
        const errors=[];
        if(!name||name.length>32)errors.push([nameInput,t('主机名需为 1–32 个字符','Host name must be 1–32 characters')]);
        if(!valid)errors.push([macInput,t('MAC 地址格式应为 02:00:5E:10:00:04','Use the format 02:00:5E:10:00:04')]);
        else if(rows.some(r=>r.mac===mac))errors.push([macInput,t('这台设备已在当前名单中','This device is already on this list')]);
        form.querySelectorAll('.field-error').forEach(el=>{el.hidden=true;el.textContent='';});
        if(errors.length){
          errors.forEach(([input,text],i)=>{const out=input.parentElement.querySelector('.field-error');if(out){out.hidden=false;out.textContent=text;}if(!i){input.setAttribute('aria-invalid','true');input.focus();}});
          ui.feedback('sheet','fail',t('未生效：','Not applied: ')+errors[0][1]);
          return;
        }
        const done=ui.busyButton(btn,t('应用中…','Applying…'));await ui.wait(700);done();
        const r=ui.scenario();
        const client=knownClients.find(c=>c.mac===mac);
        if(r==='ok'){
          rows.push({id:mode+'-'+(rows.length+1),name,mac,target:client?.targetId||''});
          host.closeDialog(()=>{host.refresh();host.toast(t('已加入名单：')+name);},true);
        }else if(r==='fail')ui.feedback('sheet','fail',t('未生效：设备拒绝了这条规则，名单保持不变。','Not applied: the device rejected the rule; the list is unchanged.'),[[t('重试','Retry'),()=>form.requestSubmit()]]);
        else if(r==='mismatch')ui.feedback('sheet','warn',t('设备已接受，但名单中仍未见这条规则，可能需要稍后刷新。','The device accepted it, but the list does not show the rule yet. Refresh later.'));
        else ui.feedback('sheet','unknown',t('结果未知，请刷新名单核对后再操作（不会自动重发）。','Result unknown. Refresh the list before acting again (nothing is resent).'));
      }
      function apnPanel(){
        const f=find('apn'),saved=init(f),editable=canAny(f),manual=apnView.mode==='manual';
        const autoRows=[{name:t('运营商自动配置','Carrier automatic profile'),apn:'cmnet',family:'IPv4 / IPv6'}];
        const rows=manual?saved.rows:autoRows;
        const active=apnView.mode==='auto'?autoRows[0].name:saved.rows.find(r=>r.isDefault)?.cells[0]||t('未选择','None selected');
        const items=rows.map(row=>{
          if(!manual)return `<div class="apn-item"><div><strong>${row.name}</strong><p>${row.apn} · ${row.family}</p></div><span class="apn-default">${t('只读','Read only')}</span></div>`;
          const id=esc(row.id),name=esc(row.cells[0]),apn=esc(row.cells[1]);
          const protocol=esc(display(f.fields.find(x=>x.id==='protocol'),row.values.protocol,false));
          const defaultAction=row.isDefault?`<span class="apn-default">${t('默认','Default')}</span>`:`<button type="button" class="text-button" data-product="apn-default" data-id="${id}"${editable?'':' disabled'}>${t('设为默认','Set default')}</button>`;
          const deleteAction=row.isDefault||row.isBuiltin?'':`<button type="button" class="text-button danger-text" data-product="apn-delete" data-id="${id}"${editable?'':' disabled'}>${t('删除','Delete')}</button>`;
          return `<div class="apn-item"><div><strong data-user>${name}</strong><p data-user>${apn} · ${protocol}</p></div><div class="apn-item-actions">${defaultAction}<button type="button" class="button" data-product="apn-edit" data-id="${id}"${editable?'':' disabled'}>${t('编辑','Edit')}</button>${deleteAction}</div></div>`;
        }).join('');
        // 与访问管理同一结构：结论行 → 模式分段（切换即生效，断连类先确认）→ 列表。
        // 外层 .apn-card 已提供 panel，这里不再套一层卡片。
        return `<div class="apn-section" data-feature="${f.auditId}">
          <div class="apn-section-head"><div><h2>${t('APN 配置','APN profiles')}</h2><p>${t('当前连接使用','Current connection uses')} <strong>${esc(active)}</strong></p></div></div>
          <div class="mode-row"><div><strong>${t('APN 模式','APN mode')}</strong><p class="hint">${t('自动匹配运营商；手动使用选定的配置。','Match the carrier automatically or use a selected profile.')}</p></div>
            <div class="segmented" role="group" aria-label="${t('APN 模式','APN mode')}"><button type="button" data-product="apn-mode" data-mode="auto" aria-pressed="${apnView.mode==='auto'}"${editable?'':' disabled'}>${t('自动','Automatic')}</button><button type="button" data-product="apn-mode" data-mode="manual" aria-pressed="${apnView.mode==='manual'}"${editable?'':' disabled'}>${t('手动','Manual')}</button></div>
          </div><p class="feedback" data-feedback="apn:mode" aria-live="polite"></p>
          <div class="apn-list-head"><h3>${manual?t('手动配置','Manual profiles'):t('自动配置','Automatic profile')}</h3>${manual?`<button type="button" class="button" data-product="apn-new"${editable?'':' disabled'}>${t('新增','Add')}</button>`:''}</div>
          <div class="apn-list">${items||`<p class="task-empty">${t('暂无手动 APN，可点击新增。','No manual APN yet. Add one to get started.')}</p>`}</div>
        </div>`;
      }
      function simApnPage(){
        const f=find('sim'),simD=init(f);
        const slot=simD.values.slot||'1';
        if(['error','missing'].includes(host.state.status))return sectionNavigation('sim')+host.banner()+'<section class="panel glass content-surface task-content"><p class="task-empty">'+t('SIM 与 APN 信息暂时无法读取，请稍后重试。','SIM and APN information is unavailable. Try again shortly.')+'</p></section>';
        const status=pin.mode==='ok'?t('已解锁','Unlocked'):pin.mode==='puk'?t('需要 PUK','PUK required'):t('需要 PIN','PIN required');
        return sectionNavigation('sim')+host.banner()+'<div class="sim-apn-stack"><section class="panel glass content-surface task-content sim-card"><div class="sim-summary"><div><h2>SIM '+esc(slot)+'</h2><p>'+t('已注册 · PIN 状态：')+status+'</p></div></div>'+pinCard(f)+'</section><section class="panel glass content-surface task-content apn-card" data-feature="'+find('apn').auditId+'">'+apnPanel()+'</section></div>';
      }
      function actionLabel(f,d){
        const op=d.operation;
        if(f.scene==='diagnostics')return t('开始检查','Run check');
        if(f.scene==='auth')return t('登录','Sign in');
        if(f.scene==='sms')return t('发送','Send');
        if(f.scene==='quarantine')return t('保存','Save');
        // 提交按钮统一用“保存”，不再按动作加省略号（2026-11-26 用户决定）。
        if(['maintenance','esim','plugins'].includes(f.scene))return t('保存','Save');
        return options[op]?pair(options[op]):t('执行','Run');
      }
      const busyLabel=(f,d,notice)=>{
        if(!isAction(f))return notice?t('应用中…','Applying…'):t('保存中…','Saving…');
        if(f.scene==='sms')return t('发送中…','Sending…');
        if(f.scene==='diagnostics')return t('检查中…','Checking…');
        if(f.scene==='auth')return t('登录中…','Signing in…');
        return actionLabel(f,d).replace('…','')+t('中…','…');
      };
      // 登录页只要口令有内容即可提交；口令是秘密字段，不参与常规 dirty 比较。
      function syncAuthSubmit(){
        const form=document.querySelector('[data-task-form=auth]');if(!form)return;
        const btn=form.querySelector('[type=submit]'),pw=form.querySelector('[name=password]');
        if(btn&&pw)btn.disabled=!String(pw.value||'').trim();
      }
      function formFooter(f,{sheetMode=false,isNew=false,row=null}={}){
        const action=isAction(f)&&!sheetMode,editable=canAny(f);
        const d=sheetMode?sheet.values:drafts.get(f.scene);
        const lowDelete=f.kind==='clients'||f.scene==='apn';
        const remove=sheetMode&&row&&editable&&(f.kind!=='clients'||row.cells[2]==='离线')&&!row.isBuiltin&&!row.isDefault?'<button type="button" class="button danger-outline" data-product="remove">'+(f.kind==='clients'?t('删除离线记录','Delete offline record'):lowDelete?t('删除','Delete'):t('删除','Delete'))+'</button>':'';
        const secondary=f.scene==='forwarding'?'<button type="button" class="button" data-product="forward-test"'+(!editable?' disabled':'')+'>'+t('样例预检','Preview delivery')+'</button>':'';
        const submit='<button class="button primary" type="submit" data-own-disabled="'+(editable?'':'1')+'"'+(!editable||(!action&&!isNew)?' disabled':'')+'>'+(action?actionLabel(f,d):t('保存','Save'))+'</button>';
        const fb='<p class="feedback" data-feedback="'+(sheetMode?'sheet':f.scene+':form')+'" aria-live="polite"></p>';
        if(sheetMode)return fb+'<div class="sheet-actions">'+remove+'<div class="footer-actions"><span class="dirty-count" hidden></span><button type="button" class="text-button" data-discard hidden>'+t('放弃改动','Discard changes')+'</button>'+submit+'</div></div>'+(row?.isDefault?'<p class="disabled-reason">'+t('这是默认 APN，不能删除；先把其他 APN 设为默认。','This is the default APN and cannot be deleted; make another APN the default first.')+'</p>':'')+'<p class="disabled-reason" data-saving-reason hidden></p>';
        return '<div class="task-form-footer">'+fb+'<div class="footer-actions">'+(action?'':'<span class="dirty-count" hidden></span><button type="button" class="text-button" data-discard hidden>'+t('放弃改动','Discard changes')+'</button>')+secondary+(f.scene==='sms'?'<p class="fee-note">'+t('按运营商标准计费，发送后无法撤回','Carrier charges apply; it cannot be recalled')+'</p>':'')+submit+'</div></div>'+(!editable?'<p class="disabled-reason">'+esc(lockReason(f))+'</p>':'')+'<p class="disabled-reason" data-saving-reason hidden></p>';
      }
      function form(f) {
        const fields=formFields(f);
        if(!fields.length)return '';
        const sections=[...new Set(fields.filter(x=>x.section).map(x=>JSON.stringify(x.section)))];
        const advanced=sections.map(section=>'<details class="task-advanced"><summary>'+esc(pair(JSON.parse(section)))+'</summary><div class="task-field-grid">'+fields.filter(x=>JSON.stringify(x.section)===section).map(x=>fieldHtml(f,x)).join('')+'</div></details>').join('');
        const footer=isAction(f)||fields.some(x=>canEdit(f,x))||!canAny(f);
        const heading=(f.scene==='cellular'?['网络制式','Network mode']:null)||(f.scene==='sms'?['发送短信','Send SMS']:f.title);
        return '<form class="task-form" novalidate data-task-form="'+f.scene+'"><h2>'+esc(pair(heading))+(f.kind==='sms'?'':expBadge(f))+'</h2><div class="task-field-grid">'+fields.filter(x=>!x.section).map(x=>fieldHtml(f,x)).join('')+'</div>'+advanced+(footer?formFooter(f):'')+'</form>';
      }
      function history(f) {
        return '<div class="history-range" data-audit="'+f.fields[0].binding+'" role="group" aria-label="'+t('时间范围','Period')+'">'+['day','week','month'].map(x=>'<button type="button" class="button" data-product="range" data-range="'+x+'" aria-pressed="'+(x==='day')+'">'+({day:t('日','Day'),week:t('周','Week'),month:t('月','Month')})[x]+'</button>').join('')+'</div><div class="history-chart" aria-label="'+t('匿名用量示例，非设备历史','Anonymous usage example, not device history')+'">'+[24,50,36,72,44,88,60].map((n,i)=>'<div style="--bar:'+n+'%"><span>'+n+'</span><i></i><small>'+(i+1)+'</small></div>').join('')+'</div><p class="history-description">'+t('当前显示日示例（MB）。真实历史需要独立持久化能力。','Showing a day example (MB). Real history requires a persistence service.')+'</p><p data-audit="'+f.fields[1].binding+'">'+t('示例保留期限：14天；当前仅展示，不修改设备策略。','Example retention: 14 days. Display only; no device policy is changed.')+'</p>';
      }
      function appCenter() {
        return '<label class="capability-filter">'+t('支持范围','Availability')+'<select data-capability-filter data-audit="planned.apps.filter"><option value="all">'+t('全部','All')+'</option><option value="available">'+t('已有本地能力','Local capability')+'</option><option value="planned">'+t('待适配 / 不支持','Pending / unsupported')+'</option><option value="candidate">'+t('候选','Candidate')+'</option></select></label><div class="capability-grid">'+window.PinnCatalog.features.map(f=>'<article class="capability-card" data-scope="'+(f.availability==='candidate'?'candidate':f.b29?'available':'planned')+'" data-audit="'+f.auditId+'"><h2>'+esc(pair(f.title))+'</h2><p>'+esc(f.availability==='candidate'?t('候选，未进入本轮','Candidate, outside this iteration'):f.availability==='unsupported'?t('当前机型无此硬件能力','This model lacks this hardware capability'):f.b29?t('已有受限本地能力','Limited local capability exists'):t('目标能力，尚待适配','Target capability; adaptation pending'))+'</p><button class="button" type="button" data-product="capability" data-id="'+(f.scene||'cloud')+'">'+t('查看支持边界','View support boundary')+'</button></article>').join('')+'</div><p class="note">'+t('原厂固件刷写、身份改写和通用透传已列入禁止项，不提供操作入口。','Vendor firmware flashing, identity rewriting and generic passthrough are prohibited; no action is offered.')+'</p>';
      }
      const v3=window.PinnV3Views.create({
        ...host,
        ui,
        sectionNavigation,
        destination,
        radioSummary:host.radioSummary,
        pinCard:()=>pinCard(find('sim')),
        apnPanel
      });
      function lanLeasesExtra(){
        const bound=(host.clients||[]).filter(c=>c.reserved);
        return '<section class="panel glass content-surface task-content"><h2>'+t('DHCP 静态地址绑定摘要','Static DHCP leases summary')+'</h2>'+
          (bound.length?'<div class="apn-list">'+bound.map(c=>'<div class="apn-item"><div><strong>'+esc(c.note||c.name)+'</strong><p class="v3-mono">'+esc(c.ip+' · '+c.mac)+'</p></div><button type="button" class="button" data-client="'+c.id+'">'+t('管理终端','Manage')+'</button></div>').join('')+'</div>':'<p class="hint">'+t('可在「客户端」详情抽屉中为任意终端勾选固定 DHCP 地址保留。','Bind static DHCP leases in any client’s detail sheet.')+'</p>')+
          '</section>';
      }
      function tasksCircuitBreakerExtra(){
        return '<section class="panel glass content-surface task-content">'+
          '<div class="v3-card-head"><div><h2>'+t('防死循环重启熔断保护','Reboot-loop circuit breaker')+'</h2>'+
          '<p class="hint">'+t('开机未满 15 分钟或 NTP/HTTPS 时钟未同步时强制跳过定时重启任务；连续自动重启 ≥ 2 次自动熔断挂起。','Skips scheduled reboots when uptime < 15 minutes or NTP/HTTPS clock is unsynchronized; automatically suspends after ≥ 2 consecutive auto-reboots.')+'</p></div>'+
          '<span class="v3-capsule is-ok">'+host.icon('shield')+t('熔断看门狗正常 · 0 / 2','Guard healthy · 0 / 2')+'</span></div>'+
          '<dl class="v3-stat-grid">'+
            '<div><dt>'+t('最小开机安全窗口','Minimum uptime gate')+'</dt><dd class="v3-mono">CLOCK_MONOTONIC ≥ 15 min</dd></div>'+
            '<div><dt>'+t('系统时钟有效门禁','Clock validity check')+'</dt><dd>'+t('NTP / HTTPS Date 已同步','NTP / HTTPS Date synced')+'</dd></div>'+
            '<div><dt>'+t('连续自动重启熔断计数','Consecutive auto-reboots')+'</dt><dd class="v3-mono">0 / 2 ('+t('未触发熔断','Not tripped')+')</dd></div>'+
          '</dl></section>';
      }
      function render(scene){
        const f=find(scene);if(!f)return '';
        init(f);
        if(scene==='apn')scene='sim';
        if(v3.hasScene(scene))return v3.render(scene);
        if(scene==='access'&&!host.state.loading)return accessPage(f);
        if(scene==='clients'&&!host.state.loading)return clientsPage(f);
        if(scene==='auth'&&!host.state.loading)return authPage(f);
        let body='',switches='',extra='';
        const ready=!host.state.loading&&!['error','missing'].includes(host.state.status);
        if(host.state.loading)body='<p class="loading-panel" role="status">'+t('正在加载匿名示例…','Loading anonymous example…')+'</p>';
        else if(host.state.status==='error')body='<div class="error-panel"><strong>'+t('读取失败','Read failed')+'</strong><p>'+t('未将失败伪装成空列表；草稿仍保留。','Failure is not shown as an empty list. Your draft is retained.')+'</p><button class="button" type="button" data-recover>'+t('重新读取','Retry')+'</button></div>';
        else if(host.state.status==='missing')body='<p class="task-empty">'+t('数据未上报，不用零或空列表代替。草稿仍保留。','Data is unavailable, not zero or an empty list. The draft is retained.')+'</p>';
        else {
          if(LIST.includes(f.kind))body+=table(f);
          if(!SHEET_FORM.includes(f.kind)&&!['messages','log'].includes(f.kind))body+=form(f);
          if(ready){switches=instantCard(f);if(f.scene==='lan')extra=lanLeasesExtra();if(f.scene==='tasks')extra=tasksCircuitBreakerExtra();}
        }
        const results=init(f).result;
        if(results&&ready)body+='<section class="task-result" aria-live="polite" data-task-result><h2>'+t('本次示例结果','Example result')+'</h2><dl class="info-list">'+results.map(r=>'<div><dt>'+esc(pair(r.label))+'</dt><dd>'+esc(Array.isArray(r.value)?pair(r.value):r.value)+'</dd></div>').join('')+'</dl><p>'+t('以上只来自本页模拟；没有真实网络、进程或文件操作。','These results come only from this simulation; no network, process or file operation occurred.')+'</p></section>';
        return sectionNavigation(scene)+v3.conclusionStrip(scene)+badge(f)+host.banner()+contextFor(scene)+'<div class="task-page-stack">'+switches+(body.trim()?'<section class="panel glass content-surface task-content" data-feature="'+f.auditId+'">'+body+'</section>':'')+extra+'</div>';
      }

      // ---- 校验：返回 {id, text}；有 id 的写在字段下方 ----
      function validate(f,d=drafts.get(f.scene),rowId=null){
        const errors=[],add=(id,text)=>errors.push({id,text});
        for(const x of formFields(f,d).filter(x=>canEdit(f,x,d))){
          const v=d[x.id];
          if(x.type==='number'&&(v===''||!Number.isFinite(Number(v))||(x.min!==null&&Number(v)<x.min)||(x.max!==null&&Number(v)>x.max)))add(x.id,pair(x.label)+t('需在 ',' must be between ')+(x.min??'')+'–'+(x.max??'')+t(' 之间',''));
          if(x.type==='time'&&!/^\d{2}:\d{2}$/.test(v))add(x.id,pair(x.label)+t('：时间无效',' is invalid'));
          if(x.type==='select'&&!x.options.includes(v))add(x.id,pair(x.label)+t('：选项无效',' is invalid'));
          if(x.type==='password'&&f.scene!=='apn'&&v&&String(v).length<8)add(x.id,pair(x.label)+t('至少 8 个字符',' needs at least 8 characters'));
          if(x.id==='name' && !String(v).trim())add('name',t('名称不能为空','Name is required'));
          if(f.kind==='files'&&x.id==='name'&&(/[\\/]/.test(v)||v==='.'||v==='..'))add('name',t('名称不能包含路径','A name cannot contain a path'));
          if(f.kind==='sms'&&x.id==='body'&&!String(v).trim())add('body',t('正文不能为空','Message is required'));
        }
        if(f.scene==='charging'&&Number(d.resume)>=Number(d.limit))add('resume',t('恢复阈值必须低于停止阈值','Resume must be below stop'));
        const ipv4=v=>/^\d+\.\d+\.\d+\.\d+$/.test(v)&&v.split('.').every(n=>Number(n)>=0&&Number(n)<=255);
        const ip=v=>{if(ipv4(v))return true;try{return /^[0-9a-f:]+$/i.test(v)&&new URL('http://['+v+']/').hostname.length>2;}catch{return false;}};
        if(f.scene==='lan'&&!ipv4(String(d.address)))add('address',t('LAN 地址格式无效','Invalid LAN address'));
        if(f.scene==='lan'){
          const bits=v=>String(v).split('.').map(Number).reduce((n,x)=>n*256+x,0)>>>0;
          if(!ipv4(d.netmask)||!/^(1{1,30})0+$/.test(bits(d.netmask).toString(2).padStart(32,'0')))add('netmask',t('子网掩码必须连续','Subnet mask must be contiguous'));
          else if(ipv4(d.address)){
            const mask=bits(d.netmask),gateway=bits(d.address),network=(gateway&mask)>>>0,broadcast=(network|~mask)>>>0;
            if(gateway===network||gateway===broadcast)add('address',t('网关不能使用网络或广播地址','Gateway cannot be a network or broadcast address'));
            if(d.dhcp&&(!ipv4(d.start)||!ipv4(d.end)||bits(d.start)>bits(d.end)||bits(d.start)<=network||bits(d.end)>=broadcast||(bits(d.start)<=gateway&&gateway<=bits(d.end))))add('start',t('地址池须在同一网段内，且不含网关、网络或广播地址','Pool must stay in the subnet and exclude gateway, network and broadcast addresses'));
          }
          if(!Number.isInteger(Number(d.lease)))add('lease',t('租约使用整数小时','Lease must use whole hours'));
        }
        if(f.scene==='guest'&&d.enabled&&d.bands!=='both')add('bands',t('此MU5250示例将产生3个AP，请将双频访客一起开启','This MU5250 example would create three APs; enable both guest bands together'));
        if(f.scene==='forwarding'&&d.enabled){
          const mailbox=v=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
          const saved=init(f),knownSecret=saved.secretsSet?.smtp_password&&saved.values.smtp_host===d.smtp_host&&saved.values.smtp_user===d.smtp_user;
          if(d.method==='smtp'&&(!mailbox(d.smtp_user)||!mailbox(d.smtp_to)||!String(d.smtp_host).includes('.')||(!d.smtp_password&&!knownSecret)))add('smtp_host',t('先补全SMTP主机、账号、收件人和虚构授权口令','Complete the SMTP host, sender, recipient and fictional password first'));
          if(['webhook','dingtalk'].includes(d.method)){try{const url=new URL(d.destination);if(url.protocol!=='https:'||url.username||url.password)throw Error();}catch{add('destination',t('接收地址应为不含凭据的HTTPS地址','Use an HTTPS destination without embedded credentials'));}}
        }
        if(f.scene==='recovery'){
          const urls=String(d.probes).split('\n').filter(Boolean);
          if(!urls.length||urls.length>4||new Set(urls).size!==urls.length||urls.some(v=>{try{const u=new URL(v);return u.protocol!=='https:'||u.username||u.password||u.search||!!u.port;}catch{return true;}}))add('probes',t('使用1至4个不重复且不带凭据、查询或端口的HTTPS探测地址','Use 1–4 unique HTTPS URLs without credentials, queries or explicit ports'));
        }
        if(f.scene==='dns'&&d.mode==='manual'&&(!ip(String(d.primary))||(d.secondary&&!ip(String(d.secondary)))))add('primary',t('DNS 地址格式无效','Invalid DNS address'));
        if((f.scene==='update'&&d.operation!=='rollback'||f.scene==='plugins'&&d.operation==='install')&&d.package!=='valid')add('package',t('示例包未通过签名或兼容性校验，不能继续','The example package failed signature or compatibility checks'));
        if(f.scene==='update'&&d.operation==='commit'&&init(f).lifecycle!=='trial')add('operation',t('先完成示例试运行，再提交版本','Complete the example trial before committing'));
        if(f.scene==='update'&&d.operation==='rollback'&&!['trial','commit'].includes(init(f).lifecycle))add('operation',t('当前没有可回退的示例版本','No trial or committed example is available to roll back'));
        if(f.scene==='auth'&&String(d.password).length<8)add('password',t('口令至少 8 个字符；这里只演示，不校验真实凭据','At least 8 characters; this is a demo and no real credential is checked'));
        if(f.scene==='settings'&&d.password&&(String(d.current_password).length<8||d.password!==d.confirm_password))add('confirm_password',t('需填写虚构当前口令，且两次新口令相同','Provide a fictional current password and matching new passwords'));
        return errors.concat(window.PinnTaskModel.validate(f.scene,withAck(f,d),init(f),rowId).map(e=>({id:null,text:pair(e)})));
      }
      function showErrors(form,errors){
        form.querySelectorAll('.field-error').forEach(el=>{el.hidden=true;el.textContent='';});
        form.querySelectorAll('[aria-invalid]').forEach(el=>el.removeAttribute('aria-invalid'));
        let first=null;
        for(const e of errors){const field=e.id&&form.querySelector('.task-field[data-key="'+e.id+'"]');if(!field)continue;const input=field.querySelector('[data-task-field]'),out=field.querySelector('.field-error');out.hidden=false;out.textContent=e.text;input.setAttribute('aria-invalid','true');first??=input;}
        (first||form.querySelector('[type=submit]'))?.focus({preventScroll:false});
      }
      const failText=f=>({lan:t('地址池与设备上的静态地址冲突，原设置保持不变。请调整地址池范围后再试。','The pool conflicts with a static address on the device; nothing changed. Adjust the pool and try again.'),cellular:t('当前 SIM 不支持所选设置，原设置保持不变。请改选“自动”后再试。','The SIM does not support this setting; nothing changed. Choose Automatic and try again.'),bands:t('所选频段当前没有可用小区，原设置保持不变。请增加频段后再试。','No cell is available on these bands; nothing changed. Add bands and try again.'),celllock:t('候选小区当前不可达，原设置保持不变。请换一个小区后再试。','The candidate cell is unreachable; nothing changed. Pick another cell and try again.'),guest:t('设备拒绝了这组访客设置，原设置保持不变。请检查频段组合后再试。','The device rejected these guest settings; nothing changed. Check the band combination and try again.')})[f.scene]||t('设备暂未就绪，原设置保持不变。请稍后重试。','The device is not ready; nothing changed. Try again shortly.');
      function commitValues(f,d,keys){
        const saved=init(f);
        for(const x of f.fields)if(keys.includes(x.id)){
          if(secret(x)){if(d[x.id]){saved.secretsSet??={};saved.secretsSet[x.id]=true;}saved.values[x.id]='';}
          else saved.values[x.id]=d[x.id];
        }
        window.PinnTaskModel.apply(f.scene,withAck(f,d),saved,window.PinnRadio.profile(host.state.radioProfile));
        saved.log.push({result:'success',operation:'save'});
      }
      // 提交后不重绘整页：只清空口令输入、刷新改动标记与当前观测，保留焦点。
      function settle(f){
        const form=document.querySelector('main [data-task-form="'+f.scene+'"]');
        drafts.set(f.scene,fresh(f));
        if(form)form.querySelectorAll('input[type=password]').forEach(el=>{el.value='';});
        refreshContext(f);sync();
      }
      // ---- 断连提示写（PRODUCT 5.1 档 1+）：先说明断开与恢复方式，确认后按普通写提交，不自动恢复 ----
      function noticeBody(f,d,keys){
        if(f.scene==='lan'){
          const moved=keys.includes('address');
          return '<p>'+t('终端需要重新获取地址，这个页面会断开约 30 秒。','Clients renew their addresses; this page disconnects for about 30 seconds.')+'</p><p>'+(moved?t('之后请在新地址打开管理页：','Then open the admin page at: ')+'<strong>http://'+esc(d.address)+'/</strong>'+t('。也可以在设备屏幕上查看地址，或用 USB 连接管理。','. You can also check the address on the device screen or manage it over USB.'):t('之后刷新页面即可；连不回来时可以在设备屏幕上查看地址，或用 USB 连接管理。','Then refresh the page; if you cannot reconnect, check the device screen or manage it over USB.'))+'</p>';
        }
        if(f.scene==='cellular')return '<p>'+t('切换制式会让移动网络重新注册，移动数据中断约 10–30 秒；管理页面不受影响。','Changing the RAT re-registers the mobile network; mobile data drops for about 10–30 seconds. This page stays connected.')+'</p><p>'+t('如果之后无法上网，可以在这里改回“自动”。','If data does not come back, change it back to Automatic here.')+'</p>';
        if(f.scene==='bands')return '<p>'+t('锁定频段后设备只在所选频段注册；没有可用小区时移动数据会断开，管理页面不受影响。','With bands locked, the device registers only on these bands; with no cell available, mobile data drops. This page stays connected.')+'</p><p>'+t('需要时可以在这里取消锁定，或在设备屏幕上恢复自动。','Unlock here or restore automatic mode on the device screen when needed.')+'</p>';
        if(f.scene==='celllock')return '<p>'+t('锁定小区后设备只接入所选小区，信号变化时不会自动切换；移动数据可能中断约 10–30 秒。','With a cell locked, the device stays on it and will not hand over; mobile data may drop for about 10–30 seconds.')+'</p><p>'+t('需要时可以在这里取消锁定。','Unlock here when needed.')+'</p>';
        if(f.scene==='guest')return '<p>'+t('Wi-Fi 会重启，使用 Wi-Fi 的终端（可能包括你）会断开约 1 分钟，之后自动重连。','Wi-Fi restarts; Wi-Fi clients (possibly you) disconnect for about 1 minute and then reconnect.')+'</p><p>'+t('连不回来时可以在设备屏幕上查看网络，或用 USB 连接管理。','If you cannot reconnect, check the device screen or manage it over USB.')+'</p>';
        return '<p>'+t('应用后连接会短暂中断，之后重新连接即可。','The connection drops briefly and then reconnects.')+'</p>';
      }
      const noticeKind=f=>f.scene==='guest'?'wifi':f.scene==='lan'?'lan':'cell';
      async function submitPage(f,form){
        const d=drafts.get(f.scene),fbKey=f.scene+':form',btn=form.querySelector('[type=submit]');
        if(isAction(f))return runAction(f,form,d);
        const keys=dirtyKeys(f);if(!keys.length)return;
        // 即时开关不在表单草稿里；校验规则若依赖其状态，须合并后才能读到。
        const errors=validate(f,withSwitchState(f,d));
        if(errors.length){showErrors(form,errors);ui.feedback(fbKey,'fail',t('未生效：','Not applied: ')+errors.map(e=>e.text).join(t('；','; ')));return;}
        showErrors(form,[]);
        const notice=keys.some(k=>isNotice(f,k)),before={...init(f).values},after={...d};
        const changes=keys.map(k=>{const x=f.fields.find(y=>y.id===k);return {label:pair(x.label),before:display(x,before[k],false),after:display(x,after[k],true)};});
        if(notice){
          if(ui.isSaving())return;
          if(!await ui.confirm({title:t('应用'+pair(f.title)+'设置？','Apply '+pair(f.title)+' settings?'),body:noticeBody(f,after,keys),changes,ok:t('应用','Apply')}))return;
        }else if(f.scene==='network'&&keys.includes('day')){
          // ARCHITECTURE 4.2：修改清零日前提示，并记下写前用量，便于被清零后恢复。
          if(!await ui.confirm({title:t('修改清零日？','Change the reset day?'),body:'<p>'+t('修改清零日后，设备可能清零本月已用流量（当前 ','After the reset day changes, the device may clear this month’s usage (now ')+usage.month.toFixed(1)+' GB'+t('）。如果被清零，可以在本页恢复本月用量。','). If it is cleared, you can restore it on this page.')+'</p>',changes,ok:t('保存','Save')}))return;
        }
        ui.clear(fbKey);
        if(notice)ui.beginSave(fbKey);
        const done=ui.busyButton(btn,busyLabel(f,d,notice));
        await ui.wait(notice?1200:900);done();
        const r=ui.scenario(),retry=()=>document.querySelector('main [data-task-form="'+f.scene+'"]')?.requestSubmit(),revertDraft=()=>{drafts.set(f.scene,fresh(f));ui.clear(fbKey);host.refresh();};
        if(r==='fail'){if(notice)ui.endSave(fbKey);ui.feedback(fbKey,'fail',t('未生效：','Not applied: ')+failText(f),[[t('重试','Retry'),retry],[t('改回','Revert'),revertDraft]]);return;}
        commitValues(f,after,keys);settle(f);
        const kind=noticeKind(f),moved=f.scene==='lan'&&keys.includes('address');
        if(notice&&moved&&r==='ok'){
          // 5.2：管理地址改变时给出新地址入口；点击后演示在新地址重新连接。
          ui.endSave(fbKey);
          const url='http://'+after.address+'/';
          ui.feedback(fbKey,'info',t('已应用。管理地址已改为 ','Applied. The admin address is now ')+url,[[t('点此前往','Go there'),async()=>{ui.feedback(fbKey,'pending',t('正在打开 ','Opening ')+url+'…');await ui.disconnect();ui.feedback(fbKey,'ok',t('已在新地址重新连接，设置已保存','Reconnected at the new address; settings saved'));}]]);
          return;
        }
        if(notice)await ui.afterApply(fbKey,{wifi:kind==='wifi',reconnect:kind!=='cell'});
        if(notice)ui.endSave(fbKey);
        if(r==='ok'){
          ui.feedback(fbKey,'ok',f.scene==='settings'&&keys.includes('password')?t('口令已更新，其他会话已退出','Password updated; other sessions signed out'):t('已保存','Saved'),f.scene==='settings'&&keys.includes('password')?[[t('重新登录示例','Sign in again'),()=>host.navigate('auth')]]:[]);
          if(f.scene==='network'&&keys.includes('day'))clearedByDevice();
        }else{
          const v=init(f).values;for(const k of keys)v[k]=secret(f.fields.find(x=>x.id===k))?'':before[k];refreshContext(f);
          if(r==='mismatch')ui.feedback(fbKey,'warn',t('设备已接受，但当前显示为“','The device accepted it, but now shows "')+summary(f,before,keys)+t('”，可能需要稍后刷新。','". Refresh later.'),[[t('重试','Retry'),retry],[t('改回','Revert'),revertDraft]]);
          else ui.feedback(fbKey,'unknown',t('结果未知，请查看当前状态后再操作（不会自动重发）。','Result unknown. Check the current state before acting again (nothing is resent).'),[[t('刷新核对','Check state'),()=>{commitValues(f,after,keys);settle(f);ui.feedback(fbKey,'ok',t('已核对：设置已生效','Checked: the settings are in effect'));}]]);
        }
      }
      // ---- 流量：人工校准与清零日（ARCHITECTURE 4.2，2026-11-20 简化） ----
      const usage={month:68.2,cleared:null};
      function clearedByDevice(){
        usage.cleared=usage.month;usage.month=0;refreshContext(find('network'));syncCalib();
        ui.feedback('network:cleared','warn',t('设备已清零本月已用流量（原 ','The device cleared this month’s usage (was ')+usage.cleared.toFixed(1)+' GB'+t('）。',').'),[[t('恢复本月用量','Restore usage'),restoreUsage]]);
      }
      async function restoreUsage(){
        const target=usage.cleared;
        ui.feedback('network:cleared','pending',t('正在恢复本月用量…','Restoring usage…'));
        await ui.wait(900);
        const r=ui.scenario();
        if(r==='ok'){usage.month=target+0.1;usage.cleared=null;refreshContext(find('network'));syncCalib();ui.feedback('network:cleared','ok',t('已恢复，当前值含恢复后新产生的流量','Restored; the value includes traffic used since'));}
        else if(r==='fail')ui.feedback('network:cleared','fail',t('未生效：设备暂未接受写入，本月用量仍为 ','Not applied: the device did not accept it; usage is still ')+usage.month.toFixed(1)+' GB'+t('。请稍后重试。','. Try again shortly.'),[[t('重试','Retry'),restoreUsage]]);
        else if(r==='mismatch')ui.feedback('network:cleared','warn',t('设备已接受，但当前显示为 ','The device accepted it, but now shows ')+usage.month.toFixed(1)+' GB'+t('，可能需要稍后刷新。','. Refresh later.'),[[t('重试','Retry'),restoreUsage]]);
        else ui.feedback('network:cleared','unknown',t('结果未知，请查看当前用量后再操作（不会自动重发）。','Result unknown. Check current usage before acting again (nothing is resent).'));
      }
      function calibCard(f){
        const editable=canEdit(f,f.fields.find(x=>x.id==='limit'));
        return '<section class="panel glass content-surface task-content calib-card"><form class="task-form" data-calib-form novalidate><h2>'+t('人工校准','Manual calibration')+expBadge(f)+'</h2><p class="feedback" data-feedback="network:cleared" aria-live="polite"></p><div class="task-field-grid"><div class="task-field" data-key="used"><label for="calib-used">'+t('本月已用','Used this month')+' <small>GB</small></label><input id="calib-used" name="used" type="number" min="0" max="10000" step="0.1" value="'+usage.month.toFixed(1)+'" data-calib-input autocomplete="off"'+(editable?'':' disabled')+'><p class="field-note">'+t('按运营商账单等来源校正本月计数；写入后计数继续随实际流量增长。','Correct the monthly counter from your carrier bill or similar; it keeps counting afterwards.')+'</p><p class="field-error" hidden></p></div></div><div class="task-form-footer"><p class="feedback" data-feedback="network:calib" aria-live="polite"></p><div class="footer-actions"><button class="button primary" type="submit" disabled>'+t('保存','Save')+'</button></div></div>'+(editable?'':'<p class="disabled-reason">'+esc(lockReason(f))+'</p>')+'</form></div>';
      }
      function syncCalib(){
        const form=document.querySelector('[data-calib-form]');if(!form)return;
        const input=form.querySelector('[data-calib-input]'),btn=form.querySelector('[type=submit]');
        if(document.activeElement!==input&&btn.disabled)input.value=usage.month.toFixed(1);
        if(!btn.classList.contains('is-loading'))btn.disabled=input.disabled||Number(input.value).toFixed(1)===usage.month.toFixed(1)||input.value==='';
        form.querySelector('.task-field').classList.toggle('is-dirty',!btn.disabled);
      }
      async function submitCalib(form){
        const input=form.querySelector('[data-calib-input]'),v=Number(input.value),err=form.querySelector('.field-error');
        if(!Number.isFinite(v)||v<0||v>10000){err.hidden=false;err.textContent=t('请输入 0–10000 之间的数值','Enter a value from 0 to 10000');input.setAttribute('aria-invalid','true');ui.feedback('network:calib','fail',t('未生效：本月已用需在 0–10000 GB 之间','Not applied: usage must be 0–10000 GB'));return;}
        err.hidden=true;input.removeAttribute('aria-invalid');
        const done=ui.busyButton(form.querySelector('[type=submit]'),t('保存中…','Saving…'));
        await ui.wait(900);done();
        const r=ui.scenario(),retry=()=>form.requestSubmit();
        // 读回“不低于目标”即成功：计数随实时流量增长，不要求相等；不做写前背景流量采样。
        if(r==='ok'){usage.month=v+0.1;usage.cleared=null;ui.clear('network:cleared');refreshContext(find('network'));input.value=usage.month.toFixed(1);syncCalib();ui.feedback('network:calib','ok',t('已校准，当前值含校准后新产生的流量','Calibrated; the value includes traffic used since'));}
        else if(r==='fail'){syncCalib();ui.feedback('network:calib','fail',t('未生效：设备暂未接受校准，本月用量仍为 ','Not applied: the device did not accept it; usage is still ')+usage.month.toFixed(1)+' GB'+t('。请稍后重试。','. Try again shortly.'),[[t('重试','Retry'),retry]]);}
        else if(r==='mismatch'){syncCalib();ui.feedback('network:calib','warn',t('设备已接受，但当前显示为 ','The device accepted it, but now shows ')+usage.month.toFixed(1)+' GB'+t('，可能需要稍后刷新。','. Refresh later.'),[[t('重试','Retry'),retry]]);}
        else{syncCalib();ui.feedback('network:calib','unknown',t('结果未知，请查看当前用量后再操作（不会自动重发）。','Result unknown. Check current usage before acting again (nothing is resent).'));}
      }
      // ---- SIM PIN/PUK（ARCHITECTURE 4.4）：PIN 剩 1 次强警告但允许；PUK 剩 ≤1 次拒绝 ----
      const pin={mode:'ok',left:3};
      function pinReset(){const v=document.querySelector('#pin-demo')?.value||'ok';pin.mode=v==='ok'?'ok':v.startsWith('puk')?'puk':'pin';pin.left=v==='ok'?3:Number(v.replace(/\D/g,''));ui.clear('sim:pin');}
      function pinCard(f){
        const editable=['normal','empty'].includes(host.state.status);
        // 首版只支持 PIN 解锁；锁定状态才出现输入卡，已解锁只显示状态。
        if(pin.mode==='ok')return '<div class="pin-card"><h2>'+t('SIM PIN','SIM PIN')+'</h2><p class="hint">'+t('已解锁，可以正常上网。首版只提供解锁。','Unlocked. Only unlocking is offered in this release.')+'</p></div>';
        const puk=pin.mode==='puk',refused=puk&&pin.left<=1;
        const field=(id,label,note)=>'<div class="task-field" data-key="'+id+'"><label for="pin-'+id+'">'+label+'</label><input id="pin-'+id+'" name="'+id+'" type="password" inputmode="numeric" autocomplete="off" maxlength="'+(id==='puk'?8:8)+'"'+(editable&&!refused?'':' disabled')+'><p class="field-note">'+note+'</p><p class="field-error" hidden></p></div>';
        return '<div class="pin-card"><form class="task-form" data-pin-form novalidate><h2>'+(puk?t('SIM 已锁定，需要 PUK','SIM locked; PUK required'):t('SIM 需要 PIN','SIM PIN required'))+'</h2><p class="hint">'+t('剩余尝试 ','Attempts left: ')+pin.left+t(' 次','')+'</p>'+(!puk&&pin.left===1?'<p class="warn-text">'+t('只剩 1 次：输错后 SIM 会锁定，需要 PUK 才能解锁。','1 attempt left: a wrong PIN locks the SIM and requires the PUK.')+'</p>':'')+'<div class="task-field-grid">'+(puk?field('puk',t('PUK 码','PUK'),t('8 位数字，见 SIM 卡托或运营商。','8 digits, from the SIM holder or carrier.'))+field('newpin',t('新 PIN','New PIN'),t('4–8 位数字。','4–8 digits.')):field('pin',t('PIN 码','PIN'),t('4–8 位数字。','4–8 digits.')))+'</div><div class="task-form-footer"><p class="feedback" data-feedback="sim:pin" aria-live="polite"></p><div class="footer-actions"><button class="button primary" type="submit"'+(editable&&!refused?'':' disabled')+'>'+t('保存','Save')+'</button></div></div>'+(refused?'<p class="disabled-reason">'+t('PUK 只剩 1 次，输错会永久锁卡。请联系运营商处理，不在这里尝试。','Only 1 PUK attempt left; a wrong entry locks the SIM permanently. Contact your carrier instead.')+'</p>':!editable?'<p class="disabled-reason">'+esc(lockReason(f))+'</p>':'')+'</form></div>';
      }
      // 锁频/锁小区属断连提示写（PRODUCT 5.1 档 1+）：先说明断开与恢复，再提交。
      function bandCommitted(rat){const v=rat.locked;return v?.length?Array.from(v).sort((a,b)=>a-b).map(b=>'B'+b).join(' · '):t('未锁定','Not locked');}
      function bandSummary(rat){const s=bandLock.sel.get(rat.id);return s.size?Array.from(s).sort((a,b)=>a-b).map(b=>'B'+b).join(' · '):t('未锁定','Not locked');}
      async function applyBandLock(el){
        const rat=BAND_RATS.find(r=>r.id===bandLock.rat),sel=bandLock.sel.get(rat.id);
        const before=rat.locked?.length?Array.from(rat.locked).sort((a,b)=>a-b).map(b=>'B'+b).join(' · '):t('未锁定','Not locked'),after=bandSummary(rat);
        if(!await ui.confirm({title:t('应用频段锁定？','Apply band lock?'),body:'<p>'+t('锁频后设备只在所选频段注册；没有可用小区时移动数据会断开，管理页面不受影响。之后可在这里解锁，或通过设备屏幕恢复自动。','The device registers only on the chosen bands; with no cell available mobile data drops. This page stays connected. Unlock here or restore automatic mode on the device screen afterwards.')+'</p>',changes:[{label:t('频段','Bands'),before,after}],ok:t('应用','Apply')}))return true;
        const done=ui.busyButton(el,t('应用中…','Applying…'));await ui.wait(900);done();
        const r=ui.scenario();
        if(r==='ok'){const next=Array.from(sel).sort((a,b)=>a-b);rat.locked=next;bandLock.sel.set(rat.id,new Set(next));host.refresh();ui.feedback('bands:form','ok',t('已保存','Saved'));}
        else if(r==='fail')ui.feedback('bands:form','fail',t('未生效：所选频段当前不可用，原锁定保持不变。请调整后重试。','Not applied: these bands are unavailable; the previous lock is unchanged.'),[[t('重试','Retry'),()=>applyBandLock(el)]]);
        else if(r==='mismatch')ui.feedback('bands:form','warn',t('设备已接受，但读回仍为原频段，可能需要稍后刷新。','The device accepted it, but the lock still reads back as before. Refresh later.'));
        else ui.feedback('bands:form','unknown',t('结果未知，请查看当前锁定后再操作（不会自动重发）。','Result unknown. Check the current lock before acting again (nothing is resent).'));
        return true;
      }
      async function unlockBandLock(el){
        const rat=BAND_RATS.find(r=>r.id===bandLock.rat);
        if(!await ui.confirm({title:t('解除频段锁定？','Unlock bands?'),body:'<p>'+t('解除后由网络自动选择频段；移动数据可能短暂中断，管理页面不受影响。','The network chooses the band again; mobile data may drop briefly. This page stays connected.')+'</p>',changes:[{label:t('频段','Bands'),before:bandCommitted(rat),after:t('未锁定（自动）','Not locked (automatic)')}],ok:t('解除','Unlock')}))return true;
        const done=ui.busyButton(el,t('解除中…','Unlocking…'));await ui.wait(800);done();
        const r=ui.scenario();
        if(r==='ok'){bandLock.sel.set(rat.id,new Set());rat.locked=null;host.refresh();ui.feedback('bands:form','ok',t('已解除锁定','Unlocked'));}
        else if(r==='fail')ui.feedback('bands:form','fail',t('未生效：设备拒绝了卸载，锁定保持不变。','Not applied: the device refused; the lock is unchanged.'),[[t('重试','Retry'),()=>unlockBandLock(el)]]);
        else ui.feedback('bands:form','unknown',t('结果未知，请查看当前锁定后再操作（不会自动重发）。','Result unknown. Check the current lock before acting again (nothing is resent).'));
        return true;
      }
      async function lockCell(el){
        const kind=el.dataset.kind,pci=Number(el.dataset.pci),band=Number(el.dataset.band);
        const cell=CELLS[kind].find(c=>c.pci===pci&&c.band===band);if(!cell)return true;
        const before=isCurLocked(cellLock.locked,kind)?'PCI '+cellLock.locked.pci+' · B'+cellLock.locked.band:t('未锁定（由网络选择）','Not locked (chosen by the network)');
        if(!await ui.confirm({title:t('锁定到这个小区？','Lock to this cell?'),body:'<p>'+t('锁定后设备只接入该小区，信号变差也不会切换；移动数据可能中断约 10–30 秒，管理页面不受影响。之后可在这里解锁。','The device stays on this cell and will not hand over; mobile data may drop for about 10–30 seconds. This page stays connected. Unlock here afterwards.')+'</p>',changes:[{label:t('小区','Cell'),before,after:'PCI '+pci+' · B'+band}],ok:t('锁定','Lock')}))return true;
        const done=ui.busyButton(el,t('锁定中…','Locking…'));await ui.wait(900);done();
        const r=ui.scenario();
        if(r==='ok'){cellLock.locked={kind,pci,band};host.refresh();ui.feedback('celllock:form','ok',t('已锁定','Locked'));}
        else if(r==='fail')ui.feedback('celllock:form','fail',t('未生效：候选小区当前不可达，原锁定保持不变。请换一个小区后再试。','Not applied: the cell is unreachable; the previous lock is unchanged. Pick another cell.'),[[t('重试','Retry'),()=>lockCell(el)]]);
        else if(r==='mismatch')ui.feedback('celllock:form','warn',t('设备已接受，但读回仍为原小区，可能需要稍后刷新。','The device accepted it, but it still reads back the old cell. Refresh later.'));
        else ui.feedback('celllock:form','unknown',t('结果未知，请查看当前小区后再操作（不会自动重发）。','Result unknown. Check the current cell before acting again (nothing is resent).'));
        return true;
      }
      async function unlockCell(el){
        if(!cellLock.locked)return true;
        if(!await ui.confirm({title:t('解除小区锁定？','Unlock the cell?'),body:'<p>'+t('解除后由网络选择小区；本次小区锁会被清除，移动数据可能短暂中断。','The network chooses the cell again; this cell lock is cleared and mobile data may drop briefly.')+'</p>',changes:[{label:t('小区','Cell'),before:'PCI '+cellLock.locked.pci+' · B'+cellLock.locked.band,after:t('未锁定（由网络选择）','Not locked (chosen by the network)')}],ok:t('解除','Unlock')}))return true;
        const done=ui.busyButton(el,t('解除中…','Unlocking…'));await ui.wait(800);done();
        const r=ui.scenario();
        if(r==='ok'){cellLock.locked=null;host.refresh();ui.feedback('celllock:form','ok',t('已解除锁定','Unlocked'));}
        else if(r==='fail')ui.feedback('celllock:form','fail',t('未生效：设备拒绝了卸载，锁定保持不变。','Not applied: the device refused; the lock is unchanged.'),[[t('重试','Retry'),()=>unlockCell(el)]]);
        else ui.feedback('celllock:form','unknown',t('结果未知，请查看当前小区后再操作（不会自动重发）。','Result unknown. Check the current cell before acting again (nothing is resent).'));
        return true;
      }
      async function submitPin(form){
        const puk=pin.mode==='puk',get=n=>form.querySelector('[name='+n+']')?.value.trim()||'';
        const errs=[];
        if(puk){if(!/^\d{8}$/.test(get('puk')))errs.push(['puk',t('PUK 需为 8 位数字','PUK must be 8 digits')]);if(!/^\d{4,8}$/.test(get('newpin')))errs.push(['newpin',t('新 PIN 需为 4–8 位数字','New PIN must be 4–8 digits')]);}
        else if(!/^\d{4,8}$/.test(get('pin')))errs.push(['pin',t('PIN 需为 4–8 位数字','PIN must be 4–8 digits')]);
        form.querySelectorAll('.field-error').forEach(el=>{el.hidden=true;});
        if(errs.length){for(const [k,m] of errs){const el=form.querySelector('[data-key='+k+'] .field-error');el.hidden=false;el.textContent=m;}form.querySelector('[name='+errs[0][0]+']').focus();ui.feedback('sim:pin','fail',t('未生效：','Not applied: ')+errs.map(e=>e[1]).join(t('；','; ')));return;}
        if(puk&&pin.left<=1)return;
        const last=!puk&&pin.left===1;
        const ok=await ui.confirm({title:t('解锁 SIM？','Unlock the SIM?'),body:'<p>'+(puk?t('剩余尝试 '+pin.left+' 次。PUK 输错 '+pin.left+' 次会永久锁卡，只能联系运营商换卡。','Attempts left: '+pin.left+'. Entering a wrong PUK '+pin.left+' times locks the SIM permanently.'):t('剩余尝试 '+pin.left+' 次。输错 '+pin.left+' 次后 SIM 会锁定，需要 PUK 解锁。','Attempts left: '+pin.left+'. After '+pin.left+' wrong entries the SIM locks and needs the PUK.'))+'</p>'+(last?'<p class="warn-text">'+t('这是最后一次尝试。输错后 SIM 会立即锁定，只能用 PUK 解锁。','This is the last attempt. A wrong PIN locks the SIM immediately; only the PUK can unlock it.')+'</p>':''),ok:t('解锁','Unlock'),danger:true});
        if(!ok)return;
        const done=ui.busyButton(form.querySelector('[type=submit]'),t('解锁中…','Unlocking…'));
        await ui.wait(900);done();
        const r=ui.scenario();
        if(r==='ok'){pin.mode='ok';host.refresh();ui.feedback('sim:pin','ok',t('已解锁','Unlocked'));}
        else if(r==='fail'){
          pin.left-=1;
          if(!puk&&pin.left<=0){pin.mode='puk';pin.left=10;host.refresh();ui.feedback('sim:pin','fail',t('未生效：PIN 不正确，SIM 已锁定。请输入 PUK 解锁。','Not applied: wrong PIN; the SIM is locked. Enter the PUK.'));}
          else{host.refresh();ui.feedback('sim:pin','fail',(puk?t('未生效：PUK 不正确，还剩 ','Not applied: wrong PUK; attempts left: '):t('未生效：PIN 不正确，还剩 ','Not applied: wrong PIN; attempts left: '))+pin.left+t(' 次。请核对后再试。','. Check and try again.'));}
        }else if(r==='mismatch')ui.feedback('sim:pin','warn',t('设备已接受，但 SIM 仍显示为锁定，可能需要稍后刷新。','The device accepted it, but the SIM still shows locked. Refresh later.'));
        else ui.feedback('sim:pin','unknown',t('结果未知，请查看 SIM 状态后再操作（不会自动重发）。','Result unknown. Check the SIM state before trying again (nothing is resent).'));
      }
      // 不可逆写与命令类操作：具体动词按钮；重启/关机等先弹 danger 确认；短信发送为普通写，不弹确认。
      function actionConfirm(f,d){
        if(f.scene==='maintenance'&&d.operation==='restart')return {title:t('重启设备？','Restart the device?'),body:'<p>'+t('重启约需 60 秒，期间网络和管理页面都会断开。恢复后页面会自动重新连接。','Restart takes about 60 seconds. The network and this page disconnect meanwhile and reconnect automatically.')+'</p>',ok:t('重启','Restart'),danger:true};
        if(f.scene==='maintenance'&&d.operation==='poweroff')return {title:t('关闭设备？','Power off the device?'),body:'<p>'+t('关机后网络和管理页面立即断开，无法远程开机；需要按电源键手动开机。','The network and this page drop immediately and cannot be restored remotely; press the power button to turn it back on.')+'</p>',ok:t('关机','Power off'),danger:true};
        if(f.scene==='esim'&&d.operation==='delete')return {title:t('删除 eSIM 套餐？','Delete the eSIM profile?'),body:'<p>'+esc(t('删除后无法恢复，需要重新向运营商获取激活信息。'))+'</p>',ok:t('删除','Delete'),danger:true};
        if(f.scene==='plugins'&&d.operation==='remove'&&!d.keep_data)return {title:t('卸载并清除数据？','Remove and erase data?'),body:'<p>'+t('卸载后插件的示例数据会被清除，无法恢复。需要保留时请勾选“卸载时保留示例数据”。','The plugin data is erased and cannot be restored. Keep data if you need it.')+'</p>',ok:t('卸载','Remove'),danger:true};
        if(f.scene==='plugins'&&d.operation==='install')return {title:t('安装示例插件？','Install the example plugin?'),body:'<p>'+t('签名与兼容性已校验。安装后插件将获得以下权限，可在卸载时收回。','Signature and compatibility are verified. The plugin gets these permissions until removed.')+'</p>',changes:[{label:t('网络权限','Network'),before:t('无','None'),after:pair(options[d.permission])},{label:t('内存上限','Memory limit'),before:'—',after:d.memory+' MiB'}],ok:t('安装','Install')};
        if(f.scene==='quarantine')return {title:t('解除这项锁定？','Release this lock?'),body:'<p>'+t('解除前请确认设备实际状态已与原值一致；解除后该设置可以再次修改。','Confirm the device state matches the original before releasing; the setting can then be changed again.')+'</p>',ok:t('解除锁定','Release')};
        return null;
      }
      async function runAction(f,form,d){
        const fbKey=f.scene+':form',btn=form.querySelector('[type=submit]');
        const errors=validate(f,d);
        if(errors.length){showErrors(form,errors);ui.feedback(fbKey,'fail',(f.scene==='auth'?t('登录失败：','Sign-in failed: '):t('未生效：','Not applied: '))+errors.map(e=>e.text).join(t('；','; ')));return;}
        showErrors(form,[]);
        const c=actionConfirm(f,d);
        if(c&&!await ui.confirm(c))return;
        const draft={...d},verb=actionLabel(f,draft);
        ui.clear(fbKey);
        const done=ui.busyButton(btn,busyLabel(f,draft));
        await ui.wait(900);done();
        const r=ui.scenario(),retry=()=>document.querySelector('main [data-task-form="'+f.scene+'"]')?.requestSubmit();
        const commit=()=>{
          const saved=init(f);
          if(f.scene==='sms'){saved.rows.unshift({id:'row-'+(++saved.revision),cells:[draft.recipient,draft.body,t('已发送','Sent')],read:true,values:{...saved.values}});drafts.get(f.scene).body='';const area=form.querySelector('[name=body]');if(area)area.value='';}
          else{
            if(f.scene==='update')saved.lifecycle=draft.operation;
            if(f.scene==='maintenance')saved.values.operation=draft.operation;
            window.PinnTaskModel.apply(f.scene,withAck(f,draft),saved,window.PinnRadio.profile(host.state.radioProfile));
            for(const x of f.fields)if(secret(x)&&draft[x.id]){saved.secretsSet??={};saved.secretsSet[x.id]=true;drafts.get(f.scene)[x.id]='';}
          }
          saved.log.push({result:'success',operation:draft.operation||'run'});
        };
        if(f.scene==='auth'){
          if(r==='ok'||r==='mismatch'){
            // 勾选“记住口令”时留在本次演示内存里，下次打开登录页自动填入；未勾选立即清空。
            const typed=form.querySelector('[name=password]')?.value||draft.password||'';
            host.rememberPassword.value=host.rememberPassword.on?typed:'';
            drafts.get(f.scene).password='';host.navigate('overview');
          }
          else ui.feedback(fbKey,r==='fail'?'fail':'unknown',r==='fail'?t('登录失败：会话服务暂时不可用，请稍后重试。','Sign-in failed: the session service is unavailable; try again shortly.'):t('结果未知，请刷新页面后再登录。','Result unknown. Refresh the page and sign in again.'),[[t('重试','Retry'),retry]]);
          return;
        }
        if(r==='ok'||(r==='mismatch'&&!['sms'].includes(f.scene)&&f.scene!=='maintenance')){
          commit();host.refresh();
          if(f.scene==='maintenance'&&draft.operation!=='update-policy'){
            const restart=draft.operation==='restart';
            ui.feedback(fbKey,'pending',restart?t('正在重启，约 60 秒…','Restarting, about 60 seconds…'):t('正在关机…','Powering off…'));
            await ui.wait(2500);
            ui.feedback(fbKey,restart?'ok':'warn',restart?t('设备已恢复，页面已重新连接','The device is back; this page reconnected'):t('设备已关机。按电源键开机后重新打开本页。','The device is off. Press the power button, then reopen this page.'));
          }else ui.feedback(fbKey,'ok',f.scene==='sms'?t('已发送','Sent'):f.scene==='diagnostics'?t('检查完成，结果见下方','Check complete; see results below'):f.scene==='maintenance'?t('已保存','Saved'):t('已完成：','Done: ')+verb);
        }else if(r==='fail')ui.feedback(fbKey,'fail',f.scene==='sms'?t('未生效：网络未注册，短信没有发出。请在信号恢复后重试。','Not sent: the network is not registered. Try again when signal returns.'):f.scene==='diagnostics'?t('未完成：检查超时，没有得到新结果。请稍后重试。','Not completed: the check timed out. Try again shortly.'):t('未生效：设备拒绝了“','Not applied: the device rejected "')+verb+t('”，状态保持不变。请稍后重试。','"; nothing changed. Try again shortly.'),[[t('重试','Retry'),retry]]);
        else if(r==='mismatch')ui.feedback(fbKey,'warn',f.scene==='sms'?t('设备已接受，但发件箱暂未显示这条短信，可能需要稍后刷新。','The device accepted it, but the outbox does not show it yet. Refresh later.'):t('设备已接受，但当前仍显示原状态，可能需要稍后刷新。','The device accepted it, but still shows the previous state. Refresh later.'),[[t('刷新核对','Check state'),()=>{commit();host.refresh();ui.feedback(fbKey,'ok',t('已核对：操作已完成','Checked: completed'));}]]);
        else ui.feedback(fbKey,'unknown',f.scene==='sms'?t('结果未知，请到发件箱核对（不会自动重发）。','Result unknown. Check the outbox (nothing is resent).'):t('结果未知，请查看当前状态后再操作（不会自动重发）。','Result unknown. Check the current state before acting again (nothing is resent).'),[[t('刷新核对','Check state'),()=>{commit();host.refresh();ui.feedback(fbKey,'ok',t('已核对：操作已完成','Checked: completed'));}]]);
      }

      // ---- 列表详情抽屉（5.5 第 10 条） ----
      const rowOf=(f,id)=>init(f).rows.find(r=>r.id===id);
      function sheetBody(f){
        const row=sheet.rowId?rowOf(f,sheet.rowId):null,editable=canAny(f);
        let html='';
        // 名称是示例数据（不译）；来源/状态是系统枚举（必译），故只有名称带 data-user。
        if(row&&f.kind!=='sms'&&!SHEET_FORM.includes(f.kind))html+='<dl class="info-list"><div><dt>'+t('名称','Name')+'</dt><dd data-user>'+esc(row.cells[0])+'</dd></div>'+row.cells.slice(1).map((c,i)=>'<div><dt>'+esc(i===0?t('来源','Source'):t('状态','State'))+'</dt><dd>'+esc(c)+'</dd></div>').join('')+'</dl>';
        if(f.kind==='messages'&&row)html+='<div class="sheet-actions"><button class="button" type="button" data-route="'+(row.cells[1]==='短信'?'sms':'activity')+'">'+t('打开相关页面','Open related page')+'</button></div>';
        if(f.kind==='sms'&&row){
          html+='<dl class="info-list"><div><dt>'+t('号码','Number')+'</dt><dd data-user>'+esc(row.cells[0])+'</dd></div><div><dt>'+t('状态','State')+'</dt><dd>'+(row.read?t('已读','Read'):t('未读','Unread'))+'</dd></div></dl><p class="sheet-message" data-user>'+esc(row.cells[1])+'</p><p class="feedback" data-feedback="sheet" aria-live="polite"></p><div class="sheet-actions"><button type="button" class="button danger-outline" data-product="remove"'+(!editable?' disabled':'')+'>'+t('删除','Delete')+'</button><div class="footer-actions">'+(row.read?'':'<button type="button" class="button" data-product="mark-read"'+(!editable?' disabled':'')+'>'+t('标记已读','Mark read')+'</button>')+'<button type="button" class="button primary" data-product="reply"'+(!editable?' disabled':'')+'>'+t('回复','Reply')+'</button></div></div>'+(!editable?'<p class="disabled-reason">'+esc(lockReason(f))+'</p>':'');
        }
        if(SHEET_FORM.includes(f.kind)){
          if(f.scene==='tasks'&&row)html+='<div class="switch-row"><div><strong>'+t('任务状态','Task state')+'</strong><p class="hint">'+t('点击即生效','Applies on click')+'</p></div>'+ui.switchHtml({key:'row:tasks:'+row.id,on:row.enabled!==false,label:t('任务状态','Task state'),disabled:!editable,describedBy:'fb-task-row'})+'</div><p class="feedback" id="fb-task-row" data-feedback="row:tasks:'+row.id+'" aria-live="polite"></p>';
          if(f.kind==='files'&&row)html+='<div class="sheet-actions">'+(row.cells[1]==='folder'?'<button class="button" type="button" data-product="file-open">'+t('打开目录','Open folder')+'</button>':'<button class="button" type="button" data-product="file-preview" aria-expanded="'+!!sheet.preview+'">'+t('预览内容','Preview content')+'</button><button class="button" type="button" data-product="file-transfer">'+t('模拟下载','Simulate download')+'</button>')+'</div>'+(sheet.preview?'<pre data-user>'+esc('PINN example: '+row.cells[0]+'\n'+t('此内容由原型生成，没有读取文件系统。','Generated by the prototype; no file was read.'))+'</pre>':'');
          const fields=formFields(f,sheet.values).filter(x=>f.scene!=='apn'||!['slot','make_active'].includes(x.id));
          html+='<form class="task-form sheet-form" novalidate data-task-form="'+f.scene+'" data-sheet><div class="task-field-grid">'+fields.map(x=>fieldHtml(f,x,sheet.values,'sheet')).join('')+'</div>'+formFooter(f,{sheetMode:true,isNew:!row,row})+(!editable?'<p class="disabled-reason">'+esc(lockReason(f))+'</p>':'')+'</form>';
        }
        return html;
      }
      function openSheet(f,rowId){
        const row=rowId?rowOf(f,rowId):null;
        sheet={scene:f.scene,rowId:row?.id||null,values:{...init(f).values,...(row?.values||{})},preview:false};
        if(f.scene==='apn'&&!row){sheet.values.name='';sheet.values.apn='';}
        for(const x of f.fields)if(secret(x))sheet.values[x.id]='';
        sheet.base={...sheet.values};
        host.showDialog('sheet:'+f.scene,row?esc(row.cells[0]):t('新增','Add')+' · '+esc(pair(f.title)),sheetBody(f),'','sheet');
        after(document.querySelector('#overlay'));
      }
      function redrawSheet(focusId){
        const f=find(sheet.scene),row=sheet.rowId?rowOf(f,sheet.rowId):null;
        host.showDialog('sheet:'+f.scene,row?esc(row.cells[0]):t('新增','Add')+' · '+esc(pair(f.title)),sheetBody(f),'','sheet');
        after(document.querySelector('#overlay'));
        if(focusId)document.getElementById(focusId)?.focus({preventScroll:true});
      }
      function sheetDirtyKeys(){if(!sheet)return [];const f=find(sheet.scene);if(!SHEET_FORM.includes(f.kind))return [];return dirtyKeys(f,sheet.values,sheet.base);}
      function sheetGuard(){const keys=sheetDirtyKeys();if(!keys.length)return null;const f=find(sheet.scene);return {where:pair(f.title),labels:keys.map(k=>label(f,k))};}
      async function submitSheet(f,form){
        const keys=sheetDirtyKeys(),isNew=!sheet.rowId;
        if(!keys.length&&!isNew)return;
        const d=sheet.values,errors=validate(f,d,sheet.rowId);
        if(errors.length){showErrors(form,errors);ui.feedback('sheet','fail',t('未生效：','Not applied: ')+errors.map(e=>e.text).join(t('；','; ')));return;}
        showErrors(form,[]);
        if(f.scene==='forward'&&d.dmz&&!sheet.base.dmz&&!await ui.confirm({title:t('启用 DMZ？','Enable DMZ?'),body:'<p>'+esc(t('DMZ 会把未被其他规则占用的入站连接转发到保存目标，对外暴露范围明显扩大。可以随时关闭。'))+'</p>',ok:t('保存','Save')}))return;
        // 设默认 APN 属断连提示写：数据连接会按新 APN 重新拨号。
        const oldDefault=init(f).rows.find(r=>r.isDefault),makeDefault=f.scene==='apn'&&d.make_active&&!rowOf(f,sheet.rowId)?.isDefault;
        if(makeDefault&&!await ui.confirm({title:t('设为默认 APN？','Make this the default APN?'),body:'<p>'+t('移动数据会按新 APN 重新拨号，中断约 10 秒；管理页面不受影响。','Mobile data redials with the new APN and drops for about 10 seconds; this page stays connected.')+'</p><p>'+t('如果新 APN 无法上网，可以在这里把原 APN 设回默认。','If the new APN has no data, make the previous one the default again here.')+'</p>',changes:[{label:t('默认 APN','Default APN'),before:oldDefault?oldDefault.cells[0]:t('无','None'),after:d.name}],ok:t('应用','Apply')}))return;
        const btn=form.querySelector('[type=submit]'),done=ui.busyButton(btn,makeDefault?t('应用中…','Applying…'):t('保存中…','Saving…'));
        await ui.wait(800);done();
        if(!sheet||sheet.scene!==f.scene)return;
        const r=ui.scenario(),retry=()=>document.querySelector('#overlay [data-sheet]')?.requestSubmit();
        const commit=()=>{
          const saved=init(f),draft={...d};
          let cells=f.fields.filter(x=>!secret(x)).slice(0,3).map(x=>display(x,draft[x.id],false));
          if(f.scene==='firewall')cells=[draft.name,draft.source+' → '+draft.destination,draft.protocol+(draft.port?' : '+draft.port:''),draft.policy];
          if(f.scene==='forward')cells=[draft.name,draft.dmz?'DMZ':draft.protocol,draft.dmz?draft.target:draft.port+' → '+draft.target+':'+draft.internal_port];
          if(f.kind==='clients'){const row=rowOf(f,sheet.rowId);cells=[draft.name,...(row?row.cells.slice(1):['—',t('离线','Offline')])];}
          if(f.kind==='files'){const row=rowOf(f,sheet.rowId);cells=[draft.name,draft.type,row?row.cells[2]:'0 KiB'];}
          const values={...draft};for(const x of f.fields)if(secret(x))values[x.id]='';
          if(makeDefault)values.make_active=false;
          if(sheet.rowId)saved.rows=saved.rows.map(r=>r.id===sheet.rowId?{...r,cells,values}:r);
          else{const id='row-'+(++saved.revision);saved.rows.push({id,cells,values});sheet.rowId=id;}
          if(makeDefault)saved.rows.forEach(r=>{r.isDefault=r.id===sheet.rowId;});
          if(host.state.status==='empty'){host.state.status='normal';host.preferences({});}
          sheet.values={...values};sheet.base={...values};
          host.refresh();redrawSheet();
        };
        if(r==='ok'){commit();if(makeDefault)await ui.afterApply('sheet');ui.feedback('sheet','ok',t('已保存','Saved'));}
        else if(r==='fail')ui.feedback('sheet','fail',t('未生效：设备拒绝了这条记录，列表保持不变。请检查后重试。','Not applied: the device rejected this record; the list is unchanged. Check it and retry.'),[[t('重试','Retry'),retry]]);
        else if(r==='mismatch')ui.feedback('sheet','warn',t('设备已接受，但列表中仍显示原内容，可能需要稍后刷新。','The device accepted it, but the list still shows the old entry. Refresh later.'),[[t('重试','Retry'),retry]]);
        else ui.feedback('sheet','unknown',t('结果未知，请刷新列表核对后再操作（不会自动重发）。','Result unknown. Refresh the list before acting again (nothing is resent).'),[[t('刷新核对','Check state'),()=>{commit();ui.feedback('sheet','ok',t('已核对：记录已保存','Checked: the record is saved'));}]]);
      }
      async function removeRow(f,btn){
        const row=rowOf(f,sheet.rowId);if(!row)return;
        // 低影响删除（离线记录、非默认 APN）直接执行并 toast；其余删除先确认。
        const low=f.kind==='clients'||f.scene==='apn';
        if(!low){
          const body=f.kind==='sms'?t('删除后无法恢复。','It cannot be restored.'):f.kind==='files'?t('文件删除后无法恢复。','The file cannot be restored.'):f.scene==='apn'?t('删除后使用此 APN 的数据连接会断开，需要重新添加才能恢复。','Data connections using this APN drop; re-add it to restore.'):t('删除后该规则立即停止生效，相关终端的访问可能随之改变。需要时可重新添加。','The rule stops immediately; affected clients may lose or gain access. You can add it again.');
          if(!await ui.confirm({title:t('删除这条记录？'),body:'<p>'+esc(body)+'</p>',ok:t('删除','Delete'),danger:true}))return;
        }
        const done=ui.busyButton(btn,t('删除中…','Deleting…'));
        await ui.wait(low?400:700);done();
        const r=ui.scenario();
        if(r==='ok'){
          const saved=init(f);saved.rows=saved.rows.filter(x=>x.id!==row.id);sheet=null;
          host.closeDialog(()=>{host.refresh();host.toast((f.kind==='clients'?t('已删除离线记录：','Offline record deleted: '):t('已删除：','Deleted: '))+row.cells[0]);document.querySelector('main .task-row-button')?.focus();},true);
        }else if(r==='fail')ui.feedback('sheet','fail',t('未生效：设备拒绝删除，记录保持不变。请稍后重试。','Not applied: the device refused; the record is unchanged. Try again shortly.'));
        else if(r==='mismatch')ui.feedback('sheet','warn',t('设备已接受，但列表中仍显示这条记录，可能需要稍后刷新。','The device accepted it, but the list still shows this record. Refresh later.'));
        else ui.feedback('sheet','unknown',t('结果未知，请刷新列表核对后再操作（不会自动重发）。','Result unknown. Refresh the list before acting again (nothing is resent).'));
      }

      // ---- 表单状态同步：改动点、N 项改动、按钮文案 ----
      function syncForm(form){
        const f=find(form.dataset.taskForm);if(!f)return;
        const inSheet=form.hasAttribute('data-sheet');
        if(!inSheet&&isAction(f)){const b=form.querySelector('[type=submit]');if(b&&!b.classList.contains('is-loading'))b.textContent=actionLabel(f,drafts.get(f.scene));return;}
        const keys=inSheet?sheetDirtyKeys():dirtyKeys(f);
        form.querySelectorAll('.task-field[data-key]').forEach(el=>el.classList.toggle('is-dirty',keys.includes(el.dataset.key)));
        const isNew=inSheet&&!sheet?.rowId;
        ui.footer(form,{count:keys.length,notice:!inSheet&&keys.some(k=>isNotice(f,k))});
        if(isNew){const b=form.querySelector('[type=submit]');if(b&&b.dataset.ownDisabled!=='1')b.disabled=false;}
      }
      function sync(root=document){root.querySelectorAll('[data-task-form]').forEach(syncForm);}
      function after(root){sync(root);syncCalib();ui.paint(root);v3.afterRender(root);}

      function evidence(f){
        host.showDialog('evidence',t('评审依据','Review evidence'),'<dl class="info-list"><div><dt>ID</dt><dd>'+f.auditId+'</dd></div><div><dt>'+t('实现','Implementation')+'</dt><dd>'+f.implementation+'</dd></div><div><dt>'+t('范围','Availability')+'</dt><dd>'+f.availability+'</dd></div><div><dt>'+t('目标版本','Release')+'</dt><dd>'+f.release+'</dd></div></dl><p>'+esc(en()?'This inventory describes implementation scope, not a live device connection.':f.evidence)+'</p><p>'+t('已定义、已接线和已验证分别记录；示例成功不构成设备证据。','Defined, wired and verified are separate states. A simulated success is not hardware evidence.')+'</p>');
      }
      function switchClick(el){
        const key=el.dataset.switchKey,parts=key.split(':');
        if(parts[0]==='row'){
          const f=find(parts[1]),row=rowOf(f,parts[2]);if(!row)return true;
          ui.commitSwitch({key,label:t('任务状态','Task state'),current:row.enabled!==false,apply:on=>{row.enabled=on;host.refresh();}});return true;
        }
        const f=find(parts[0]),x=f?.fields.find(y=>y.id===parts[1]);if(!x)return false;
        const saved=init(f).values;
        if(isPref(f,x)){const on=!saved[x.id];saved[x.id]=on;drafts.get(f.scene)[x.id]=on;el.setAttribute('aria-checked',String(on));el.querySelector('.switch-state').textContent=ui.stateText(on);return true;}
        ui.commitSwitch({key,label:pair(x.label),current:!!saved[x.id],wifi:noticeKind(f)==='wifi',reconnect:noticeKind(f)!=='cell',
          notice:isNotice(f,x.id)?on=>({title:on?t('开启'+pair(x.label)+'？','Turn on '+pair(x.label)+'?'):t('关闭'+pair(x.label)+'？','Turn off '+pair(x.label)+'?'),body:noticeBody(f,saved,[x.id])}):null,
          validate:on=>{if(!on)return '';const e=validate(f,{...saved,[x.id]:on})[0];return e?e.text:'';},
          apply:on=>{saved[x.id]=on;drafts.get(f.scene)[x.id]=on;refreshContext(f);}});
        return true;
      }
      function click(el){
        if(el.hasAttribute('data-client-filter')){clientFilter=el.dataset.clientFilter;host.refresh();return true;}
        if(v3.click(el))return true;
        if(el.matches('.switch[data-switch-key]'))return switchClick(el);
        if(el.hasAttribute('data-discard')){
          const form=el.closest('[data-task-form]');if(!form)return false;const f=find(form.dataset.taskForm);
          if(form.hasAttribute('data-sheet')){sheet.values={...sheet.base};ui.clear('sheet');redrawSheet();return true;}
          drafts.set(f.scene,fresh(f));ui.clear(f.scene+':form');host.refresh();document.querySelector('main [data-task-form] [data-task-field]:not(:disabled)')?.focus();return true;
        }
        const action=el.dataset.product;if(!action)return false;
        const f=find(sheet&&['remove','detail','new'].includes(action)?sheet.scene:host.state.scene);
        if(action==='band-rat'){bandLock.rat=el.dataset.rat;host.refresh();return true;}
        if(action==='cell-kind'){bandLock.cellKind=el.dataset.kind;host.refresh();return true;}
        if(action==='band-apply')return applyBandLock(el);
        if(action==='band-unlock')return unlockBandLock(el);
        if(action==='cell-lock')return lockCell(el);
        if(action==='cell-unlock')return unlockCell(el);
        if(action==='access-mode'){
          const next=el.dataset.mode,from=accessLists.mode;if(next===from)return true;
          const online=knownClients.filter(c=>c.online&&!c.paused);
          (async()=>{
            // 官方顺序：切到白名单时，当前已接入的终端默认纳入白名单，避免“切换即全网断网”。
            const go=()=>{
              if(next==='allow'){
                const have=new Set(accessLists.rows.allow.map(r=>r.target));
                for(const c of online)if(!have.has(c.targetId))accessLists.rows.allow.push({id:'allow-'+(accessLists.rows.allow.length+1),name:c.note||host.demoName?.(c.name)||c.name,mac:c.mac,target:c.targetId});
              }
              accessLists.mode=next;host.refresh();
              // 重绘后可能还有延迟插入的示例行，补一次本地化（2026-11-30）。
              requestAnimationFrame(()=>{try{localize();}catch{}});
              document.querySelector('[data-product="access-mode"][data-mode="'+next+'"]')?.focus();
              ui.feedback('access:mode','ok',next==='allow'?t('已切换到白名单，当前终端已纳入','Switched to the allowlist; current clients were added'):t('已切换到黑名单','Blocklist is now active'));
            };
            // 两个方向都要确认：切到白名单会限制访问范围，切回黑名单会让名单里的终端失去访问。
            const toAllow=next==='allow';
            const body=toAllow
              ? '<p>'+esc(t('白名单生效后，只有列表中的终端可以访问网络。'))+esc(t('当前已接入的客户端会自动加入白名单；之后新客户端需要手动加入才能上网。'))+'</p>'
              : '<p>'+esc(t('切回黑名单后，黑名单里的终端会立即失去访问，其余终端恢复上网。'))+esc(t('白名单的记录会保留，切回白名单时仍可用。'))+'</p>';
            const ok=await ui.confirm({title:toAllow?t('切换到白名单？','Switch to the allowlist?'):t('切回黑名单？','Switch back to the blocklist?'),body,changes:[{label:t('名单模式','List mode'),before:toAllow?t('黑名单','Blocklist'):t('白名单','Allowlist'),after:toAllow?t('白名单','Allowlist'):t('黑名单','Blocklist')}],ok:t('切换','Switch')});
            if(!ok){document.querySelector('[data-product="access-mode"][data-mode="'+from+'"]')?.focus();return;}
            go();
          })();
          return true;
        }
        if(action==='access-new'){openAccessSheet();return true;}
        if(action==='access-preset'){
          const form=document.querySelector('[data-access-add]');if(!form)return true;
          form.querySelector('#access-name').value=el.dataset.name||'';
          form.querySelector('#access-mac').value=el.dataset.mac||'';
          form.querySelector('#access-mac').focus();
          return true;
        }
        if(action==='access-remove'){
          const mode=accessLists.mode,rows=accessLists.rows[mode],row=rows.find(r=>r.id===el.dataset.id);
          if(!row)return true;
          rows.splice(rows.indexOf(row),1);host.refresh();
          host.toast(mode==='deny'?t('已移出黑名单，该终端可以访问网络','Unblocked; the client can reach the network'):t('已移出白名单，该终端将无法访问网络','Removed from the allowlist; the client loses access'));
          return true;
        }
        if(action==='apn-new'){openSheet(find('apn'),null);return true;}
        if(action==='apn-edit'){openSheet(find('apn'),el.dataset.id);return true;}
        if(action==='apn-mode'){
          const next=el.dataset.mode;if(next===apnView.mode)return true;
          const prior=apnView.mode;
          (async()=>{
            const ok=await ui.confirm({title:t('切换 APN 模式？','Change APN mode?'),body:'<p>'+t('移动数据可能短暂中断。若无法上网，可在这里切回原模式，或通过设备屏幕、USB 管理恢复。','Mobile data may disconnect briefly. Restore the previous mode here or manage the device through its screen or USB.')+'</p>',changes:[{label:t('APN 模式','APN mode'),before:apnView.mode==='auto'?t('自动','Automatic'):t('手动','Manual'),after:next==='auto'?t('自动','Automatic'):t('手动','Manual')}],ok:t('应用','Apply')});
            if(!ok)return;
            const done=ui.busyButton(el,t('应用中…','Applying…'));
            await ui.wait(500);done();
            const result=ui.scenario();
            if(result==='ok'){
              apnView.mode=next;
              // 深链保留 apn=manual，刷新后仍停在手动配置。
              const u=new URL(location.href);
              if(next==='manual')u.searchParams.set('apn','manual');else u.searchParams.delete('apn');
              window.history.replaceState(window.history.state,'',u.toString());
              host.refresh();
              ui.feedback('apn:mode','ok',t('APN 模式已更新','APN mode updated'));
            }else{
              document.querySelector('[data-product="apn-mode"][data-mode="'+prior+'"]')?.focus();
              ui.feedback('apn:mode',result==='fail'?'fail':result==='mismatch'?'warn':'unknown',result==='fail'?t('未生效，仍使用原模式。','Not applied; the previous mode remains active.'):t('状态待核对，请刷新后确认当前模式。','Check the current mode after refreshing.'));
            }
          })();
          return true;
        }
        if(action==='apn-default'){
          const saved=init(find('apn')),row=saved.rows.find(r=>r.id===el.dataset.id),old=saved.rows.find(r=>r.isDefault);
          if(!row||row.isDefault)return true;
          (async()=>{
            if(!await ui.confirm({title:t('设为默认 APN？','Set default APN?'),body:'<p>'+t('移动数据会按新 APN 重新连接。若无法上网，可在这里选回原配置，或通过设备屏幕、USB 管理恢复。','Mobile data reconnects using this APN. Restore the previous profile here or through the device screen or USB.')+'</p>',changes:[{label:t('默认 APN','Default APN'),before:old?.cells[0]||'—',after:row.cells[0]}],ok:t('应用','Apply')}))return;
            const done=ui.busyButton(el,t('应用中…','Applying…'));await ui.wait(500);done();
            const result=ui.scenario();
            if(result==='ok'){saved.rows.forEach(r=>r.isDefault=r.id===row.id);host.refresh();host.toast(t('已设为默认：','Default APN: ')+row.cells[0]);}
            else host.toast(result==='fail'?t('未生效，仍使用原配置。','Not applied; the previous profile remains active.'):t('结果待核对，请刷新列表。','Check the result by refreshing the list.'));
          })();
          return true;
        }
        if(action==='apn-delete'){
          const saved=init(find('apn')),row=saved.rows.find(r=>r.id===el.dataset.id);
          if(!row||row.isDefault||row.isBuiltin)return true;
          (async()=>{
            const done=ui.busyButton(el,t('删除中…','Deleting…'));await ui.wait(400);done();
            const result=ui.scenario();
            if(result==='ok'){saved.rows=saved.rows.filter(r=>r.id!==row.id);host.refresh();host.toast(t('已删除：','Deleted: ')+row.cells[0]);}
            else host.toast(result==='fail'?t('删除未生效，请稍后重试。','Deletion was not applied. Try again later.'):t('删除结果待核对，请刷新列表。','Check the deletion by refreshing the list.'));
          })();
          return true;
        }
        if(action==='evidence'){evidence(f);return true;}
        if(action==='file-preview'&&sheet){sheet.preview=!sheet.preview;redrawSheet();document.querySelector('#overlay [data-product=file-preview]')?.focus();return true;}
        if(action==='file-transfer'&&sheet){const row=rowOf(f,sheet.rowId);ui.feedback('sheet','ok',t('已下载：','Downloaded: ')+row.cells[0]);return true;}
        if(action==='file-upload'&&canAny(f)){const d=init(f),name='upload-example-'+(++d.revision)+'.txt';d.rows.push({id:'upload-'+d.revision,cells:[name,'file','2 KiB'],values:{name,type:'file'}});host.refresh();ui.feedback('files:path','ok',t('已上传：','Uploaded: ')+name);return true;}
        if(action==='forward-test'){
          host.showDialog('forward-preview',t('转发样例预检','Forwarding preview'),'<p>'+t('仅评估本页过滤规则，不发送请求。','Evaluate local filters only; no request is sent.')+'</p><label>'+t('发送人示例','Example sender')+'<input id="forward-sender" value="sender-a"></label><label>'+t('样例内容','Example content')+'<textarea id="forward-sample">'+t('设备状态提醒','Device status notice')+'</textarea></label><p class="feedback" data-feedback="forward-preview" aria-live="polite"></p>','<button class="button" type="button" data-close>'+t('关闭','Close')+'</button><button class="button primary" data-product="forward-evaluate">'+t('运行本地预检','Run local preview')+'</button>');return true;
        }
        if(action==='forward-evaluate'){
          const d=drafts.get(f.scene),sender=document.querySelector('#forward-sender').value,body=document.querySelector('#forward-sample').value;
          const blocked=String(d.blocked_senders).split('\n').filter(Boolean).includes(sender)||String(d.keywords).split('\n').filter(Boolean).some(word=>body.includes(word));
          ui.feedback('forward-preview',blocked?'warn':'ok',blocked?t('已过滤：命中发送人或关键词规则。','Filtered: sender or keyword rule matched.'):t('规则允许：真实投递仍需配置校验和服务适配。','Allowed by filters; real delivery still needs validation.'));return true;
        }
        if(action==='help'){host.showDialog('task-help',pair(f.title),'<p>'+esc(pair(f.purpose))+'</p><p>'+t('有改动才能保存；会断开连接的设置先说明影响和恢复方式，确认后直接应用；结果未知时只查询，不会自动重发。','Save is enabled only with changes. Settings that disconnect explain the impact and recovery first, then apply. Unknown results are checked, never resent.')+'</p>');return true;}
        if(action==='capability'){const item=window.PinnCatalog.features.find(x=>x.scene===el.dataset.id||!x.scene&&el.dataset.id==='cloud');evidence(item);return true;}
        if(action==='page'){lists.get(f.scene).page+=Number(el.dataset.step);host.refresh();return true;}
        if(action==='detail'){openSheet(f,el.dataset.id);return true;}
        if(action==='new'){if(canAny(f))openSheet(f,null);return true;}
        if(action==='remove'&&sheet){if(canAny(f))removeRow(f,el);return true;}
        if(action==='mark-read'&&sheet){
          const row=rowOf(f,sheet.rowId);
          (async()=>{const done=ui.busyButton(el,t('处理中…','Working…'));await ui.wait(500);done();const r=ui.scenario();
            if(r==='ok'){row.read=true;row.cells[2]=t('已读','Read');host.refresh();redrawSheet();ui.feedback('sheet','ok',t('已标记为已读','Marked as read'));}
            else ui.feedback('sheet',r==='fail'?'fail':r==='mismatch'?'warn':'unknown',r==='fail'?t('未生效：设备暂未就绪，状态保持未读。请稍后重试。','Not applied: the device is not ready; it stays unread.'):r==='mismatch'?t('设备已接受，但当前仍显示“未读”，可能需要稍后刷新。','Accepted, but it still shows Unread. Refresh later.'):t('结果未知，请刷新列表核对（不会自动重发）。','Result unknown. Refresh the list to check (nothing is resent).'));})();
          return true;
        }
        if(action==='reply'&&sheet){
          const row=rowOf(f,sheet.rowId),x=f.fields.find(y=>y.id==='recipient'),i=init(f).rows.indexOf(row);
          drafts.set(f.scene,{...drafts.get(f.scene),recipient:x.options[Math.max(0,i)%x.options.length],body:''});sheet=null;
          host.closeDialog(()=>{host.refresh();document.querySelector('main [name=body]')?.focus();},true);return true;
        }
        if(action==='login-go'||action==='expire-session'){
          const go=()=>host.navigate(action==='login-go'?'overview':'auth');
          if(document.querySelector('#overlay').open)host.closeDialog(go);else go();
          return true;
        }
        if(action==='file-open'&&sheet){const d=init(f),row=rowOf(f,sheet.rowId);fileStack.push({name:row.cells[0],rows:d.rows,folder:row});d.rows=row.children||[{id:'folder-example',cells:['sample.txt','file','1 KiB'],values:{name:'sample.txt',type:'file'}}];sheet=null;lists.set(f.scene,{page:1,query:''});host.closeDialog(()=>host.refresh(),true);return true;}
        if(action==='file-up'&&fileStack.length){const d=init(f),parent=fileStack.pop();parent.folder.children=d.rows;d.rows=parent.rows;lists.set(f.scene,{page:1,query:''});host.refresh();return true;}
        if(action==='range'){
          const range=el.dataset.range,values={day:[24,50,36,72,44,88,60],week:[48,32,61,28,82,58,70],month:[68,44,76,52,91,64,80]}[range];
          document.querySelectorAll('[data-range]').forEach(b=>b.setAttribute('aria-pressed',String(b===el)));
          document.querySelectorAll('.history-chart>div').forEach((bar,i)=>{bar.style.setProperty('--bar',values[i]+'%');bar.querySelector('span').textContent=values[i];});
          document.querySelector('.history-description').textContent=t('当前显示','Showing')+' '+el.textContent+(range==='day'?' (MB)':' (GB)')+t(' 匿名示例；不代表真实长期记录。',' anonymous example, not real long-term history.');return true;
        }
        return true;
      }
      // 单字段下拉：改动即提交，没有保存按钮；断连提示写仍先弹确认（2026-11-25 用户决定）。
      function completionNode(g,x){
        return document.querySelector('[data-switch-select="'+g.scene+':'+x.id+'"]');
      }
      async function switchSelect(el){
        const [scene,field]=el.dataset.switchSelect.split(':'),f=find(scene);if(!f)return false;
        const x=f.fields.find(y=>y.id===field);if(!x)return false;
        const saved=init(f).values,before=saved[x.id],value=el.value;
        if(value===before)return true;
        const label=pair(x.label),key=scene+':'+field,fb=key;
        // 断连提示类也先复位到当前值：确认弹窗里已列出“旧值 → 新值”，取消即保持旧值。
        const revert=()=>{const n=completionNode(f,x);if(n)n.value=before;};
        revert();
        const commit=async confirmFirst=>{
          if(confirmFirst){
            if(ui.isSaving())return;
            if(!await ui.confirm({title:t('应用'+label+'设置？','Apply '+label+'?'),body:noticeBody(f,{...saved,[field]:value},[field]),changes:[{label,before:display(x,before,false),after:display(x,value,true)}],ok:t('应用','Apply')}))return;
            ui.beginSave(key);
          }
          ui.clear(fb);
          await ui.wait(confirmFirst?1200:900);
          const r=ui.scenario();
          if(confirmFirst)ui.endSave(key);
          if(r==='ok'){saved[field]=value;drafts.get(f.scene)[field]=value;refreshContext(f);const n=completionNode(f,x);if(n)n.value=value;ui.feedback(fb,'ok',t('已保存','Saved'));}
          else if(r==='mismatch'){ui.feedback(fb,'warn',t('设备已接受，但当前显示为“'+display(x,before,false)+'”，可能需要稍后刷新。','The device accepted it, but now shows "'+display(x,before,false)+'". Refresh later.'),[[t('重试','Retry'),()=>commit(confirmFirst)]]);}
          else if(r==='fail'){ui.feedback(fb,'fail',t('未生效：设备拒绝了该设置，原设置保持不变。','Not applied: the device refused; nothing changed.'),[[t('重试','Retry'),()=>commit(confirmFirst)]]);}
          else ui.feedback(fb,'unknown',t('结果未知，请查看当前状态后再操作（不会自动重发）。','Result unknown. Check the current state before acting again (nothing is resent).'));
        };
        if(isNotice(f,field)){await commit(true);return true;}
        el.disabled=true;await commit(false);el.disabled=false;return true;
      }
      function input(el){
        if(el.id==='v3-client-q'){
          clientQuery=el.value;
          const box=document.querySelector('main .client-task-list');
          if(box){const list=host.clientList?host.clientList({filter:clientFilter,query:clientQuery}):'';box.innerHTML=list||'<p class="task-empty">'+t('没有匹配的终端记录。','No matching clients.')+'</p>';}
          return;
        }
        if(v3.input(el))return;
        if(el.matches('[data-auth-remember]')){host.rememberPassword.on=el.checked;if(!el.checked)host.rememberPassword.value='';return;}
        if(el.matches('[data-switch-select]')){switchSelect(el);return;}
        if(el.matches('[data-capability-filter]')){document.querySelectorAll('.capability-card').forEach(card=>{card.hidden=el.value!=='all'&&el.value!==card.dataset.scope;});return;}
        if(el.matches('[data-list-filter]')){
          const view=lists.get(host.state.scene);view.query=el.value;view.page=1;host.refresh();document.querySelector('[data-list-filter]').focus();return;
        }
        if(el.matches('[name=band]')){
          const rat=BAND_RATS.find(r=>r.id===bandLock.rat),sel=bandLock.sel.get(rat.id);
          if(el.checked)sel.add(Number(el.value));else sel.delete(Number(el.value));
          el.closest('.band-chip').classList.toggle('is-on',el.checked);
          document.querySelector('[data-product="band-unlock"]').disabled=!sel.size;
          return;
        }
        if(el.matches('[data-calib-input]')){syncCalib();if(document.querySelector('[data-feedback="network:calib"].ok'))ui.clear('network:calib');return;}
        if(el.dataset.pref){
          // 5.5 第 1 条：本地偏好改动即生效，没有保存按钮。
          const f=find('settings'),v=init(f).values;v[el.dataset.pref]=el.value;drafts.get('settings')[el.dataset.pref]=el.value;
          host.preferences({[el.dataset.pref]:el.value});if(el.dataset.pref==='locale'){host.refresh();document.querySelector('[data-pref=locale]')?.focus();}return;
        }
        if(el.dataset.taskField){
          const form=el.closest('[data-task-form]'),f=find(form?.dataset.taskForm||host.state.scene),x=f.fields.find(x=>x.id===el.dataset.taskField);
          const inSheet=!!form?.hasAttribute('data-sheet'),d=inSheet?sheet.values:drafts.get(f.scene);
          d[x.id]=x.type==='boolean'?el.checked:x.type==='number'&&el.value!==''?Number(el.value):el.value;
          if(x.type==='boolean'&&el.nextElementSibling)el.nextElementSibling.textContent=ui.stateText(el.checked);
          const field=el.closest('.task-field');if(field){el.removeAttribute('aria-invalid');const err=field.querySelector('.field-error');if(err){err.hidden=true;err.textContent='';}}
          if(f.fields.some(y=>y.when&&x.id in y.when)){const id=el.id;if(inSheet)redrawSheet(id);else{host.refresh();document.getElementById(id)?.focus();}return;}
          if(form)syncForm(form);
          const fb=inSheet?'sheet':f.scene+':form';
          if(document.querySelector('[data-feedback="'+fb+'"].ok'))ui.clear(fb);
        }
        if(el.matches('[data-task-form] [name=password]'))syncAuthSubmit();
      }
      function submit(event){
        if(v3.submit(event))return true;
        const form=event.target,f=find(form.dataset?.taskForm||host.state.scene);
        if(form.hasAttribute('data-terminal-form')){
          event.preventDefault();const cmd=document.querySelector('#terminal-command').value.trim();const out=document.querySelector('.terminal-output');
          out.textContent+='\n> '+cmd+'\n'+(cmd==='help'?'Example commands: help, status.':cmd==='status'?'Simulated: local UI only; device link absent.':'Input recorded as plain text; nothing executed.');
          return true;
        }
        if(form.hasAttribute?.('data-calib-form')){event.preventDefault();submitCalib(form);return true;}
        if(form.hasAttribute?.('data-access-add')){event.preventDefault();submitAccess(form);return true;}
        if(form.hasAttribute?.('data-pin-form')){event.preventDefault();submitPin(form);return true;}
        if(form.dataset.taskForm){event.preventDefault();if(form.hasAttribute('data-sheet'))submitSheet(f,form);else submitPage(f,form);return true;}
        return false;
      }
      async function leave(next){
        if(!dirty())return next();
        const f=find(host.state.scene),labels=f.scene==='sms'?[label(f,'body')]:dirtyKeys(f).map(k=>label(f,k));
        if(!await ui.discardConfirm(pair(f.scene==='sms'?['发送短信','Send SMS']:f.title),labels))return;
        drafts.set(f.scene,fresh(f));ui.clear(f.scene+':form');
        next();
      }
      let originals=new WeakMap();
      function originalsWipe(){originals=new WeakMap();}
      // 字典异步到达后要清掉「已翻译」缓存，否则首轮以空字典写入的中文会被当作最新值而不再重译。
      let lastDictionary=null;
      function localize(root=document){
        const D=getDict();if(D!==lastDictionary){lastDictionary=D;if(Object.keys(D).length)originalsWipe();}
        // 统一走共享字典（2026-11-30）：整段查表 + 「 · 」分段；不再有本地词表。
        // [data-user] 用户内容不译（合成示例行带 [data-sample] 除外），由下方 walker 保证。
        const text=window.PinnI18nText.create(getDict);
        const translate=value=>en()?text(value):value;
        const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n;
        while((n=walker.nextNode())){
          if(n.parentElement?.closest('script,style,textarea,pre,.feedback,#conn-bar'))continue;
          // [data-user] 是用户内容（名称、备注、正文），不翻译；只有合成示例行带 [data-sample] 才翻译。
          if(n.parentElement?.closest('[data-user]')&&!n.parentElement.closest('[data-sample]'))continue;
          let saved=originals.get(n);
          // 无记录时：若当前值仍是中文且不是已译结果，则原文=当前值。
          if(!saved||saved.last!==n.nodeValue)saved={source:n.nodeValue,last:null};
          // 新插入的节点若仍是中文（数据后到的重绘），一律按原文重译。
          if(en()&&saved.last===n.nodeValue&&/[\u3400-\u9fff]/.test(n.nodeValue))saved={source:n.nodeValue,last:null};
          const desired=translate(saved.source);
          saved.last=desired;originals.set(n,saved);
          if(n.nodeValue!==desired)n.nodeValue=desired;
        }
        root.querySelectorAll?.('[aria-label],[title],[placeholder]').forEach(el=>{
          for(const attr of ['aria-label','title','placeholder'])if(el.hasAttribute(attr)){
            let map=originals.get(el);if(!map){map={};originals.set(el,map);}
            const current=el.getAttribute(attr);
            if(!map[attr]||map[attr].last!==current)map[attr]={source:current,last:null};
            map[attr].last=translate(map[attr].source);el.setAttribute(attr,map[attr].last);
          }
        });
        document.documentElement.lang=host.state.locale;
      }
      function closed(kind){if(kind.startsWith('sheet:'))sheet=null;}
      // 退出登录时清空草稿，但勾选过“记住口令”时保留那份值供下次登录预填。
      function resetAuthDraft(){
        const d=drafts.get('auth');if(!d)return;
        d.password=host.rememberPassword.on?host.rememberPassword.value:'';
      }
      return {v3,all,find,visible,nav,sectionNavigation,sectionOf,sceneForHash,contextFor,destination,switchRow,resetAuthDraft,title:id=>{const f=find(id);if(!f)return id;return pair(f.scene==='overview'?f.title:f.page_title);},render,click,input,submit,dirty,leave,localize,t,pair,closed,after,sync,sheetGuard,pinReset,
        resetSelection:()=>{sheet=null;},
        bindCore:()=>{
          document.querySelectorAll('[data-fold]').forEach(el=>el.dataset.audit=window.PinnCatalog.bindings[el.dataset.fold]||'unregistered.'+el.dataset.fold);
          const f=find('wifi');document.querySelectorAll('#wifi-form [name]').forEach(el=>el.dataset.audit=f.fields.find(x=>x.id===el.name)?.binding||el.dataset.audit||'unregistered.wifi.'+el.name);
        }};
    }
  };
})();
