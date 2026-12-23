(() => {
  const player = document.querySelector('.record-player');
  const glow = player.querySelector('.record-glow');
  const deck = player.querySelector('.record-deck');
  const toggle = player.querySelector('.record-toggle');
  const disc = player.querySelector('.record-disc');
  const artwork = disc.querySelector('img');
  const ring = player.querySelector('.record-ring');
  const progress = player.querySelector('.record-ring-progress');
  const title = player.querySelector('.record-track strong');
  const artist = player.querySelector('.record-track span');
  const errorMessage = player.querySelector('.record-error');
  const audio = player.querySelector('audio');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const tracks = featuredTracks;
  // The album picker already loads all five covers.
  const covers = tracks.map(track => track.art);

  let selected = 0;
  let displayed = -1;
  let open = false;
  let wantsPlayback = false;
  let playing = false;
  let angle = 0;
  let scrub;
  let touchSwipe;
  let suppressTap = false;
  let wheelSwipe;
  let feedbackTimer;
  let frame;
  let settle;
  let playRequest = 0;

  const previewTile = document.querySelector('.demo-tile[data-demo="record"]');
  const previewCover = covers[0];
  previewTile.querySelector('.record-preview img').dataset.src = previewCover;
  previewTile.querySelector('.record-glow').append(createGlowLayer(previewCover));

  function showTrack() {
    const track = tracks[selected];
    title.textContent = track.title;
    artist.textContent = track.artist;
    errorMessage.querySelector('a').href = 'https://music.apple.com/us/' + track.release;
  }

  function showArtwork() {
    if (displayed === selected) return;
    displayed = selected;
    artwork.src = covers[selected];
    player.style.setProperty('--record-accent', tracks[selected].accent);
    showGlow(artwork.src);
  }

  function createGlowLayer(src) {
    const layer = document.createElement('span');
    layer.className = 'record-glow-layer';
    layer.style.backgroundImage = `url(${JSON.stringify(src)})`;
    return layer;
  }

  function showGlow(src) {
    const layer = createGlowLayer(src);
    if (reducedMotion.matches || !open || !glow.firstElementChild) {
      glow.replaceChildren(layer);
      return;
    }

    // Keep the old artwork underneath until the incoming layer is opaque.
    glow.append(layer);
    const fade = layer.animate([{opacity: 0}, {opacity: 1}], {
      duration: 850,
      easing: 'cubic-bezier(.4,0,.2,1)',
    });
    fade.onfinish = () => {
      while (layer.previousElementSibling) layer.previousElementSibling.remove();
    };
  }

  function syncProgress() {
    const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
    const position = duration ? Math.min(audio.currentTime, duration) : 0;
    progress.style.strokeDashoffset = duration ? 1 - position / duration : 1;
    if (ring.getAttribute('aria-valuemax') !== String(Math.floor(duration))) {
      ring.setAttribute('aria-valuemax', String(Math.floor(duration)));
    }
    if (ring.getAttribute('aria-disabled') !== String(!duration)) {
      ring.setAttribute('aria-disabled', String(!duration));
    }
    const seconds = Math.floor(position);
    if (ring.getAttribute('aria-valuenow') !== String(seconds)) {
      ring.setAttribute('aria-valuenow', String(seconds));
    }
    progress.style.opacity = position > 0 ? '1' : '0';
  }

  function tick() {
    syncProgress();
    frame = requestAnimationFrame(tick);
  }

  function syncPlayback() {
    const active = open && wantsPlayback && !audio.ended;
    toggle.setAttribute('aria-label', active ? 'Pause' : 'Play');
    player.toggleAttribute('data-playing', active);
    const spinning = active && playing && !audio.paused;
    player.toggleAttribute('data-spinning', spinning);
    if (spinning && !frame) frame = requestAnimationFrame(tick);
    if (!spinning) {
      cancelAnimationFrame(frame);
      frame = undefined;
      syncProgress();
    }
  }

  function loadTrack() {
    ++playRequest;
    audio.pause();
    playing = false;
    errorMessage.hidden = true;
    audio.src = tracks[selected].clip;
    syncProgress();
    syncPlayback();
    if (wantsPlayback) requestPlay();
  }

  async function requestPlay() {
    const request = ++playRequest;
    wantsPlayback = true;
    errorMessage.hidden = true;
    syncPlayback();
    try {
      await audio.play();
    } catch (error) {
      if (request === playRequest) {
        wantsPlayback = false;
        syncPlayback();
        if (error.name !== 'AbortError' && error.name !== 'NotAllowedError') errorMessage.hidden = false;
      }
    }
  }

  function pausePlayback() {
    wantsPlayback = false;
    ++playRequest;
    audio.pause();
    syncPlayback();
  }

  function finishSettle() {
    if (!settle) return;
    settle.cancel();
    settle = undefined;
    disc.style.transform = `rotate(${angle}deg)`;
    showArtwork();
    player.removeAttribute('data-settling');
  }

  function spinToNextTrack(direction) {
    if (reducedMotion.matches) {
      showArtwork();
      return;
    }

    const endAngle = angle + 72 * direction;
    player.setAttribute('data-settling', '');
    const animation = disc.animate([
      {transform: `rotate(${angle}deg)`},
      {transform: `rotate(${endAngle}deg)`},
    ], {duration: 290, easing: 'cubic-bezier(.18,.65,.25,1)', fill: 'forwards'});
    angle = endAngle % 360;
    settle = animation;
    animation.onfinish = () => {
      if (settle === animation) finishSettle();
    };
  }

  function moveTrack(direction) {
    finishSettle();
    selected = (selected + direction + tracks.length) % tracks.length;
    showTrack();
    loadTrack();
    spinToNextTrack(direction);
  }

  function swipeTrack(direction) {
    moveTrack(direction);
    player.setAttribute('data-swipe-learned', '');
  }

  // Trackpads send wheel events for two-finger swipes, without a pointerdown.
  player.addEventListener('wheel', event => {
    if (!open || event.ctrlKey || scrub) return;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? deck.clientWidth : 1;
    const x = event.deltaX * unit;
    const magnitude = Math.abs(x);
    // Keep diagonal events from reaching the dialog's wheel-to-close handler.
    event.preventDefault();
    event.stopPropagation();
    if (!wheelSwipe || event.timeStamp - wheelSwipe.time > 90) {
      wheelSwipe = {distance: 0, direction: 0, peak: 0, low: Infinity};
    }
    wheelSwipe.time = event.timeStamp;
    if (!magnitude || magnitude <= Math.abs(event.deltaY * unit)) return;

    const direction = Math.sign(x);
    if (wheelSwipe.direction) {
      // A new impulse can arrive while the previous swipe still has momentum.
      const reversed = direction !== wheelSwipe.direction && magnitude >= 8;
      const renewed = direction === wheelSwipe.direction && magnitude >= 8 &&
        wheelSwipe.low <= wheelSwipe.peak * .5 && magnitude >= wheelSwipe.low * 1.7;
      if (!reversed && !renewed) {
        if (direction === wheelSwipe.direction) {
          if (magnitude >= wheelSwipe.peak) {
            wheelSwipe.peak = magnitude;
            wheelSwipe.low = Infinity;
          } else {
            wheelSwipe.low = Math.min(wheelSwipe.low, magnitude);
          }
        }
        return;
      }
      wheelSwipe.direction = 0;
      wheelSwipe.distance = 0;
    }
    wheelSwipe.distance += x;
    if (Math.abs(wheelSwipe.distance) >= 10) {
      wheelSwipe.direction = Math.sign(wheelSwipe.distance);
      wheelSwipe.peak = magnitude;
      wheelSwipe.low = Infinity;
      // Positive scroll moves the content left under a natural-scroll swipe.
      swipeTrack(-wheelSwipe.direction);
    }
  }, {passive: false});

  toggle.addEventListener('pointerdown', event => {
    if (!event.isPrimary) {
      if (event.pointerType === 'touch' && touchSwipe) {
        touchSwipe = undefined;
        suppressTap = true;
      }
      return;
    }
    suppressTap = false;
    if (event.pointerType !== 'touch' || scrub) return;
    touchSwipe = {id: event.pointerId, x: event.clientX, y: event.clientY};
    toggle.setPointerCapture(event.pointerId);
  });

  toggle.addEventListener('pointerup', event => {
    if (touchSwipe?.id !== event.pointerId) return;
    const x = event.clientX - touchSwipe.x;
    const y = event.clientY - touchSwipe.y;
    touchSwipe = undefined;
    suppressTap = Math.max(Math.abs(x), Math.abs(y)) >= 12;
    if (Math.abs(x) >= 12 && Math.abs(x) > Math.abs(y)) swipeTrack(Math.sign(x));
  });

  for (const type of ['pointercancel', 'lostpointercapture']) {
    toggle.addEventListener(type, event => {
      if (touchSwipe?.id === event.pointerId) touchSwipe = undefined;
    });
  }

  toggle.addEventListener('click', event => {
    if (suppressTap && event.detail !== 0) {
      suppressTap = false;
      return;
    }
    if (wantsPlayback) pausePlayback();
    else requestPlay();
    if (event.pointerType === 'touch' || matchMedia('(hover: none)').matches) {
      player.setAttribute('data-feedback', '');
      clearTimeout(feedbackTimer);
      feedbackTimer = setTimeout(() => player.removeAttribute('data-feedback'), 650);
    }
  });

  toggle.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    if (event.repeat || scrub) return;
    moveTrack(event.key === 'ArrowLeft' ? -1 : 1);
  });

  function lapAt(event) {
    const bounds = deck.getBoundingClientRect();
    const x = event.clientX - bounds.left - bounds.width / 2;
    const y = event.clientY - bounds.top - bounds.height / 2;
    if (Math.hypot(x, y) < bounds.width * .15) return null;
    return (Math.atan2(x, -y) / (2 * Math.PI) + 1) % 1;
  }

  function seekTo(seconds) {
    if (!Number.isFinite(audio.duration)) return;
    audio.currentTime = Math.max(0, Math.min(seconds, audio.duration));
    syncProgress();
  }

  ring.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary || scrub || !Number.isFinite(audio.duration)) return;
    const lap = lapAt(event);
    if (lap === null) return;
    ring.setPointerCapture(event.pointerId);
    scrub = {id: event.pointerId, lap, position: lap};
    seekTo(lap * audio.duration);
  });

  ring.addEventListener('pointermove', event => {
    if (scrub?.id !== event.pointerId) return;
    const lap = lapAt(event);
    if (lap === null) return;
    const travel = (lap - scrub.lap + 1.5) % 1 - .5;
    scrub.position = Math.max(0, Math.min(1, scrub.position + travel));
    scrub.lap = lap;
    seekTo(scrub.position * audio.duration);
  });

  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    ring.addEventListener(event, pointer => {
      if (scrub?.id === pointer.pointerId) scrub = undefined;
    });
  }
  ring.addEventListener('keydown', event => {
    const jump = {ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5, Home: -Infinity, End: Infinity};
    if (!Object.hasOwn(jump, event.key)) return;
    event.preventDefault();
    seekTo(audio.currentTime + jump[event.key]);
  });

  for (const event of ['loadedmetadata', 'durationchange', 'timeupdate', 'seeking', 'emptied']) {
    audio.addEventListener(event, syncProgress);
  }
  audio.addEventListener('play', syncPlayback);
  audio.addEventListener('playing', () => {
    playing = true;
    syncPlayback();
  });
  for (const event of ['pause', 'waiting', 'ended', 'error']) {
    audio.addEventListener(event, () => {
      playing = false;
      if ((event === 'ended' && audio.ended) || (event === 'error' && audio.error)) {
        wantsPlayback = false;
      }
      syncPlayback();
      if (event === 'error' && audio.error) errorMessage.hidden = false;
    });
  }

  player.addEventListener('demo-open', () => {
    open = true;
    if (!audio.hasAttribute('src')) {
      audio.preload = 'metadata';
      loadTrack();
    }
  });
  player.addEventListener('demo-close', () => {
    open = false;
    playing = false;
    pausePlayback();
    finishSettle();
    scrub = undefined;
    touchSwipe = undefined;
    suppressTap = false;
    wheelSwipe = undefined;
    clearTimeout(feedbackTimer);
    player.removeAttribute('data-feedback');
  });

  showTrack();
  player.addEventListener('prepare-art', showArtwork, {once:true});
})();
