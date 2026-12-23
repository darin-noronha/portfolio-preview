(() => {
  const dialog=document.querySelector('#lab-demo'), page=document.querySelector('#portfolio-page');
  const surface=dialog.querySelector('.demo-surface'), content=dialog.querySelector('.demo-content');
  const demos=Array.from(content.querySelectorAll('[data-live]'));
  const health=content.querySelector('[data-live="health"]');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let tile, ghost, origin, demo, phase='closed', progress=0, motion, pull=0;
  let lastWheel=-Infinity, wheelSum=0, wheelArmed=false, openedAt=0;
  let lastInput=-Infinity;
  const wheelQuietTime=180;
  let wheelDismissedAt=-Infinity;
  window.addEventListener('wheel',event=>{
    if(event.ctrlKey)return;
    const now=performance.now();
    if(now-wheelDismissedAt<wheelQuietTime){
      event.preventDefault();
      wheelDismissedAt=now;
    }
    if(phase==='closed')lastInput=now;
  },{capture:true,passive:false});

  function hasFixedPreview() {
    return demo.dataset.live === 'checkout' || demo.dataset.live === 'typewriter';
  }

  function sizeFixedPreview() {
    if (!hasFixedPreview()) return;
    ghost.classList.add('fixed-preview');
    ghost.style.width = `${origin.width}px`;
    ghost.style.height = `${origin.height}px`;
  }

  function syncPreviewAnimations() {
    const originals = tile.getAnimations({subtree:true}).filter(a => a.animationName);
    for (const copy of ghost.getAnimations({subtree:true})) {
      const index = originals.findIndex(a => a.animationName === copy.animationName);
      if (index < 0) continue;
      const original = originals.splice(index, 1)[0];
      if (original.currentTime != null) copy.currentTime = original.currentTime;
    }
  }

  // Read geometry once per size change, never on each animation frame.
  let w, h, dx, dy;
  function measureSurface() {
    w=surface.offsetWidth;h=surface.offsetHeight;
    dx=origin.left+origin.width/2-dialog.clientWidth/2;
    dy=origin.top+origin.height/2-dialog.clientHeight/2;
    if(hasFixedPreview())ghost.style.transform='scale('+w/origin.width+','+h/origin.height+')';
  }

  function transform(p,offset) {
    const rem=1-p;
    return 'translate('+dx*rem+'px,'+(dy*rem+offset)+'px) scale('+
      (1+(origin.width/w-1)*rem)+','+(1+(origin.height/h-1)*rem)+')';
  }
  const backdrop=p=>({transform:'scale('+(1-.0385*p)+')',filter:'blur('+4.4*p+'px)'});
  const opacity=p=>Math.max(0,1-p*2);

  // Drag follows the finger directly. Settling and expansion use the browser timeline.
  function draw(p) {
    progress=p;
    surface.style.transform=transform(p,pull);
    ghost.style.opacity=String(opacity(p));
    if(demo.dataset.live==='typewriter')content.style.opacity=String(1-opacity(p));
    Object.assign(page.style,backdrop(p));
  }

  function stopMotion() {
    if(!motion)return;
    const {animations,from,to,offset}=motion;
    const eased=animations[0].effect.getComputedTiming().progress ?? 0;
    motion=null;
    for(const a of animations)a.cancel();
    pull=offset*(1-eased);
    draw(from+(to-from)*eased);
  }

  function surfaceFrames({from,to,offset}) {
    return [{transform:transform(from,offset)},{transform:transform(to,0)}];
  }

  function animate(to,done) {
    stopMotion();
    const from=progress,offset=pull;
    if(reduced.matches){pull=0;draw(to);done();return;}
    // With x(t) = t, the original 1-(1-t)^3 is exactly this Bézier.
    const options={duration:Math.max(120,360*Math.abs(to-from)),
      easing:'cubic-bezier(.3333333333333333,1,.6666666666666666,1)',fill:'both'};
    const fades=[{opacity:opacity(from)},{opacity:opacity(to)}];
    if((from-.5)*(to-.5)<0)fades.splice(1,0,{offset:(.5-from)/(to-from),opacity:0});
    const start=performance.now();
    const animations=[
      surface.animate(surfaceFrames({from,to,offset}),options),
      page.animate([backdrop(from),backdrop(to)],options),
      ghost.animate(fades,options),
    ];
    if(demo.dataset.live==='typewriter')animations.push(
      content.animate(fades.map(f=>({...f,opacity:1-f.opacity})),options));
    // Anchor every layer to the same instant as the original frame loop.
    // Otherwise a pending compositor animation can delay the whole group.
    for(const animation of animations)animation.startTime=start;
    motion={from,to,offset,animations};
    animations[0].onfinish=()=>{
      if(motion?.animations!==animations)return;
      motion=null;
      pull=0;draw(to);
      for(const a of animations)a.cancel();
      done();
    };
  }

  function refreshSurface() {
    if(!tile)return;
    measureSurface();
    if(motion)motion.animations[0].effect.setKeyframes(surfaceFrames(motion));
    else draw(progress);
  }
  new ResizeObserver(refreshSurface).observe(surface);

  const previews=new WeakMap();
  function previewFor(source) {
    if(!previews.has(source)){
      const preview=source.cloneNode(true);
      preview.classList.add('demo-ghost');preview.inert=true;
      preview.removeAttribute('aria-controls');preview.setAttribute('aria-hidden','true');
      previews.set(source,preview);
    }
    return previews.get(source);
  }

  function open(source) {
    if(phase!=='closed')return;
    prepare();
    phase='opening';tile=source;origin=tile.getBoundingClientRect();
    const rect=page.getBoundingClientRect();
    const key=tile.dataset.demo;
    demo=demos.find(panel=>panel.dataset.live===key);
    dialog.classList.toggle('lab-music',key==='music');
    dialog.classList.toggle('lab-record',key==='record');
    dialog.classList.toggle('lab-checkout',key==='checkout');
    dialog.classList.toggle('lab-typewriter',key==='typewriter');
    demos.forEach(panel=>{panel.hidden=panel!==demo;});
    demo.dispatchEvent(new Event('demo-open'));
    dialog.setAttribute('aria-label',tile.getAttribute('aria-label'));
    ghost=previewFor(tile);
    ghost.style.opacity='1';
    surface.append(ghost);
    sizeFixedPreview();
    tile.classList.add('demo-source');
    page.style.transformOrigin=(innerWidth/2-rect.left)+'px '+(innerHeight/2-rect.top)+'px';
    dialog.showModal();
    measureSurface();
    syncPreviewAnimations();
    if(demo===health)health.contentWindow.postMessage('lab-measure','*');
    openedAt=performance.now();lastWheel=lastInput;wheelSum=0;wheelArmed=false;
    animate(1,()=>{
      phase='open';
      dialog.classList.add('demo-interactive');
      content.inert=false;
      demo.dispatchEvent(new Event('demo-ready'));
    });
  }

  function close() {
    if(phase==='closed'||phase==='closing')return;
    stopMotion();
    phase='closing';content.inert=true;demo.dispatchEvent(new Event('demo-close'));
    measureOrigin();
    measureSurface();
    syncPreviewAnimations();
    animate(0,()=>{
      page.style.removeProperty('filter');page.style.removeProperty('transform');page.style.removeProperty('transform-origin');
      tile.classList.remove('demo-source');dialog.close();ghost.remove();
      content.style.removeProperty('opacity');
      dialog.classList.remove('demo-interactive');
      if(wheelDismissedAt>=openedAt)wheelDismissedAt=performance.now();
      tile.focus({preventScroll:true});phase='closed';tile=null;pull=0;
    });
  }

  function gesture(action,value) {
    if(action==='close'){close();return;}
    if(action==='wheel'&&phase==='closing'){
      if(wheelDismissedAt>=openedAt)wheelDismissedAt=performance.now();
      return;
    }
    if(action==='wheel'&&phase==='opening'){lastWheel=performance.now();return;}
    if(phase!=='open'&&phase!=='dragging')return;
    if(action==='wheel'){
      const now=performance.now(),gap=now-lastWheel;lastWheel=now;
      if(now-openedAt<320){wheelArmed=false;return;}
      if(gap>150){wheelArmed=true;wheelSum=0;}
      if(wheelArmed && (wheelSum=Math.max(0,wheelSum-value))>=65){
        wheelDismissedAt=now;
        close();
      }
    }else if(action==='drag'){
      stopMotion();phase='dragging';pull=Math.min(value*.65,140);
      draw(1-Math.min(value/innerHeight,.35)*.35);
    }else if(phase==='dragging'){
      if(action==='release'&&value>=Math.min(95,innerHeight*.13))close();
      else animate(1,()=>{phase='open';});
    }
  }

  const tiles=document.querySelectorAll('.lab-grid [data-demo]');
  for(const t of tiles)t.addEventListener('click',()=>open(t));
  // Keep the first screen ahead of below-fold artwork in the network queue.
  // Start early on an anchor jump, a tall screen or any scroll toward the lab.
  const grid=document.querySelector('.lab-grid');
  const pacer=document.querySelector('.pacer-picture');
  let machine;
  function warmMachine() {
    if(machine)return;
    machine=new Image();
    machine.fetchPriority='low';
    machine.src='assets/halda-machine.webp';
    machine.decode?.().catch(()=>{});
  }
  function prepare() {
    if(!grid.hasAttribute('data-pending'))return;
    grid.removeAttribute('data-pending');
    for(const image of document.querySelectorAll('.lab-grid img[data-src], #lab-demo img[data-src]')){
      image.src=image.dataset.src;
      image.removeAttribute('data-src');
    }
    health.src=health.dataset.src;
    demos.find(d=>d.dataset.live==='record').dispatchEvent(new Event('prepare-art'));
    for(const t of tiles)previewFor(t);
  }
  const proximity=new IntersectionObserver(entries=>{
    if(!entries.some(e=>e.isIntersecting))return;
    proximity.disconnect();
    prepare();
  });
  proximity.observe(grid);
  if(pacer.complete)prepare();
  else {
    pacer.addEventListener('load',prepare,{once:true});
    pacer.addEventListener('error',prepare,{once:true});
    window.addEventListener('scroll',prepare,{passive:true,once:true});
  }
  window.addEventListener('load',()=>{
    // Even a low-priority Image can delay load and compete with the LCP.
    if(navigator.connection?.saveData)return;
    warmMachine();
  },{once:true});
  grid.addEventListener('focusin',prepare,{once:true});
  grid.addEventListener('pointerenter',prepare,{once:true});
  dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
  let backdropDown=false;
  dialog.addEventListener('pointerdown',e=>{backdropDown=e.target===dialog;});
  dialog.addEventListener('click',e=>{if(backdropDown&&e.target===dialog)close();backdropDown=false;});
  listenForDemoExit(dialog,gesture);
  window.addEventListener('message',e=>{
    if(e.source!==health.contentWindow||e.data?.channel!=='lab-health')return;
    const {action,value}=e.data;
    if(action==='height'){
      if(Number.isFinite(value)&&value>0)surface.style.setProperty('--health-height',value+'px');
    }else if(tile?.dataset.demo==='health')gesture(action,value);
  });
  function measureOrigin() {
    // Measure the grid slot in its unscaled coordinate system after reflow.
    const rect=tile.getBoundingClientRect();
    const base=page.getBoundingClientRect();
    const style=getComputedStyle(page);
    const scale=new DOMMatrixReadOnly(style.transform).a;
    const [x,y]=style.transformOrigin.split(' ').map(parseFloat);
    origin={left:base.left+(rect.left-base.left)/scale-(1-scale)*x,
      top:base.top+(rect.top-base.top)/scale-(1-scale)*y,
      width:rect.width/scale,height:rect.height/scale};
    sizeFixedPreview();
  }

  window.addEventListener('resize',()=>{
    if(!tile)return;
    measureOrigin();
    refreshSurface();
  });
})();
