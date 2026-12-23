// Endover, after the campus sculpture by Tony Rosenthal.
(() => {
  const canvas = document.getElementById('endover');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const turn = 2 * Math.PI;
  // Desktop and touch share the same release physics. Times are milliseconds.
  const spin = {
    radiansPerPixel: Math.PI / (2 * 76),
    sampleWindowMs: 65,
    releaseGain: 1,
    minimumReleaseSpeed: .4, // Keeps even the slowest drag visibly coasting.
    friction: 2.4, // Per second. Lower values coast farther.
    maxSpeed: 24, // Radians per second.
    stopSpeed: .08
  };
  // Honor settings saved during testing on this device.
  try {
    const saved = JSON.parse(localStorage.getItem('endover-spin-v1'));
    if (Number.isFinite(saved?.releaseGain) && saved.releaseGain >= .2 && saved.releaseGain <= 3) {
      spin.releaseGain = saved.releaseGain;
    }
    if (Number.isFinite(saved?.friction) && saved.friction >= .3 && saved.friction <= 8) {
      spin.friction = saved.friction;
    }
  } catch { /* Use defaults when storage is unavailable. */ }

  let angle = 0;
  let speed = 0;
  let frame = 0;
  let previousTime = 0;
  let drag = null;

  // The body diagonal is vertical. The spindle and plinth stay in world space.
  let cosine, sine;
  function project(point, perspective = true) {
    const [x, y, z] = point;
    const across = (x - y) / Math.sqrt(2);
    const forward = (x + y - 2 * z) / Math.sqrt(6);
    const up = (x + y + z) / Math.sqrt(3);
    const side = across * cosine + forward * sine;
    const depth = forward * cosine - across * sine;
    const viewDepth = depth * 0.994 + up * 0.11;
    const scale = perspective ? 19.4 / (1 - viewDepth / 12) : 19.4;
    return [38 + scale * side, 36 - scale * (up * 0.994 - depth * 0.11), viewDepth];
  }

  // A charcoal substrate shows through the channels between stepped metal plates.
  const plates = [
    [[0,0],[.38,0],[.38,.21],[.49,.21],[.49,.48],[.22,.48],[.22,.42],[0,.42]],
    [[.40,0],[1,0],[1,.32],[.77,.32],[.77,.48],[.51,.48],[.51,.19],[.40,.19]],
    [[0,.44],[.20,.44],[.20,.50],[.49,.50],[.49,.75],[.34,.75],[.34,1],[0,1]],
    [[.36,1],[.36,.77],[.51,.77],[.51,.50],[.79,.50],[.79,.34],[1,.34],[1,1]]
  ];
  function polygon(points, fill, edge) {
    ctx.beginPath();
    points.forEach(([x,y], i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (edge) {
      ctx.strokeStyle = edge;
      ctx.lineWidth = .32;
      ctx.stroke();
    }
  }

  function draw() {
    cosine = Math.cos(angle + 0.19);
    sine = Math.sin(angle + 0.19);
    const scale = Math.max(2, window.devicePixelRatio || 1);
    const size = Math.round(76 * scale);
    if (canvas.width !== size) canvas.width = canvas.height = size;
    ctx.setTransform(size / 76, 0, 0, size / 76, 0, 0);
    ctx.clearRect(0, 0, 76, 76);
    ctx.fillStyle = 'rgba(86,83,79,.17)';
    ctx.beginPath();
    ctx.ellipse(39, 72, 16, 2.2, 0, 0, turn);
    ctx.fill();
    polygon([[24,69],[39,67],[52,69],[39,72]], '#aaa69e');
    polygon([[24,69],[39,72],[39,74],[24,71]], '#8b8883');
    polygon([[39,72],[52,69],[52,71],[39,74]], '#706e6b');
    ctx.fillStyle = '#414345';
    ctx.fillRect(35.7, 65, 4.6, 5);

    for (let axis = 0; axis < 3; axis++) {
      for (const sign of [-1, 1]) {
        const normal = [0,0,0];
        normal[axis] = sign;
        const [nx, ny, nz] = project(normal, false);
        if (nz <= 1 / 12) continue;
        function facePoint([u,v], height = 0) {
          const point = [...normal];
          point[axis] *= 1 + height;
          point[(axis + 1) % 3] = sign * (2*u - 1);
          point[(axis + 2) % 3] = 2*v - 1;
          return project(point);
        }
        polygon([[0,0],[1,0],[1,1],[0,1]].map(uv => facePoint(uv)), '#202225');
        const light = Math.max(0, (38-nx)*.037 + (36-ny)*.042 + nz*.18);
        plates.forEach((plate, i) => {
          const level = Math.round(40 + 82 * light + [1,-3,3,0][i]);
          const fill = ctx.createLinearGradient(nx-12, ny-18, nx+12, ny+18);
          fill.addColorStop(0, 'rgb(' + [level+7,level+8,level+9] + ')');
          fill.addColorStop(1, 'rgb(' + [level-4,level-3,level-2] + ')');
          // The exposed sides of each raised plate catch light along the channel.
          const bottom = plate.map(uv => facePoint(uv));
          const top = plate.map(uv => facePoint(uv, .037));
          for (let j = 0; j < plate.length; j++) {
            const k = (j + 1) % plate.length;
            polygon([bottom[j], bottom[k], top[k], top[j]], '#26292b');
          }
          polygon(top, fill, 'rgba(190,195,197,.46)');
        });
      }
    }
    const degrees = (Math.round(angle * 360 / turn) % 360 + 360) % 360;
    canvas.setAttribute('aria-valuenow', degrees);
  }

  function stop() {
    cancelAnimationFrame(frame);
    speed = 0;
  }
  function coast(velocity) {
    stop();
    if (motion.matches || Math.abs(velocity) < spin.stopSpeed) return;
    speed = Math.max(-spin.maxSpeed, Math.min(spin.maxSpeed, velocity));
    previousTime = performance.now();
    function tick(now) {
      const dt = (now - previousTime) / 1000;
      previousTime = now;
      const decay = Math.exp(-spin.friction * dt);
      angle += speed * (1 - decay) / spin.friction;
      speed *= decay;
      draw();
      if (Math.abs(speed) > spin.stopSpeed) frame = requestAnimationFrame(tick);
      else speed = 0;
    }
    frame = requestAnimationFrame(tick);
  }

  function spinOnce() {
    if (motion.matches) {
      angle += turn / 8;
      draw();
    } else {
      const direction = speed < 0 ? -1 : 1;
      coast(speed + direction * turn * spin.friction);
    }
  }

  let rebound;
  canvas.addEventListener('pointerdown', e => {
    if (drag || !e.isPrimary || e.button !== 0) return;
    rebound?.cancel();
    canvas.classList.toggle('is-pressed', e.pointerType === 'touch');
    drag = {id:e.pointerId, startX:e.clientX, startY:e.clientY, active:false,
      lastX:e.clientX, history:[[e.timeStamp, e.clientX]]};
    canvas.setPointerCapture(e.pointerId);
  });
  function track(e) {
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (Math.abs(dy) > 8) drag.movedVertically = true;
    if (drag.movedVertically) canvas.classList.remove('is-pressed');
    if (!drag.active) {
      if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(dy)) return;
      stop();
      drag.active = true;
      canvas.classList.remove('is-pressed');
    }
    if (e.clientX === drag.lastX) return;
    const direction = Math.sign(e.clientX - drag.lastX);
    if (drag.direction && direction !== drag.direction) {
      drag.history = drag.history.slice(-1);
    }
    drag.direction = direction;
    angle += (e.clientX - drag.lastX) * spin.radiansPerPixel;
    drag.lastX = e.clientX;
    const history = drag.history;
    history.push([e.timeStamp, e.clientX]);
    while (history.length > 2 && history[1][0] <= e.timeStamp - spin.sampleWindowMs) history.shift();
    draw();
  }
  canvas.addEventListener('pointermove', track);
  canvas.addEventListener('pointerup', e => {
    if (!drag || drag.id !== e.pointerId) return;
    track(e);
    canvas.classList.remove('is-pressed');
    const [startTime, startX] = drag.history[0];
    const [lastTime, lastX] = drag.history[drag.history.length - 1];
    if (drag.active) {
      const elapsedMs = Math.max(1, lastTime - startTime);
      const dragSpeed = Math.abs(lastX - startX) * spin.radiansPerPixel * 1000 / elapsedMs;
      const releaseSpeed = Math.max(spin.minimumReleaseSpeed, dragSpeed * spin.releaseGain);
      coast(drag.direction * releaseSpeed);
    } else if (!drag.movedVertically) {
      if (e.pointerType === 'touch' && !motion.matches) {
        rebound = canvas.animate([
          { transform: 'scale(.96)' },
          { transform: 'scale(1.045)', offset: .55 },
          { transform: 'scale(1)' }
        ], { duration: 220, easing: 'ease-out' });
      }
      spinOnce();
    }
    drag = null;
  });
  function cancel(e) {
    if (drag && drag.id === e.pointerId) {
      canvas.classList.remove('is-pressed');
      drag = null;
    }
  }
  canvas.addEventListener('pointercancel', cancel);
  canvas.addEventListener('lostpointercapture', cancel);
  canvas.addEventListener('keydown', e => {
    if (drag) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (!e.repeat) spinOnce();
      return;
    }
    const steps = {ArrowLeft:-1, ArrowDown:-1, ArrowRight:1, ArrowUp:1};
    if (!(e.key in steps) && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    stop();
    if (e.key === 'Home') angle = 0;
    else if (e.key === 'End') angle = turn * 359 / 360;
    else angle += steps[e.key] * turn / 24;
    draw();
  });
  motion.addEventListener('change', stop);
  draw();
  coast(.95);
})();
