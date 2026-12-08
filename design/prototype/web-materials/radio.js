/* Independently authored design view model. Anonymous fixtures, no device IO.
 * Presentation hints are not a calibrated 0–10 score or a speed estimate.
 * This is NOT a parser for ZTE/Unisoc raw CA strings or a production API.
 */
(function (root) {
  'use strict';
  const carrier = (id, rat, role, band, width, status, pci = null, arfcn = null) => ({
    id, rat, role, band, bandwidthMhz:width, status, pci, arfcn
  });
  const common = {operator:'中国移动',slot:1,roaming:false,registered:true,dataConnected:true,bars:4,noiseKind:'SNR'};
  const profiles = {
    sa_v3:{...common,rat:'nr_sa',primaryBand:'n78',primaryWidth:100,noiseKind:'SINR',
      nr:{rsrp:-82.2,rsrq:-10.6,noise:17.3},lte:null,
      carriers:[carrier('c1','NR','serving','n78',100,'active',412,632628),carrier('c2','NR','secondary','n41',100,'active',206,504990)]},
    sa:{...common,rat:'nr_sa',primaryBand:'n41',primaryWidth:100,
      nr:{rsrp:-82.2,rsrq:-10.6,noise:17.3},lte:null,
      carriers:[carrier('c1','NR','serving','n41',100,'active',318,504990),carrier('c2','NR','secondary','n41',60,'active',319,516990)]},
    nsa:{...common,rat:'nr_nsa',primaryBand:'n78',primaryWidth:100,
      nr:{rsrp:-91.4,rsrq:-11.2,noise:15.8},lte:{rsrp:-96.1,rsrq:-12.5,noise:8.4},
      carriers:[carrier('c1','LTE','anchor','B3',20,'active',102,1650),carrier('c2','LTE','secondary','B1',20,'active',108,100),carrier('c3','NR','serving','n78',100,'active',412,632628)]},
    lte:{...common,rat:'lte',primaryBand:'B3',primaryWidth:20,
      nr:null,lte:{rsrp:-97.1,rsrq:-12.2,noise:9.5},
      carriers:[carrier('c1','LTE','serving','B3',20,'active',102,1650)]},
    idle:{...common,rat:'nr_sa',primaryBand:'n41',primaryWidth:100,
      nr:{rsrp:-85.2,rsrq:-10.3,noise:18.2},lte:null,
      carriers:[carrier('c1','NR','serving','n41',100,'active',318,504990),carrier('c2','NR','secondary','n41',60,'configured',319,516990)]},
    interference:{...common,rat:'nr_sa',primaryBand:'n41',primaryWidth:100,noiseKind:'SINR',
      nr:{rsrp:-78.4,rsrq:-18.2,noise:-3.1},lte:null,
      carriers:[carrier('c1','NR','serving','n41',100,'active',318,504990),carrier('c2','NR','secondary','n79',100,'unknown',504,703332)]},
    missing:{...common,rat:'unknown',operator:null,slot:null,registered:null,dataConnected:null,bars:null,primaryBand:null,primaryWidth:null,nr:null,lte:null,carriers:null}
  };
  function finite(value,min,max) {
    return typeof value==='number' && Number.isFinite(value) && value>=min && value<=max ? value : null;
  }
  function metric(kind,value) {
    const ranges={rsrp:[-150,-30],rsrq:[-35,0],noise:[-30,50]};
    const v=finite(value,...ranges[kind]);
    if(v===null)return {value:null,display:'—',hint:'未上报',tone:'muted'};
    // Deliberately small, explainable presentation bands, not copied scoring.
    let hint,tone;
    // 提示语先取中文键，由 summarize 统一走字典（2026-11-30）。
    if(kind==='rsrp'){hint=v>=-95?'接收较强':v>=-110?'接收偏弱':'接收很弱';tone=v>=-95?'good':'warn';}
    else if(kind==='rsrq'){hint=v>=-12?'质量可用':v>=-10?'质量偏低':'质量很差';tone=v>=-12?'good':'warn';}
    else {hint=v>=10?'比值较高':v>=0?'比值一般':'比值偏低';tone=v>=10?'good':'warn';}
    return {value:v,display:v.toFixed(1).replace('-', '−'),hint,tone};
  }
  function summarize(input,status='normal',lang='zh',dictionary=null) {
    // 单一词典（2026-11-30）：有字典就查共享字典，否则回落到第二参（保持本模块可独立使用）。
    const en=lang==='en',I18N=(dictionary&&window.PinnI18nText)?window.PinnI18nText.create(()=>dictionary):null;
    const L=(zh,txt)=>en?(I18N?(I18N(zh)||txt):txt):zh;
    const p=input || {},stale=status==='offline',failed=status==='error';
    const mode=({nr_sa:'5G SA',nr_nsa:'5G NSA',lte:'4G LTE'})[p.rat] || L('制式未知','Unknown mode');
    // Do not relabel an absent NR measurement as NR by borrowing LTE.
    const primary=p.rat==='lte'?p.lte:p.nr;
    const raw={rsrp:metric('rsrp',failed?null:primary?.rsrp),rsrq:metric('rsrq',failed?null:primary?.rsrq),noise:metric('noise',failed?null:primary?.noise)};
    // 提示语走字典（2026-11-30）：metric() 返回中文键，这里统一翻译，避免漏翻。
    const metrics={rsrp:{...raw.rsrp,hint:L(raw.rsrp.hint)},rsrq:{...raw.rsrq,hint:L(raw.rsrq.hint)},noise:{...raw.noise,hint:L(raw.noise.hint)}};
    const source=p.rat==='lte'?'LTE':p.rat==='nr_nsa'?'NR（LTE 锚点另列）':'NR';
    let tone='good',message=L('接收功率与质量均可用。实际速度还取决于调度、负载和链路。','Power and quality are usable. Speed also depends on scheduling, load and the link.');
    if(stale){tone='muted';message=L('上次无线读数，现已陈旧；不能代表当前连接或活动载波。','Previous readings, now stale; they do not reflect the current connection or active carriers.');}
    else if(failed){tone='muted';message=L('无线信息读取失败，暂不判断信号质量或聚合状态。','Radio readings failed; signal quality and aggregation are not assessed.');}
    else if(Object.values(metrics).some(m=>m.value===null)){tone='muted';message=L('无线信息不完整，暂不作综合判断。','Radio readings are incomplete; no overall judgement is made.');}
    else if(metrics.noise.value<0 || metrics.rsrq.value<-15){tone='warn';message=L('接收功率不等于信号质量：当前质量偏低，请同时关注噪声、干扰和小区负载。','Power is not quality: quality is low. Check noise, interference and cell load.');}
    else if(metrics.rsrp.value<-105){tone='warn';message=L('接收功率偏弱，可尝试调整设备位置；不要只依据格数判断连接质量。','Power is weak; try repositioning the device and do not judge quality by bars alone.');}
    const rows=Array.isArray(p.carriers)?p.carriers.map(c=>({
      id:c.id,rat:['NR','LTE'].includes(c.rat)?c.rat:L('未知','unknown'),
      role:({serving:L('主载波','primary carrier'),secondary:L('辅载波','secondary carrier'),anchor:L('LTE 锚点','anchor')})[c.role] || L('角色未知','role unknown'),
      band:typeof c.band==='string' && /^(n|B)\d{1,3}$/.test(c.band)?c.band:'—',
      width:finite(c.bandwidthMhz,.1,400),
      pci:Number.isInteger(c.pci)?c.pci:null,
      arfcn:Number.isInteger(c.arfcn)?c.arfcn:null,
      status:['active','configured','inactive'].includes(c.status)?c.status:'unknown'
    })):[];
    const known=Array.isArray(p.carriers) && rows.length>0 && !rows.some(c=>c.status==='unknown'||c.rat==='未知') && new Set(rows.map(c=>c.id)).size===rows.length;
    const active=rows.filter(c=>c.status==='active');
    const standby=rows.filter(c=>c.status==='configured');
    const groups=['LTE','NR'].map(rat=>({rat,rows:active.filter(c=>c.rat===rat)})).filter(g=>g.rows.length);
    const widthByRat=groups.map(g=>({rat:g.rat,width:g.rows.every(c=>c.width!==null)?g.rows.reduce((s,c)=>s+c.width,0):null}));
    let aggregation=L('聚合信息未上报','Aggregation not reported'),bandwidth=L('活动带宽未知','Active bandwidth unknown');
    if(known){
      if(!active.length){
        aggregation=L('已上报载波，当前无活动记录','Carriers reported; nothing active now');
      }else if(p.rat==='nr_nsa' && groups.length<2){
        aggregation=L('NSA 双连接的活动状态未完整确认','NSA dual-connectivity state not fully confirmed');
      }else if(p.rat!=='nr_nsa' && groups.length>1){
        aggregation=L('载波制式与连接模式需核对','Carrier RAT and link mode need checking');
      }else if(p.rat==='nr_nsa'){
        aggregation=groups.map(g=>g.rows.length+(en?' active ':' 个 ')+g.rat+(en?' carriers':' 活动载波')).join(' + ')+L(' · 双连接',' · dual connectivity');
        // LTE+NR dual connectivity is not labelled as one NR-CA group.
        bandwidth=widthByRat.map(g=>g.rat+' '+(g.width===null?L('带宽未知','bandwidth unknown'):g.width+' MHz')).join(' + ');
      }else if(standby.length){
        aggregation=en?`${active.length} active / ${rows.length} configured · secondary carrier idle`:`${active.length} 个活动 / ${rows.length} 个已配置 · 辅载波待调度`;
        bandwidth=widthByRat.length && widthByRat.every(g=>g.width!==null)?L('当前活动 ','Active ')+widthByRat.reduce((s,g)=>s+g.width,0)+' MHz':L('活动带宽未知','Active bandwidth unknown');
      }else{
        aggregation=active.length>1?(en?`${active.length} active ${groups[0]?.rat || ''} carriers · CA`:`${active.length} 个 ${groups[0]?.rat || ''} 活动载波 · CA`):active.length===1?L('单载波 · 未观察到活动 CA','Single carrier; no active CA observed'):L('当前无活动载波','No active carrier now');
        bandwidth=active.length && active.every(c=>c.width!==null)?active.reduce((s,c)=>s+c.width,0)+L(' MHz 活动带宽合计',' MHz total active bandwidth'):L('活动带宽未知','Active bandwidth unknown');
      }
    }else if(rows.length)aggregation=L('载波状态未完整确认','Carrier state not fully confirmed');
    if(stale){aggregation=L('上次载波信息 · 当前状态未知','Previous carrier data; current state unknown');bandwidth=L('当前活动带宽未知','Current active bandwidth unknown');}
    if(failed){aggregation=L('载波读取失败','Carrier read failed');bandwidth=L('活动带宽未知','Active bandwidth unknown');}
    const barCount=finite(p.bars,0,5);
    return {mode,rat:p.rat,source,operator:p.operator || '运营商未上报',slot:Number.isInteger(p.slot)?'SIM '+p.slot:'卡槽未知',
      roaming:p.roaming===true?'漫游':p.roaming===false?'本地网络':'漫游状态未知',
      registration:stale?'连接中断':failed?'读取失败':p.registered===true?'已注册':p.registered===false?'未注册':'注册状态未知',
      dataConnected:!stale&&!failed&&p.dataConnected===true,
      bars:stale||failed||!Number.isInteger(barCount)?null:barCount,metrics,noiseKind:p.noiseKind==='SINR'?'SINR':'SNR',
      primaryBand:p.primaryBand || '频段未知',primaryWidth:finite(p.primaryWidth,.1,400),
      rows,aggregation,bandwidth,message,tone,stale,failed,
      anchor:!failed && p.rat==='nr_nsa' && p.lte?{rsrp:metric('rsrp',p.lte.rsrp),noise:metric('noise',p.lte.noise)}:null};
  }
  const api={summarize,metric,profile:id=>JSON.parse(JSON.stringify(profiles[id] || profiles.sa)),profiles:Object.keys(profiles)};
  if(typeof module==='object' && module.exports)module.exports=api;
  else root.PinnRadio=api;
})(typeof window!=='undefined'?window:globalThis);
