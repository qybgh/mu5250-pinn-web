#!/usr/bin/env node
// Full task prototype QA. Starts only a temporary loopback asset server.
const {chromium,webkit}=require('playwright');
const {AxeBuilder}=require('@axe-core/playwright');
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http');
const {handler}=require('./preview-web-materials.cjs');
const {createHash}=require('node:crypto');
const ROOT=path.resolve(__dirname,'../..'),OUT=path.join(ROOT,'design/build/web-products');
const chrome=process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let server,browser;
const result={views:[],b29:[],flows:[],errors:[],external:[],human_review:'pending',device_connected:false};
async function fingerprints(){const out={};for(const name of ['index.html','materials.css','overview.css','materials.js','interaction.js','components.js','products.css','products.js','task-model.js','catalog.js','radio.js'])out[name]=createHash('sha256').update(await fs.readFile(path.join(ROOT,'design/prototype/web-materials',name))).digest('hex');return out;}
async function ready(p){await p.waitForFunction(()=>document.querySelector('#preview').dataset.ready==='true');}
async function open(p,base,scene,extra={}){await p.goto(base+'/?'+new URLSearchParams({scene,material:'A',focus:'1',scope:'target',...extra}));await ready(p);}
async function close(p){await p.keyboard.press('Escape');await p.locator('#overlay').waitFor({state:'hidden'});}
async function checkView(p,f,locale,engine,width){
 const layout=await p.evaluate(()=>({doc:document.documentElement.scrollWidth>innerWidth+1,preview:document.querySelector('#preview').scrollWidth>document.querySelector('#preview').clientWidth+1,main:document.querySelector('main').scrollWidth>document.querySelector('main').clientWidth+1}));
 assert(!Object.values(layout).some(Boolean),JSON.stringify({scene:f.scene,locale,engine,width,layout}));
 const h1=(await p.locator('h1').textContent()).trim();
 // 英文模式以共享字典为准（2026-11-30 起原型运行时一律查字典，第二参不再参与渲染）。
 const TITLE=JSON.parse(require('node:fs').readFileSync(path.join(ROOT,'design/web/locales/en.json'),'utf8'));
 const zhTitle=(f.scene==='overview'||f.scene==='wifi'?f.title:f.page_title)[0];
 const base=locale==='en'?(TITLE[zhTitle]||(f.scene==='overview'||f.scene==='wifi'?f.title:f.page_title)[1]||zhTitle):zhTitle;
 assert(h1===base||h1.startsWith(base+' · '),`unexpected page title: ${h1} (base ${base}, scene ${f.scene})`);
 const unbound=await p.locator('main [data-audit]').evaluateAll(es=>es.map(e=>e.dataset.audit).filter(x=>!x||x.startsWith('unregistered.')));
 assert.deepEqual(unbound,[],'unregistered UI binding: '+f.scene);
 result.views.push({scene:f.scene,locale,engine,width});
}
async function flows(p,base,engine){
 p.setDefaultTimeout(9000);
 await p.setViewportSize({width:390,height:844});
 const form=p.locator('main [data-task-form]').first(),submit=form.locator('[type=submit]');
 const confirm=p.locator('#confirm-dialog'),accept=confirm.locator('[data-confirm-ok]');
 const sheet=p.locator('#overlay');
 const outcome=async value=>p.locator('#outcome').evaluate((el,v)=>{el.value=v;},value);
 const feedback=(key,kind)=>p.locator('[data-feedback="'+key+'"].'+kind).first().waitFor();
 await open(p,base,'lan');
 await p.locator('[name=address]').fill('not-an-address');await submit.click();
 await feedback('lan:form','fail');
 await p.locator('[name=address]').fill('192.0.2.2');
 await p.locator('main [data-route=dns]').first().click();
 await confirm.locator('[data-confirm-cancel]').click();
 assert.equal(await p.locator('[name=address]').inputValue(),'192.0.2.2');
 await outcome('fail');await submit.click();await accept.click();await p.locator('[data-feedback="lan:form"].fail').filter({hasText:'地址池'}).waitFor();
 assert.equal(await p.locator('[name=address]').inputValue(),'192.0.2.2');
 await outcome('unknown');await submit.click();await accept.click();await feedback('lan:form','unknown');
 assert.equal(await p.locator('#transaction:visible').count(),0);
 await p.locator('[data-feedback="lan:form"] button').first().click();await feedback('lan:form','ok');
 await p.locator('main [data-route=dns]').first().click();await ready(p);
 await p.goBack();await ready(p);assert.match(await p.locator('h1').textContent(),/^局域网与路由/);
 await open(p,base,'tasks');
 async function newTask(name){
  await p.locator('[data-product=new]').click();await sheet.locator('[name=name]').fill(name);
  await sheet.locator('[type=submit]').click();await feedback('sheet','ok');await close(p);
 }
 await newTask('新任务');assert.equal(await p.locator('.task-row').count(),2);
 await p.locator('[data-list-filter]').fill('不存在的记录');assert(await p.locator('[data-filter-empty]').isVisible());
 await p.locator('[data-list-filter]').fill('');
 await p.locator('[data-product=detail]').last().click();await sheet.locator('[data-product=remove]').click();await accept.click();
 await sheet.waitFor({state:'hidden'});assert.equal(await p.locator('.task-row').count(),1);
 await p.locator('[data-product=detail]').first().click();
 const taskSwitch=sheet.locator('[data-switch-key^="row:tasks:"]').first(),on=await taskSwitch.getAttribute('aria-checked');
 await taskSwitch.click();await p.waitForFunction(v=>document.querySelector('[data-switch-key^="row:tasks:"]').getAttribute('aria-checked')!==v,on);await close(p);
 for(let i=0;i<5;i++)await newTask('分页任务 '+i);
 assert.equal(await p.locator('.task-row').count(),5);await p.locator('[data-product=page][data-step="1"]').click();
 assert.equal(await p.locator('.task-row').count(),1);
 await open(p,base,'update');await p.locator('[name=package]').selectOption('bad-signature');await submit.click();await feedback('update:form','fail');
 await p.locator('[name=package]').selectOption('valid');await p.locator('[name=operation]').selectOption('commit');await submit.click();await feedback('update:form','fail');
 for(const op of ['verify','trial','commit','rollback']){await p.locator('[name=operation]').selectOption(op);await submit.click();await feedback('update:form','ok');}
 await open(p,base,'plugins');await p.locator('[name=package]').selectOption('incompatible');await submit.click();await feedback('plugins:form','fail');
 await open(p,base,'files');await p.locator('[data-product=new]').click();await sheet.locator('[name=name]').fill('../private');
 await sheet.locator('[type=submit]').click();await feedback('sheet','fail');
 await open(p,base,'terminal');await p.locator('#terminal-command').fill('window.__should_not_run = true');await p.locator('[data-terminal-form] button').click();
 assert.equal(await p.evaluate(()=>window.__should_not_run),undefined);assert((await p.locator('.terminal-output').innerText()).includes('nothing executed'));
 await open(p,base,'sms');await p.locator('[name=body]').fill('<img src=x onerror=alert(1)>');await submit.click();await feedback('sms:form','ok');
 assert.equal(await confirm.isVisible(),false);assert.equal(await p.locator('main .task-rows img').count(),0);
 await p.locator('[data-product=detail]').filter({hasText:'匿名示例消息二'}).click();
 const mark=sheet.locator('[data-product=mark-read]');if(await mark.isVisible()){await mark.click();await feedback('sheet','ok');}
 await open(p,base,'tasks',{state:'empty'});await newTask('首个任务');assert.equal(await p.locator('.task-row').count(),1);
 await open(p,base,'lan',{state:'readonly'});assert(await submit.isDisabled());
 await open(p,base,'lan',{state:'missing'});assert.equal(await form.count(),0);
 await open(p,base,'lan',{state:'error'});await p.locator('.error-panel [data-recover]').click();await ready(p);assert(await p.locator('[name=address]').isEnabled());
 await open(p,base,'history');const before=await p.locator('.history-chart').innerText();await p.locator('[data-range=week]').click();assert.notEqual(await p.locator('.history-chart').innerText(),before);
 await open(p,base,'auth');await p.locator('[name=password]').fill('fictional-example');await submit.click();await p.getByRole('heading',{name:'网络概览',exact:true}).waitFor();
 await open(p,base,'settings');await p.locator('[name=current_password]').fill('fictional-current');await p.locator('[name=password]').fill('fictional-new');await p.locator('[name=confirm_password]').fill('mismatch');await submit.click();await feedback('settings:form','fail');
 await p.locator('[name=confirm_password]').fill('fictional-new');await submit.click();await feedback('settings:form','ok');assert.equal(await p.locator('[name=password]').inputValue(),'');
 result.flows.push({engine,validation:true,discard:true,unknown_readback:true,ordinary_save:true,pagination:true,ota_stages:true,no_shell_execution:true});
}
(async()=>{
 result.source_sha256=await fingerprints();
 const catalogSource=await fs.readFile(path.join(ROOT,'design/prototype/web-materials/catalog.js'),'utf8');
 const catalog=JSON.parse(catalogSource.slice(catalogSource.indexOf('=')+1).trim().replace(/;$/, ''));
 const features=catalog.features.filter(f=>f.scene);
 await fs.mkdir(OUT,{recursive:true});server=http.createServer(handler());await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 for(const engine of ['chrome','webkit']){
  browser=engine==='chrome'?await chromium.launch({executablePath:chrome}):await webkit.launch();
  const context=await browser.newContext();
  await context.route('**/*',route=>{const url=route.request().url();if(url.startsWith(base+'/')||url.startsWith('data:'))return route.continue();result.external.push(url);return route.abort();});
  const p=await context.newPage();p.on('pageerror',e=>result.errors.push(e.message));
  await flows(p,base,engine);
  console.log(engine+': complete task flows passed');
  for(const locale of ['zh-CN','en'])for(const [width,height] of [[360,800],[390,844],[768,1024],[1440,900]]){
   await p.setViewportSize({width,height});
   for(const f of features){
    await open(p,base,f.scene,{locale});await checkView(p,f,locale,engine,width);
    if(locale==='zh-CN'&&width===390&&['lan','sms','files','apps','charging'].includes(f.scene)){
     const bad=(await new AxeBuilder({page:p}).analyze()).violations.filter(v=>['serious','critical'].includes(v.impact));
     assert.equal(bad.length,0,JSON.stringify({engine,scene:f.scene,bad:bad.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)}))}));
    }
    if(engine==='chrome'&&locale==='zh-CN'&&[390,1440].includes(width)&&['overview','cellular','forwarding','lan','sms','apps','files','performance','update','recovery'].includes(f.scene))await p.screenshot({path:path.join(OUT,f.scene+'-'+width+'.png')});
   }
   console.log(engine+' '+locale+' '+width+': '+features.length+' pages checked');
  }
  for(const f of features.filter(f=>f.b29)){
   await open(p,base,f.scene,{scope:'b29'});
   const actual=await p.locator('#product-navigation [data-route]').evaluateAll(es=>es.map(e=>e.dataset.route));
   const expected=catalog.navigation.groups.flatMap(g=>g.destinations).map(d=>d.sections.flatMap(s=>s.scenes).find(id=>features.some(f=>f.scene===id&&f.b29&&f.nav!==false))).filter(Boolean);assert.deepEqual(actual.slice().sort(),expected.sort());
   result.b29.push({engine,scene:f.scene});
  }
  for(const f of features){await p.setViewportSize({width:390,height:844});await open(p,base,f.scene,{theme:'dark',reduced:'1'});await checkView(p,f,'zh-CN',engine,390);}
  assert.deepEqual(result.errors,[]);assert.deepEqual(result.external,[]);
  await browser.close();browser=null;
 }
 assert.deepEqual(await fingerprints(),result.source_sha256,'prototype changed during verification');
 result.passed=true;await fs.writeFile(path.join(OUT,'report.json'),JSON.stringify(result,null,2)+'\n');
 const pictures=(await fs.readdir(OUT)).filter(x=>x.endsWith('.png'));
 await fs.writeFile(path.join(OUT,'gallery.html'),'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>PINN 全功能原型评审</title><style>body{font:16px system-ui;margin:24px;background:#eaf0f4;color:#183443}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:24px}img{width:100%;border-radius:12px}figure{margin:0}figcaption{margin:12px 0}</style><h1>PINN 全功能原型 · 截图索引</h1><p>匿名模拟；截图与自动检查不替代人工流程评审。未做真实 iPhone 验证。</p><main>'+pictures.map(x=>'<figure><a href="'+x+'"><img src="'+x+'" alt="'+x+'"></a><figcaption>'+x+'</figcaption></figure>').join('')+'</main></html>');
 console.log(JSON.stringify({passed:true,pages:features.length,views:result.views.length,b29:result.b29.length,flows:result.flows,output:OUT}));
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));});
