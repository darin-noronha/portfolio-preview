// Classify the gesture once, so a horizontal scrub can never become a dismissal.
function listenForDemoExit(target, report) {
  let start;
  target.addEventListener('touchstart', event => {
    const p = event.touches[0];
    start = event.touches.length === 1 && !event.target.closest('[data-demo-gesture]')
      ? {x:p.clientX, y:p.clientY, axis:null} : null;
  }, {passive:true, capture:true});
  target.addEventListener('touchmove', event => {
    if (!start || event.touches.length !== 1) return;
    const p = event.touches[0], dx = p.clientX-start.x, dy = p.clientY-start.y;
    if (!start.axis && Math.max(Math.abs(dx), Math.abs(dy)) > 8)
      start.axis = dy > Math.abs(dx)*1.2 ? 'down' : 'other';
    if (start.axis === 'down') {
      event.preventDefault();
      report('drag', Math.max(0,dy));
    }
  }, {passive:false, capture:true});
  for (const type of ['touchend','touchcancel']) {
    target.addEventListener(type, event => {
      if (start?.axis === 'down') {
        if(event.cancelable) event.preventDefault();
        report(type === 'touchcancel' ? 'cancel' : 'release',event.changedTouches[0].clientY-start.y);
      }
      start=null;
    }, {passive:false, capture:true});
  }
  target.addEventListener('wheel', event => {
    if (event.ctrlKey) return;
    event.preventDefault();
    if(Math.abs(event.deltaY)>Math.abs(event.deltaX))
      report('wheel',event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?innerHeight:1));
  }, {passive:false});
}
