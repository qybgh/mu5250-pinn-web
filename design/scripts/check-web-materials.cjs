#!/usr/bin/env node
// Local, isolated design QA. No router, credentials, or device API is used.
// NODE_PATH must provide playwright, @axe-core/playwright and pngjs.
const { chromium, webkit } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');
const { PNG } = require('pngjs');
const fs = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const ROOT = path.resolve(__dirname, '../prototype/web-materials');
const OUT = path.resolve(process.env.PINN_MATERIALS_OUTPUT || path.join(__dirname, '../build/web-materials'));
const chromePath = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const { handler } = require('./preview-web-materials.cjs');
const report = { browsers:{}, views:[], radioViews:[], firstFold:[], interactions:[], contrast:[], refraction:[], externalRequests:[], iphoneHardwareTested:false };
let server, browser;
const lum = rgb => {
  const c = rgb.map(v => {v/=255; return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});
  return c[0]*.2126+c[1]*.7152+c[2]*.0722;
};
const ratio = (a,b) => (Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
async function ready(page) {
  await page.waitForFunction(() => document.querySelector('#preview').dataset.ready === 'true');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(120); // one-shot optical map rebuild, not animation settling
}
async function open(page, base, args={}) {
  const q = new URLSearchParams({material:'B',theme:'light',scene:'overview',focus:'0',...args});
  await page.goto(base+'/?'+q);
  await ready(page);
}
async function overflow(page) {
  return page.evaluate(() => {
    const p=document.querySelector('#preview'), main=document.querySelector('main');
    return {outer:document.documentElement.scrollWidth>innerWidth+1,preview:p.scrollWidth>p.clientWidth+1,main:main.scrollWidth>main.clientWidth+1};
  });
}
async function firstFold(page,meta) {
  const measured=await page.evaluate(()=>{
    const preview=document.querySelector('#preview'),nav=document.querySelector('.app-topbar');
    const navBottom=nav.getBoundingClientRect().bottom,clipBottom=Math.min(innerHeight,preview.getBoundingClientRect().bottom);
    const entries=[...document.querySelectorAll('[data-fold]')].map(e=>{
      const r=e.getBoundingClientRect(),s=getComputedStyle(e);
      return {key:e.dataset.fold,top:r.top,bottom:r.bottom,visible:r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'&&s.opacity!=='0',fits:r.top>=navBottom-.5&&r.bottom<=clipBottom-4};
    });
    const clipped=[...document.querySelectorAll('[data-fold] .metric-number,[data-fold] strong,[data-fold] dd')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.closest('[data-fold]').dataset.fold);
    return {viewport:[innerWidth,innerHeight],previewHeight:preview.getBoundingClientRect().height,scroll:[scrollY,preview.scrollTop],navBottom,entries,clipped,hero:!!document.querySelector('main .page-heading')};
  });
  const expected=['connection','rsrp','rsrq','noise','aggregation','download','upload','battery','clients','temperature','cpu','memory','uptime','day','month','remaining'];
  assert.deepEqual(measured.entries.map(e=>e.key).sort(),expected.slice().sort(),'missing overview core metrics');
  assert(measured.previewHeight<=measured.viewport[1]+1,'a taller preview is not a real first viewport');
  assert(measured.scroll.every(v=>v===0),'first fold was evaluated after scrolling');
  assert(!measured.hero,'overview still has a redundant hero heading');
  assert(measured.entries.every(e=>e.visible&&e.fits),JSON.stringify({meta,measured}));
  assert.deepEqual(measured.clipped,[],'core value clipped inside its own slot');
  report.firstFold.push({...meta,viewport:measured.viewport,coreGroups:expected.length,lastBottom:Math.round(Math.max(...measured.entries.map(e=>e.bottom))),allVisible:true});
}
async function audit(page, label) {
  const bad=(await new AxeBuilder({page}).analyze()).violations.filter(v=>['serious','critical'].includes(v.impact));
  assert.equal(bad.length,0,JSON.stringify({label,axe:bad.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))}));
}
async function controls(page) {
  const small = await page.evaluate(() => [...document.querySelectorAll('button,input,select,summary,a[href]')].filter(e=>{
    if(e.closest('.lab-footer')||e.classList.contains('skip-link')||e.closest('[hidden]'))return false;
    const s=getComputedStyle(e),r=e.getBoundingClientRect();
    if(s.visibility==='hidden'||s.display==='none'||!r.width||!r.height)return false;
    if(e.matches('input[type=checkbox]'))return false; // label hit target is checked separately
    return r.width<43.5||r.height<43.5;
  }).map(e=>({tag:e.tagName,text:e.textContent.trim().slice(0,28),width:e.getBoundingClientRect().width,height:e.getBoundingClientRect().height})));
  assert.deepEqual(small,[],JSON.stringify(small));
}
async function modalVisible(page, sel='#overlay') {
  await page.locator(sel).waitFor({state:'visible'});
  const r=await page.locator(sel).boundingBox(), vp=page.viewportSize();
  assert(r && r.x>=0 && r.y>=0 && r.x+r.width<=vp.width+1 && r.y+r.height<=vp.height+1,'dialog outside viewport');
}
async function closeModal(page, sel='#overlay') {
  await page.keyboard.press('Escape');
  await page.locator(sel).waitFor({state:'hidden'});
}
async function interactions(page,base,engine) {
  await page.setViewportSize({width:390,height:844});
  await open(page,base);
  await page.getByRole('button',{name:'进入独立预览'}).click();
  assert(await page.locator('body').evaluate(e=>e.classList.contains('focus-preview')));
  await page.getByRole('button',{name:'打开评审工具'}).click();
  assert(await page.locator('.lab-controls').isVisible());
  const menu=page.getByRole('button',{name:'打开主菜单'});
  await menu.click();await modalVisible(page);
  for(const key of ['Tab','Shift+Tab'])for(let i=0;i<9;i++){
    await page.keyboard.press(key);
    assert(await page.evaluate(()=>document.querySelector('#overlay').contains(document.activeElement)),'focus escaped dialog');
  }
  await closeModal(page);assert(await menu.evaluate(e=>e===document.activeElement),'focus did not return to menu');
  await menu.click();await page.goBack();await page.locator('#overlay').waitFor({state:'hidden'});
  await menu.click();await page.locator('#overlay').getByRole('button',{name:'无线网络',exact:true}).click();await ready(page);
  assert.match(await page.locator('h1').textContent(),/^无线网络( · .+)?$/);
  await page.goBack();await ready(page);assert.equal(await page.locator('h1').textContent(),'网络概览');
  await page.goForward();await ready(page);assert.match(await page.locator('h1').textContent(),/^无线网络( · .+)?$/);
  // PRODUCT 5.5 第 12 条：认证后直接显示名称、地址等业务值，不提供“显示”开关。
  assert.equal(await page.locator('#wifi-name').inputValue(),'PINN-DEMO');
  await page.locator('#wifi-name').fill('示例新网络');
  await page.getByRole('button',{name:'关于信道'}).click();await modalVisible(page);await closeModal(page);
  assert.equal(await page.locator('#wifi-name').inputValue(),'示例新网络');
  await page.locator('summary').click();
  await page.getByRole('checkbox',{name:'终端隔离'}).check();
  // PRODUCT 5.1「断连提示」：应用到确认弹窗，失败或不一致原位显示，不自动重发。
  await page.locator('#wifi-submit').click();await modalVisible(page,'#confirm-dialog');await audit(page,engine+' confirm');
  await page.screenshot({path:path.join(OUT,engine+'-B-light-confirm-390.png'),animations:'disabled'});
  assert((await page.locator('#confirm-dialog').innerText()).includes('示例新网络'));
  assert.equal(await page.locator('#confirm-dialog b:not([aria-hidden])').count(),0,'user text must not become markup');
  await page.locator('#confirm-dialog [data-confirm-ok]').click();
  await page.waitForFunction(()=>/正在重启|已保存/.test(document.querySelector('[data-feedback="wifi:form"]')?.textContent||''));
  assert(await page.locator('#conn-bar').isVisible(),'a Wi-Fi restart shows the reconnect banner');
  await page.waitForFunction(()=>document.querySelector('[data-feedback="wifi:form"]')?.classList.contains('ok'));
  assert.equal(await page.locator('#wifi-name').inputValue(),'示例新网络');
  await page.locator('#outcome').selectOption('unknown');
  await page.locator('#wifi-name').fill('<b>不能成为HTML</b>');
  await page.locator('#wifi-submit').click();
  const changes=page.locator('#confirm-dialog .change-list').innerText();
  assert((await changes).includes('<b>不能成为HTML</b>'),'confirmation shows the exact old → new value');
  assert.equal(await page.locator('#confirm-dialog b:not([aria-hidden])').count(),0,'escaped input stays text inside the confirmation');
  await page.locator('#confirm-dialog [data-confirm-ok]').click();
  await page.waitForFunction(()=>document.querySelector('[data-feedback="wifi:form"]')?.classList.contains('unknown'));
  assert.equal(await page.locator('#transaction:visible').count(),0,'unknown results stay in place, not in a transaction bar');
  assert.deepEqual(await page.locator('[data-feedback="wifi:form"] button').allInnerTexts(),['刷新核对']);
  await page.locator('[data-feedback="wifi:form"] button').click();
  await page.waitForFunction(()=>document.querySelector('[data-feedback="wifi:form"]')?.classList.contains('ok'));
  await page.locator('#state').selectOption('readonly');await ready(page);
  assert(await page.locator('#wifi-submit').isDisabled());
  await page.locator('#state').selectOption('error');await ready(page);
  assert((await page.locator('main').innerText()).includes('暂时无法读取'));
  await page.locator('.error-panel').getByRole('button',{name:'重新读取'}).first().click();await ready(page);
  await page.locator('#state').selectOption('offline');await ready(page);
  assert((await page.locator('main').innerText()).includes('上次示例读数'));
  assert(await page.locator('#wifi-submit').isDisabled());
  await page.locator('#state').selectOption('normal');await ready(page);
  await page.getByRole('button',{name:'搜索页面与终端',exact:true}).click();await modalVisible(page);
  await page.getByRole('searchbox',{name:'搜索页面与终端',exact:true}).fill('不可能命中');
  assert((await page.locator('#search-results').innerText()).includes('没有匹配结果'));
  await page.getByRole('searchbox',{name:'搜索页面与终端',exact:true}).fill('终端 02');
  await page.locator('.search-result').click();
  assert.equal(await page.locator('#dialog-title').textContent(),'示例手机');
  // PRODUCT 5.5 第 12 条：认证后直接显示地址与完整 MAC，不做匿名或“显示”开关。
  assert((await page.locator('#overlay').innerText()).includes('192.0.2.22'));
  assert((await page.locator('#overlay').innerText()).includes('02:00:5E:10:00:02'));
  await closeModal(page);
  await open(page,base,{material:'C',scene:'wifi',noBlur:'1',reduced:'1'});
  await page.locator('#wifi-name').fill('示例新网络');
  await page.locator('#wifi-submit').click();await modalVisible(page,'#confirm-dialog');await closeModal(page,'#confirm-dialog');
  await page.emulateMedia({reducedMotion:'reduce'});
  await open(page,base,{material:'C'});
  await page.getByRole('button',{name:'打开主菜单'}).click();await closeModal(page);
  assert.equal(await page.evaluate(()=>document.getAnimations().filter(a=>a.playState==='running').length),0);
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.reload();await ready(page);
  assert.deepEqual(await page.evaluate(()=>({local:localStorage.length,session:sessionStorage.length})),{local:0,session:0});
  const external=report.externalRequests.filter(r=>r.engine===engine);assert.equal(external.length,0,JSON.stringify(external));
  await page.setViewportSize({width:1440,height:900});
  await open(page,base,{scene:'wifi',theme:'dark'});
  await page.locator('#wifi-name').fill('示例新网络');
  await page.locator('#wifi-submit').click();await modalVisible(page,'#confirm-dialog');
  await page.screenshot({path:path.join(OUT,engine+'-B-dark-confirm-1440.png'),animations:'disabled'});await closeModal(page);
  report.interactions.push({engine,menu:true,focusReturn:true,back:true,help:true,advanced:true,confirm:true,unknownWithoutResubmit:true,readonly:true,offline:true,errorRecovery:true,search:true,privacy:true,escapedInput:true,fallbackFlow:true,idleAnimations:0});
}
async function materialPixels(page,base,engine) {
  await page.setViewportSize({width:1440,height:1000});
  const captures={};
  for(const theme of ['light','dark'])for(const material of ['A','B','C']){
    await open(page,base,{material,theme});
    // Sample the true composited backdrop by temporarily hiding glyph colour.
    // This touches only the test page, never source or screenshot deliverables.
    const text=await page.locator('.metric-note:not(:empty)').first().evaluate(e=>({color:getComputedStyle(e).color,rect:(()=>{const r=e.getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height};})()}));
    const style=await page.addStyleTag({content:'.metric-note{color:transparent!important}'});
    const png=PNG.sync.read(await page.screenshot());await style.evaluate(e=>e.remove());
    const rgb=text.color.match(/[\d.]+/g).slice(0,3).map(Number);
    let min=100;
    for(let y=Math.ceil(text.rect.y);y<text.rect.y+text.rect.height;y+=2)for(let x=Math.ceil(text.rect.x);x<text.rect.x+text.rect.width;x+=4){
      const i=(y*png.width+x)*4;min=Math.min(min,ratio(rgb,[png.data[i],png.data[i+1],png.data[i+2]]));
    }
    assert(min>=4.5,engine+' '+theme+' '+material+' rendered small text contrast '+min);
    report.contrast.push({engine,theme,material,metricNoteMinimum:Number(min.toFixed(2))});
    if(theme==='light')captures[material]=PNG.sync.read(await page.locator('.app-topbar').screenshot());
  }
  const diff=(a,b)=>{let sum=0,n=Math.min(a.data.length,b.data.length);for(let i=0;i<n;i+=4)sum+=Math.abs(a.data[i]-b.data[i])+Math.abs(a.data[i+1]-b.data[i+1])+Math.abs(a.data[i+2]-b.data[i+2]);return sum/(n/4*3);};
  const ab=diff(captures.A,captures.B),bc=diff(captures.B,captures.C);
  assert(ab>1,engine+' A/B material difference is not visible');
  if(engine==='chrome')assert(bc>.2,'Chromium B/C optical enhancement has no pixel effect');
  if(engine==='webkit')assert(bc<.5,'WebKit C should match the B frosted fallback');
  let displacement=null;
  if(engine==='chrome'){
    await open(page,base,{material:'C',theme:'light'});
    const active=PNG.sync.read(await page.locator('.app-topbar').screenshot());
    await page.evaluate(()=>document.querySelectorAll('feDisplacementMap').forEach(e=>e.setAttribute('scale','0')));
    await page.waitForTimeout(80);
    const neutral=PNG.sync.read(await page.locator('.app-topbar').screenshot());
    displacement=diff(active,neutral);
    assert(displacement>.02,'SVG displacement is not visibly affecting the backdrop');
  }
  report.refraction.push({engine,abMeanPixelDelta:Number(ab.toFixed(3)),bcMeanPixelDelta:Number(bc.toFixed(3)),displacementMeanPixelDelta:displacement===null?null:Number(displacement.toFixed(3)),mode:await page.locator('#engine-status').innerText()});
}
(async()=>{
  await fs.mkdir(OUT,{recursive:true});
  server=http.createServer(handler(OUT));
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port;
  for(const engine of ['chrome','webkit']){
    browser=engine==='chrome'?await chromium.launch({executablePath:chromePath}):await webkit.launch();
    report.browsers[engine]=browser.version();
    const context=await browser.newContext({deviceScaleFactor:1});
    await context.route('**/*',route=>{const url=route.request().url();if(url.startsWith(base+'/')||url.startsWith('data:'))return route.continue();report.externalRequests.push({engine,url});return route.abort();});
    const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
    await interactions(page,base,engine);
    console.log(engine+': material interactions passed');
    for(const material of ['A','B','C'])for(const theme of ['light','dark'])for(const [width,height]of [[360,800],[390,844],[768,1024],[1440,900]])for(const scene of ['overview','wifi']){
      await page.setViewportSize({width,height});await open(page,base,{material,theme,scene,focus:'1'});
      const flow=await overflow(page);assert(!Object.values(flow).some(Boolean),JSON.stringify({engine,material,theme,width,scene,flow}));
      await controls(page);
      if(scene==='overview')await firstFold(page,{engine,material,theme,radio:'sa'});
      if(width===390||width===1440){
        const name=engine+'-'+material+'-'+theme+'-'+scene+'-'+width+'.png';
        // Full app-frame output is independent of the review toolbar height.
        await page.locator('#preview').screenshot({path:path.join(OUT,name),animations:'disabled'});
      }
      if(['A','B'].includes(material)&&(width===390||width===1440))await audit(page,[engine,material,theme,width,scene].join('/'));
      report.views.push({engine,material,theme,width,height,scene,overflow:false});
    }
    await page.goto(base+'/');await ready(page);
    assert.equal(await page.locator('#preview').getAttribute('data-material'),'A');
    for(const radio of ['sa','nsa','lte','idle','interference','missing'])for(const [width,height]of [[360,800],[390,844],[768,1024],[1440,900]]){
      await page.setViewportSize({width,height});await open(page,base,{material:'A',radio,focus:'1'});
      assert(!Object.values(await overflow(page)).some(Boolean),engine+' '+radio+' radio overflow');
      const cramped=await page.locator('.radio-metric strong').evaluateAll(es=>es.some(e=>e.scrollWidth>e.clientWidth+1));
      assert(!cramped,engine+' '+radio+' metric value overlaps another metric');
      const card=page.locator('.signal-summary');
      await firstFold(page,{engine,material:'A',theme:'light',radio});
      assert(await card.getByText('RSRP',{exact:true}).count());
      const text=await card.innerText();
      assert(!/PCI\s+\d|ARFCN\s+\d/.test(text));
      if(radio==='nsa')assert(text.includes('双连接')&&text.includes('LTE 40 MHz + NR 100 MHz'));
      if(radio==='idle')assert(text.includes('待调度')&&!text.includes('160 MHz'));
      if(radio==='missing')assert(text.includes('未上报')&&!text.includes('未观察到活动 CA'));
      if(radio==='interference')assert.equal(await page.locator('.radio-assessment').getAttribute('data-radio-tone'),'warn');
      // 概览页不再提供“载波详情”弹窗；载波只在“蜂窝上网 · 连接”内联展示（2026-11-26 用户决定）。
      assert.equal(await page.locator('.signal-summary [data-open=carriers]').count(),0,'overview no longer opens the carrier dialog');
      if(radio==='sa'&&width===390)await audit(page,engine+' mobile radio card');
      report.radioViews.push({engine,radio,width,overflow:false});
    }
    for(const [width,height]of [[360,640],[390,640]]){
      await page.setViewportSize({width,height});await open(page,base,{material:'A',focus:'1'});
      await firstFold(page,{engine,material:'A',theme:'light',radio:'sa',shortViewport:true});
      assert(!await page.locator('.topology-disclosure').evaluate(e=>e.open),'mobile topology must be collapsed initially');
      await page.locator('.topology-disclosure>summary').click();
      assert(await page.locator('.topology-disclosure').evaluate(e=>e.open),'topology cannot be expanded');
      await page.locator('.topology-disclosure>summary').click();
      await page.evaluate(()=>document.querySelector('#preview').scrollTop=0);
      await page.screenshot({path:path.join(OUT,engine+'-A-light-overview-'+width+'x'+height+'.png'),animations:'disabled'});
    }
    await materialPixels(page,base,engine);
    assert.deepEqual(errors,[]);await browser.close();browser=null;
    console.log(engine+': views, interactions, rendered contrast and material pixels passed');
  }
  report.passed=true;await fs.writeFile(path.join(OUT,'report.json'),JSON.stringify(report,null,2)+'\n');
  const shots=(await fs.readdir(OUT)).filter(n=>/^(chrome|webkit)-[ABC]-(light|dark)-(overview|wifi|confirm)-(390|1440|360x640|390x640)\.png$/.test(n)).sort();
  const gallery='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PINN 材质原型截图</title><style>body{margin:32px;background:#eef1f5;color:#183443;font:15px/1.7 system-ui}h1{font-size:26px}nav{display:flex;gap:20px;flex-wrap:wrap}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:24px}figure{margin:0;padding:16px;background:white;border-radius:14px}img{width:100%;height:360px;object-fit:contain;object-position:top}a{color:#006877}figcaption{font-size:12px;overflow-wrap:anywhere}</style><h1>PINN / 玻璃材质比较</h1><p>匿名设计原型，不是设备实拍。Chrome 与桌面 WebKit；尚未验证真实 iPhone。</p><nav><a href="/" id="prototype-link">返回可交互原型</a><a href="report.json">机器验证报告</a></nav><p>文件名：浏览器－方案－主题－场景－视口宽度。点击查看原图。</p><section>'+shots.map(n=>'<figure><a href="'+n+'"><img loading="lazy" src="'+n+'" alt="'+n+'"></a><figcaption>'+n+'</figcaption></figure>').join('')+'</section><script>document.getElementById("prototype-link").href=location.protocol==="file:"?"../../prototype/web-materials/index.html":"/";</script></html>';
  await fs.writeFile(path.join(OUT,'gallery.html'),gallery);
  console.log(JSON.stringify({passed:true,views:report.views.length,radioViews:report.radioViews.length,firstFold:report.firstFold.length,contrast:report.contrast,refraction:report.refraction,output:OUT}));
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve));});
