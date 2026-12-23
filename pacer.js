function bindPacer(root) {
  const tile = root.querySelector('.pacer-tile')
  const panel = root.querySelector('.pacer-panel')
  const reader = root.querySelector('.pacer-reader')
  const close = root.querySelector('.pacer-close')
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const events = new AbortController()
  const listen = (el, name, fn, options = {}) => el.addEventListener(name, fn, {...options, signal: events.signal})
  let animation, dragging, closing = false
  function animate(from, to, duration, done) {
    animation?.cancel()
    if (reduce.matches) { done(); return }
    animation = panel.animate([from,to], {duration, easing:'cubic-bezier(.22,1,.36,1)'})
    animation.onfinish = done
  }
  function tileFrame() {
    const a = tile.getBoundingClientRect(), b = panel.getBoundingClientRect()
    const dx = a.left+a.width/2-b.left-b.width/2, dy = a.top-b.top
    const scale = a.width/b.width
    const inset = Math.max(0,b.height-a.height/scale)
    return {transform:'translate('+dx+'px,'+dy+'px) scale('+scale+')',clipPath:'inset(0px 0 '+inset+'px 0 round '+16/scale+'px)',opacity:1}
  }
  const expanded = {transform:'none',clipPath:'inset(0px 0 round 18px)',opacity:1}
  // Keep the dialog and close button stationary during edge resistance.
  const layers = [...reader.children]
  let stretch = 0, timer, previousTop = 0
  function edge(distance, hold = false) {
    if (!distance) return settle(true)
    if (reduce.matches || closing) return
    clearTimeout(timer)
    stretch = Math.min(80, reader.clientHeight * .12) * (1 - Math.exp(-distance / 125))
    for (const layer of layers) {
      layer.style.transition = hold ? 'none' : 'transform 75ms ease-out'
      layer.style.transform = 'translateY(' + stretch + 'px)'
    }
    if (!hold) timer = setTimeout(() => settle(), 85)
  }
  function settle(immediate = false) {
    clearTimeout(timer)
    if (!stretch && !immediate) return
    stretch = 0
    for (const layer of layers) {
      layer.style.transition = immediate ? 'none' : 'transform 380ms cubic-bezier(.2,.8,.25,1)'
      layer.style.transform = ''
    }
  }
  // Native touch momentum can arrive at the edge after touchend.
  listen(reader, 'scroll', () => {
    const top = reader.scrollTop
    if (top > 0 && stretch) settle(true)
    else if (previousTop > 0 && !stretch && !dragging && panel.open) {
      edge(Math.min(140, previousTop * 3))
    }
    previousTop = top
  }, {passive:true})
  function open() {
    if (panel.open) return
    lastWheel = performance.now()
    canDismiss = false
    pull = 0
    panel.showModal()
    reader.scrollTop = 0
    const start = tileFrame()
    panel.setAttribute('data-open','')
    animate(start,expanded,340,()=>{})
  }
  function dismiss() {
    if (!panel.open || closing) return
    closing = true
    settle(true)
    previousTop = 0
    dragging = null
    if (reader.scrollTop > 0) reader.scrollTop=0
    const style = getComputedStyle(panel)
    const from = {transform:style.transform,clipPath:style.clipPath==='none'?expanded.clipPath:style.clipPath,opacity:style.opacity}
    animation?.cancel()
    panel.style.transform = ''
    panel.removeAttribute('data-open')
    animate(from,tileFrame(),245,()=>{
      panel.close()
      closing = false
    })
  }
  listen(tile,'click',open)
  listen(close,'click',dismiss)
  listen(panel,'cancel',e=>{e.preventDefault();dismiss()})
  listen(panel,'click',e=>{
    const r = panel.getBoundingClientRect()
    if (e.target===panel && (e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)) dismiss()
  })
  listen(reader,'touchstart',e=>{
    if(dragging)release(false)
    if (closing || e.touches.length!==1) return
    const p=e.touches[0]
    dragging={atTop:reader.scrollTop<=0,x:p.clientX,y:p.clientY,last:p.clientY,time:e.timeStamp,d:0,v:0}
  },{passive:true})
  listen(reader,'touchmove',e=>{
    const g=dragging
    if (!g) return
    if(e.touches.length!==1) return release(false)
    if (!g.atTop) {
      const y = e.touches[0].clientY
      g.d = reader.scrollTop > 0 ? 0 : Math.max(0, g.d + y - g.last)
      g.last = y
      if (g.d || stretch) edge(g.d,true)
      return
    }
    if (!e.cancelable) return release(false)
    const p=e.touches[0], dy=p.clientY-g.y
    if(!g.d && (dy<0 || Math.abs(p.clientX-g.x)>dy)) {dragging=null;return}
    e.preventDefault()
    animation?.cancel()
    g.d=Math.max(0,dy)
    g.v=(p.clientY-g.last)/Math.max(1,e.timeStamp-g.time)
    g.time=e.timeStamp;g.last=p.clientY
    edge(g.d,true)
    if(!reduce.matches) panel.style.transform='translateY('+Math.max(0,g.d-96)+'px)'
  },{passive:false})
  function release(commit) {
    const g=dragging
    dragging=null
    settle()
    if(!g?.d || !g.atTop)return
    if(commit)return dismiss()
    const transform=panel.style.transform
    panel.style.transform=''
    animate({transform}, {transform:'none'},220,()=>{})
  }
  listen(reader,'touchend',e=>{
    const g=dragging
    if (!g) return
    const deliberatePull = g.d > Math.min(180, panel.offsetHeight * .2)
    const flick = g.d > 72 && e.timeStamp - g.time < 90 && g.v > .8
    release(deliberatePull || flick)
  })
  listen(reader,'touchcancel',()=>release(false))
  // Wheel events have no portable gesture-end signal. Count the entire
  // scroll, including momentum after reaching the top, as one gesture.
  const wheelPause = 220
  const dismissDistance = 120
  let lastWheel = -Infinity, pull = 0, canDismiss = false
  listen(reader, 'wheel', e => {
    const now = performance.now()
    const fresh = now - lastWheel >= wheelPause
    lastWheel = now
    if (fresh) {
      canDismiss = reader.scrollTop <= 0
      pull = 0
    }
    if (e.deltaY > 0) { pull = 0; if (stretch) settle(true) }
    if (closing || e.ctrlKey || reader.scrollTop > 0 || e.deltaY >= 0 ||
        Math.abs(e.deltaX) > -e.deltaY) {
      canDismiss = false
      return
    }
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? reader.clientHeight : 1
    pull += -e.deltaY * unit
    edge(pull)
    if (canDismiss && pull >= dismissDistance) dismiss()
  }, {passive:true})
  return ()=>{settle(true);events.abort();animation?.cancel();if(panel.open)panel.close()}
}

bindPacer(document.querySelector('.pacer-feature'))
