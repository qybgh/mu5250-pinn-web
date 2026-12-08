#!/usr/bin/env node
// 由 en.json 生成原型可直接 <script> 加载的字典快照。
// 原因：直接打开 index.html（file://）时 fetch 被浏览器拦截，只能用脚本标签。
const fs=require('node:fs'),path=require('node:path');
const ROOT=path.resolve(__dirname,'../..');
const src=path.join(ROOT,'design/web/locales/en.json');
const out=path.join(ROOT,'design/web/locale-en.js');
const dict=JSON.parse(fs.readFileSync(src,'utf8'));
const body='window.PinnLocaleEn = '+JSON.stringify(dict,null,0).replace(/\n/g,'')+';\n';
// 稳定输出：键排序，避免无意义 diff
const sorted=Object.fromEntries(Object.keys(dict).sort().map(k=>[k,dict[k]]));
const stable='window.PinnLocaleEn = '+JSON.stringify(sorted)+';\n';
fs.writeFileSync(out,stable);
console.log('locale snapshot: '+Object.keys(sorted).length+' keys → design/web/locale-en.js');
