(() => {
  const dialog=document.querySelector('#lab-demo'), page=document.querySelector('#portfolio-page');
  const surface=dialog.querySelector('.demo-surface'), content=dialog.querySelector('.demo-content');
  const demos=Array.from(content.querySelectorAll('[data-live]'));
  const health=content.querySelector('[data-live="health"]');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let tile, ghost, origin, demo, phase='closed', progress=0, frame=0, pull=0;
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

  function draw(p) {
    progress=p;
    const w=surface.offsetWidth,h=surface.offsetHeight;
    const dx=origin.left+origin.width/2-dialog.clientWidth/2;
    const dy=origin.top+origin.height/2-dialog.clientHeight/2;
    const rem=1-p;
    surface.style.transform='translate('+dx*rem+'px,'+(dy*rem+pull)+'px) scale('+
      (1+(origin.width/w-1)*rem)+','+(1+(origin.height/h-1)*rem)+')';
    if (hasFixedPreview()) {
      // Keep the preview laid out at tile size inside the animated surface.
      ghost.style.transform = `scale(${w / origin.width}, ${h / origin.height})`;
    }
    const previewOpacity = Math.max(0, 1 - p * 2);
    ghost.style.opacity = String(previewOpacity);
    if (demo.dataset.live === 'typewriter') content.style.opacity = String(1 - previewOpacity);
    page.style.transform = `scale(${1 - 0.0385 * p})`;
    page.style.filter = `blur(${4.4 * p}px)`;
  }

  function animate(to,done) {
    cancelAnimationFrame(frame);
    const start=performance.now(), from=progress, initialPull=pull;
    const duration=reduced.matches?0:Math.max(120,360*Math.abs(to-from));
    function tick(now){
      const u=duration?Math.min(1,(now-start)/duration):1;
      const ease=1-(1-u)**3;
      pull=initialPull*(1-ease);
      draw(from+(to-from)*ease);
      if(u<1)frame=requestAnimationFrame(tick);else done();
    }
    tick(start);
  }

  function open(source) {
    if(phase!=='closed')return;
    phase='opening';tile=source;origin=tile.getBoundingClientRect();
    const key=tile.dataset.demo;
    demo=demos.find(panel=>panel.dataset.live===key);
    dialog.classList.toggle('lab-music',key==='music');
    dialog.classList.toggle('lab-record',key==='record');
    dialog.classList.toggle('lab-checkout',key==='checkout');
    dialog.classList.toggle('lab-typewriter',key==='typewriter');
    demos.forEach(panel=>{panel.hidden=panel!==demo;});
    demo.dispatchEvent(new Event('demo-open'));
    dialog.setAttribute('aria-label',tile.getAttribute('aria-label'));
    ghost=tile.cloneNode(true);ghost.classList.add('demo-ghost');ghost.inert=true;
    ghost.removeAttribute('aria-controls');ghost.setAttribute('aria-hidden','true');surface.append(ghost);
    sizeFixedPreview();
    tile.classList.add('demo-source');
    const rect=page.getBoundingClientRect();
    page.style.transformOrigin=(innerWidth/2-rect.left)+'px '+(innerHeight/2-rect.top)+'px';
    dialog.showModal();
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
    phase='closing';content.inert=true;demo.dispatchEvent(new Event('demo-close'));
    measureOrigin();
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
      cancelAnimationFrame(frame);phase='dragging';pull=Math.min(value*.65,140);
      draw(1-Math.min(value/innerHeight,.35)*.35);
    }else if(phase==='dragging'){
      if(action==='release'&&value>=Math.min(95,innerHeight*.13))close();
      else animate(1,()=>{phase='open';});
    }
  }

  document.querySelectorAll('.lab-grid [data-demo]').forEach(t=>t.addEventListener('click',()=>open(t)));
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
    const transform=page.style.transform;
    page.style.transform='none';origin=tile.getBoundingClientRect();page.style.transform=transform;
    sizeFixedPreview();
  }

  window.addEventListener('resize',()=>{
    if(!tile)return;
    measureOrigin();
    draw(progress);
  });
})();
