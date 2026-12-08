#!/usr/bin/env node
// 原型英文模式零中文穷举检查（file:// 与 loopback 两种协议）。
// 覆盖：52 场景页面 + 穷举所有可点元素（帮助/详情/行/开关/分段/表单提交），
//      每个弹窗打开后扫描，并分别走“取消”与“确认”两条路径，防止漏掉确认后的状态。
// 评审工具条（#preview 之外的 lab-* 控件）按用户 2026-11-30 裁定保持中文，显式排除。
// 示例数据（[data-user] 内的合成值、textarea 示例内容）按用户 2026-11-30 裁定不翻译，一并排除。
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');

const ROOT=path.resolve(__dirname,'../..');
const CHROME=process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const FILE_BASE='file://'+path.join(ROOT,'design/prototype/web-materials/index.html');
const EXEMPT=['.lab-header','.lab-controls','.lab-title','.lab-footer','.material-switch',
  '.control-fields','#engine-status','.skip-link','.material-caption','[data-locale-toggle]','[data-v3-action="pref-locale"]'];

const SCAN=`(()=>{
  const cjk=/[\\u3400-\\u9fff]/,o=[];
  const skip=${JSON.stringify(EXEMPT.join(','))};
  const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  while(w.nextNode()){
    const n=w.currentNode,pp=n.parentElement;if(!pp)continue;
    if(pp.closest(skip)||pp.closest('script,style,textarea,pre,[data-user],[data-sample]'))continue;
    const t=n.nodeValue.trim();if(t&&cjk.test(t))o.push(t);
  }
  // 属性也要扫：aria-label / title / placeholder
  for(const el of document.querySelectorAll('[aria-label],[title],[placeholder]')){
    if(el.closest(skip))continue;
    for(const a of ['aria-label','title','placeholder']){
      const v=el.getAttribute(a);if(v&&cjk.test(v))o.push(a+'='+v);
    }
  }
  return [...new Set(o)];
})()`;

const CLICKABLE='#preview main button:not([data-v3-action="pref-locale"]),#preview main select:not([data-pref="locale"]),#preview main [data-help],#preview main [data-open],'+
  '#preview main [data-product],#preview main [data-client],#preview main [data-route],#preview main .task-row-button,'+
  '#preview main input[type=checkbox],#preview main [role=tab]';

(async()=>{
  const scenes=[...new Set(JSON.parse(fs.readFileSync(path.join(ROOT,'design/prototype/web-materials/catalog.js'),'utf8')
    .replace(/^\/\/[^\n]*\n/,'').replace(/^window\.PinnCatalog\s*=\s*/,'').replace(/;?\s*$/,''))
    .features.filter(f=>f.scene).map(f=>f.scene))];

  const server=http.createServer(require('./preview-web-materials.cjs').handler());
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const origins=[{name:'file://',base:FILE_BASE},{name:'loopback',base:'http://127.0.0.1:'+server.address().port}];

  const browser=await chromium.launch({executablePath:CHROME});
  const found=new Map(),errors=[];
  const note=(where,arr)=>{for(const t of arr)if(!found.has(t))found.set(t,where);};

  for(const origin of origins){
    const page=await browser.newPage({viewport:{width:1680,height:1000}});
    page.on('pageerror',e=>errors.push(origin.name+': '+e.message));
    for(const scene of scenes){
      const url=`${origin.base}?material=A&theme=light&scene=${scene}&focus=1&scope=target&locale=en`;
      await page.goto(url);
      await page.waitForFunction(()=>document.querySelector('#preview')?.dataset.ready==='true',{timeout:15000}).catch(()=>{});
      await page.waitForTimeout(200);
      note(origin.name+'/'+scene+':page',await page.evaluate(SCAN));

      const total=await page.evaluate(sel=>document.querySelectorAll(sel).length,CLICKABLE);
      for(let i=0;i<total;i++){
        // 只在元素消失（导航/关闭）时重载；绝大多数点击可在同页连续进行，速度快一个数量级。
        const label=await page.evaluate(([sel,k])=>{
          const el=document.querySelectorAll(sel)[k];
          if(!el||!el.isConnected)return null;
          el.click();
          return (el.dataset.product||el.dataset.help||el.dataset.open||el.dataset.route||el.textContent||el.tagName).trim().slice(0,24);
        },[CLICKABLE,i]);
        if(label===null){
          await page.goto(url);
          await page.waitForFunction(()=>document.querySelector('#preview')?.dataset.ready==='true',{timeout:15000}).catch(()=>{});
          await page.waitForTimeout(120);
          continue;
        }
        await page.waitForTimeout(150);
        const where=origin.name+'/'+scene+':click('+label+')';
        note(where,await page.evaluate(SCAN));

        const confirm=await page.evaluate(()=>{const d=document.querySelector('#confirm-dialog');return d&&d.open;});
        if(confirm){
          // 表单提交路径：先填必填再提交，再看一次确认
          await page.evaluate(()=>{const f=document.querySelector('#preview main form');if(!f)return;for(const el of f.elements){if(el.required&&!el.value&&el.type==='text')el.value='192.0.2.9';}if(f.requestSubmit)f.requestSubmit();}).catch(()=>{});
          await page.waitForTimeout(200);
          note(where+':submitted',await page.evaluate(SCAN));
          const ok=page.locator('#confirm-dialog [data-confirm-ok]');
          if(await ok.count()){
            await ok.click({timeout:2000}).catch(()=>{});
            await page.waitForTimeout(300);
            note(where+':confirmed',await page.evaluate(SCAN));
          }
        }
        await page.keyboard.press('Escape').catch(()=>{});
        await page.evaluate(()=>{for(const s of ['#overlay','#confirm-dialog']){const d=document.querySelector(s);if(d&&d.open)d.close();}}).catch(()=>{});
        // 页面被替换（导航/登录）时重载，保证后续序号有效
        const alive=await page.evaluate(()=>!!document.querySelector('#preview main'));
        if(!alive){
          await page.goto(url);
          await page.waitForFunction(()=>document.querySelector('#preview')?.dataset.ready==='true',{timeout:15000}).catch(()=>{});
          await page.waitForTimeout(120);
        }
      }
    }
    await page.close();
  }
  await browser.close();
  await new Promise(r=>server.close(r));

  console.log(`scenes=${scenes.length} origins=2 unique_chinese=${found.size}`);
  for(const [t,w] of found)console.log('  '+JSON.stringify(t)+'  ← '+w);
  if(errors.length)console.log('page errors: '+JSON.stringify(errors.slice(0,5)));
  if(found.size||errors.length){console.error('FAILED');process.exitCode=1;}
  else console.log('PASS: no Chinese in product UI (file:// + loopback, all interactions)');
})().catch(e=>{console.error(e);process.exitCode=1;});
