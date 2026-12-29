(() => {
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  // UI elements
  const scoreVal = document.getElementById('scoreVal');
  const levelVal = document.getElementById('levelVal');
  const marblesVal = document.getElementById('marblesVal');
  const barrierVal = document.getElementById('barrierVal');
  const calibVal = document.getElementById('calibVal');
  const bestVal = document.getElementById('bestVal');
  const comboVal = document.getElementById('comboVal');
  const seasonBadge = document.getElementById('seasonBadge');
  const harmonyIcons = document.getElementById('harmonyIcons');
  const jawSlider = document.getElementById('jawSlider');
  const thimbleBSlider = document.getElementById('thimbleBSlider');
  const thimbleCSlider = document.getElementById('thimbleCSlider');
  const jawReadout = document.getElementById('jawReadout');
  const nudgeLeft = document.getElementById('nudgeLeft');
  const nudgeRight = document.getElementById('nudgeRight');
  const syncBtn = document.getElementById('syncBtn');
  const snipBtn = document.getElementById('snipBtn');
  const soundBtn = document.getElementById('soundBtn');
  const restartBtn = document.getElementById('restartBtn');
  const overlay = document.getElementById('overlay');
  const overlayTitle = document.getElementById('overlayTitle');
  const overlayDesc = document.getElementById('overlayDesc');
  const overlayStats = document.getElementById('overlayStats');
  const finalScore = document.getElementById('finalScore');
  const finalCuts = document.getElementById('finalCuts');
  const finalPerfects = document.getElementById('finalPerfects');
  const startBtn = document.getElementById('startBtn');

  // Constants
  const MIN_MM = 0;
  const MAX_MM = 20;
  const SEASONS = [
    { name: 'Spring', minScore: 0, leafColors: ['#6f9c5b', '#557d44', '#86b56e'], blossom: '#f5a9b8', bgTop: '#f8f2e4', bgBot: '#e8dcc3' },
    { name: 'Summer', minScore: 450, leafColors: ['#4a7a42', '#355c30', '#639957'], blossom: '#ffe599', bgTop: '#f1f5e6', bgBot: '#d9e3c8' },
    { name: 'Autumn', minScore: 1000, leafColors: ['#c96438', '#9e3e22', '#e08f45'], blossom: '#f2b880', bgTop: '#faeee1', bgBot: '#e8d0ba' },
    { name: 'Winter', minScore: 1700, leafColors: ['#6d8a8e', '#4d666b', '#98b4b8'], blossom: '#eef5f7', bgTop: '#edf2f5', bgBot: '#d6dfe6' },
  ];

  // Audio
  let audioCtx = null;
  let soundOn = true;

  function ensureAudio() {
    if (!audioCtx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) audioCtx = new AudioContext();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
  }

  function playClick() {
    if (!soundOn || !audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1100, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.018);
    gain.gain.setValueAtTime(0.035, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.02);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.025);
  }

  function playSnip(quality) {
    if (!soundOn || !audioCtx) return;
    const now = audioCtx.currentTime;

    // Metallic shear snap
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = quality === 'miss' ? 'sawtooth' : 'sine';
    const freqs = { perfect: [523.25, 659.25, 783.99], great: [440, 554.37], good: [349.23], miss: [180, 140] };
    const chord = freqs[quality] || freqs.good;

    chord.forEach((f, idx) => {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = quality === 'miss' ? 'sawtooth' : 'triangle';
      o.frequency.setValueAtTime(f, now + idx * 0.035);
      g.gain.setValueAtTime(0.09, now + idx * 0.035);
      g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.035 + 0.28);
      o.connect(g);
      g.connect(audioCtx.destination);
      o.start(now + idx * 0.035);
      o.stop(now + idx * 0.035 + 0.3);
    });

    osc.frequency.setValueAtTime(1800, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.045);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  // Game state
  let width = 960;
  let height = 560;
  let dpr = 1;

  let running = false;
  let gameOver = false;
  let score = 0;
  let currentLevel = 1;
  const MAX_LEVEL = 2;
  let best = Number(localStorage.getItem('bonsai_micrometer_best') || 0);
  let combo = 1;
  let harmony = 3;
  let cutsMade = 0;
  let perfects = 0;
  let seasonIdx = 0;

  let jawMm = 17.0;
  let thimbleBMm = 14.4;
  let thimbleCMm = 5.6;
  let toolX = 0.52;
  let toolY = 0.56;
  let lastClickStep = Math.round(jawMm * 5);
  let targetMm = 8.4;
  let swayAmp = 0;
  let swaySpeed = 1.4;
  let swayPhase = 0;
  let currentLiveMm = 8.4;

  let feedbackTimer = 0;
  let shakeTimer = 0;
  let snipAnim = 0;
  let branchGrow = 1;
  let isDragging = false;

  const keys = { left: false, right: false, up: false, down: false, open: false, close: false };
  const particles = [];
  const ambientPetals = [];
  const floatTexts = [];
  const marbles = [
    { bridgeIdx: 0, t: 0.1, speed: 0.28, color: '#e26a5a', r: 5, crossed: false },
    { bridgeIdx: 1, t: 0.52, speed: 0.24, color: '#4f9bb8', r: 4.5, crossed: false },
    { bridgeIdx: 2, t: 0.26, speed: 0.32, color: '#f0b849', r: 5, crossed: false },
    { bridgeIdx: 3, t: 0.4, speed: 0.29, color: '#78b86a', r: 4.5, crossed: false },
    { bridgeIdx: 4, t: 0.18, speed: 0.35, color: '#b876c9', r: 5, crossed: false },
    { bridgeIdx: 0, t: 0.62, speed: 0.27, color: '#e8954f', r: 4.5, crossed: false },
  ];
  const archMarbles = [
    { t: 0.15, speed: 0.22, dir: 1, color: '#f5d061', r: 5.5 },
    { t: 0.72, speed: 0.18, dir: -1, color: '#76c4d8', r: 5 },
  ];
  const branchKnots = [
    { bridgeIdx: 1, t: 0.72, r: 3, maxR: 11, growRate: 0.55 },
    { bridgeIdx: 3, t: 0.28, r: 4, maxR: 11, growRate: 0.45 },
  ];

  const BARRIER_CYCLE = [
    { name: 'red', color: '#e05245' },
    { name: 'amber', color: '#f0a630' },
    { name: 'cyan', color: '#35b7c9' },
  ];

  function getBarrierState(idx, timeSec) {
    const phase = Math.floor(timeSec * 0.65 + idx) % BARRIER_CYCLE.length;
    return BARRIER_CYCLE[phase];
  }

  function getNarrowBridges() {
    const deskY = height * 0.84;
    // Three independent screw thimbles adjust different bridge groups
    const shiftA = ((jawMm / MAX_MM) - 0.5) * 48;
    const shiftB = ((thimbleBMm / MAX_MM) - 0.5) * 48;
    const shiftC = ((thimbleCMm / MAX_MM) - 0.5) * 48;
    return [
      { x1: width * 0.20, y1: deskY - 148 - shiftA * 0.6, x2: width * 0.34, y2: deskY - 120 + shiftA * 0.65, aligned: Math.abs(jawMm - 10.0) <= 1.6 },
      { x1: width * 0.36, y1: deskY - 124 + shiftA * 0.5, x2: width * 0.50, y2: deskY - 96 - shiftA * 0.75, aligned: Math.abs(jawMm - 10.0) <= 1.6 },
      { x1: width * 0.52, y1: deskY - 102 - shiftB * 0.7, x2: width * 0.67, y2: deskY - 76 + shiftB * 0.6, aligned: Math.abs(thimbleBMm - 10.0) <= 1.6 },
      { x1: width * 0.69, y1: deskY - 136 + shiftB * 0.6, x2: width * 0.84, y2: deskY - 108 - shiftB * 0.65, aligned: Math.abs(thimbleBMm - 10.0) <= 1.6 },
      { x1: width * 0.30, y1: deskY - 82 - shiftC * 0.55, x2: width * 0.46, y2: deskY - 62 + shiftC * 0.55, aligned: Math.abs(thimbleCMm - 10.0) <= 1.6 },
    ];
  }

  function getObstacles() {
    const deskY = height * 0.84;
    return [
      { x: width * 0.34, y: deskY - 62, r: 12, label: 'lantern' },
      { x: width * 0.50, y: deskY - 82, r: 10, label: 'rock' },
      { x: width * 0.73, y: deskY - 88, r: 11, label: 'rock' },
    ];
  }

  // Initialize ambient petals
  for (let i = 0; i < 18; i++) {
    ambientPetals.push({
      x: Math.random(),
      y: Math.random(),
      size: 3 + Math.random() * 4,
      speedY: 0.02 + Math.random() * 0.035,
      speedX: -0.015 + Math.random() * 0.03,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 1.4,
    });
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(320, rect.width);
    height = Math.max(260, rect.height);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function getSeason() {
    let idx = 0;
    for (let i = 0; i < SEASONS.length; i++) {
      if (score >= SEASONS[i].minScore) idx = i;
    }
    return { ...SEASONS[idx], idx };
  }

  function renderHarmony() {
    harmonyIcons.innerHTML = '';
    for (let i = 0; i < 3; i++) {
      const p = document.createElement('span');
      p.className = 'petal' + (i >= harmony ? ' lost' : '');
      harmonyIcons.appendChild(p);
    }
  }

  function areAllAligned() {
    return (
      Math.abs(jawMm - 10.0) <= 1.6 &&
      Math.abs(thimbleBMm - 10.0) <= 1.6 &&
      Math.abs(thimbleCMm - 10.0) <= 1.6
    );
  }

  function getCalibrationProgress() {
    const diffs = [
      Math.abs(jawMm - 10.0),
      Math.abs(thimbleBMm - 10.0),
      Math.abs(thimbleCMm - 10.0),
    ];
    const avgRatio = diffs.reduce((acc, d) => acc + Math.max(0, 1 - d / 10), 0) / 3;
    return Math.round(avgRatio * 100);
  }

  function updateHUD() {
    scoreVal.textContent = String(score);
    levelVal.textContent = String(currentLevel);
    const remaining = marbles.filter((m) => !m.crossed).length;
    marblesVal.textContent = String(remaining);
    const pct = getCalibrationProgress();
    const aligned = areAllAligned();
    calibVal.textContent = aligned ? '100% READY' : `${pct}%`;
    calibVal.style.color = aligned ? '#3d6933' : '#a83c30';
    bestVal.textContent = String(best);
    comboVal.textContent = `x${combo}`;
    const s = getSeason();
    seasonIdx = s.idx;
    seasonBadge.textContent = s.name;
    jawReadout.textContent = `${jawMm.toFixed(2)} mm`;
    jawSlider.value = String(Math.round((jawMm / MAX_MM) * 1000));
    renderHarmony();
  }

  function setJawMm(val) {
    const clamped = Math.max(MIN_MM, Math.min(MAX_MM, val));
    jawMm = clamped;
    const step = Math.round(jawMm * 5);
    if (step !== lastClickStep) {
      lastClickStep = step;
      if (running) playClick();
    }
    jawReadout.textContent = `${jawMm.toFixed(2)} mm`;
    jawSlider.value = String(Math.round((jawMm / MAX_MM) * 1000));
    const aligned = Math.abs(jawMm - 10.0) <= 1.6;
    calibVal.textContent = aligned ? 'ALIGNED' : 'ADJUST';
    calibVal.style.color = aligned ? '#3d6933' : '#a83c30';
  }

  function spawnBranchTarget() {
    // Keep target in a comfortable readable range that grows more varied with season
    const minT = 3.2;
    const maxT = 15.8;
    targetMm = minT + Math.random() * (maxT - minT);
    targetMm = Math.round(targetMm * 100) / 100;
    currentLiveMm = targetMm;
    swayAmp = Math.min(0.65, seasonIdx * 0.16 + Math.max(0, cutsMade - 2) * 0.025);
    swaySpeed = 1.2 + seasonIdx * 0.35;
    branchGrow = 0;
  }

  function startGame() {
    ensureAudio();
    running = true;
    gameOver = false;
    score = 0;
    currentLevel = 1;
    combo = 1;
    harmony = 3;
    cutsMade = 0;
    perfects = 0;
    seasonIdx = 0;
    particles.length = 0;
    floatTexts.length = 0;
    marbles.forEach((m, idx) => {
      m.crossed = false;
      m.t = (idx * 0.22 + 0.08) % 0.85;
      m.speed = Math.abs(m.speed);
    });
    branchKnots.forEach((k) => { k.r = 3; });
    setJawMm(17.5);
    spawnBranchTarget();
    overlay.classList.remove('visible');
    overlayStats.classList.add('hidden');
    updateHUD();
  }

  function advanceOrWin() {
    if (currentLevel < MAX_LEVEL) {
      currentLevel++;
      marbles.forEach((m, idx) => {
        m.crossed = false;
        m.t = (idx * 0.16 + 0.05) % 0.8;
        m.speed = Math.abs(m.speed) * 1.25;
      });
      branchKnots.forEach((k) => { k.r = 4; });
      jawMm = 16.5;
      thimbleBMm = 4.2;
      thimbleCMm = 15.8;
      if (thimbleBSlider) thimbleBSlider.value = String(Math.round((thimbleBMm / MAX_MM) * 1000));
      if (thimbleCSlider) thimbleCSlider.value = String(Math.round((thimbleCMm / MAX_MM) * 1000));
      addFloatText(width * 0.5, height * 0.36, `LEVEL ${currentLevel}`, '#8f6514');
      spawnBurst(width * 0.5, height * 0.42, '#f5c75d', 24);
      updateHUD();
    } else {
      winGame();
    }
  }

  function winGame() {
    running = false;
    gameOver = true;
    if (score > best) {
      best = score;
      localStorage.setItem('bonsai_micrometer_best', String(best));
    }
    updateHUD();
    overlayTitle.textContent = 'Final Victory!';
    overlayDesc.textContent = 'You conquered both bonsai terrace levels with steady hands and exact calibration.';
    finalScore.textContent = String(score);
    finalCuts.textContent = String(cutsMade);
    finalPerfects.textContent = String(perfects);
    overlayStats.classList.remove('hidden');
    startBtn.textContent = 'Play Again';
    overlay.classList.add('visible');
  }

  function endGame() {
    running = false;
    gameOver = true;
    if (score > best) {
      best = score;
      localStorage.setItem('bonsai_micrometer_best', String(best));
    }
    updateHUD();
    overlayTitle.textContent = 'Harmony Rested';
    overlayDesc.textContent = 'The bonsai rests after a graceful session. Ready to refine your touch and beat your best score?';
    finalScore.textContent = String(score);
    finalCuts.textContent = String(cutsMade);
    finalPerfects.textContent = String(perfects);
    overlayStats.classList.remove('hidden');
    startBtn.textContent = 'Prune Again';
    overlay.classList.add('visible');
  }

  function spawnBurst(x, y, color, count = 18) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed = 70 + Math.random() * 190;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 60,
        size: 3 + Math.random() * 5,
        color,
        life: 0.7 + Math.random() * 0.4,
        maxLife: 1.1,
      });
    }
  }

  function addFloatText(x, y, text, color) {
    floatTexts.push({ x, y, text, color, life: 1.0 });
  }

  function attemptSnip() {
    if (!running || gameOver) return;
    ensureAudio();

    const diff = jawMm - currentLiveMm;
    const absDiff = Math.abs(diff);
    const s = getSeason();
    const cx = width * 0.52;
    const cy = height * 0.56;

    snipAnim = 1.0;
    // Snipping trims back any growing branch knots
    branchKnots.forEach((k) => { k.r = Math.max(2, k.r - 4); });

    if (absDiff <= 0.22) {
      // PERFECT
      const pts = 100 * combo;
      score += pts;
      combo = Math.min(8, combo + 1);
      cutsMade++;
      perfects++;
      playSnip('perfect');
      spawnBurst(cx, cy, '#f5c75d', 24);
      spawnBurst(cx, cy, s.blossom, 14);
      addFloatText(cx, cy - 55, `PERFECT +${pts}`, '#8f6514');
      spawnBranchTarget();
    } else if (absDiff <= 0.55) {
      // GREAT
      const pts = 50 * combo;
      score += pts;
      combo = Math.min(8, combo + 1);
      cutsMade++;
      playSnip('great');
      spawnBurst(cx, cy, s.leafColors[2], 16);
      addFloatText(cx, cy - 55, `GREAT +${pts}`, '#3d6933');
      spawnBranchTarget();
    } else if (absDiff <= 1.05) {
      // GOOD
      const pts = 20;
      score += pts;
      combo = 1;
      cutsMade++;
      playSnip('good');
      spawnBurst(cx, cy, s.leafColors[0], 10);
      addFloatText(cx, cy - 55, `GOOD +${pts}`, '#6b5c49');
      spawnBranchTarget();
    } else {
      // MISS / CRUSHED
      combo = 1;
      harmony--;
      shakeTimer = 0.32;
      playSnip('miss');
      const reason = diff < 0 ? 'TOO TIGHT' : 'TOO LOOSE';
      spawnBurst(cx, cy, '#c45447', 16);
      addFloatText(cx, cy - 55, `${reason} (${diff > 0 ? '+' : ''}${diff.toFixed(2)})`, '#a83c30');
      if (harmony <= 0) {
        updateHUD();
        setTimeout(endGame, 420);
        return;
      }
      spawnBranchTarget();
    }

    if (score > best) {
      best = score;
      localStorage.setItem('bonsai_micrometer_best', String(best));
    }
    feedbackTimer = 0.2;
    updateHUD();
  }

  // Input listeners
  startBtn.addEventListener('click', startGame);
  restartBtn.addEventListener('click', startGame);
  function syncAllNodes() {
    ensureAudio();
    setJawMm(10.0);
    thimbleBMm = 10.0;
    thimbleCMm = 10.0;
    if (thimbleBSlider) thimbleBSlider.value = '500';
    if (thimbleCSlider) thimbleCSlider.value = '500';
    updateHUD();
    playClick();
    if (running) addFloatText(width * 0.5, height * 0.4, 'NODES SYNCED', '#3d6933');
  }

  if (syncBtn) syncBtn.addEventListener('click', syncAllNodes);
  snipBtn.addEventListener('click', attemptSnip);

  soundBtn.addEventListener('click', () => {
    soundOn = !soundOn;
    soundBtn.textContent = `Sound: ${soundOn ? 'On' : 'Off'}`;
    if (soundOn) ensureAudio();
  });

  jawSlider.addEventListener('input', () => {
    ensureAudio();
    setJawMm((Number(jawSlider.value) / 1000) * MAX_MM);
  });

  if (thimbleBSlider) {
    thimbleBSlider.addEventListener('input', () => {
      ensureAudio();
      thimbleBMm = (Number(thimbleBSlider.value) / 1000) * MAX_MM;
      updateHUD();
    });
  }

  if (thimbleCSlider) {
    thimbleCSlider.addEventListener('input', () => {
      ensureAudio();
      thimbleCMm = (Number(thimbleCSlider.value) / 1000) * MAX_MM;
      updateHUD();
    });
  }

  nudgeLeft.addEventListener('click', () => {
    ensureAudio();
    setJawMm(jawMm - 0.15);
  });
  nudgeRight.addEventListener('click', () => {
    ensureAudio();
    setJawMm(jawMm + 0.15);
  });

  function pointerToMm(clientX) {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const center = width * toolX;
    const pxPerMm = getPxPerMm();
    return (x - center) / pxPerMm;
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (!running) return;
    ensureAudio();
    isDragging = true;
    canvas.setPointerCapture(e.pointerId);
    const rect = canvas.getBoundingClientRect();
    toolX = Math.max(0.18, Math.min(0.84, (e.clientX - rect.left) / width));
    toolY = Math.max(0.22, Math.min(0.82, (e.clientY - rect.top) / height));
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!running || !isDragging) return;
    const rect = canvas.getBoundingClientRect();
    toolX = Math.max(0.18, Math.min(0.84, (e.clientX - rect.left) / width));
    toolY = Math.max(0.22, Math.min(0.82, (e.clientY - rect.top) / height));
  });

  canvas.addEventListener('pointerup', () => {
    isDragging = false;
  });

  canvas.addEventListener('wheel', (e) => {
    if (!running) return;
    e.preventDefault();
    ensureAudio();
    const delta = e.deltaY > 0 ? -0.18 : 0.18;
    setJawMm(jawMm + delta);
  }, { passive: false });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      keys.left = true;
    } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      keys.right = true;
    } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
      keys.up = true;
    } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
      keys.down = true;
    } else if (e.key === 'q' || e.key === 'Q') {
      keys.close = true;
    } else if (e.key === 'e' || e.key === 'E') {
      keys.open = true;
    } else if (e.key === 'r' || e.key === 'R') {
      syncAllNodes();
    } else if (e.key === ' ' || e.key === 'Enter') {
      if (running) {
        e.preventDefault();
        attemptSnip();
      } else if (!gameOver || overlay.classList.contains('visible')) {
        e.preventDefault();
        startGame();
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      keys.left = false;
    } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      keys.right = false;
    } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
      keys.up = false;
    } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
      keys.down = false;
    } else if (e.key === 'q' || e.key === 'Q') {
      keys.close = false;
    } else if (e.key === 'e' || e.key === 'E') {
      keys.open = false;
    }
  });

  window.addEventListener('resize', resize);

  // Geometry helpers
  function getPxPerMm() {
    return Math.min(width * 0.036, 28);
  }

  // Drawing
  function drawBackground(s, t) {
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, s.bgTop);
    grad.addColorStop(1, s.bgBot);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Subtle shoji lattice behind
    ctx.strokeStyle = 'rgba(110, 90, 62, 0.06)';
    ctx.lineWidth = 1;
    const step = 64;
    for (let x = step; x < width; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = step; y < height; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    // Soft sun circle
    const sunGrad = ctx.createRadialGradient(width * 0.16, height * 0.22, 10, width * 0.16, height * 0.22, height * 0.34);
    sunGrad.addColorStop(0, 'rgba(255, 250, 232, 0.72)');
    sunGrad.addColorStop(1, 'rgba(255, 250, 232, 0)');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(width * 0.16, height * 0.22, height * 0.34, 0, Math.PI * 2);
    ctx.fill();

    // Wooden desk surface at bottom
    const deskY = height * 0.84;
    const deskGrad = ctx.createLinearGradient(0, deskY, 0, height);
    deskGrad.addColorStop(0, '#c8a97e');
    deskGrad.addColorStop(1, '#9c7a4f');
    ctx.fillStyle = deskGrad;
    ctx.fillRect(0, deskY, width, height - deskY);

    ctx.strokeStyle = 'rgba(72, 50, 24, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, deskY);
    ctx.lineTo(width, deskY);
    ctx.stroke();

    // Ambient floating petals
    for (const p of ambientPetals) {
      const px = p.x * width;
      const py = p.y * height;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(p.rot + Math.sin(t + p.x * 6) * 0.3);
      ctx.fillStyle = s.blossom;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawBonsaiBackdrop(s, t) {
    const potX = width * 0.16;
    const deskY = height * 0.84;

    // --- Miniature terraced garden behind the desk ---
    const gardenBaseY = deskY;

    // Distant upper terrace hill
    ctx.fillStyle = s.leafColors[1];
    ctx.beginPath();
    ctx.moveTo(0, gardenBaseY - 125);
    ctx.quadraticCurveTo(width * 0.28, gardenBaseY - 210, width * 0.56, gardenBaseY - 150);
    ctx.quadraticCurveTo(width * 0.78, gardenBaseY - 205, width, gardenBaseY - 135);
    ctx.lineTo(width, gardenBaseY);
    ctx.lineTo(0, gardenBaseY);
    ctx.closePath();
    ctx.fill();

    // Stone retaining wall for upper terrace
    ctx.fillStyle = '#9a9184';
    ctx.beginPath();
    ctx.moveTo(0, gardenBaseY - 96);
    ctx.quadraticCurveTo(width * 0.3, gardenBaseY - 138, width * 0.62, gardenBaseY - 102);
    ctx.quadraticCurveTo(width * 0.82, gardenBaseY - 126, width, gardenBaseY - 92);
    ctx.lineTo(width, gardenBaseY - 72);
    ctx.quadraticCurveTo(width * 0.82, gardenBaseY - 106, width * 0.62, gardenBaseY - 82);
    ctx.quadraticCurveTo(width * 0.3, gardenBaseY - 118, 0, gardenBaseY - 76);
    ctx.closePath();
    ctx.fill();

    // Subtle stone joints on upper wall
    ctx.strokeStyle = 'rgba(58, 52, 44, 0.28)';
    ctx.lineWidth = 1.2;
    for (let x = 28; x < width; x += 38) {
      const wave = Math.sin(x * 0.008) * 14;
      ctx.beginPath();
      ctx.moveTo(x, gardenBaseY - 104 + wave);
      ctx.lineTo(x + 2, gardenBaseY - 82 + wave);
      ctx.stroke();
    }

    // Middle mossy terrace
    ctx.fillStyle = s.leafColors[0];
    ctx.beginPath();
    ctx.moveTo(0, gardenBaseY - 76);
    ctx.quadraticCurveTo(width * 0.3, gardenBaseY - 118, width * 0.62, gardenBaseY - 82);
    ctx.quadraticCurveTo(width * 0.82, gardenBaseY - 106, width, gardenBaseY - 72);
    ctx.lineTo(width, gardenBaseY);
    ctx.lineTo(0, gardenBaseY);
    ctx.closePath();
    ctx.fill();

    // Bamboo stalks on the right upper terrace
    const bambooX = width * 0.88;
    for (let i = 0; i < 4; i++) {
      const bx = bambooX + i * 16;
      const bh = 120 + (i % 2) * 35;
      const swayB = Math.sin(t * 0.9 + i) * 3;
      ctx.strokeStyle = i % 2 === 0 ? '#5c7f47' : '#4a6a38';
      ctx.lineWidth = 6 - (i % 2);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bx, gardenBaseY - 88);
      ctx.quadraticCurveTo(bx + swayB, gardenBaseY - 88 - bh * 0.5, bx + swayB * 1.4, gardenBaseY - 88 - bh);
      ctx.stroke();

      // Bamboo leaf tufts
      ctx.fillStyle = s.leafColors[2];
      ctx.beginPath();
      ctx.ellipse(bx + swayB * 1.4 - 10, gardenBaseY - 88 - bh + 6, 12, 4, -0.4, 0, Math.PI * 2);
      ctx.ellipse(bx + swayB * 1.4 + 10, gardenBaseY - 88 - bh + 10, 11, 3.5, 0.35, 0, Math.PI * 2);
      ctx.fill();
    }

    // Distant sculpted garden shrubs & mini maples
    const shrubs = [
      { x: width * 0.36, y: gardenBaseY - 142, r: 28 },
      { x: width * 0.42, y: gardenBaseY - 134, r: 22 },
      { x: width * 0.72, y: gardenBaseY - 136, r: 30 },
      { x: width * 0.79, y: gardenBaseY - 126, r: 21 },
    ];
    shrubs.forEach((sh, i) => {
      ctx.fillStyle = s.leafColors[i % s.leafColors.length];
      ctx.beginPath();
      ctx.ellipse(sh.x, sh.y, sh.r, sh.r * 0.58, 0, 0, Math.PI * 2);
      ctx.fill();
    });

    // Winding koi stream on lower terrace
    const streamGrad = ctx.createLinearGradient(0, gardenBaseY - 62, 0, gardenBaseY);
    streamGrad.addColorStop(0, '#7eb2c0');
    streamGrad.addColorStop(1, '#4c7e90');
    ctx.fillStyle = streamGrad;
    ctx.beginPath();
    ctx.moveTo(width * 0.24, gardenBaseY);
    ctx.bezierCurveTo(width * 0.34, gardenBaseY - 46, width * 0.52, gardenBaseY - 58, width * 0.7, gardenBaseY - 28);
    ctx.quadraticCurveTo(width * 0.84, gardenBaseY - 8, width * 0.92, gardenBaseY);
    ctx.closePath();
    ctx.fill();

    // Water shimmer ripples
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 5; i++) {
      const rx = width * (0.36 + i * 0.1) + Math.sin(t * 1.4 + i) * 6;
      const ry = gardenBaseY - 20 - (i % 2) * 14;
      ctx.beginPath();
      ctx.moveTo(rx - 14, ry);
      ctx.lineTo(rx + 14, ry);
      ctx.stroke();
    }

    // Arched wooden garden bridge spanning the stream
    const brX = width * 0.56;
    const brY = gardenBaseY - 28;
    const brW = 112;
    ctx.save();
    // Bridge shadow
    ctx.fillStyle = 'rgba(30, 44, 48, 0.28)';
    ctx.beginPath();
    ctx.ellipse(brX, gardenBaseY - 12, brW * 0.48, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Red-lacquer curved deck
    ctx.strokeStyle = '#9e4332';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(brX - brW / 2, brY + 12);
    ctx.quadraticCurveTo(brX, brY - 28, brX + brW / 2, brY + 12);
    ctx.stroke();

    // Bridge top handrail
    ctx.strokeStyle = '#bf5642';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(brX - brW / 2 + 4, brY - 2);
    ctx.quadraticCurveTo(brX, brY - 44, brX + brW / 2 - 4, brY - 2);
    ctx.stroke();

    // Railing posts
    ctx.lineWidth = 3;
    for (let i = -2; i <= 2; i++) {
      const px = brX + i * 22;
      const tNorm = i / 2;
      const deckY = brY - 14 + tNorm * tNorm * 22;
      ctx.beginPath();
      ctx.moveTo(px, deckY + 2);
      ctx.lineTo(px, deckY - 14);
      ctx.stroke();
    }

    // Marbles rolling across the main arched garden bridge
    archMarbles.forEach((m) => {
      const tNorm = m.t * 2 - 1;
      const mx = brX + tNorm * (brW * 0.48);
      // Quadratic bezier deck curve: P0=(brX-brW/2, brY+12), P1=(brX, brY-28), P2=(brX+brW/2, brY+12)
      const inv = 1 - m.t;
      const my = inv * inv * (brY + 12) + 2 * inv * m.t * (brY - 28) + m.t * m.t * (brY + 12) - m.r - 1;

      ctx.fillStyle = 'rgba(28, 18, 12, 0.32)';
      ctx.beginPath();
      ctx.ellipse(mx, my + m.r, m.r * 0.9, m.r * 0.35, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(mx, my, m.r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.beginPath();
      ctx.arc(mx - m.r * 0.3, my - m.r * 0.3, m.r * 0.32, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();

    // Tiny stone lantern (tōrō) near the bridge
    const lx = width * 0.34;
    const ly = gardenBaseY - 58;
    ctx.fillStyle = '#8b8378';
    ctx.fillRect(lx - 6, ly, 12, 16);
    ctx.fillStyle = '#a39a8e';
    ctx.fillRect(lx - 9, ly - 10, 18, 10);
    // Warm lantern glow
    ctx.fillStyle = 'rgba(255, 224, 140, 0.9)';
    ctx.fillRect(lx - 4, ly - 7, 8, 5);
    // Lantern roof
    ctx.fillStyle = '#756d63';
    ctx.beginPath();
    ctx.moveTo(lx - 14, ly - 10);
    ctx.lineTo(lx, ly - 22);
    ctx.lineTo(lx + 14, ly - 10);
    ctx.closePath();
    ctx.fill();

    // Stepping stones leading to the bridge
    ctx.fillStyle = '#b5ada0';
    const stones = [
      { x: width * 0.41, y: gardenBaseY - 22, rx: 10, ry: 4 },
      { x: width * 0.45, y: gardenBaseY - 18, rx: 9, ry: 3.5 },
      { x: width * 0.68, y: gardenBaseY - 16, rx: 10, ry: 4 },
      { x: width * 0.74, y: gardenBaseY - 12, rx: 11, ry: 4 },
    ];
    for (const st of stones) {
      ctx.beginPath();
      ctx.ellipse(st.x, st.y, st.rx, st.ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Mossy rock obstacles on terraces (for marble collision detection)
    getObstacles().forEach((obs) => {
      if (obs.label !== 'rock') return;
      ctx.fillStyle = '#7b746a';
      ctx.beginPath();
      ctx.arc(obs.x, obs.y, obs.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = s.leafColors[1];
      ctx.beginPath();
      ctx.arc(obs.x - 2, obs.y - 3, obs.r * 0.55, Math.PI, Math.PI * 2);
      ctx.fill();
    });

    // Narrow bamboo/cedar bridges between terraces for rolling marbles
    const narrowBridges = getNarrowBridges();
    const barrierColors = ['#e05245', '#f0a630', '#35b7c9'];
    narrowBridges.forEach((b, idx) => {
      // Alignment indicator dots & brass micrometer node at bridge midpoint
      const midX = (b.x1 + b.x2) * 0.5;
      const midY = (b.y1 + b.y2) * 0.5;
      ctx.fillStyle = b.aligned ? 'rgba(103, 165, 86, 0.92)' : 'rgba(196, 84, 71, 0.82)';
      ctx.beginPath();
      ctx.arc(b.x1, b.y1, 5, 0, Math.PI * 2);
      ctx.arc(b.x2, b.y2, 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = b.aligned ? '#d8f0c8' : '#f0c975';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(midX, midY, 6.5, 0, Math.PI * 2);
      ctx.stroke();

      // Red, amber, and cyan barriers that cycle continuously & retract when calibrated
      if (!b.aligned) {
        const bState = getBarrierState(idx, t);
        const bColor = bState.color;
        ctx.save();
        ctx.strokeStyle = bColor;
        ctx.shadowColor = bColor;
        ctx.shadowBlur = 12;
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(midX, midY - 18);
        ctx.lineTo(midX, midY + 8);
        ctx.stroke();
        ctx.restore();
      }

      // Drop shadow under narrow track
      ctx.strokeStyle = 'rgba(40, 28, 14, 0.24)';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1 + 5);
      ctx.lineTo(b.x2, b.y2 + 5);
      ctx.stroke();

      // Main narrow wooden deck
      ctx.strokeStyle = '#9c7244';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();

      // Recessed marble groove
      ctx.strokeStyle = '#6f4f2a';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();

      // Tiny support posts
      ctx.strokeStyle = '#6f4f2a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(b.x1 + 6, b.y1 + 2);
      ctx.lineTo(b.x1 + 6, b.y1 + 18);
      ctx.moveTo(b.x2 - 6, b.y2 + 2);
      ctx.lineTo(b.x2 - 6, b.y2 + 18);
      ctx.stroke();
    });

    // Rolling marbles along the narrow terrace bridges
    // Growing branch knots on terrace bridges
    branchKnots.forEach((k) => {
      const b = narrowBridges[k.bridgeIdx];
      if (!b) return;
      const kx = b.x1 + (b.x2 - b.x1) * k.t;
      const ky = b.y1 + (b.y2 - b.y1) * k.t;
      if (k.r >= 6) {
        ctx.save();
        ctx.strokeStyle = 'rgba(224, 82, 69, 0.75)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(kx, ky, k.r + 3 + Math.sin(t * 7) * 1.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = '#5c3c22';
      ctx.beginPath();
      ctx.arc(kx, ky, k.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#8b6138';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(kx, ky, k.r * 0.55, 0, Math.PI * 2);
      ctx.stroke();
    });

    marbles.forEach((m) => {
      if (m.crossed) return;
      const b = narrowBridges[m.bridgeIdx];
      if (!b) return;
      const mx = b.x1 + (b.x2 - b.x1) * m.t;
      const my = b.y1 + (b.y2 - b.y1) * m.t - 3;

      ctx.fillStyle = 'rgba(30, 20, 10, 0.28)';
      ctx.beginPath();
      ctx.ellipse(mx, my + m.r - 1, m.r * 0.9, m.r * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(mx, my, m.r, 0, Math.PI * 2);
      ctx.fill();

      // Glossy specular highlight
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.beginPath();
      ctx.arc(mx - m.r * 0.32, my - m.r * 0.32, m.r * 0.32, 0, Math.PI * 2);
      ctx.fill();
    });

    // --- Foreground hero bonsai tree in ceramic pot ---
    // Shadow under pot
    ctx.fillStyle = 'rgba(44, 30, 14, 0.2)';
    ctx.beginPath();
    ctx.ellipse(potX, deskY + 4, 74, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Ceramic pot
    ctx.fillStyle = '#4f5d66';
    ctx.beginPath();
    ctx.moveTo(potX - 66, deskY - 34);
    ctx.lineTo(potX + 66, deskY - 34);
    ctx.lineTo(potX + 52, deskY + 2);
    ctx.lineTo(potX - 52, deskY + 2);
    ctx.closePath();
    ctx.fill();

    // Pot rim
    ctx.fillStyle = '#62737d';
    ctx.beginPath();
    ctx.roundRect(potX - 72, deskY - 44, 144, 12, 4);
    ctx.fill();

    // Moss mound
    ctx.fillStyle = s.leafColors[1];
    ctx.beginPath();
    ctx.ellipse(potX, deskY - 42, 56, 12, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    // Gnarled trunk
    ctx.strokeStyle = '#5e432d';
    ctx.lineCap = 'round';
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.moveTo(potX - 4, deskY - 42);
    ctx.bezierCurveTo(potX - 38, deskY - 120, potX + 34, deskY - 180, potX - 8, deskY - 265);
    ctx.stroke();

    // Secondary branch toward the micrometer stage
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(potX + 6, deskY - 175);
    ctx.quadraticCurveTo(potX + 95, deskY - 195, width * 0.52, height * 0.56 - 2);
    ctx.stroke();

    // Foliage pads
    const pads = [
      { x: potX - 46, y: deskY - 210, r: 44 },
      { x: potX + 8, y: deskY - 268, r: 52 },
      { x: potX + 54, y: deskY - 220, r: 36 },
      { x: potX - 18, y: deskY - 155, r: 34 },
    ];
    const sway = Math.sin(t * 1.1) * 3;
    pads.forEach((pad, idx) => {
      ctx.fillStyle = s.leafColors[idx % s.leafColors.length];
      ctx.beginPath();
      ctx.ellipse(pad.x + sway, pad.y, pad.r, pad.r * 0.54, 0, 0, Math.PI * 2);
      ctx.fill();

      // Tiny highlight cluster
      ctx.fillStyle = s.leafColors[2];
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.ellipse(pad.x + sway - pad.r * 0.2, pad.y - pad.r * 0.18, pad.r * 0.55, pad.r * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    });
  }

  function drawMicrometer(s, t) {
    const pxPerMm = getPxPerMm();
    const anvilX = width * toolX;
    const centerY = height * toolY;
    const jawX = anvilX + jawMm * pxPerMm;
    const branchWidthPx = currentLiveMm * pxPerMm * branchGrow;
    const diff = Math.abs(jawMm - currentLiveMm);

    // Subtle proximity glow ring when close to perfect
    if (diff <= 0.55 && running) {
      ctx.save();
      ctx.strokeStyle = diff <= 0.22 ? 'rgba(245, 199, 93, 0.85)' : 'rgba(103, 145, 86, 0.55)';
      ctx.lineWidth = diff <= 0.22 ? 4 : 2;
      ctx.beginPath();
      ctx.arc(anvilX + branchWidthPx, centerY, 22 + Math.sin(t * 8) * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Living target branch cross-section seated against fixed anvil
    const branchH = 88;
    const bGrad = ctx.createLinearGradient(anvilX, centerY - branchH / 2, anvilX, centerY + branchH / 2);
    bGrad.addColorStop(0, '#7c5838');
    bGrad.addColorStop(0.5, '#5e4129');
    bGrad.addColorStop(1, '#3e2918');
    ctx.fillStyle = bGrad;
    ctx.beginPath();
    ctx.roundRect(anvilX, centerY - branchH / 2, Math.max(2, branchWidthPx), branchH, [0, 8, 8, 0]);
    ctx.fill();

    // Bark ridges
    ctx.strokeStyle = 'rgba(255, 225, 185, 0.16)';
    ctx.lineWidth = 2;
    for (let y = -28; y <= 28; y += 14) {
      ctx.beginPath();
      ctx.moveTo(anvilX + 4, centerY + y);
      ctx.lineTo(anvilX + Math.max(6, branchWidthPx - 6), centerY + y + Math.sin(y) * 2);
      ctx.stroke();
    }

    // Target node leaf bud on branch
    if (branchWidthPx > 24) {
      ctx.save();
      ctx.translate(anvilX + branchWidthPx * 0.5, centerY - branchH / 2);
      ctx.fillStyle = s.leafColors[2];
      ctx.beginPath();
      ctx.ellipse(-8, -10, 12, 6, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(9, -12, 11, 5.5, 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Micrometer C-Frame (below)
    const frameY = centerY + 95;
    ctx.strokeStyle = '#6f5120';
    ctx.lineWidth = 26;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(anvilX - 28, centerY + 18);
    ctx.bezierCurveTo(anvilX - 58, frameY + 38, anvilX + 90, frameY + 60, anvilX + 20 * pxPerMm + 48, frameY + 10);
    ctx.stroke();

    ctx.strokeStyle = '#c49645';
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.moveTo(anvilX - 28, centerY + 18);
    ctx.bezierCurveTo(anvilX - 58, frameY + 38, anvilX + 90, frameY + 60, anvilX + 20 * pxPerMm + 48, frameY + 10);
    ctx.stroke();

    // Fixed Anvil (left jaw)
    const anvilGrad = ctx.createLinearGradient(anvilX - 36, 0, anvilX, 0);
    anvilGrad.addColorStop(0, '#8a682a');
    anvilGrad.addColorStop(1, '#e6c27a');
    ctx.fillStyle = anvilGrad;
    ctx.beginPath();
    ctx.roundRect(anvilX - 36, centerY - 56, 36, 112, [8, 2, 2, 8]);
    ctx.fill();
    ctx.strokeStyle = '#5c4116';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Ruler sleeve bar (horizontal guide)
    const sleeveY = centerY + 62;
    const sleeveStart = anvilX;
    const sleeveEnd = anvilX + MAX_MM * pxPerMm;
    ctx.fillStyle = '#e8dfd1';
    ctx.beginPath();
    ctx.roundRect(sleeveStart - 10, sleeveY, sleeveEnd - sleeveStart + 20, 34, 6);
    ctx.fill();
    ctx.strokeStyle = '#8b7352';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Tick marks (0 to 20 mm)
    ctx.fillStyle = '#3b2e1e';
    ctx.strokeStyle = '#3b2e1e';
    ctx.font = '600 10px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    for (let mm = 0; mm <= MAX_MM; mm++) {
      const tx = anvilX + mm * pxPerMm;
      const major = mm % 5 === 0;
      const tickH = major ? 16 : 9;
      ctx.lineWidth = major ? 1.8 : 1;
      ctx.beginPath();
      ctx.moveTo(tx, sleeveY);
      ctx.lineTo(tx, sleeveY + tickH);
      ctx.stroke();
      if (major) {
        ctx.fillText(String(mm), tx, sleeveY + 28);
      }
    }

    // Moving Spindle Jaw (right jaw)
    const spindleGrad = ctx.createLinearGradient(jawX, 0, jawX + 42, 0);
    spindleGrad.addColorStop(0, '#f0d08a');
    spindleGrad.addColorStop(0.6, '#b88a3b');
    spindleGrad.addColorStop(1, '#75531d');
    ctx.fillStyle = spindleGrad;
    ctx.beginPath();
    ctx.roundRect(jawX, centerY - 56, 40, 112, [2, 8, 8, 2]);
    ctx.fill();
    ctx.strokeStyle = '#5c4116';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Spindle shaft extending right
    const shaftY = centerY - 12;
    ctx.fillStyle = '#c9c2b6';
    ctx.fillRect(jawX + 40, shaftY, 110, 24);
    ctx.strokeStyle = '#6f675b';
    ctx.strokeRect(jawX + 40, shaftY, 110, 24);

    // Knurled Thimble rotating with jawMm
    const thimbleX = jawX + 110;
    const thimbleGrad = ctx.createLinearGradient(thimbleX, centerY - 30, thimbleX, centerY + 30);
    thimbleGrad.addColorStop(0, '#8d6625');
    thimbleGrad.addColorStop(0.35, '#e8c474');
    thimbleGrad.addColorStop(1, '#614517');
    ctx.fillStyle = thimbleGrad;
    ctx.beginPath();
    ctx.roundRect(thimbleX, centerY - 28, 56, 56, 6);
    ctx.fill();
    ctx.strokeStyle = '#4a3310';
    ctx.stroke();

    // Animated knurl lines representing dial rotation
    const offset = ((jawMm * 14) % 8);
    ctx.strokeStyle = 'rgba(56, 38, 12, 0.35)';
    ctx.lineWidth = 1.5;
    for (let y = centerY - 22 + offset; y < centerY + 24; y += 8) {
      ctx.beginPath();
      ctx.moveTo(thimbleX + 6, y);
      ctx.lineTo(thimbleX + 50, y);
      ctx.stroke();
    }

    // Indicator pointer on sleeve
    ctx.fillStyle = '#b55440';
    ctx.beginPath();
    ctx.moveTo(jawX, sleeveY - 2);
    ctx.lineTo(jawX - 6, sleeveY - 12);
    ctx.lineTo(jawX + 6, sleeveY - 12);
    ctx.closePath();
    ctx.fill();

    // Floating digital vernier callout above caliper
    const badgeW = 118;
    const badgeH = 34;
    const badgeX = anvilX + (jawMm * pxPerMm) * 0.5 - badgeW / 2;
    const badgeY = centerY - 102;
    ctx.fillStyle = '#241e17';
    ctx.beginPath();
    ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 10);
    ctx.fill();
    ctx.fillStyle = '#f6e7c1';
    ctx.font = '700 14px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${jawMm.toFixed(2)} mm`, badgeX + badgeW / 2, badgeY + badgeH / 2 + 0.5);

    // Snip flash ring
    if (snipAnim > 0) {
      ctx.save();
      ctx.strokeStyle = `rgba(255, 250, 230, ${snipAnim * 0.8})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(jawX, centerY - 70);
      ctx.lineTo(jawX, centerY + 70);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawParticles() {
    for (const p of particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const f of floatTexts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, f.life);
      ctx.font = '800 18px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }
  }

  // Main loop
  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    const t = now * 0.001;

    // Keyboard fine control
    if (running) {
      const moveSpeed = 0.42;
      if (keys.left) toolX = Math.max(0.18, toolX - moveSpeed * dt);
      if (keys.right) toolX = Math.min(0.84, toolX + moveSpeed * dt);
      if (keys.up) toolY = Math.max(0.22, toolY - moveSpeed * dt);
      if (keys.down) toolY = Math.min(0.82, toolY + moveSpeed * dt);

      const jawSpeed = 5.2;
      if (keys.close) setJawMm(jawMm - jawSpeed * dt);
      if (keys.open) setJawMm(jawMm + jawSpeed * dt);

      swayPhase += dt * swaySpeed;
      currentLiveMm = Math.max(2.0, Math.min(18.5, targetMm + Math.sin(swayPhase) * swayAmp));
    }

    branchGrow = Math.min(1, branchGrow + dt * 4.5);
    snipAnim = Math.max(0, snipAnim - dt * 5);
    shakeTimer = Math.max(0, shakeTimer - dt);
    feedbackTimer = Math.max(0, feedbackTimer - dt);

    // Update ambient petals
    for (const p of ambientPetals) {
      p.x += p.speedX * dt;
      p.y += p.speedY * dt;
      p.rot += p.vRot * dt;
      if (p.y > 1.05) {
        p.y = -0.05;
        p.x = Math.random();
      }
      if (p.x < -0.05) p.x = 1.05;
      if (p.x > 1.05) p.x = -0.05;
    }

    // Grow branch knots over time during active play & occasionally spawn a new knot
    if (running) {
      for (const k of branchKnots) {
        k.r = Math.min(k.maxR, k.r + k.growRate * dt);
      }
      if (branchKnots.length < 5 && Math.random() < dt * 0.08) {
        const idx = Math.floor(Math.random() * 5);
        branchKnots.push({
          bridgeIdx: idx,
          t: 0.25 + Math.random() * 0.5,
          r: 2.5,
          maxR: 11,
          growRate: 0.5 + Math.random() * 0.25,
        });
      }
    }

    // Update marbles rolling along terrace bridges + collision detection
    const narrowBridgesNow = getNarrowBridges();
    const obstaclesNow = getObstacles();
    const bridgesAligned = Math.abs(jawMm - 10.0) <= 1.6;
    for (let i = 0; i < marbles.length; i++) {
      const m = marbles[i];
      if (m.crossed) continue;
      m.t += m.speed * dt;
      const b = narrowBridgesNow[m.bridgeIdx];

      if (b) {
        const mx = b.x1 + (b.x2 - b.x1) * m.t;
        const my = b.y1 + (b.y2 - b.y1) * m.t - 3;

        // Cycling barrier effects on uncalibrated bridges near midpoint (t ≈ 0.5)
        if (!b.aligned && Math.abs(m.t - 0.5) < 0.045) {
          const bState = getBarrierState(m.bridgeIdx, t);
          if (bState.name === 'red') {
            m.speed = -Math.abs(m.speed);
            m.t = 0.44;
            if (running) {
              spawnBurst(mx, my, bState.color, 7);
              playClick();
            }
          } else if (bState.name === 'amber') {
            m.speed = Math.sign(m.speed || 1) * 0.14;
          } else if (bState.name === 'cyan') {
            m.speed = Math.sign(m.speed || 1) * 0.48;
            if (running) spawnBurst(mx, my, bState.color, 5);
          }
        }

        // Marble-to-obstacle collision detection
        for (const obs of obstaclesNow) {
          const dx = mx - obs.x;
          const dy = my - obs.y;
          const dist = Math.hypot(dx, dy);
          if (dist < m.r + obs.r) {
            m.speed = -m.speed * 0.9;
            m.t = Math.max(0.05, Math.min(0.95, m.t + (m.speed >= 0 ? 0.04 : -0.04)));
            if (running) {
              spawnBurst(mx, my, '#f5e6c8', 6);
              playClick();
            }
          }
        }

        // Marble collision with growing branch knots
        for (const k of branchKnots) {
          if (k.bridgeIdx !== m.bridgeIdx || k.r < 6) continue;
          const kx = b.x1 + (b.x2 - b.x1) * k.t;
          const ky = b.y1 + (b.y2 - b.y1) * k.t;
          if (Math.hypot(mx - kx, my - ky) < m.r + k.r) {
            m.speed = -m.speed;
            m.t = Math.max(0.04, Math.min(0.96, m.t + (m.speed >= 0 ? 0.04 : -0.04)));
            if (running) {
              spawnBurst(kx, ky, '#8b6138', 7);
              playClick();
            }
          }
        }

        // Marble-to-marble collision detection on the same bridge
        for (let j = i + 1; j < marbles.length; j++) {
          const other = marbles[j];
          if (other.bridgeIdx !== m.bridgeIdx) continue;
          const ox = b.x1 + (b.x2 - b.x1) * other.t;
          const oy = b.y1 + (b.y2 - b.y1) * other.t - 3;
          if (Math.hypot(mx - ox, my - oy) < m.r + other.r + 1) {
            const tmp = m.speed;
            m.speed = other.speed;
            other.speed = tmp;
            m.t = Math.max(0.02, Math.min(0.98, m.t - 0.03));
            other.t = Math.max(0.02, Math.min(0.98, other.t + 0.03));
            if (running) playClick();
          }
        }
      }

      if (m.t >= 1) {
        if (running && b) {
          if (b.aligned) {
            m.crossed = true;
            score += 25;
            if (score > best) {
              best = score;
              localStorage.setItem('bonsai_micrometer_best', String(best));
            }
            spawnBurst(b.x2, b.y2 - 4, '#f5c75d', 12);
            addFloatText(b.x2, b.y2 - 18, '+25 SAFE', '#3d6933');
            updateHUD();
            if (marbles.every((mb) => mb.crossed)) {
              playSnip('perfect');
              setTimeout(advanceOrWin, 320);
            }
          } else {
            spawnBurst(b.x2, b.y2 + 6, '#c45447', 10);
            addFloatText(b.x2, b.y2 - 18, 'MISALIGNED', '#a83c30');
          }
        }
        m.t -= 1;
      } else if (m.t < 0) {
        m.t += 1;
      }
    }

    // Update marbles rolling across the main arched garden bridge
    for (const m of archMarbles) {
      m.t += m.speed * m.dir * dt;
      if (m.t > 1) { m.t = 1; m.dir = -1; }
      if (m.t < 0) { m.t = 0; m.dir = 1; }
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 320 * dt;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    for (let i = floatTexts.length - 1; i >= 0; i--) {
      const f = floatTexts[i];
      f.y -= 42 * dt;
      f.life -= dt * 0.95;
      if (f.life <= 0) floatTexts.splice(i, 1);
    }

    // Live barrier phase indicator in HUD
    if (barrierVal) {
      const activePhase = getBarrierState(0, t);
      barrierVal.textContent = activePhase.name.toUpperCase();
      barrierVal.style.color = activePhase.color;
    }

    // Render
    const s = getSeason();
    ctx.save();
    if (shakeTimer > 0) {
      const mag = shakeTimer * 18;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    drawBackground(s, t);
    drawBonsaiBackdrop(s, t);
    drawMicrometer(s, t);
    drawParticles();
    ctx.restore();

    requestAnimationFrame(loop);
  }

  resize();
  updateHUD();
  requestAnimationFrame(loop);
})();
