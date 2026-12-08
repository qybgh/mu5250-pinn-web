#!/usr/bin/env node
const {chromium,webkit}=require('playwright'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const {handler}=require('./preview-web-materials.cjs');
let server,browser;const report={engines:[],external:[],human_review:'pending'};
(async()=>{
 server=http.createServer(handler());await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 for(const engine of ['chrome','webkit']){
  browser=engine==='chrome'?await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'}):await webkit.launch();const ctx=await browser.newContext({viewport:{width:1440,height:900}}),p=await ctx.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));await ctx.route('**/*',r=>{if(r.request().url().startsWith(base+'/'))return r.continue();report.external.push(r.request().url());return r.abort();});
  const ready=()=>p.waitForFunction(()=>document.querySelector('#preview').dataset.ready==='true');
  const open=async(scene='overview',scope='target')=>{await p.goto(base+'/?'+new URLSearchParams({scene,scope,focus:'1',material:'A'}));await ready();};
  const close=async()=>{await p.keyboard.press('Escape');await p.locator('#overlay').waitFor({state:'hidden'});};
  await open();assert.equal(await p.locator('#product-navigation [data-destination]').count(),12);assert.equal(await p.locator('#product-navigation [data-nav-group]').count(),3);
  await p.locator('#product-navigation [data-destination=messages]').click();await ready();await p.locator('.section-navigation [data-route=forwarding]').click();await ready();
  assert.equal(await p.locator('h1').textContent(),'消息 · 转发');assert.equal(await p.locator('#product-navigation [aria-current=page]').getAttribute('data-destination'),'messages');
  await p.locator('[name=method]').selectOption('smtp');assert.equal(await p.locator('[name=destination]').count(),0);assert(await p.locator('[name=smtp_host]').isVisible());assert.equal(await p.locator('[name=smtp_port] option').count(),2);
  // 统一开关契约（PRODUCT 5.5 第 2 条）：enabled 是点击即生效的 role=switch，不在表单内。
  const enableSwitch=p.locator('[data-switch-key="forwarding:enabled"]');
  assert.equal(await enableSwitch.getAttribute('role'),'switch');
  assert.equal(await p.locator('[data-task-form] [name=enabled]').count(),0,'enabled must not be a form checkbox');
  if(await enableSwitch.getAttribute('aria-checked')!=='true'){await enableSwitch.click();await p.waitForFunction(()=>document.querySelector('[data-switch-key="forwarding:enabled"]').getAttribute('aria-checked')==='true');await p.locator('[data-feedback="forwarding:enabled"].ok').waitFor();}
  await p.locator('[data-task-form] [type=submit]').click();assert((await p.locator('.field-error:not([hidden])').allInnerTexts()).join(' ').includes('口令'),'missing SMTP password must fail inline at the field');await p.locator('[name=smtp_password]').fill('fictional-token');
  await p.locator('[data-product=forward-test]').click();await p.locator('#forward-sample').fill('一条广告样例');await p.locator('[data-product=forward-evaluate]').click();assert((await p.locator('#overlay').innerText()).includes('已过滤'));await close();
  await p.locator('[data-task-form] [type=submit]').click();assert(!(await p.locator('#overlay').innerText()).includes('fictional-token'));await p.locator('[data-feedback="forwarding:form"].ok').waitFor();assert.equal(await p.locator('[name=smtp_password]').inputValue(),'');assert(!await p.locator('#overlay').isVisible());assert(await p.locator('[data-task-form] [type=submit]').isDisabled(),'no changes after saving: submit stays disabled, so a saved credential never has to be re-entered');
  await open('lan');await p.locator('[name=start]').fill('192.0.2.1');await p.locator('[type=submit]').click();assert((await p.locator('.field-error:not([hidden])').allInnerTexts()).join(' ').includes('网关'));
  await p.locator('[name=start]').fill('192.0.2.100');await p.locator('[name=address]').fill('192.0.2.2');await p.locator('[type=submit]').click();
  assert(await p.locator('#confirm-dialog').isVisible(),'address change is a disconnect-notice write: confirm first');
  assert((await p.locator('#confirm-dialog').innerText()).includes('http://192.0.2.2/'),'confirmation names the new admin address');
  await p.locator('#confirm-dialog [data-confirm-ok]').click();await p.locator('#confirm-dialog').waitFor({state:'hidden'});
  await p.waitForFunction(()=>/http:\/\/192\.0\.2\.2\//.test(document.querySelector('[data-feedback="lan:form"]')?.textContent||''));
  // 首版不做访客网络（2026-11-25 用户决定）：分区选项卡与开关都不应再出现。
  await open('wifi');
  assert.equal(await p.locator('.section-tabs [data-section=guest]').count(),0,'guest section is out of the first release');
  assert.equal(await p.locator('[data-switch-key="guest:enabled"]').count(),0);
  const steering=p.locator('[data-switch-key="wifi:band_steering"]');
  assert.equal(await steering.getAttribute('role'),'switch','band merge is a switch, not a form checkbox');
  assert.equal(await p.locator('#wifi-coverage').count(),1,'coverage select lives in the same switch card');
  // 一页一张开关卡（2026-11-25 用户决定）：总开关、多频合一、NFC 配网、发射功率在同一张卡，顺序固定。
  assert.equal(await p.locator('main .switch-card').count(),1,'each page has exactly one switch card');
  assert.deepEqual(await p.locator('.wifi-switches .switch-row').evaluateAll(es=>es.map(e=>e.dataset.audit)),['action.wifi.radio.set','action.wifi.band_steering.set','action.wifi.nfc.set','action.wifi.coverage.set'],'NFC onboarding sits before transmit power in the Wi-Fi card and is writable');
  assert.equal(await p.locator('.section-tabs [data-section=display] [data-route=nfc]').count(),0);
  // 单字段设置即时提交（2026-11-25 用户决定）：网络制式在开关卡里、不随表单保存。
  await open('cellular');
  assert.equal(await p.locator('main .switch-card').count(),1);
  assert.equal(await p.locator('[data-switch-select="cellular:mode"]').count(),1,'network mode is a single-field immediate select');
  assert.equal(await p.locator('[data-task-form] [name=mode]').count(),0);
  assert.equal(await p.locator('[data-task-form] [type=submit]').count(),0,'no save button once switches and single fields leave the form');
  // 载波明细内联在“当前观测”与开关卡之间（2026-11-26 用户反馈）。
  const stack=await p.locator('.task-page-stack').evaluate(e=>[...e.children].map(c=>c.classList.contains('carrier-card')?'carriers':c.classList.contains('switch-card')?'switches':c.className.split(' ')[0]));
  assert.notEqual(stack.indexOf('carriers'),-1,'cellular shows the carrier detail card');
  assert(stack.indexOf('carriers')<stack.indexOf('switches'),'carrier detail sits before the switch card');
  assert((await p.locator('.carrier-card').innerText()).includes('主载波'),'carrier card lists roles');
  // 移动数据排第一（2026-11-25 用户反馈）。
  assert.deepEqual(await p.locator('main .switch-card .switch-row').evaluateAll(es=>es.map(e=>e.dataset.audit)),['planned.cellular.data_enabled','planned.cellular.mode','planned.cellular.roaming'],'mobile data comes first');
  // 顶栏语言切换与侧栏退出登录（2026-11-26 用户反馈）。
  await open('overview');
  const locale=p.locator('[data-locale-toggle]');
  assert.equal(await locale.innerText(),'EN','locale toggle shows the target language');
  await locale.click();await ready();
  assert.equal(await locale.innerText(),'中');
  assert.match(await p.locator('h1').innerText(),/Overview/,'switching to English re-renders the page');
  await locale.click();await ready();
  assert.equal(await locale.innerText(),'EN');
  assert.equal(await p.locator('[data-signout]').count(),1,'sidebar bottom carries the sign-out button');
  await p.locator('[data-signout]').click();
  assert(await p.locator('#confirm-dialog').isVisible(),'signing out asks first');
  await p.locator('#confirm-dialog [data-confirm-ok]').click();
  await p.waitForFunction(()=>document.querySelector('#preview').dataset.scene==='auth',null,{timeout:8000});
  await ready();
  assert.equal(await p.evaluate(()=>document.querySelector('#preview').dataset.scene),'auth','sign-out returns to the login page');
  // 登录页独立全屏：没有侧栏与顶栏，只要求口令，可记住。
  assert.equal(await p.locator('.sidebar').isVisible(),false,'login page hides the sidebar');
  assert.equal(await p.locator('.app-topbar').isVisible(),false,'login page hides the topbar');
  assert.equal(await p.locator('[data-task-form=auth] [name=username]').count(),0,'login asks for the password only');
  assert.equal(await p.locator('[data-auth-remember]').count(),1,'login offers remember password');
  const loginSubmit=p.locator('[data-task-form=auth] [type=submit]');
  assert(await loginSubmit.isDisabled(),'login stays disabled while empty');
  await p.locator('[data-task-form=auth] [name=password]').fill('demo-pass-123');
  await p.locator('[data-auth-remember]').check();
  await loginSubmit.click();
  await p.waitForFunction(()=>document.querySelector('#preview').dataset.scene==='overview',null,{timeout:8000});
  assert.equal(await p.evaluate(()=>document.querySelector('#preview').dataset.scene),'overview','sign-in returns to the overview');
  await p.locator('[data-signout]').click();await p.locator('#confirm-dialog [data-confirm-ok]').click();
  await p.waitForFunction(()=>document.querySelector('#preview').dataset.scene==='auth',null,{timeout:8000});
  await ready();
  assert.equal(await p.locator('[data-task-form=auth] [name=password]').inputValue(),'demo-pass-123','remembered password is prefilled');
  // 终端列表与真实实现同一结构（2026-11-25 用户反馈）：左名称+地址，右状态+接入方式；概览复用同一结构。
  for(const scene of ['clients','overview']){
   await open(scene);
   const row=p.locator('.client-row-button').first();
   assert.equal(await row.count(),1,scene+' list uses the shared row');
   assert.match(await row.locator('.client-label small').innerText(),/^192\.0\.2\./,scene+' row shows the address');
   assert.equal(await row.locator('.client-row-state .client-band').count(),1,scene+' row shows the medium on the right');
  }
  await p.locator('.client-row-button').first().click();
  for(const label of ['IPv6 地址','MAC 地址','接入方式','接入时间'])assert((await p.locator('#overlay').innerText()).includes(label),'client detail must show '+label);
  assert.equal(await p.locator('#overlay').innerText().then(t=>t.includes('终端分组')),false,'client detail drops the group field');
  await close();
  // 访问管理：黑名单/白名单二选一，各维护一份列表（2026-11-25 用户反馈）。
  await open('access');
  const modeButtons=p.locator('[data-product=access-mode]');
  assert.equal(await modeButtons.count(),2);
  // 官方语义（2026-11-25 用户反馈）：默认黑名单；切白名单先确认，并把当前终端自动纳入。
  assert.equal(await p.locator('[data-product=access-mode][data-mode=deny]').getAttribute('aria-pressed'),'true','blocklist is the default');
  await p.locator('[data-product=access-mode][data-mode=allow]').click();
  assert(await p.locator('#confirm-dialog').isVisible(),'switching to the allowlist asks first');
  await p.locator('#confirm-dialog [data-confirm-ok]').click();
  await p.locator('#confirm-dialog').waitFor({state:'hidden'});
  await p.waitForFunction(()=>document.querySelector('[data-product=access-mode][data-mode=allow]')?.getAttribute('aria-pressed')==='true');
  await ready();
  assert((await p.locator('main').innerText()).includes('接入过滤'),'page follows the vendor access-filter name');
  assert(await p.locator('.apn-item').count()>=1,'current clients are added to the allowlist');
  assert.equal(await p.locator('.apn-section-head').innerText().then(t=>t.includes('范围')),false,'no scope is shown: the vendor form has none');
  assert.deepEqual(await p.locator('.apn-item .button').evaluateAll(es=>[...new Set(es.map(e=>e.textContent.trim()))]),['移除'],'row action keeps one generic label');
  // 新增表单与官方一致：主机名 + MAC，可手填；白名单闭环靠这一步（2026-11-26 实机核对）。
  await p.locator('[data-product=access-new]').click();
  assert(await p.locator('#access-name').isVisible(),'add opens the host name field');
  assert(await p.locator('#access-mac').isVisible(),'add opens the MAC field');
  assert.equal(await p.locator('#overlay').innerText().then(t=>t.includes('范围')),false,'add has no scope field, matching the vendor form');
  await p.locator('#access-name').fill('测试终端');
  await p.locator('#access-mac').fill('not-a-mac');
  await p.locator('[data-access-add] [type=submit]').click();
  assert((await p.locator('[data-access-add] .field-error:not([hidden])').allInnerTexts()).join(' ').includes('MAC'),'invalid MAC fails at the field');
  await p.locator('#access-mac').fill('aa:bb:cc:dd:ee:09');
  await p.locator('[data-access-add] [type=submit]').click();
  await p.waitForFunction(()=>[...document.querySelectorAll('.apn-item')].some(el=>el.textContent.includes('aa:bb:cc:dd:ee:09')),null,{timeout:8000});
  assert((await p.locator('.apn-item').allInnerTexts()).join(' ').includes('aa:bb:cc:dd:ee:09'),'manual entry lands in the list');
  // 两个方向的切换都要确认（2026-11-26 用户反馈）。
  await p.locator('[data-product=access-mode][data-mode=deny]').click();
  assert(await p.locator('#confirm-dialog').isVisible(),'switching back to the blocklist asks first');
  await p.locator('#confirm-dialog [data-confirm-cancel]').click();
  assert.equal(await p.locator('[data-product=access-mode][data-mode=allow]').getAttribute('aria-pressed'),'true','cancelling keeps the allowlist');
  // 卡片不得嵌套：APN 面板外面已经有 .apn-card，里面不能再有 panel（2026-11-26 用户反馈）。
  await open('apn');
  assert.equal(await p.locator('.apn-card .panel,.apn-card .task-content').count(),0,'APN must not nest a panel inside .apn-card');
  await open('recovery');await p.locator('[name=cooldown]').fill('5');await p.locator('[type=submit]').click();assert((await p.locator('.field-error:not([hidden])').allInnerTexts()).join(' ').includes('180'));
  await open('forwarding','b29');assert.match(await p.locator('h1').textContent(),/^应用与工具/);assert.equal(await p.locator('#product-navigation [data-destination=automation]').count(),0);
  for(const [destination,scene] of [['cellular','apn'],['wifi','wifi'],['device','charging'],['maintenance','diagnostics']]){await open(scene);assert.equal(await p.locator('#product-navigation [aria-current=page]').getAttribute('data-destination'),destination);}
  await p.setViewportSize({width:390,height:844});await open();await p.locator('[data-open=menu]').click();assert.equal(await p.locator('#overlay [data-destination]').count(),12);await p.locator('#overlay [data-destination=messages]').click();await ready();assert.match(await p.locator('h1').textContent(),/^消息( · .+)?$/);
  assert.deepEqual(errors,[]);report.engines.push({engine,groups:3,destinations:12,channel_fields:true,filter_preview:true,credential_presence:true,dhcp_constraints:true,ap_guard:true,recovery_budget:true,deep_link_ownership:true,mobile_navigation:true});await browser.close();browser=null;
 }
 assert.deepEqual(report.external,[]);report.passed=true;await fs.writeFile(path.resolve(__dirname,'../build/web-products/ia-report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));});
