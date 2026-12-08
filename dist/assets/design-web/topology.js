(() => {
  const mounted = new WeakMap();
  const ns = 'http://www.w3.org/2000/svg';
  let sequence = 0;
  window.PinnTopology = { unmount(root) { mounted.get(root)?.();mounted.delete(root); }, mount(root) {
    if (!root || mounted.has(root)) return;
    const svg = root.querySelector('.connections');
    const maskId = `topology-labels-${++sequence}`;
    let scheduled = false;
    const draw = () => {
      scheduled = false;
      if (!root.isConnected || !root.getClientRects().length) return;
      const clients = [...root.querySelectorAll('.topology-branches>.topology-node')];
      const wrap = String(clients.length > 3 && root.clientWidth < 500);
      if (root.dataset.wrap !== wrap) root.dataset.wrap = wrap;
      const bounds = root.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      const box = node => {
        const r = node.getBoundingClientRect();
        return { x:r.x-bounds.x, y:r.y-bounds.y, width:r.width, height:r.height };
      };
      const element = (name, attrs) => {
        const el = document.createElementNS(ns, name);
        for (const [key,value] of Object.entries(attrs)) el.setAttribute(key,String(value));
        return el;
      };
      svg.setAttribute('viewBox', `0 0 ${bounds.width} ${bounds.height}`);
      const mask = element('mask', {id:maskId,maskUnits:'userSpaceOnUse',x:0,y:0,width:bounds.width,height:bounds.height});
      mask.append(element('rect',{width:bounds.width,height:bounds.height,fill:'white'}));
      // Let labels interrupt the line instead of drawing through their glyphs.
      root.querySelectorAll('.topology-node strong,.topology-node small').forEach(label=>{
        const r=box(label);mask.append(element('rect',{x:r.x-3,y:r.y-2,width:r.width+6,height:r.height+4,fill:'black'}));
      });
      const defs = element('defs',{});defs.append(mask);
      const edges = element('g',{mask:`url(#${maskId})`});
      const connect = (from,to,kind) => {
        if (!from || !to) return;
        const a=box(from),b=box(to),x=a.x+a.width/2,y=a.y+a.height,tx=b.x+b.width/2,ty=b.y;
        const middle=y+(ty-y)*.55;
        edges.append(element('path',{class:kind||'',d:`M${x} ${y}C${x} ${middle} ${tx} ${middle} ${tx} ${ty}`}));
      };
      const router = root.querySelector('.router .node-symbol');
      connect(root.querySelector('.upstream .node-symbol'),router);
      clients.forEach(client=>connect(router,client.querySelector('.node-symbol'),client.dataset.linkKind));
      svg.replaceChildren(defs,edges);
    };
    const schedule = () => { if (!scheduled) { scheduled=true;requestAnimationFrame(draw); } };
    const resize = new ResizeObserver(schedule);resize.observe(root);
    const mutations = new MutationObserver(records=>{
      if (records.some(r=>!svg.contains(r.target))) schedule();
      if (!root.isConnected) { resize.disconnect();mutations.disconnect(); }
    });
    mutations.observe(root,{childList:true,subtree:true,characterData:true});
    root.closest('details')?.addEventListener('toggle',schedule);
    mounted.set(root,()=>{resize.disconnect();mutations.disconnect();root.closest('details')?.removeEventListener('toggle',schedule);});
    schedule();
  }};
})();
