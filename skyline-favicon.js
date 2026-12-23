(() => {
  const icon = document.getElementById('skyline-favicon');
  const lightSection = document.getElementById('canvas');
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 32;
  const ctx = canvas.getContext('2d');
  if (!icon || !lightSection || !ctx) return;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const frameSteps = 48;

  const buildings = [
    [2, 17, 5, 10],
    [7, 11, 7, 16],
    [14, 16, 5, 11],
    [22, 14, 8, 13],
    [24, 11, 4, 3],
    [19, 21, 3, 6],
  ];
  const windows = [
    [4, 20, 2, 3, 0.66],
    [9, 14, 2, 10, 0.56],
    [15, 19, 2, 5, 0.72],
    [20, 23, 2, 2, 0.78],
    [24, 17, 2, 7, 0.61],
  ];
  const palette = {
    sunrise: [255, 191, 128],
    sunset: [203, 142, 199],
    night: [25, 28, 65],
    building: [[37, 38, 55], [9, 15, 36]],
    window: [[243, 231, 217], [77, 81, 106]],
    lit: [255, 205, 112],
  };

  const clamp = (value) => Math.max(0, Math.min(1, value));

  function fade(start, end, progress) {
    const amount = clamp((progress - start) / (end - start));
    return amount * amount * (3 - 2 * amount);
  }

  function mix(from, to, amount) {
    return from.map((channel, index) => Math.round(channel + (to[index] - channel) * amount));
  }

  function circle(x, y, radius, fill) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 2 * Math.PI);
    ctx.fillStyle = fill;
    ctx.fill();
  }

  function draw(progress) {
    const darkness = fade(0.48, 1, progress);
    const twilight = mix(palette.sunrise, palette.sunset, fade(0, 0.48, progress));
    const sky = `rgb(${mix(twilight, palette.night, darkness).join(',')})`;

    ctx.clearRect(0, 0, 32, 32);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(0, 0, 32, 32, 6);
    ctx.clip();
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 32, 32);

    // The sun sets behind the right tower and the moon rises from the left.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, 32, 25);
    ctx.clip();
    const sunSet = clamp(progress / 0.54);
    const moonRise = clamp((progress - 0.48) / 0.52);
    const sunY = 30 - 23 * Math.cos(sunSet * Math.PI / 2);
    const moonX = 4 + 12 * moonRise;
    const moonY = 30 - 23 * Math.sin(moonRise * Math.PI / 2);
    circle(16 + 12 * sunSet, sunY, 3.5, '#d88021');
    circle(moonX, moonY, 3.5, '#fff3c9');
    circle(moonX + 1.7, moonY - 1.2, 2.9, sky);
    ctx.restore();

    ctx.fillStyle = `rgb(${mix(...palette.building, darkness).join(',')})`;
    for (const rect of buildings) ctx.fillRect(...rect);
    ctx.fillRect(3, 27, 26, 2);

    const unlit = mix(...palette.window, darkness);
    for (const [left, top, width, height, lightOn] of windows) {
      const brightness = fade(lightOn, lightOn + 0.12, progress);
      ctx.fillStyle = `rgb(${mix(unlit, palette.lit, brightness).join(',')})`;
      ctx.fillRect(left, top, width, height);
    }
    ctx.restore();
  }

  let frameRequest;
  let previousStep;
  const frames = new Map(); // Bounded by frameSteps + 1, including both endpoints.

  function update() {
    frameRequest = undefined;
    if (document.hidden) return;
    // Match the light canvas transition in script.js using untransformed layout.
    const viewport = window.innerHeight;
    const bottom = lightSection.offsetTop + lightSection.offsetHeight - window.scrollY;
    const progress = clamp((viewport - bottom) / viewport);
    const step = reducedMotion.matches
      ? Math.round(progress) * frameSteps
      : Math.floor(progress * frameSteps);
    if (step === previousStep) return;

    previousStep = step;
    if (!frames.has(step)) {
      draw(step / frameSteps);
      frames.set(step, canvas.toDataURL('image/png'));
    }
    const frame = frames.get(step);
    if (icon.href !== frame) {
      icon.type = 'image/png';
      icon.sizes.value = '32x32';
      icon.href = frame;
    }
  }

  function scheduleUpdate() {
    if (!document.hidden && frameRequest === undefined) {
      frameRequest = window.requestAnimationFrame(update);
    }
  }

  window.addEventListener('scroll', scheduleUpdate, { passive: true });
  window.addEventListener('resize', scheduleUpdate);
  window.addEventListener('pageshow', scheduleUpdate);
  document.addEventListener('visibilitychange', scheduleUpdate);
  reducedMotion.addEventListener('change', scheduleUpdate);
  new ResizeObserver(scheduleUpdate).observe(lightSection);
  update();
})();
