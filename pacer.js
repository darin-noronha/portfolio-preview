function bindPacer(root) {
  const tile = root.querySelector('.pacer-tile')
  const panel = root.querySelector('.pacer-panel')
  const reader = root.querySelector('.pacer-reader')
  const hero = reader.querySelector('.pacer-hero')
  const close = root.querySelector('.pacer-close')
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const events = new AbortController()
  const listen = (el, name, fn, options = {}) => el.addEventListener(name, fn, {...options, signal: events.signal})
  let animation, dragging, closing = false
  const easing = 'cubic-bezier(.22,1,.36,1)'
  function animate(from, to, duration, done) {
    animation?.cancel()
    if (reduce.matches) { done(); return }
    animation = panel.animate([from,to], {duration, easing, fill:'forwards'})
    animation.onfinish = () => {
      done()
      animation.cancel()
    }
  }
  function tileFrame(cover, a = tile.getBoundingClientRect(), b = panel.getBoundingClientRect()) {
    const dx = a.left+a.width/2-b.left-b.width/2, dy = a.top-b.top
    const scale = a.width/b.width
    const scaleY = cover ? Math.max(scale, a.height/b.height) : scale
    const inset = Math.max(0,b.height-a.height/scaleY)
    const radius = cover ? parseFloat(getComputedStyle(tile).borderTopLeftRadius) : 16
    if (cover) {
      // Invert the panel scale so the final photo, caption and arrow match
      // the tile even when the desktop hero is cropped or the reader scrolled.
      cover.style.width = a.width+'px'
      cover.style.height = a.height+'px'
      cover.style.transform = 'scale('+1/scale+','+1/scaleY+')'
    }
    return {transform:'translate('+dx+'px,'+dy+'px) scale('+scale+','+scaleY+')',clipPath:'inset(0px 0 '+inset+'px 0 round '+radius/scale+'px / '+radius/scaleY+'px)',opacity:1}
  }
  const expanded = {transform:'none',clipPath:'inset(0px 0 round 18px)',opacity:1}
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
    dragging = null
    const style = getComputedStyle(panel)
    const from = {transform:style.transform,clipPath:style.clipPath==='none'?expanded.clipPath:style.clipPath,opacity:style.opacity}
    animation?.cancel()
    panel.style.transform = ''
    panel.removeAttribute('data-open')
    if (reduce.matches) { panel.close(); closing=false; return }
    const cover = tile.cloneNode(true)
    cover.inert = true
    cover.classList.add('pacer-cover')
    const a = tile.getBoundingClientRect(), b = panel.getBoundingClientRect()
    const target = tileFrame(cover, a, b)
    // The expanded photo is center-cropped. Start the single moving photo
    // at that crop, accounting for any scroll, then reveal the full tile.
    const heroBox = hero.getBoundingClientRect()
    const photoScale = b.width / a.width
    const fullHeight = a.height * photoScale
    const visible = Math.max(0,heroBox.bottom - b.top)
    const offset = visible ? visible - (heroBox.height + fullHeight)/2 : 0
    reader.style.setProperty('--photo-edge', visible+'px')
    panel.prepend(cover)
    const duration = 245
    const timing = {duration, easing, fill:'forwards'}
    const reveal = [{opacity:0}, {opacity:0, offset:.58}, {opacity:1}]
    const layers = [
      cover.animate([
        {transform:'translateY('+offset+'px) scale('+photoScale+')'},
        {transform:'translateY(0px) '+cover.style.transform}
      ], timing),
      reader.animate([{opacity:1}, {opacity:0, offset:.88}, {opacity:0}], timing),
      close.animate([{opacity:1}, {opacity:0}], timing),
      hero.querySelector('.pacer-caption').animate([{opacity:1}, {opacity:0, offset:.58}, {opacity:0}], timing),
      cover.querySelector('.pacer-caption').animate(reveal, timing),
      cover.querySelector('.pacer-arrow').animate(reveal, timing)
    ]
    animate(from,target,duration,()=>{
      panel.close()
      reader.style.removeProperty('--photo-edge')
      cover.remove()
      for (const layer of layers) layer.cancel()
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
    if (closing || reader.scrollTop>0 || e.touches.length!==1) return
    const p=e.touches[0]
    dragging={x:p.clientX,y:p.clientY,last:p.clientY,time:e.timeStamp,d:0,v:0}
  },{passive:true})
  listen(reader,'touchmove',e=>{
    const g=dragging
    if (!g) return
    if(e.touches.length!==1 || !e.cancelable) return release(false)
    const p=e.touches[0], dy=p.clientY-g.y
    if(!g.d && (dy<0 || Math.abs(p.clientX-g.x)>dy)) {dragging=null;return}
    e.preventDefault()
    animation?.cancel()
    g.d=Math.max(0,dy)
    g.v=(p.clientY-g.last)/Math.max(1,e.timeStamp-g.time)
    g.time=e.timeStamp;g.last=p.clientY
    if(!reduce.matches) panel.style.transform='translateY('+g.d+'px)'
  },{passive:false})
  function release(commit) {
    const g=dragging
    dragging=null
    if(!g?.d)return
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
    if (closing || e.ctrlKey || reader.scrollTop > 0 || e.deltaY >= 0 ||
        Math.abs(e.deltaX) > -e.deltaY) {
      canDismiss = false
      return
    }
    if (!canDismiss) return
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? reader.clientHeight : 1
    pull += -e.deltaY * unit
    if (pull >= dismissDistance) dismiss()
  }, {passive:true})
  return ()=>{events.abort();animation?.cancel();if(panel.open)panel.close()}
}

bindPacer(document.querySelector('.pacer-feature'))
