#!/usr/bin/env node
// Presentation semantics only: no modem parser, hardware or device writes.
const assert = require('node:assert/strict');
const R = require('../prototype/web-materials/radio.js');
let cases = 0;
const test=(name,fn)=>{fn();cases++;console.log('ok '+name);};
test('two carriers on the same band remain two carriers',()=>{
  const s=R.summarize(R.profile('sa'));
  assert.equal(s.rows.length,2);
  assert.equal(s.rows[0].band,s.rows[1].band);
  assert.match(s.aggregation,/2 个 NR 活动载波/);
  assert.match(s.bandwidth,/160 MHz/);
});
test('configured secondary is not counted in active bandwidth',()=>{
  const s=R.summarize(R.profile('idle'));
  assert.match(s.aggregation,/1 个活动 \/ 2 个已配置/);
  assert.match(s.bandwidth,/100 MHz/);
  assert(!s.bandwidth.includes('160'));
});
test('NSA separates LTE CA and NR dual connectivity',()=>{
  const s=R.summarize(R.profile('nsa'));
  assert.match(s.aggregation,/2 个 LTE.*1 个 NR.*双连接/);
  assert.equal(s.bandwidth,'LTE 40 MHz + NR 100 MHz');
  assert(s.anchor && s.source.startsWith('NR'));
  assert(!s.aggregation.includes('3 个 NR'));
});
test('LTE uses LTE values and no phantom NR anchor',()=>{
  const s=R.summarize(R.profile('lte'));
  assert.equal(s.mode,'4G LTE');assert.equal(s.metrics.rsrp.value,-97.1);
  assert.equal(s.anchor,null);assert.match(s.aggregation,/单载波/);
});
test('strong power with poor quality is not overall good',()=>{
  const s=R.summarize(R.profile('interference'));
  assert.equal(s.metrics.rsrp.hint,'接收较强');assert.equal(s.tone,'warn');
  assert.match(s.message,/质量偏低/);assert.match(s.aggregation,/未完整确认/);
  assert.equal(s.bandwidth,'活动带宽未知');
});
test('missing raw fields are unknown rather than zero or no CA',()=>{
  const p=R.profile('missing');p.ca_active=false;
  const s=R.summarize(p);
  assert.equal(s.metrics.rsrp.display,'—');assert.equal(s.bars,null);
  assert.match(s.aggregation,/未上报/);assert.equal(s.dataConnected,false);
});
test('missing one active bandwidth does not produce a partial total',()=>{
  const p=R.profile('sa');p.carriers[1].bandwidthMhz=null;
  assert.equal(R.summarize(p).bandwidth,'活动带宽未知');
});
test('duplicate source records cannot inflate aggregation',()=>{
  const p=R.profile('sa');p.carriers[1].id=p.carriers[0].id;
  const s=R.summarize(p);assert.match(s.aggregation,/未完整确认/);
  assert.equal(s.bandwidth,'活动带宽未知');
});
test('stale values do not claim current registration or active CA',()=>{
  const s=R.summarize(R.profile('sa'),'offline');
  assert.equal(s.metrics.rsrp.value,-82.2);assert.equal(s.bars,null);
  assert.equal(s.dataConnected,false);assert.match(s.aggregation,/当前状态未知/);
  assert.equal(s.tone,'muted');
});
test('invalid numbers and meaningful zero are distinguished',()=>{
  assert.equal(R.metric('rsrp',0).value,null);
  assert.equal(R.metric('rsrp',NaN).value,null);
  assert.equal(R.metric('noise',Infinity).value,null);
  assert.equal(R.metric('noise',0).value,0);
  assert.equal(R.metric('noise',-3).value,-3);
});
test('a missing NR sample is not replaced by an LTE anchor',()=>{
  const p=R.profile('nsa');p.nr=null;
  const s=R.summarize(p);assert.equal(s.metrics.rsrp.value,null);assert(s.anchor);
});
test('failed read suppresses grading and stale carrier totals',()=>{
  const s=R.summarize(R.profile('sa'),'error');
  assert.equal(s.metrics.rsrp.value,null);assert.equal(s.dataConnected,false);
  assert.match(s.aggregation,/读取失败/);
  assert.equal(R.summarize(R.profile('nsa'),'error').anchor,null);
});
test('signal bars are device values, not reconstructed quality scores',()=>{
  const p=R.profile('interference');p.bars=5;
  const s=R.summarize(p);assert.equal(s.bars,5);assert.equal(s.tone,'warn');
  p.bars=3.5;assert.equal(R.summarize(p).bars,null);
  assert(!('score' in s));
});
test('SNR and SINR retain their declared measurement names',()=>{
  assert.equal(R.summarize(R.profile('sa')).noiseKind,'SNR');
  assert.equal(R.summarize(R.profile('interference')).noiseKind,'SINR');
});
console.log(cases+' radio presentation cases passed');
