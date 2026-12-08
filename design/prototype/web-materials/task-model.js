/* Independent, bounded prototype policies. Pure data; no device or filesystem IO. */
(function(root){
  'use strict';
  const port=v=>/^\d+$/.test(String(v))&&Number.isInteger(Number(v))&&Number(v)>=1&&Number(v)<=65535;
  const protocols=v=>v==='tcp_udp'?['tcp','udp']:[v];
  function validate(scene,d,current,selected){
    const errors=[],add=(zh,en)=>errors.push([zh,en]);
    if(scene==='firewall'&&['tcp','udp'].includes(d.protocol)&&d.port!==''&&!port(d.port))add('目标端口应为1至65535的整数，或留空','Destination port must be an integer from 1 to 65535, or blank');
    if(scene==='forward'){
      if(d.dmz&&!d.acknowledge)add('先确认DMZ暴露范围','Acknowledge DMZ exposure first');
      if(!d.dmz&&(!port(d.port)||!port(d.internal_port)))add('内外端口均须为1至65535的整数','Both ports must be integers from 1 to 65535');
      if(!d.dmz&&d.enabled&&current.rows.some(r=>r.id!==selected&&r.values?.enabled&&!r.values.dmz&&Number(r.values.port)===Number(d.port)&&protocols(r.values.protocol).some(p=>protocols(d.protocol).includes(p))))add('外部端口与已有启用规则冲突','The external port conflicts with an enabled rule');
    }
    if(scene==='plugins'){
      const state=current.pluginState||'absent';
      if(d.operation==='install'){
        if(state!=='absent')add('示例应用已安装，请先卸载或选择后续升级流程','The example is installed; remove it or use a future upgrade flow');
        if(!d.reviewed)add('请先审阅示例包权限','Review the example package permissions first');
      }else if(state==='absent')add('先安装示例应用','Install the example app first');
      else if(d.operation==='start'&&state==='running')add('示例应用已经运行','The example is already running');
      else if(d.operation==='stop'&&state!=='running')add('示例应用没有运行','The example is not running');
    }
    if(scene==='vpn'&&d.operation!=='configure'&&!current.vpnState)add('先保存示例隧道配置','Save the example tunnel configuration first');
    if(scene==='multiwan'&&d.primary===d.secondary)add('主线路和备用线路不能相同','Primary and secondary links must differ');
    if(scene==='ipv6'&&d.prefix==='manual'){
      const [address,prefix,...extra]=String(d.manual_prefix).split('/');let valid=false;
      try{valid=!extra.length&&/^\d+$/.test(prefix)&&Number(prefix)>=1&&Number(prefix)<=128&&new URL('http://['+address+']/').hostname.length>2;}catch{}
      if(!valid)add('请输入有效IPv6前缀和1至128的长度','Enter a valid IPv6 prefix and a length from 1 to 128');
    }
    if(scene==='lan'){
      const first=Number(String(d.address).split('.')[0]);
      if(first===0||first===127||first>=224)add('该地址不能作为LAN网关','This address cannot be a LAN gateway');
    }
    return errors;
  }
  function apply(scene,draft,current,radio){
    if(scene==='plugins'){
      current.pluginState={install:'stopped',start:'running',stop:'stopped',remove:'absent'}[draft.operation];
      current.pluginData=draft.operation==='remove'?!!draft.keep_data:true;
      current.result=[{label:['安装 / 运行','Installation / runtime'],value:[{absent:'未安装',stopped:'已安装，已停止',running:'运行中'}[current.pluginState],current.pluginState]},{label:['示例数据','Example data'],value:current.pluginData?['保留','Retained']:['已清除','Cleared']}];
    }
    if(scene==='vpn'){
      current.vpnState={configure:'configured',connect:'connected',disconnect:'disconnected'}[draft.operation];
      current.result=[{label:['隧道状态','Tunnel state'],value:[{configured:'已配置',connected:'已连接',disconnected:'已断开'}[current.vpnState],current.vpnState]}];
    }
    if(scene==='diagnostics'){
      const sample=radio||{},signal=sample.nr||sample.lte||{};
      const examples={
        signal:[{label:['制式','RAT'],value:sample.rat||'unknown'},{label:['RSRP','RSRP'],value:signal.rsrp==null?'—':signal.rsrp+' dBm'},{label:['SNR','SNR'],value:signal.noise==null?'—':signal.noise+' dB'}],
        ping:[{label:['应答样例','Reply fixture'],value:'4 / 4'},{label:['往返时间样例','Round-trip fixture'],value:'18 ms'}],
        dns:[{label:['解析样例','Resolution fixture'],value:'192.0.2.10'},{label:['结果范围','Result scope'],value:['未查询真实DNS','No real DNS query']}],
        nat:[{label:['NAT类型','NAT type'],value:['未知','Unknown']},{label:['入站可达性','Inbound reachability'],value:['仍需WAN侧验证','WAN-side verification required']}],
        speedtest:[{label:['下载样例','Download fixture'],value:'86.4 Mb/s'},{label:['流量预算','Traffic budget'],value:draft.limit+' MiB'},{label:['实际消耗','Actual usage'],value:'0 byte'}]
      };
      current.result=examples[draft.kind]||[];current.lastCheck=draft.kind;
    }
  }
  const api={validate,apply,port};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.PinnTaskModel=api;
})(typeof window!=='undefined'?window:globalThis);
