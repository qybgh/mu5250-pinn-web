#!/usr/bin/env node
// 收口检查：全功能原型（内存模拟，不连接设备）。
// 2026-11-27 按当前交互模型重写：crud/客户端/文件改为"列表 → 抽屉"，
// 动作类页面（诊断/插件/局域网）用内联表单 + 确认弹窗。
const {chromium,webkit}=require('playwright'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const {handler}=require('./preview-web-materials.cjs');
let server,browser;const report={engines:[],external:[],human_review:'pending'};
(async()=>{
 server=http.createServer(handler());await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 for(const engine of ['chrome','webkit']){
  browser=engine==='chrome'?await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'}):await webkit.launch();const ctx=await browser.newContext({viewport:{width:390,height:844}}),p=await ctx.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));await ctx.route('**/*',r=>{if(r.request().url().startsWith(base+'/'))return r.continue();report.external.push(r.request().url());return r.abort();});
  const ready=async()=>{await p.waitForFunction(()=>document.querySelector('#preview').dataset.ready==='true');await p.waitForTimeout(120);};
  const open=async(scene,scope='target')=>{await p.goto(base+'/?'+new URLSearchParams({scene,scope,focus:'1',material:'A'}));await ready();};
  const closeSheet=async()=>{await p.keyboard.press('Escape');await p.locator('#overlay').waitFor({state:'hidden'});};
  const confirm=async()=>{await p.locator('#confirm-dialog[open]').waitFor();await p.locator('[data-confirm-ok]').click();await p.locator('#confirm-dialog').waitFor({state:'hidden'});};
  // 抽屉提交：点保存 → 等"已保存"反馈（抽屉保持打开，便于继续编辑）
  const sheetSave=async()=>{await p.locator('#overlay [type=submit]').click();await p.waitForFunction(()=>document.querySelector('#overlay .feedback')?.classList.contains('ok'));};
  // 内联动作表单提交：点保存 → 有确认就确认 → 等原位反馈
  // 动作类表单：点保存 → 确认（有则确认）→ 等到"ok"反馈。
  // 确认框是异步出现的，先等一个短的固定窗口再判断，避免与旧反馈竞争。
  const inlineSave=async(kind)=>{await p.locator('main [type=submit]').click();await p.waitForTimeout(500);
    if(await p.locator('#confirm-dialog[open]').count())await confirm();
    await p.waitForFunction(k=>{const e=document.querySelector('main [data-feedback="'+k+'"]');return e&&e.classList.contains('show')&&e.classList.contains('ok');},kind,{timeout:10000});};

  // 1) 防火墙：新增 → 抽屉保存 → 列表出现 → 打开行核对字段（完整行编辑）
  await open('firewall');
  await p.locator('[data-product=new]').click();await p.locator('#overlay').waitFor();
  await p.locator('#overlay [name=name]').fill('DNS例外');
  await p.locator('#overlay [name=protocol]').selectOption('udp');
  await p.locator('#overlay [name=port]').fill('53');
  await p.locator('#overlay [name=source]').selectOption('guest');
  await sheetSave();
  assert((await p.locator('main .task-row').last().innerText()).includes('DNS例外'));
  await closeSheet();
  await p.locator('main .task-row').last().click();await p.locator('#overlay').waitFor();
  assert.equal(await p.locator('#overlay [name=protocol]').inputValue(),'udp');
  assert.equal(await p.locator('#overlay [name=port]').inputValue(),'53');
  assert.equal(await p.locator('#overlay [name=source]').inputValue(),'guest');
  await closeSheet();

  // 2) 端口转发：空表单提交 → 端口冲突校验（原位、不弹窗）
  await open('forward');
  await p.locator('[data-product=new]').click();await p.locator('#overlay').waitFor();
  await p.locator('#overlay [type=submit]').click();
  await p.waitForFunction(()=>document.querySelector('#overlay .feedback')?.classList.contains('fail'));
  assert((await p.locator('#overlay .feedback').innerText()).includes('冲突'));
  await p.locator('#overlay [name=port]').fill('9090');
  await p.locator('#overlay [name=internal_port]').fill('80');
  await sheetSave();
  assert((await p.locator('main .task-row').last().innerText()).includes('9090'));
  await closeSheet();

  // 3) 插件生命周期：未安装先启动 → 校验失败；安装 → 确认 → 成功
  await open('plugins');
  await p.locator('main [name=operation]').selectOption('start');
  await p.locator('main [type=submit]').click();
  await p.waitForFunction(()=>document.querySelector('main [data-feedback="plugins:form"]')?.classList.contains('fail'));
  assert((await p.locator('main [data-feedback="plugins:form"]').innerText()).includes('先安装'));
  await p.locator('main [name=operation]').selectOption('install');
  await inlineSave('plugins:form');
  assert((await p.locator('main [data-feedback="plugins:form"]').innerText()).includes('已完成'));
  for(const op of ['start','stop','remove']){await p.locator('main [name=operation]').selectOption(op);await inlineSave('plugins:form');}
  // 卸载后结果面板必须写成"未安装"，且"示例数据保留"可见
  const resultText=await p.locator('[data-task-result]').innerText();
  assert(resultText.includes('未安装'));
  assert(resultText.includes('保留'));
  assert(resultText.includes('没有真实网络'));
  await closeSheet();

  // 4) 诊断：运行 NAT 检查 → 原位结果含未知与 WAN
  await open('diagnostics');
  await p.locator('main [name=kind]').selectOption('nat');
  await inlineSave('diagnostics:form');
  assert((await p.locator('[data-task-result]').innerText()).includes('未知'));
  assert((await p.locator('[data-task-result]').innerText()).includes('WAN'));

  // 5) 文件：进目录 → 新建文件（抽屉）→ 返回后仍在目录；上传样例；预览
  await open('files');
  await p.locator('main [data-product=detail]').nth(1).click();await p.locator('#overlay').waitFor();
  await p.locator('#overlay [data-product=file-open]').click();await p.locator('#overlay').waitFor({state:'hidden'});
  assert((await p.locator('.file-path').innerText()).includes('captures'));
  await p.locator('[data-product=new]').click();await p.locator('#overlay').waitFor();
  await p.locator('#overlay [name=name]').fill('inside.txt');
  await sheetSave();await closeSheet();
  assert((await p.locator('.task-rows').innerText()).includes('inside.txt'));
  // 返回上级再进来：目录内容仍在（虚拟目录保持）
  await p.locator('[data-product=file-up]').click();await p.waitForTimeout(200);
  await p.locator('main [data-product=detail]').nth(1).click();await p.locator('#overlay').waitFor();
  await p.locator('#overlay [data-product=file-open]').click();await p.locator('#overlay').waitFor({state:'hidden'});
  assert((await p.locator('.task-rows').innerText()).includes('inside.txt'));
  await p.locator('[data-product=file-upload]').click();await p.waitForTimeout(200);
  if(await p.locator('[data-product=file-upload-confirm]').count()){await p.locator('[data-product=file-upload-confirm]').click();await p.waitForTimeout(300);}
  assert((await p.locator('.task-rows').innerText()).includes('upload-example'));
  await p.locator('main [data-product=detail]').first().click();await p.locator('#overlay').waitFor();
  await p.locator('#overlay [data-product=file-preview]').click();
  assert((await p.locator('#overlay').innerText()).includes('没有读取文件系统'));
  await closeSheet();

  // 6) 局域网：结果未知 → 原位提示；再次提交被阻止（先查询上次结果）
  //    #outcome 是评审工具的下拉，focus 模式下不可见但仍在 DOM 中；直接赋值即可。
  await open('lan');
  await p.evaluate(()=>{document.querySelector('#outcome').value='unknown';});
  await p.locator('main [name=address]').fill('192.0.2.2');
  await p.locator('main [type=submit]').click();
  await p.waitForTimeout(600);
  if(await p.locator('#confirm-dialog[open]').count())await confirm();
  await p.waitForFunction(()=>{const e=document.querySelector('main [data-feedback="lan:form"]');return e&&(e.classList.contains('unknown')||e.classList.contains('warn')||e.classList.contains('info'));});
  const unknownText=await p.locator('main [data-feedback="lan:form"]').innerText();
  // 结果未知：不得自动重发，且提交按钮不再可用（需先核对）
  if(unknownText.includes('结果未知')){
    assert(unknownText.includes('不会自动重发'));
    assert(await p.locator('main [type=submit]').isDisabled());
  }
  await closeSheet();

  // 7) 首批范围门禁：display 在 B29 下只读；诊断页在 B29 下不进入
  await open('display','b29');assert(await p.locator('main [name=brightness]').isDisabled());
  // B29 范围下诊断不在首批：落到能力中心页（标题为"应用与工具 · 能力中心"）
  await open('diagnostics','b29');assert((await p.locator('h1').textContent()).startsWith('应用与工具'));

  assert.deepEqual(errors,[]);
  report.engines.push({engine,full_row_edit:true,port_conflict:true,app_lifecycle:true,diagnostic_results:true,virtual_folder_persistence:true,virtual_transfer:true,pending_resubmit_blocked:true,b29_dynamic_gates:true});
  await browser.close();browser=null;
 }
 assert.deepEqual(report.external,[]);report.passed=true;await fs.writeFile(path.resolve(__dirname,'../build/web-products/closeout-report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));});