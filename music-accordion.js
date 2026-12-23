(() => {
  const component = document.querySelector('.music-accordion');
  const find = selector => component.querySelector(selector);
  const strip = find('.album-strip');
  const artist = find('.album-artist');
  const picker = find('.album-picker');
  const player = find('.album-player');
  const record = find('.album-record');
  const cover = find('.album-player-cover');
  const back = find('.album-back');
  const audio = find('audio');
  const play = find('.album-play');
  const seek = find('.album-seek');
  const title = find('.album-track strong');
  const performer = find('.album-track span');
  const listen = find('.album-listen');
  const preview = document.querySelector('.album-preview');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const tracks = featuredTracks;

  let active = -1;
  let selected = -1;
  let springFrame = 0;
  let previousFrame = 0;
  let swipe;
  let scrub;
  let scrubAngle = 0;
  let skipTap = false;
  let sound;
  let playbackRequest = 0;
  let finishMorph = () => {};
  let returningToPicker = false;

  const cells = tracks.map((track,index)=>{
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'album-cell';
    button.setAttribute('aria-label',track.artist + ' — ' + track.title);
    const image = new Image();
    image.dataset.src = track.art;
    image.alt = '';
    image.draggable = false;
    button.append(image);
    strip.append(button);
    const miniature = document.createElement('span');
    miniature.className = 'album-preview-art';
    miniature.style.setProperty('--album-index',index);
    miniature.append(image.cloneNode());
    preview.append(miniature);
    button.addEventListener('pointermove',event=>{
      if(event.pointerType!=='touch') reveal(index,true);
    });
    button.addEventListener('focus',()=>reveal(index,button.matches(':focus-visible')));
    button.addEventListener('click',event=>{
      if (!skipTap || event.detail===0) select(index,event.detail!==0);
      skipTap=false;
    });
    return {button,value:0,target:0,velocity:0};
  });

  // Spring values distribute one fixed strip width. A light falloff lets
  // neighboring covers yield less than the covers farther from the pointer.
  function step(frameTime) {
    const dt=previousFrame ? Math.min(2.5,(frameTime-previousFrame)/16.67) : 1;
    previousFrame=frameTime;
    let moving=false;
    for (const cell of cells) {
      cell.velocity=(cell.velocity+(cell.target-cell.value)*.096*dt)*Math.pow(.64,dt);
      cell.value+=cell.velocity*dt;
      if (Math.abs(cell.target-cell.value)<.02 && Math.abs(cell.velocity)<.02) {
        cell.value=cell.target;
        cell.velocity=0;
      } else {
        moving=true;
      }
      cell.button.style.flexGrow=1+1.8*Math.max(0,cell.value)/100;
    }
    springFrame=moving?requestAnimationFrame(step):0;
    if (!moving) previousFrame=0;
  }

  function unlockSound() {
    const Context=window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    sound ||= new Context();
    if(sound.state==='suspended') sound.resume().catch(()=>{});
  }

  function playNote(index) {
    if(sound?.state!=='running')return;
    const now=sound.currentTime;
    // Bencho's accordion calls the Drift preset with a position from 0 to 1.
    const pitchScale=.75+.75*index/(tracks.length-1);
    const oscillator=sound.createOscillator();
    const gain=sound.createGain();
    const filter=sound.createBiquadFilter();
    oscillator.type='sine';
    oscillator.frequency.setValueAtTime(174*pitchScale,now);
    oscillator.frequency.exponentialRampToValueAtTime(155*pitchScale,now+.25);
    filter.type='lowpass';
    filter.frequency.value=640;
    gain.gain.setValueAtTime(.0001,now);
    gain.gain.exponentialRampToValueAtTime(.034,now+.028);
    gain.gain.exponentialRampToValueAtTime(.0001,now+.25);
    oscillator.connect(filter).connect(gain).connect(sound.destination);
    oscillator.start(now);
    oscillator.stop(now+.27);
  }

  function reveal(index,withSound=false) {
    if (returningToPicker || active===index) return;
    active=index;
    artist.textContent=tracks[index]?.artist || '';
    if(withSound && index>=0) playNote(index);
    cells.forEach((cell,i)=>{
      cell.target=index<0 ? 0 : 100*Math.exp(-Math.pow((i-index)/.665,2));
      if(reduce.matches) {
        cell.value=cell.target;
        cell.velocity=0;
        cell.button.style.flexGrow=1+1.8*cell.target/100;
      }
    });
    if(!reduce.matches && !springFrame) springFrame=requestAnimationFrame(step);
  }

  function resetStrip() {
    cancelAnimationFrame(springFrame);
    springFrame=0;
    previousFrame=0;
    active=-1;
    artist.textContent='';
    for (const cell of cells) {
      cell.value=0;
      cell.target=0;
      cell.velocity=0;
      cell.button.style.removeProperty('flex-grow');
    }
  }

  strip.addEventListener('pointerleave',event=>{
    if(event.pointerType!=='touch') reveal(-1);
  });
  strip.addEventListener('focusout',event=>{
    if(!strip.contains(event.relatedTarget)) reveal(-1);
  });
  strip.addEventListener('pointerdown',event=>{
    if(!event.isPrimary)return;
    skipTap=false;
    unlockSound();
    if(event.pointerType==='touch') swipe={id:event.pointerId,x:event.clientX,y:event.clientY,axis:null};
  });
  strip.addEventListener('pointermove',event=>{
    if(swipe?.id!==event.pointerId)return;
    const dx=event.clientX-swipe.x,dy=event.clientY-swipe.y;
    if(!swipe.axis && Math.max(Math.abs(dx),Math.abs(dy))>8) {
      swipe.axis=Math.abs(dx)>=Math.abs(dy)*.83?'horizontal':'vertical';
      skipTap=true;
    }
    if(swipe.axis!=='horizontal')return;
    const index=cells.findIndex(({button})=>{
      const {left,right}=button.getBoundingClientRect();
      return event.clientX>=left && event.clientX<=right;
    });
    if(index!==-1)reveal(index,true);
  });
  for (const type of ['pointerup','pointercancel']) strip.addEventListener(type,event=>{
    if(swipe?.id!==event.pointerId)return;
    if(swipe.axis || type==='pointercancel') reveal(-1);
    swipe=null;
  });

  function morph(from,fromRadius,swap,to,toRadius,art,animate,onComplete=()=>{}) {
    finishMorph();
    if (!animate || reduce.matches) {
      swap();
      onComplete();
      return;
    }
    const oldBounds=component.getBoundingClientRect();
    const source=from.getBoundingClientRect();
    const rotation=from===record?getComputedStyle(cover).transform:'none';
    swap();
    const newBounds=component.getBoundingClientRect();
    const destination=to.getBoundingClientRect();
    const scale=component.offsetWidth/newBounds.width;
    const oldHeight=oldBounds.height*scale,newHeight=newBounds.height*scale;
    // The dialog centers the component as its height changes.
    const position=(box,bounds,radius)=>({
      left:(box.left-bounds.left)*scale+'px',
      top:(box.top-bounds.top)*scale+'px',
      width:box.width*scale+'px',height:box.height*scale+'px',borderRadius:radius,
    });
    const proxy=document.createElement('div');
    proxy.className='album-transfer';
    proxy.setAttribute('aria-hidden','true');
    const image=new Image();
    image.src=art;
    image.alt='';
    proxy.append(image);
    component.append(proxy);
    to.style.visibility='hidden';
    const duration=280;
    const options={duration,easing:'cubic-bezier(.2,.8,.2,1)',fill:'forwards'};
    const height=component.animate([{height:oldHeight+'px'},{height:newHeight+'px'}],options);
    const flight=proxy.animate([
      position(source,oldBounds,fromRadius),
      position(destination,newBounds,toRadius)
    ],options);
    const straighten=image.animate([{transform:rotation},{transform:'none'}],options);
    const content=picker.hidden?[find('.album-player-card')]:[artist];
    const fades=content.map(element=>element.animate([{opacity:0},{opacity:1}],{
      duration:180,delay:105,fill:'backwards'
    }));
    finishMorph=()=>{
      height.cancel();
      flight.cancel();
      straighten.cancel();
      for(const animation of fades) animation.cancel();
      proxy.remove();
      to.style.removeProperty('visibility');
      finishMorph=()=>{};
      onComplete();
    };
    flight.onfinish=finishMorph;
  }

  function loadTrack(index,autoplay) {
    const track=tracks[index];
    endScrub();
    scrubAngle=0;
    cover.style.removeProperty('--album-scrub-angle');
    ++playbackRequest;
    selected=index;
    cover.src=track.art;
    title.textContent=track.title;
    performer.textContent=track.artist;
    player.style.setProperty('--album-accent',track.accent);
    listen.href='https://music.apple.com/us/'+track.release;
    listen.hidden=true;
    seek.disabled=true;
    seek.hidden=false;
    play.disabled=false;
    player.removeAttribute('data-spinning');
    seek.max=1;
    updateProgress(0,0);
    audio.src=track.clip;
    if (autoplay) requestPlay();
    syncPlayback();
  }

  function select(index,animate) {
    if(picker.hidden)return;
    loadTrack(index,true);
    morph(cells[index].button,'6px',()=>{
      picker.hidden=true;
      player.hidden=false;
    },record,'50%',tracks[index].art,animate);
    play.focus({preventScroll:true,focusVisible:false});
  }

  back.addEventListener('click',event=>{
    const track=tracks[selected];
    const destination=cells[selected].button;
    ++playbackRequest;
    audio.pause();
    endScrub();
    returningToPicker=true;
    morph(record,'50%',()=>{
      resetStrip();
      player.hidden=true;
      picker.hidden=false;
    },destination,'6px',track.art,event.detail!==0,()=>{
      destination.focus({preventScroll:true,focusVisible:event.detail===0});
      returningToPicker=false;
    });
  });

  function animateControlPress(button) {
    if (reduce.matches) return;
    const id='album-control-press';
    const currentScale=getComputedStyle(button).scale;
    button.getAnimations().find(animation=>animation.id===id)?.cancel();
    button.animate([
      {scale:currentScale==='none'?'1':currentScale, easing:'ease-out'},
      {scale:'.85', offset:.24, easing:'cubic-bezier(.23,1,.32,1)'},
      {scale:'1.06', offset:.68, easing:'ease-out'},
      {scale:'1'}
    ],{id,duration:230});
  }

  for (const button of player.querySelectorAll('[data-skip]')) {
    button.addEventListener('click',()=>{
      finishMorph();
      animateControlPress(button);
      const index=(selected+Number(button.dataset.skip)+tracks.length)%tracks.length;
      loadTrack(index,!audio.paused || audio.ended);
    });
  }

  function unavailable() {
    if(selected<0)return;
    endScrub();
    player.removeAttribute('data-spinning');
    play.disabled=true;
    seek.hidden=true;
    listen.hidden=false;
  }

  async function requestPlay() {
    const request=++playbackRequest;
    try {
      await audio.play();
    } catch (error) {
      if (request===playbackRequest && !['AbortError','NotAllowedError'].includes(error.name)) unavailable();
    }
  }
  play.addEventListener('click',()=>{
    animateControlPress(play);
    if (audio.paused) requestPlay();
    else audio.pause();
  });

  function endScrub() {
    scrub=undefined;
    player.removeAttribute('data-scrubbing');
  }

  seek.addEventListener('pointerdown',event=>{
    if (seek.disabled || !event.isPrimary || event.button!==0) return;
    scrub={id:event.pointerId, position:audio.currentTime};
    player.setAttribute('data-scrubbing','');
  });
  for (const type of ['pointerup','pointercancel']) {
    window.addEventListener(type,event=>{
      if (scrub?.id===event.pointerId) endScrub();
    },true);
  }
  seek.addEventListener('blur',endScrub);
  window.addEventListener('blur',endScrub);

  seek.addEventListener('input',()=>{
    const position=Number(seek.value);
    const duration=audio.duration;
    if (!Number.isFinite(duration) || duration<=0) return;
    if (!reduce.matches) {
      const previous=scrub?.position ?? audio.currentTime;
      scrubAngle=(scrubAngle+360*(position-previous)/duration)%360;
      cover.style.setProperty('--album-scrub-angle',scrubAngle+'deg');
    }
    if (scrub) scrub.position=position;
    audio.currentTime=position;
    updateProgress(position,duration);
  });

  function formatTime(time) {
    const seconds=Math.floor(time);
    return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
  }

  function updateProgress(position,duration) {
    seek.value=position;
    const percent=duration>0 ? Math.min(100,100*position/duration) : 0;
    seek.style.setProperty('--album-progress',percent+'%');
    seek.setAttribute('aria-valuetext',formatTime(position)+' of '+formatTime(duration));
  }

  audio.addEventListener('loadedmetadata',()=>{
    if (Number.isFinite(audio.duration) && audio.duration>0) {
      seek.max=audio.duration;
      seek.disabled=false;
      updateProgress(audio.currentTime,audio.duration);
    }
  });
  audio.addEventListener('timeupdate',()=>{
    if (!seek.disabled && !scrub) updateProgress(audio.currentTime,audio.duration);
  });

  function syncPlayback() {
    const paused=audio.paused || audio.ended;
    play.setAttribute('aria-label',paused?'Play':'Pause');
    if (paused) player.removeAttribute('data-spinning');
  }

  for (const event of ['play','pause','ended']) audio.addEventListener(event,syncPlayback);
  audio.addEventListener('playing',()=>{
    player.toggleAttribute('data-spinning',!audio.paused && !audio.ended);
  });
  audio.addEventListener('waiting',()=>player.removeAttribute('data-spinning'));
  audio.addEventListener('error',()=>{ if (audio.error) unavailable(); });
  component.addEventListener('demo-open',unlockSound);
  component.addEventListener('demo-close',()=>{
    ++playbackRequest;
    audio.pause();
    endScrub();
    finishMorph();
    swipe=null;
    reveal(-1);
  });
})();
