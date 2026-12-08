#!/usr/bin/env node
// Targeted state and long-list review; never connects to a device.
const {chromium,webkit}=require('playwright');
const {handler}=require('./preview-web-materials.cjs');
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const OUT=path.resolve(__dirname,'../build/web-products');
let server,browser;
const result={states:[],long_lists:[],device_connected:false,human_review:'pending'};
(async()=>{
 server=http.createServer(handler());await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 for(const engine of ['chrome','webkit']){
  browser=engine==='chrome'?await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'}):await webkit.launch();
  const context=await browser.newContext({viewport:{width:360,height:800}}),p=await context.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await context.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
  const open=async(scene,state='normal')=>{await p.goto(base+'/?'+new URLSearchParams({scene,state,theme:'dark',scope:'target',focus:'1',noBlur:'1'}));await p.waitForFunction(()=>document.querySelector('#preview').dataset.ready==='true');};
  for(const scene of ['lan','sms','store','update','auth','power','usage','installed','performance','wifi','overview','diagnostics'])for(const state of ['empty','missing','error','readonly','stale','unknown','busy','offline']){
   await open(scene,state);
   assert.equal(await p.locator('#state').inputValue(),state,'state URL was not respected');
   // 登录页是独立全屏外壳（2026-11-26）：异常状态用登录卡内的说明，不套用页面 banner。
   const shell = scene==='auth' ? '.login-card' : 'main';
   assert(await p.locator(scene==='auth' ? '.state-banner, .login-card' : '.state-banner').first().isVisible(),'state explanation missing');
   assert(await p.evaluate(sel=>{const n=document.querySelector(sel);return n.scrollWidth<=n.clientWidth+1},shell),'state overflows');
   // 登录页只要求口令，不属于"修改设备设置"的表单；其余页面在非 normal/empty 状态不得可编辑。
   if(!['normal','empty'].includes(state) && scene!=='auth')assert.equal(await p.locator('[data-task-form] input:enabled,[data-task-form] select:enabled,[data-task-form] textarea:enabled,[data-task-form] button[type=submit]:enabled').count(),0,'editing enabled during '+state);
   if(state==='error'&&!['wifi','overview','auth'].includes(scene))assert.equal(await p.locator('.task-rows').count(),0,'read failure presented as empty success');
   result.states.push({engine,scene,state});
  }
  await open('tasks');await p.evaluate(()=>{
   const list=document.querySelector('.task-rows'),row=list.firstElementChild;
   for(let i=0;i<60;i++){const copy=row.cloneNode(true);copy.querySelector('strong').textContent='LongExampleNameWithoutSpaces'.repeat(5)+' 长文本 '+i;copy.querySelector('p').textContent='匿名长列表布局样例 / long-list layout fixture';list.append(copy);}
  });
  assert(await p.evaluate(()=>document.querySelector('main').scrollWidth<=document.querySelector('main').clientWidth+1),'long list overflows');
  await p.locator('.task-row').last().scrollIntoViewIfNeeded();assert(await p.locator('.task-row').last().isVisible());
  await p.locator('[data-list-filter]').fill('不存在的条目');assert.equal(await p.locator('.task-row:visible').count(),0);assert(await p.locator('[data-filter-empty]').isVisible());
  result.long_lists.push({engine,rows:61,wrapping:true,scrolling:true,filtering:true,scope:'DOM layout fixtures, not backend pagination'});
  assert.deepEqual(errors,[]);await browser.close();browser=null;console.log(engine+': state and long-list checks passed');
 }
 result.passed=true;await fs.mkdir(OUT,{recursive:true});await fs.writeFile(path.join(OUT,'states-report.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({passed:true,states:result.states.length,long_lists:result.long_lists.length}));
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));});
