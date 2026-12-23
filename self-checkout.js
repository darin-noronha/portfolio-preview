(() => {
  const demo = document.querySelector('[data-live="checkout"]');
  const scene = demo.querySelector('.checkout-scene');
  const groceries = scene.querySelector('.checkout-groceries');
  const bag = scene.querySelector('.checkout-bag');
  const packed = scene.querySelector('.checkout-bagged');
  const scanner = scene.querySelector('.checkout-glass');
  const receipt = scene.querySelector('.checkout-receipt');
  const lines = receipt.querySelector('.checkout-lines');
  const instructions = receipt.querySelector('.checkout-instructions');
  const total = receipt.querySelector('.checkout-total strong');
  const pay = scene.querySelector('.checkout-pay');
  const resetButton = scene.querySelector('.checkout-reset');
  const card = scene.querySelector('.checkout-card');
  const terminal = scene.querySelector('.checkout-terminal');
  const status = scene.querySelector('.checkout-status');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const products = [
    { id: 'bread', name: 'Bread', cents: 429 },
    { id: 'milk', name: 'Milk', cents: 349 },
    { id: 'chocolate', name: 'Chocolate', cents: 279 },
    { id: 'grapes', name: 'Grapes', cents: 599 }
  ];
  // This fixed basket contains only positive, sub-$100 USD amounts.
  const price = cents => '$' + (cents / 100).toFixed(2);
  const flights = new Map();
  let selection;
  let drag;
  let subtotal = 0;
  let bagged = 0;
  let cueTimer;
  let finishMorph;
  let audio;
  let keyboardPay = false;
  let phase = 'shopping';

  function art(id) {
    const shape = document.createElement('span');
    shape.className = 'checkout-art';
    shape.dataset.checkoutArt = id;
    shape.setAttribute('aria-hidden', 'true');
    return shape;
  }

  const previewGroceries = document.querySelector('[data-checkout-preview-groceries]');
  document.querySelector('.checkout-mini-product').classList.add('checkout-art');
  for (const product of products) {
    const previewItem = document.createElement('span');
    previewItem.className = 'checkout-grocery';
    previewItem.dataset.product = product.id;
    previewItem.append(art(product.id));
    previewGroceries.append(previewItem);

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'checkout-grocery';
    button.dataset.product = product.id;
    button.dataset.demoGesture = '';
    button.setAttribute('aria-label', product.name);
    button.setAttribute('aria-pressed', 'false');
    button.append(art(product.id));
    button.addEventListener('pointerdown', event => startDrag(event, product));
    button.addEventListener('click', event => {
      select(selection === product ? null : product);
      if (selection) {
        const scanned = product.state === 'scanned';
        announce(scanned ? `${product.name} selected. Activate the bag.` :
          `${product.name} selected. Activate the scanner.`);
        if (!event.detail) (scanned ? bag : scanner).focus();
      }
    });
    groceries.append(button);
    product.button = button;
  }

  function announce(message) {
    status.textContent = message;
  }

  function setPhase(next) {
    phase = next;
    scene.dataset.phase = next;
  }

  function select(product) {
    selection = product;
    for (const item of products) {
      item.button.setAttribute('aria-pressed', String(item === product));
    }
    scanner.setAttribute('aria-disabled', String(!product || product.state !== 'basket'));
    bag.setAttribute('aria-disabled', String(!product || product.state !== 'scanned'));
  }

  function cue(value, duration = 0) {
    clearTimeout(cueTimer);
    scene.dataset.cue = value;
    if (duration) {
      cueTimer = setTimeout(() => { delete scene.dataset.cue; }, duration);
    }
  }

  function enableAudio() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    try {
      audio ||= new Audio();
      if (audio.state === 'suspended') audio.resume().catch(() => {});
    } catch {
      // The scanner's visual feedback still runs when audio is unavailable.
    }
  }

  function scanTick() {
    if (audio?.state !== 'running') return;
    const now = audio.currentTime;
    const tone = audio.createOscillator();
    const gain = audio.createGain();
    tone.frequency.setValueAtTime(830, now);
    tone.frequency.exponentialRampToValueAtTime(1150, now + .045);
    gain.gain.setValueAtTime(.0001, now);
    gain.gain.exponentialRampToValueAtTime(.06, now + .009);
    gain.gain.exponentialRampToValueAtTime(.0001, now + .09);
    tone.connect(gain).connect(audio.destination);
    tone.start(now);
    tone.stop(now + .1);
  }

  function point(rect, x = .5, y = .5) {
    return { x: rect.left + rect.width * x, y: rect.top + rect.height * y };
  }

  function pose(element, position, scale = 1, rotation = 0) {
    const origin = scene.getBoundingClientRect();
    const x = position.x - origin.left - element.offsetWidth / 2;
    const y = position.y - origin.top - element.offsetHeight / 2;
    return `translate(${x}px, ${y}px) rotate(${rotation}deg) scale(${scale})`;
  }

  function floating(shape, width, height) {
    const element = document.createElement('span');
    element.className = 'checkout-flight';
    element.setAttribute('aria-hidden', 'true');
    Object.assign(element.style, { left: '0', top: '0', width: `${width}px`, height: `${height}px` });
    element.append(shape);
    scene.append(element);
    return element;
  }

  function animateFlight(element, frames, duration, done, easing = 'cubic-bezier(.23,1,.32,1)') {
    if (reduced.matches) {
      element.remove();
      done();
      return;
    }
    const animation = element.animate(frames, { duration, easing, fill: 'both' });
    flights.set(element, animation);
    animation.onfinish = () => {
      flights.delete(element);
      element.remove();
      done();
    };
  }

  function scan(product, keyboard) {
    if (product.state !== 'basket') return;
    finishMorph?.();
    product.state = 'scanned';
    subtotal += product.cents;
    select(product);
    cue('scanned', 330);
    scanTick();
    instructions.hidden = true;

    const line = document.createElement('li');
    const name = document.createElement('span');
    const amount = document.createElement('strong');
    name.textContent = product.name;
    amount.textContent = price(product.cents);
    line.append(name, amount);
    lines.append(line);
    announce(`${product.name} scanned, ${amount.textContent}. Bag the item.`);

    const reveal = () => {
      line.style.removeProperty('opacity');
      total.textContent = price(subtotal);
      finishMorph = null;
    };

    if (reduced.matches || keyboard) {
      reveal();
      return;
    }

    line.style.opacity = '0';
    const screen = receipt.getBoundingClientRect();
    const size = Math.min(screen.width * .43, screen.height * .52, 112);
    const center = point(screen, .5, .48);
    const target = point(amount.getBoundingClientRect());
    const image = floating(art(product.id), size * .85, size);
    const middle = pose(image, center);
    animateFlight(image, [
      { transform: pose(image, { x: center.x, y: center.y + 10 }, .75), opacity: 0, offset: 0 },
      { transform: middle, opacity: 1, offset: .22 },
      { transform: middle, opacity: 1, offset: .40 },
      { transform: pose(image, target, .22), opacity: .78, offset: .82 },
      { transform: pose(image, target, .15), opacity: 0, offset: 1 }
    ], 460, reveal, 'cubic-bezier(.45,0,.25,1)');
    finishMorph = () => {
      flights.get(image)?.cancel();
      flights.delete(image);
      image.remove();
      reveal();
    };
  }

  function pack(product, image, keyboard = false) {
    if (product.state !== 'scanned') return;
    product.state = 'packing';
    const source = product.button;
    const origin = point(source.getBoundingClientRect());
    const { offsetWidth: width, offsetHeight: height } = source;
    source.hidden = true;
    select(null);

    function settle() {
      product.state = 'bagged';
      const item = art(product.id);
      item.style.setProperty('--slot', bagged);
      packed.append(item);
      bagged += 1;
      if (bagged === products.length) {
        finishMorph?.();
        pay.textContent = `Pay ${price(subtotal)}`;
        pay.hidden = false;
        announce('All four items are bagged. Pay on the checkout screen.');
        if (keyboard) pay.focus();
      } else {
        announce(`${product.name} bagged.`);
        if (keyboard) products.find(item => item.state === 'basket')?.button.focus();
      }
    }

    if (keyboard || reduced.matches) {
      image?.remove();
      settle();
      return;
    }
    if (!image) {
      image = floating(art(product.id), width, height);
      image.style.transform = pose(image, origin);
    }
    const opening = bag.getBoundingClientRect();
    const approach = point(opening, .5, .13);
    const inside = point(opening, .5, .49);
    animateFlight(image, [
      { transform: image.style.transform, opacity: 1 },
      { transform: pose(image, approach, .8), opacity: 1, offset: .69 },
      { transform: pose(image, inside, .55), opacity: 0 }
    ], 290, settle);
  }

  function inside(position, rect) {
    return position.x >= rect.left && position.x <= rect.right &&
      position.y >= rect.top && position.y <= rect.bottom;
  }

  // Test the entire pointer segment so a fast swipe cannot skip over the glass.
  function crosses(from, to, rect) {
    let start = 0;
    let end = 1;
    for (const [a, b, min, max] of [
      [from.x, to.x, rect.left, rect.right], [from.y, to.y, rect.top, rect.bottom]
    ]) {
      if (a === b) {
        if (a < min || a > max) return false;
        continue;
      }
      const t1 = (min - a) / (b - a);
      const t2 = (max - a) / (b - a);
      start = Math.max(start, Math.min(t1, t2));
      end = Math.min(end, Math.max(t1, t2));
      if (start > end) return false;
    }
    return true;
  }

  function startDrag(event, product) {
    if (!event.isPrimary || event.button !== 0 || drag) return;
    if (product ? phase !== 'shopping' || !['basket', 'scanned'].includes(product.state) : phase !== 'payment') return;
    enableAudio();
    const source = event.currentTarget;
    const start = { x: event.clientX, y: event.clientY };
    drag = { pointer: event.pointerId, source, product, start, center: point(source.getBoundingClientRect()) };
    drag.last = drag.center;
  }

  function moveDrag(event) {
    if (drag?.pointer !== event.pointerId) return;
    const { product, source, start, center } = drag;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!drag.image) {
      if (Math.hypot(dx, dy) < 5) return;
      const shape = product ? art(product.id) : source.firstElementChild.cloneNode();
      drag.image = floating(shape, source.offsetWidth, source.offsetHeight);
      if (!product) drag.image.classList.add('checkout-card-art');
      scene.setPointerCapture(event.pointerId);
      source.style.visibility = 'hidden';
      if (product) select(product);
    }

    const position = { x: center.x + dx, y: center.y + dy };
    const nextTransform = pose(drag.image, position, 1, product ? -7 : -9);
    const bagBounds = product?.state === 'basket' && bag.getBoundingClientRect();
    const pointer = { x: event.clientX, y: event.clientY };
    if (product?.state === 'basket') {
      if (crosses(drag.last, position, scanner.getBoundingClientRect())) {
        scan(product, false);
      } else if (inside(pointer, bagBounds) || inside(position, bagBounds)) {
        if (scene.dataset.cue !== 'scanner') cue('scanner');
      } else if (scene.dataset.cue === 'scanner') {
        delete scene.dataset.cue;
      }
    } else if (!product) {
      const bounds = terminal.getBoundingClientRect();
      terminal.dataset.ready = String(inside(pointer, bounds) || inside(position, bounds));
    }
    drag.image.style.transform = nextTransform;
    drag.last = position;
  }

  function drop(event) {
    if (drag?.pointer !== event.pointerId) return;
    if (event.type === 'pointerup' && drag.image) moveDrag(event);
    const { image, source, product, last, center, pointer } = drag;
    drag = null;
    if (!image) return;
    if (scene.hasPointerCapture(pointer)) scene.releasePointerCapture(pointer);
    const cancelled = event.type !== 'pointerup';
    const position = { x: event.clientX, y: event.clientY };
    if (!cancelled && product?.state === 'scanned') {
      source.style.removeProperty('visibility');
      pack(product, image);
      return;
    }
    if (!cancelled && !product && terminal.dataset.ready === 'true') {
      source.style.removeProperty('visibility');
      tapCard(image);
      return;
    }

    if (product?.state === 'basket' && !cancelled &&
        (inside(position, bag.getBoundingClientRect()) || inside(last, bag.getBoundingClientRect()))) {
      rejectBag();
    } else if (scene.dataset.cue === 'scanner') {
      delete scene.dataset.cue;
    }
    if (product?.state !== 'scanned') select(null);
    delete terminal.dataset.ready;
    animateFlight(image, [
      { transform: image.style.transform },
      { transform: pose(image, center) }
    ], 210, () => source.style.removeProperty('visibility'));
  }

  function rejectBag() {
    cue('blocked', 640);
    announce('Scan item first.');
  }

  function tapCard(image) {
    setPhase('confirming');
    card.hidden = true;
    const target = point(terminal.getBoundingClientRect(), .5, .43);
    animateFlight(image, [
      { transform: image.style.transform, opacity: 1 },
      { transform: pose(image, target, .78, -4), opacity: 1, offset: .52 },
      { transform: pose(image, target, .58), opacity: 0 }
    ], 270, () => completePayment(false));
  }

  function completePayment(keyboard) {
    if (phase !== 'payment' && phase !== 'confirming') return;
    setPhase('paid');
    card.hidden = true;
    terminal.hidden = true;
    receipt.inert = false;
    resetButton.hidden = false;
    announce(`Payment complete. Total paid ${price(subtotal)}.`);
    if (keyboard) resetButton.focus();
  }

  function stopMotion() {
    if (drag) {
      drag.source.style.removeProperty('visibility');
      drag.image?.remove();
      if (scene.hasPointerCapture(drag.pointer)) scene.releasePointerCapture(drag.pointer);
      drag = null;
    }
    finishMorph?.();
    for (const [element, animation] of flights) {
      animation.cancel();
      element.remove();
    }
    flights.clear();
    clearTimeout(cueTimer);
    delete scene.dataset.cue;
  }

  function reset() {
    stopMotion();
    subtotal = 0;
    bagged = 0;
    setPhase('shopping');
    lines.replaceChildren();
    packed.replaceChildren();
    total.textContent = price(0);
    instructions.textContent = 'Drag an item across the scanner.';
    instructions.hidden = false;
    announce('');
    pay.hidden = true;
    resetButton.hidden = true;
    card.hidden = true;
    terminal.hidden = true;
    receipt.inert = false;
    card.style.removeProperty('visibility');
    card.setAttribute('aria-pressed', 'false');
    delete terminal.dataset.ready;
    for (const product of products) {
      product.state = 'basket';
      product.button.hidden = false;
      product.button.style.removeProperty('visibility');
    }
    select(null);
  }

  scanner.addEventListener('click', event => {
    if (!selection || selection.state !== 'basket') return;
    enableAudio();
    scan(selection, !event.detail);
    if (!event.detail) bag.focus();
  });
  bag.addEventListener('click', event => {
    if (selection?.state === 'scanned') pack(selection, null, !event.detail);
    else if (selection) rejectBag();
  });
  pay.addEventListener('click', event => {
    setPhase('payment');
    keyboardPay = !event.detail;
    pay.hidden = true;
    terminal.querySelector('.checkout-terminal-amount').textContent = price(subtotal);
    terminal.hidden = false;
    receipt.inert = true;
    card.hidden = false;
    announce('Drag the card onto the tap-to-pay target on the receipt.');
    if (keyboardPay) card.focus();
  });
  card.addEventListener('pointerdown', event => startDrag(event));
  card.addEventListener('click', event => {
    card.setAttribute('aria-pressed', 'true');
    terminal.dataset.ready = 'true';
    announce('Card selected. Activate Tap to pay.');
    if (!event.detail) terminal.focus();
  });
  terminal.addEventListener('click', event => {
    if (phase !== 'payment' || card.getAttribute('aria-pressed') !== 'true') return;
    if (!event.detail || keyboardPay) {
      completePayment(true);
      return;
    }
    const { offsetWidth, offsetHeight } = card;
    const image = floating(card.firstElementChild.cloneNode(), offsetWidth, offsetHeight);
    image.classList.add('checkout-card-art');
    image.style.transform = pose(image, point(card.getBoundingClientRect()));
    tapCard(image);
  });
  resetButton.addEventListener('click', event => {
    reset();
    if (!event.detail) products[0].button.focus();
  });

  window.addEventListener('pointermove', moveDrag);
  window.addEventListener('pointerup', drop);
  window.addEventListener('pointercancel', drop);
  demo.addEventListener('demo-open', reset);
  demo.addEventListener('demo-close', stopMotion);
  reset();
})();
