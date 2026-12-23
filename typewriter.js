(() => {
  const demo = document.querySelector('[data-live="typewriter"]');
  const carriage = demo.querySelector('.typewriter-carriage');
  const paper = demo.querySelector('.typewriter-paper');
  const ink = demo.querySelector('.typewriter-ink');
  const transcript = demo.querySelector('.typewriter-transcript');
  const keyboard = demo.querySelector('.typewriter-keyboard');
  const lever = demo.querySelector('.typewriter-lever');
  const newSheet = demo.querySelector('.typewriter-new-sheet');
  const margin = demo.querySelector('.typewriter-margin');
  const status = demo.querySelector('.typewriter-status');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const docked = matchMedia('(max-width: 620px), (pointer: coarse) and (max-height: 600px)');

  const columns = 35;
  const rows = 16;
  const bellColumn = columns - 5;
  const cells = [];
  const keyButtons = new Map();
  const pressed = new Map();
  const shifts = new Set();
  let row = 0;
  let column = 0;
  let cursor;
  let virtualShift = false;
  let returnTimer;
  let open = false;
  let changingSheet = false;
  let sheetAnimation;
  let audio;
  let noiseBuffer;
  let leverDrag;
  const layout = [
    [...'1234567890'].map((key, i) => [key, 'Digit' + key, '!@#$%^&*()'[i]])
      .concat([['-', 'Minus', '_'], ['=', 'Equal', '+'], ['Backspace', 'Backspace']]),
    [...'qwertyuiop'].map(letterKey).concat([['[', 'BracketLeft', '{'], [']', 'BracketRight', '}']]),
    [...'asdfghjkl'].map(letterKey).concat([[';', 'Semicolon', ':'], ["'", 'Quote', '"'], ['Enter', 'Enter']]),
    [['Shift', 'ShiftLeft'], ...[...'zxcvbnm'].map(letterKey), [',', 'Comma', '<'], ['.', 'Period', '>'], ['/', 'Slash', '?'], ['Shift', 'ShiftRight']],
    [['`', 'Backquote', '~'], [' ', 'Space'], ['\\', 'Backslash', '|']]
  ];
  const captions = {
    Backspace: 'Backspace',
    Enter: 'Return',
    Shift: 'Shift',
    ' ': 'Space'
  };

  function letterKey(letter) {
    return [letter, 'Key' + letter.toUpperCase(), letter.toUpperCase()];
  }

  // Cap centers are measured in the original photograph's 1427 × 1102 coordinate system.
  const capRows = [
    { y: 587, x: [274, 361, 446, 526, 610, 695, 781, 866, 952, 1035, 1121, 1208, 220] },
    { y: 679, x: [316, 401, 486, 570, 654, 739, 824, 909, 995, 1080, 1166, 226] },
    { y: 763, x: [339, 424, 510, 598, 683, 770, 855, 941, 1025, 1110, 1197, 1267] },
    { y: 850, x: [267, 377, 464, 551, 637, 723, 810, 896, 981, 1067, 1155, 1260] },
    { y: 938, x: [225, 754, 1167] }
  ];
  const extraCaps = {
    Backspace: [679, 69, 61], BracketRight: [734, 69, 69], Enter: [694, 75, 72],
    Space: [941, 912, 62], Backquote: [534, 35, 34], Backslash: [531, 52, 51]
  };
  for (const [rowIndex, keys] of layout.entries()) {
    const keyRow = document.createElement('div');
    keyRow.className = 'typewriter-key-row';
    for (const [index, [value, code, upper]] of keys.entries()) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'typewriter-key';
      button.dataset.key = value;
      const [centerY, width, height] = extraCaps[code] || [capRows[rowIndex].y, 80, 77];
      const left = capRows[rowIndex].x[index] - width / 2;
      const top = centerY - height / 2;
      button.style.left = left / 1427 * 100 + '%';
      button.style.top = top / 1102 * 100 + '%';
      button.style.width = width / 1427 * 100 + '%';
      button.style.height = height / 1102 * 100 + '%';
      button.style.setProperty('--cap-size', (1427 / width * 100) + '% ' + (1102 / height * 100) + '%');
      button.style.setProperty('--cap-position', (left / (1427 - width) * 100) + '% ' + (top / (1102 - height) * 100) + '%');
      button.title = captions[value] ?? value.toUpperCase();
      if (captions[value]) button.dataset.command = '';
      // The photograph supplies the visible keycaps. Keep the names on the buttons.
      button.setAttribute('aria-label', button.title);
      keyRow.append(button);
      keyButtons.set(code, { button, value, upper });
      if (value === 'Shift') button.setAttribute('aria-pressed', 'false');
      button.addEventListener('pointerdown', event => {
        if (event.pointerType === 'mouse') event.preventDefault();
      });
      button.addEventListener('click', event => {
        if (changingSheet) return;
        press(value === 'Shift' ? value : (shifted() && upper) || value);
        if (value !== 'Shift') pulse(button);
        if (event.detail > 0) demo.focus({ preventScroll: true });
      });
    }
    keyboard.append(keyRow);
  }

  // Preserve the 35-column grid, but materialize only visited positions.
  const lines = Array.from({ length: rows }, () => {
    const line = document.createElement('div');
    line.className = 'typewriter-row';
    ink.append(line);
    cells.push(Array.from({length: columns}, () => ({element: null, glyphs: []})));
    return line;
  });

  function atStrike(y, x) {
    const cell = cells[y][x];
    if (!cell.element) {
      const element = document.createElement('span');
      element.className = 'typewriter-cell';
      element.style.gridColumn = x + 1;
      element.style.gridRow = 1;
      lines[y].append(element);
      cell.element = element;
    }
    return cell.element;
  }

  function shifted() {
    return virtualShift || shifts.size > 0;
  }

  function showShift() {
    demo.dataset.shift = String(shifted());
    for (const side of ['ShiftLeft', 'ShiftRight']) {
      const shiftKey = keyButtons.get(side).button;
      shiftKey.setAttribute('aria-pressed', String(shifted()));
      shiftKey.toggleAttribute('data-down', shifted());
    }
    for (const { button, value, upper } of keyButtons.values()) {
      if (upper && !/^[a-z]$/.test(value)) button.setAttribute('aria-label', shifted() ? upper : value);
    }
  }

  function pulse(button) {
    clearTimeout(pressed.get(button));
    button.setAttribute('data-down', '');
    pressed.set(button, setTimeout(() => {
      button.removeAttribute('data-down');
      pressed.delete(button);
    }, 100));
  }

  function clearPressed() {
    for (const { button } of keyButtons.values()) button.removeAttribute('data-down');
    for (const timer of pressed.values()) clearTimeout(timer);
    pressed.clear();
    shifts.clear();
    virtualShift = false;
    showShift();
  }

  function setStatus(message = '') {
    status.textContent = message;
  }

  function move(smooth = false) {
    clearTimeout(returnTimer);
    if (smooth) {
      demo.dataset.returning = 'true';
      returnTimer = setTimeout(() => demo.removeAttribute('data-returning'), 185);
    } else demo.removeAttribute('data-returning');
    if (cursor) cursor.removeAttribute('data-at-strike');
    cursor = atStrike(row, Math.min(column, columns - 1));
    cursor.toggleAttribute('data-at-strike', column < columns);
    const travel = column * (docked.matches ? -.45 : -.83);
    carriage.style.setProperty('--travel', travel + 'px');
    paper.style.setProperty('--row', row);
    margin.textContent = column === columns ? 'Return ↵' : '';
  }

  function drawCell(cell) {
    if (!cell.element) return; // Backspace can cross an unvisited column.
    cell.element.replaceChildren(...cell.glyphs.filter(glyph => glyph !== ' ').map(glyph => {
      const impression = document.createElement('span');
      impression.textContent = glyph;
      return impression;
    }));
  }

  const transcriptRows = Array(rows).fill('');
  function updateLetter() {
    transcriptRows[row] = cells[row].map(cell => cell.glyphs.at(-1) || ' ').join('').trimEnd();
    transcript.value = transcriptRows.join('\n').trimEnd();
    newSheet.disabled = false;
  }

  function returnCarriage() {
    if (row === rows - 1) {
      setStatus('End of sheet.');
      playSound('stop');
      return;
    }
    setStatus();
    row++;
    newSheet.disabled = false;
    column = 0;
    move(!reduced.matches);
    playSound('return');
  }

  function backspace() {
    if (column > 0) {
      column--;
      const cell = cells[row][column];
      cell.glyphs.length = 0;
      drawCell(cell);
      updateLetter();
    } else if (row > 0) {
      row--;
      column = cells[row].findLastIndex(cell => cell.glyphs.length) + 1;
    }
    setStatus();
    move();
    playSound('backspace');
  }

  function advance(glyph) {
    if (column >= columns) {
      setStatus(row === rows - 1 ? 'End of sheet.' : 'Margin reached. Press Return or pull the lever.');
      playSound('stop');
      return;
    }
    const cell = cells[row][column];
    if (glyph === ' ') {
      if (!cell.glyphs.length) cell.glyphs.push(' ');
      playSound('space');
    } else {
      if (cell.glyphs.length > 1) cell.glyphs.shift();
      cell.glyphs.push(glyph);
      drawCell(cell);
      playSound('key');
    }
    column++;
    move();
    setStatus();
    if (column === bellColumn) playSound('bell');
    if (column === columns) {
      setStatus(row === rows - 1 ? 'End of sheet.' : 'Margin reached. Press Return or pull the lever.');
    }
    updateLetter();
  }

  function press(key) {
    if (key === 'Shift') {
      virtualShift = !virtualShift;
      showShift();
      playSound('shift');
      return;
    }
    if (key === 'Enter') returnCarriage();
    else if (key === 'Backspace') backspace();
    else advance(key);
    if (virtualShift) {
      virtualShift = false;
      showShift();
    }
  }

  demo.addEventListener('keydown', event => {
    if (!open || changingSheet || event.isComposing || event.metaKey || event.ctrlKey || event.altKey) return;
    const { key, code } = event;
    if (key === 'Shift') {
      if (!shifts.has(code)) {
        shifts.add(code);
        showShift();
        playSound('shift');
      }
      return;
    }
    if (event.target.closest('button') && (key === 'Enter' || key === ' ')) return;
    if (key.startsWith('Arrow')) {
      const offsets = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      const offset = offsets[key];
      if (!offset) return;
      event.preventDefault();
      column = Math.max(0, Math.min(columns, column + offset[0]));
      row = Math.max(0, Math.min(rows - 1, row + offset[1]));
      setStatus();
      move(offset[1] !== 0 && !reduced.matches);
      playSound('backspace');
      return;
    }
    if (key !== 'Enter' && key !== 'Backspace' && [...key].length !== 1) return;
    event.preventDefault();
    const keycap = keyButtons.get(code);
    if (keycap) pulse(keycap.button);
    if (key === 'Enter' && event.repeat) return;
    const character = virtualShift && !event.shiftKey && keycap?.upper ? keycap.upper : key;
    press(character);
  });

  window.addEventListener('keyup', event => {
    if (event.key === 'Shift' && shifts.delete(event.code)) {
      showShift();
      if (open) playSound('shift');
    }
  });
  window.addEventListener('blur', clearPressed);

  lever.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    leverDrag = { id: event.pointerId, x: event.clientX };
    lever.setPointerCapture(event.pointerId);
  });
  lever.addEventListener('pointermove', event => {
    if (leverDrag?.id !== event.pointerId) return;
    const pull = Math.max(-12, Math.min(20, event.clientX - leverDrag.x));
    lever.style.setProperty('--lever-pull', pull * .55 + 'deg');
    lever.style.setProperty('--lever-slide', pull * .17 + 'px');
  });
  lever.addEventListener('lostpointercapture', () => {
    leverDrag = undefined;
    lever.style.removeProperty('--lever-pull');
    lever.style.removeProperty('--lever-slide');
  });
  lever.addEventListener('click', event => {
    if (changingSheet) return;
    returnCarriage();
    pulse(keyButtons.get('Enter').button);
    if (event.detail > 0) demo.focus({ preventScroll: true });
  });

  function playSound(kind) {
    if (!open) return;
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    try {
      audio ||= new Context();
      if (audio.state === 'running') play(kind);
      else audio.resume().then(() => { if (open) play(kind); }).catch(() => {});
    } catch {
      // The mechanical controls also provide visual feedback.
    }
  }

  function play(kind) {
    const now = audio.currentTime;

    function click(at, frequency, duration, volume) {
      if (!noiseBuffer) {
        noiseBuffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * .26), audio.sampleRate);
        const samples = noiseBuffer.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      }
      const source = audio.createBufferSource();
      const filter = audio.createBiquadFilter();
      const gain = audio.createGain();
      source.buffer = noiseBuffer;
      filter.type = 'bandpass';
      filter.Q.value = .85;
      filter.frequency.value = frequency;
      gain.gain.setValueAtTime(volume, at);
      gain.gain.exponentialRampToValueAtTime(.0001, at + duration);
      source.connect(filter).connect(gain).connect(audio.destination);
      source.start(at, 0, duration);
    }

    function tone(at, frequency, duration, volume) {
      const source = audio.createOscillator();
      const gain = audio.createGain();
      source.type = 'sine';
      source.frequency.value = frequency;
      gain.gain.setValueAtTime(volume, at);
      gain.gain.exponentialRampToValueAtTime(.0001, at + duration);
      source.connect(gain).connect(audio.destination);
      source.start(at);
      source.stop(at + duration);
    }

    switch (kind) {
      case 'key':
        click(now, 2200 + Math.random() * 850, .035, .23);
        click(now + .011, 870, .036, .19);
        break;
      case 'space':
        click(now, 600, .055, .27);
        click(now + .009, 1160, .025, .17);
        break;
      case 'backspace':
      case 'shift':
        click(now, kind === 'shift' ? 730 : 1150, .037, .19);
        break;
      case 'bell':
        tone(now + .018, 1590, .27, .075);
        tone(now + .023, 2374, .24, .035);
        break;
      case 'return':
        for (let i = 0; i < 6; i++) click(now + i * .021, 1040 + 110 * i, .044, .15);
        click(now + .14, 630, .061, .24);
        break;
      case 'paper':
        click(now, 2150, .18, .115);
        click(now + .095, 1440, .22, .13);
        click(now + .23, 580, .047, .14);
        break;
      case 'stop':
        click(now, 630, .064, .27);
        break;
    }
  }

  function clearSheet() {
    transcriptRows.fill('');
    for (const line of cells) {
      for (const cell of line) {
        if (!cell.glyphs.length) continue;
        cell.glyphs.length = 0;
        drawCell(cell);
      }
    }
    row = 0;
    column = 0;
    move();
    updateLetter();
    newSheet.disabled = true;
    clearPressed();
    setStatus();
  }

  async function animatePaper(frames, duration, easing) {
    sheetAnimation = paper.animate(frames, { duration, easing });
    await sheetAnimation.finished;
    sheetAnimation = undefined;
  }

  newSheet.addEventListener('click', async () => {
    if (changingSheet || newSheet.disabled) return;
    changingSheet = true;
    newSheet.disabled = true;
    playSound('paper');
    const animate = !reduced.matches && typeof paper.animate === 'function';
    if (animate) {
      await animatePaper([
        { translate: '0 0', rotate: '0deg' },
        { translate: '7% -125cqh', rotate: '4deg' }
      ], 350, 'cubic-bezier(.45,0,.85,.5)');
    }
    clearSheet();
    if (animate && open && !reduced.matches) {
      await animatePaper([
        { translate: '-3% -115cqh', rotate: '-3deg' },
        { translate: '0 0', rotate: '0deg' }
      ], 430, 'cubic-bezier(.23,1,.32,1)');
    }
    changingSheet = false;
    if (open) demo.focus({ preventScroll: true });
  });

  move();
  docked.addEventListener('change', () => move());
  demo.addEventListener('demo-ready', () => {
    open = true;
    demo.focus({ preventScroll: true });
  });
  demo.addEventListener('demo-close', () => {
    open = false;
    sheetAnimation?.finish();
    clearPressed();
  });
})();
