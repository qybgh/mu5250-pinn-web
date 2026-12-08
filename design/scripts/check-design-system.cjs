#!/usr/bin/env node
// 设计资产一致性检查：令牌只在一处、材质三态同构、控件定义唯一、CSS 不重复声明令牌。
// 只读本地文件，不启动浏览器、不连接设备。
const fs=require('node:fs'),path=require('node:path');
const ROOT=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(ROOT,p),'utf8').replace(/\/\*[\s\S]*?\*\//g,'');
const MATERIAL=read('design/web/material.css');
const COMPONENTS=read('design/web/components.css');
const FORMS=read('design/web/forms.css');
const TASKS=read('design/web/tasks.css');
const PROTO_MATERIALS=read('design/prototype/web-materials/materials.css');
const PROTO_PRODUCTS=read('design/prototype/web-materials/products.css');
const TOKENS=JSON.parse(fs.readFileSync(path.join(ROOT,'design/tokens.json'),'utf8'));
const errors=[];
const fail=(m)=>errors.push(m);

const allowedScoped={'--accent-fill':['.prototype-task 作用域别名'],'--layer-panel':['.overlay 弹窗更不透明（有意的组件级覆盖）']};
// 1. 令牌只由 material.css 声明（含派生别名与单源排版语义令牌）
const tokenNames=['--surface-rgb','--text','--muted','--accent','--accent-fill','--on-accent','--edge','--line','--line-soft','--soft','--ok','--warn','--fail','--danger','--bg','--base','--panel-strong','--blur','--saturation','--rim','--shadow','--layer-panel','--layer-content','--layer-shell','--font-sans','--font-15','--type-body','--type-hint','--type-caption','--type-card-title','--type-subhead','--type-metric-card','--dur-fast','--radius-1','--z-toast','--tap'];
for(const name of tokenNames){
  for(const [file,css] of [['design/prototype/web-materials/materials.css',PROTO_MATERIALS],['design/prototype/web-materials/products.css',PROTO_PRODUCTS],['design/web/components.css',COMPONENTS],['design/web/forms.css',FORMS],['design/web/tasks.css',TASKS]]){
    const re=new RegExp('(^|[;{\\s])'+name.replace(/[-]/g,'\\-')+'\\s*:','m');
    const scoped=allowedScoped[name];
    if(re.test(css)&&!scoped)fail(`令牌 ${name} 被重复声明于 ${file}（唯一来源应为 design/web/material.css）`);
  }
}

// 2. 材质三态声明同一组变量
function materialBlock(id){
  const re=new RegExp('\\.preview\\[data-material='+id+'\\]\\{([^}]*)\\}','m');
  const m=MATERIAL.match(re);
  if(!m)return null;
  return new Set(m[1].split(';').map(p=>p.split(':')[0].trim()).filter(Boolean));
}
const A=materialBlock('A'),B=materialBlock('B'),C=materialBlock('C');
if(!A||!B||!C)fail('材质 A/B/C 缺少独立声明块（三态必须同构，不能靠"无规则回落"）');
else{
  for(const [name,set] of [['B',B],['C',C]]){
    const missing=[...A].filter(k=>!set.has(k));
    if(missing.length)fail(`材质 ${name} 缺少与 A 相同的变量：${missing.join(', ')}（会静默回落到 A 值）`);
  }
}

// 3. 控件定义唯一：只匹配"规则头恰好是该选择器"的情况，派生选择器（.page .button）不算重复
const controlSel=['.button','.switch','.switch-track','.switch-thumb','.segmented','.segmented button','.feedback','.panel-header','.panel-head','.text-button','.icon-button','.dialog','.drawer','.toast','.tabs','.badge','.conn-bar','.section-tabs','.skip-link'];
const owners={};
// 条件分组（@media/@container）内的规则是响应式覆盖，不算重复定义。
const stripAtBlocks=css=>{
  let out='',i=0;
  while(i<css.length){
    const at=css.indexOf('@',i);
    if(at<0){out+=css.slice(i);break;}
    out+=css.slice(i,at);
    const open=css.indexOf('{',at);
    if(open<0)break;
    let depth=1,j=open+1;
    while(j<css.length&&depth>0){const ch=css[j++];if(ch==='{')depth++;else if(ch==='}')depth--;}
    i=j;
  }
  return out;
};
for(const [file,css] of [['components.css',COMPONENTS],['forms.css',FORMS],['tasks.css',TASKS],['proto-materials.css',PROTO_MATERIALS],['proto-products.css',PROTO_PRODUCTS]]){
  const flat=stripAtBlocks(css);
  // 把每条规则的每个选择器拆开，只保留精确的简单选择器
  for(const m of flat.matchAll(/(^|[;}])([^{};]+)\{/g)){
    for(const one of m[2].split(',')){
      const sel=one.trim().replace(/\s+/g,' ');
      if(controlSel.includes(sel))(owners[sel]=owners[sel]||[]).push(file);
    }
  }
}
for(const [sel,files] of Object.entries(owners)){
  if(files.length>1)fail(`控件 ${sel} 在多个文件重复定义：${files.join(', ')}`);
}

// 4. tokens.json 与 material.css 镜像一致（CSS 为源）
const expect={
  '--text':'color.text','--muted':null,'--accent':'color.accent','--ok':'color.ok','--warn':'color.warn','--fail':'color.danger',
};
const cssVar=(name)=>{const m=MATERIAL.match(new RegExp(name.replace(/-/g,'\\-')+':([^;}]+)'));return m&&m[1].trim();};
// 颜色镜像：JSON color 段必须与 material.css 浅色令牌逐项相同
for(const [key,json] of Object.entries(TOKENS.color)){
  const css=cssVar('--'+key.replace(/_/g,'-'));
  if(!css)fail(`material.css 缺少令牌 --${key}（tokens.json color.${key} 无法镜像）`);
  else if(css.toLowerCase()!==String(json).toLowerCase())fail(`tokens.json/color.${key} 与 material.css 不一致：css=${css} json=${json}`);
}
// 深色镜像
for(const [key,json] of Object.entries(TOKENS.dark||{})){
  if(key==='surface_rgb')continue;
  const m=MATERIAL.match(new RegExp('html\\[data-theme=dark\\]\\{([^}]*)\\}','m'));
  const block=m&&m[1];
  const css=block&&block.match(new RegExp('--'+key.replace(/_/g,'-')+':([^;}]+)'));
  if(!css)fail(`material.css 深色块缺少 --${key}`);
  else if(css[1].trim().toLowerCase()!==String(json).toLowerCase())fail(`tokens.json/dark.${key} 与 CSS 不一致：css=${css[1].trim()} json=${json}`);
}
// 间距/圆角/动效：CSS 与 JSON 的键集合必须一致
for(const [prefix,obj] of [['--space-',TOKENS.space],['--radius-',TOKENS.radius]]){
  const cssKeys=[...MATERIAL.matchAll(new RegExp('('+prefix.replace('-','\\-')+'[a-z0-9]+):','g'))].map(m=>m[1].slice(prefix.length));
  const jsonKeys=Object.keys(obj);
  for(const k of jsonKeys)if(!cssKeys.includes(k))fail(`material.css 缺少 ${prefix}${k}（tokens.json 有 ${jsonKeys.length} 个键）`);
  for(const k of cssKeys)if(!jsonKeys.includes(k))fail(`${prefix}${k} 只存在于 CSS，tokens.json 缺镜像键`);
}
for(const [key,value] of Object.entries(TOKENS.motion)){
  const css=cssVar('--motion-'+key);
  if(!css||parseInt(css,10)!==value)fail(`motion ${key} 不一致：css=${css} json=${value}`);
}
if(!/--font-sans:/.test(MATERIAL))fail('material.css 缺少 --font-sans');
if(cssVar('--font-sans').replace(/\s+/g,' ')!==TOKENS.font.sans)fail('font.sans 与 material.css 不一致');
for(const [jsonKey,typeVar] of [['body_px','--type-body'],['card_title_px','--type-card-title'],['subhead_px','--type-subhead'],['hint_px','--type-hint'],['caption_px','--type-caption']]){
  const ref=cssVar(typeVar);
  const m=ref&&ref.match(/^var\((--font-\d+)\)$/);
  const px=m&&parseInt(cssVar(m[1]),10);
  if(!px||px!==TOKENS.font[jsonKey])fail(`tokens.json font.${jsonKey} (${TOKENS.font[jsonKey]}) 与 material.css ${typeVar}->${ref} (${px}) 不一致`);
}

// 4b. 单源卡片排版契约与零硬编码字号门禁
for(const required of ['.panel :where(h2:not(.sr-only))','.panel :where(h3:not(.sr-only))','.panel :where(.hint)']){
  if(!COMPONENTS.includes(required))fail(`components.css 缺少单源面板排版守卫规则：${required}`);
}
const v3CssPart=PROTO_PRODUCTS.split('.preview .v3-mono')[1]||'';
for(const m of v3CssPart.matchAll(/font-size\s*:\s*([^;}]+)/g)){
  const val=m[1].trim();
  if(!val.startsWith('var(--font-')&&!val.startsWith('var(--type-')&&val!=='inherit')fail(`products.css v3 样式含未受单源令牌管理的硬编码字号：font-size:${val}`);
}
for(const jsFile of ['v3-views.js','products.js','materials.js']){
  const jsSrc=fs.readFileSync(path.join(ROOT,'design/prototype/web-materials',jsFile),'utf8');
  if(/style\s*=\s*["'][^"']*font-size\s*:/i.test(jsSrc))fail(`${jsFile} 含内联 font-size 样式，必须统一走单源 CSS 令牌`);
}

// 5. 原型 CSS 不得再定义控件外壳（只允许页面级差异）
for(const sel of ['.preview .switch{','.preview .switch-track{','.preview .feedback{','.preview .segmented{','.preview .toast{']){
  if(PROTO_PRODUCTS.includes(sel))fail(`原型 products.css 仍持有控件定义 ${sel}（应只留在 design/web/components.css）`);
}

// 6. 生产壳层不得出现在原型 CSS 里，反之亦然
if(/\.pinn-shell/.test(PROTO_MATERIALS+PROTO_PRODUCTS))fail('原型 CSS 含 .pinn-shell 选择器');
if(/\.lab-/.test(MATERIAL+COMPONENTS+FORMS+TASKS))fail('共享 CSS 含评审外壳 .lab-* 选择器');

// 7. 双语字典（2026-11-30）：原型优先阶段的三条断言
{
  const LOCALE='design/web/locales/en.json';
  const localeRaw=fs.readFileSync(path.join(ROOT,LOCALE),'utf8');
  // 7.1 无重复键（JSON.parse 会静默吞掉前者）
  const seenK=new Set(),dupK=new Set();
  for(const m of localeRaw.matchAll(/^  "((?:[^"\\]|\\.)*)":/gm)){const k=m[1];if(seenK.has(k))dupK.add(k);seenK.add(k);}
  if(dupK.size)fail(`字典有重复键：${[...dupK].slice(0,5).join('、')}`);
  const dict=JSON.parse(localeRaw);
  // 7.2 原型所有 t/T/L('zh','en') 的键都在字典里（catalog 说明字段豁免）
  const protoFiles=['products.js','v3-views.js','materials.js','interaction.js','radio.js','task-model.js','catalog.js','index.html'];
  const missingKey=new Set();
  for(const f of protoFiles){
    const src=fs.readFileSync(path.join(ROOT,'design/prototype/web-materials',f),'utf8');
    for(const m of src.matchAll(/[^A-Za-z0-9_$.][tTL]\(\s*'((?:[^'\\]|\\.)*)'\s*,\s*'((?:[^'\\]|\\.)*)'\s*\)/g)){
      const zh=m[1].replace(/\\'/g,"'").replace(/\\\\/g,'\\');
      if(/[\u4e00-\u9fff]/.test(zh)&&dict[zh]===undefined)missingKey.add(zh);
    }
  }
  // catalog 的 purpose/riskNote/note 是对评审者的说明句（B 路线，不入字典）
  const noteOnly=new Set();
  {
    const cat=JSON.parse(fs.readFileSync(path.join(ROOT,'design/prototype/web-materials/catalog.js'),'utf8').replace(/^\/\/[^\n]*\n/,'').replace(/^window\.PinnCatalog\s*=\s*/,'').replace(/;?\s*$/,''));
    (function walk(n,k){if(Array.isArray(n)){if(n.length===2&&typeof n[0]==='string'&&/^[\u4e00-\u9fff]/.test(n[0])){if(['purpose','riskNote','note','flows'].includes(k))noteOnly.add(n[0]);}else n.forEach(x=>walk(x,k));return;}if(n&&typeof n==='object')for(const kk of Object.keys(n))walk(n[kk],kk);})(cat,'top');
  }
  const realMissing=[...missingKey].filter(k=>!noteOnly.has(k)&&!k.includes(' · '));
  if(realMissing.length)fail(`原型引用但字典缺失的键 ${realMissing.length} 个：${realMissing.slice(0,8).join('、')}`);
  // 7.3 术语唯一：九词 + 行业定稿词
  const term={
    '蜂窝上网':'Cellular','无线网络':'Wireless','客户端':'Clients','制式':'Network mode',
    '锁小区':'Cell lock','操作记录':'Activity','终端隔离':'AP isolation',
  };
  for(const [zh,en] of Object.entries(term)){
    let has=false;
    for(const [k,v] of Object.entries(dict))if(k===zh||k.startsWith(zh+'：')||k.startsWith(zh+' ')){if(v===en)has=true;}
    if(!has)fail(`术语「${zh}」在字典中未统一为「${en}」`);
  }
  // 7.4 原型可离线加载的字典快照必须与 en.json 一致（file:// 打开时 fetch 会被拦截）
  const snapshotPath=path.join(ROOT,'design/web/locale-en.js');
  if(fs.existsSync(snapshotPath)){
    const snapRaw=fs.readFileSync(snapshotPath,'utf8');
    const m=snapRaw.match(/^window\.PinnLocaleEn = ([\s\S]*);\s*$/);
    let snap=null;
    try{snap=m?JSON.parse(m[1]):null;}catch{}
    if(!snap)fail('design/web/locale-en.js 格式无效（应为 window.PinnLocaleEn = {...};）');
    else{
      const keysSorted=Object.keys(dict).sort();
      const mismatch=keysSorted.length!==Object.keys(snap).length||keysSorted.some(k=>dict[k]!==snap[k]);
      if(mismatch)
        fail(`design/web/locale-en.js 与 en.json 不一致（en.json ${Object.keys(dict).length} 键 / 快照 ${Object.keys(snap).length} 键）。运行 node design/scripts/build-locale-snapshot.cjs 重新生成。`);
    }
  }else fail('缺少 design/web/locale-en.js：直接打开原型（file://）时英文会整体失效');
  // 7.5 一参 t()/T()/L() 的中文键也必须在字典里（此前只查了两参调用，漏掉整类弹窗文案）
  {
    const oneArg=new Set();
    for(const f of ['products.js','v3-views.js','materials.js','interaction.js','radio.js','task-model.js']){
      const src=fs.readFileSync(path.join(ROOT,'design/prototype/web-materials',f),'utf8');
      for(const m of src.matchAll(/[^A-Za-z0-9_$.][tTL]\(\s*'((?:[^'\\]|\\.)*)'\s*\)/g)){
        const zh=m[1].replace(/\\'/g,"'").replace(/\\\\/g,'\\');
        if(/[\u4e00-\u9fff]/.test(zh)&&dict[zh]===undefined)oneArg.add(zh);
      }
    }
    if(oneArg.size)fail(`一参 t()/T()/L() 引用但字典缺失 ${oneArg.size} 个：${[...oneArg].slice(0,6).join('、')}`);
  }
  if(!errors.length)console.log(`双语字典：${Object.keys(dict).length} 键，无重复、原型键全覆盖、术语一致、离线快照同步`);
}

if(errors.length){
  console.error('设计资产一致性检查失败：');
  for(const e of errors)console.error(' - '+e);
  process.exitCode=1;
}else console.log('设计资产一致：令牌单源、材质三态同构、控件唯一、tokens.json 为镜像');
