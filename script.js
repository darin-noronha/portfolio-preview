// ---- Fallback for browsers without the canvas view timeline -----------
// Progress p runs 0 -> 1 while the canvas's bottom edge travels from the
// bottom of the viewport to the top. Side inset follows p (eased slightly);
// the corner radius rounds in over the first 40% of that travel.
(() => {
  const timeline = "(timeline-scope: --canvas-view) and (animation-range: cover calc(100% - 100dvh) cover 100%) and (opacity: pow(0.5, 1.15))";
  if (CSS.supports(timeline)) return;

  const canvas = document.getElementById("canvas");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const smoothstep = (t) => t * t * (3 - 2 * t);
  const clamp01 = (v) => Math.min(1, Math.max(0, v));

  function readPx(name) {
    // Resolve a CSS length (may be clamp()/vw) to pixels via a probe.
    const probe = document.createElement("div");
    probe.style.cssText = `position:absolute;visibility:hidden;width:var(${name})`;
    document.body.appendChild(probe);
    const px = probe.getBoundingClientRect().width;
    probe.remove();
    return px;
  }

  let insetMax = 0;
  let radiusMax = 0;
  let lastSurface = "";

  function measure() {
    insetMax = readPx("--canvas-inset-max");
    radiusMax = readPx("--canvas-radius-max");
  }

  function updateCanvas() {
    const vh = window.innerHeight;
    // Use layout coordinates so the project sheet’s scale cannot move the Lab boundary.
    const bottom = canvas.offsetTop + canvas.offsetHeight - window.scrollY;
    const p = reducedMotion.matches ? 0 : clamp01((vh - bottom) / vh);
    const inset = insetMax * (1 - Math.pow(1 - p, 1.15));
    const radius = radiusMax * smoothstep(clamp01(p / 0.4));
    canvas.style.setProperty("--canvas-inset", `${inset.toFixed(2)}px`);
    canvas.style.setProperty("--canvas-radius", `${radius.toFixed(2)}px`);

    const surface = bottom < vh ? "lab" : "page";
    if (surface !== lastSurface) {
      document.documentElement.dataset.surface = surface;
      lastSurface = surface;
    }
  }

  measure();
  updateCanvas();
  window.addEventListener("scroll", updateCanvas, { passive: true });
  window.addEventListener("pageshow", updateCanvas);
  window.addEventListener("resize", () => { measure(); updateCanvas(); });
  reducedMotion.addEventListener("change", updateCanvas);
  new ResizeObserver(updateCanvas).observe(canvas);
})();
