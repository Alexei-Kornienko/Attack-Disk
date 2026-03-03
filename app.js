(() => {
  const STORAGE_KEYS = {
    version: 'attackDisk.version',
    activeSide: 'attackDisk.activeSide',
    side1OuterDeg: 'attackDisk.outerDeg',
    side1MiddleDeg: 'attackDisk.middleDeg',
    side1InnerDeg: 'attackDisk.innerDeg',
    side1CursorDeg: 'attackDisk.cursorDeg',
    side2OuterDeg: 'attackDisk.backOuterDeg',
    side2MiddleDeg: 'attackDisk.backMiddleDeg',
    side2InnerDeg: 'attackDisk.backInnerDeg',
    side2CursorDeg: 'attackDisk.backCursorDeg',
    lockOuter: 'attackDisk.lockOuter',
    lockMiddle: 'attackDisk.lockMiddle',
    lockBackOuter: 'attackDisk.lockBackOuter',
    flipRadiusPct: 'attackDisk.flipRadiusPct',
    flipAngleDeg: 'attackDisk.flipAngleDeg',
    snapEnabled: 'attackDisk.snapEnabled',
    snapStep: 'attackDisk.snapStep',
    calibrationX: 'attackDisk.calibrationX',
    calibrationY: 'attackDisk.calibrationY'
  };

  const STORAGE_VERSION = '2';
  const DEG_PER_RAD = 180 / Math.PI;
  const RAD_PER_DEG = Math.PI / 180;
  const DEFAULT_FLIP_RADIUS_PCT = 55;
  const MIN_FLIP_RADIUS_PCT = 30;
  const MAX_FLIP_RADIUS_PCT = 70;
  const DEFAULT_FLIP_ANGLE_DEG = 48;
  const MIN_FLIP_ANGLE_DEG = 0;
  const MAX_FLIP_ANGLE_DEG = 90;

  const sideConfig = {
    side1: {
      rings: {
        outer: { min: 0.70, max: 0.86 },
        middle: { min: 0.57, max: 0.70 },
        inner: { min: 0.36, max: 0.57 }
      },
      cursorGrab: {
        halfAngleDeg: 60,
        maxRadiusNorm: 0.57 * 0.8,
        zeroOffsetDeg: -90
      }
    },
    side2: {
      rings: {
        outer: { min: 0.72, max: 1.0 },
        middle: { min: 0.58, max: 0.72 },
        inner: { min: 0.42, max: 0.58 },
        cursor: { min: 0.0, max: 0.22 }
      }
    }
  };

  const layerDimensions = {
    side1: {
      outer: { width: 1133, height: 1132 },
      middle: { width: 873, height: 875 },
      inner: { width: 613, height: 613 },
      innerExtension: { width: 128, height: 961 },
      cursor: { width: 347, height: 458 }
    },
    side2: {
      outer: { width: 1137, height: 1134 },
      middle: { width: 932, height: 932 },
      inner: { width: 624, height: 855 },
      cursor: { width: 70, height: 70 }
    }
  };

  const layerAdjustments = {
    side1: {
      middle: { widthPx: 4, heightPx: 4 },
      cursor: { scale: 1.2 }
    },
    side2: {
      outer: { widthPx: 0, heightPx: 0 }
    }
  };

  const state = {
    activeSide: 'side1',
    angles: {
      side1: { outer: 0, middle: 0, inner: 0, cursor: 0 },
      side2: { outer: 0, middle: 0, inner: 0, cursor: 0 }
    },
    lockOuter: true,
    lockMiddle: false,
    lockBackOuter: true,
    snapEnabled: false,
    snapStep: 5,
    calibrationX: 0,
    calibrationY: 0,
    flipRadiusPct: DEFAULT_FLIP_RADIUS_PCT,
    flipAngleDeg: DEFAULT_FLIP_ANGLE_DEG,
    calibrateMode: false
  };

  const gesture = {
    active: false,
    pointerId: null,
    ring: null,
    startPointerRad: 0,
    startRingRad: 0
  };

  const stage = document.getElementById('disk-stage');
  const controlsRoot = document.getElementById('controls');

  const ringLayers = {
    side1: {
      outer: document.getElementById('layer-outer'),
      middle: document.getElementById('layer-middle'),
      inner: document.getElementById('layer-inner'),
      cursor: document.getElementById('layer-cursor'),
      innerExtension: document.getElementById('layer-inner-extension')
    },
    side2: {
      outer: document.getElementById('layer-back-outer'),
      middle: document.getElementById('layer-back-middle'),
      inner: document.getElementById('layer-back-inner'),
      cursor: document.getElementById('layer-back-cursor')
    }
  };

  const outputs = {
    outer: document.getElementById('outer-angle'),
    middle: document.getElementById('middle-angle'),
    inner: document.getElementById('inner-angle'),
    cursor: document.getElementById('cursor-angle')
  };

  const controls = {
    lockOuter: document.getElementById('lock-outer'),
    lockMiddle: document.getElementById('lock-middle'),
    lockBackOuter: document.getElementById('lock-back-outer'),
    snapToggle: document.getElementById('snap-toggle'),
    snapStep: document.getElementById('snap-step'),
    resetBtn: document.getElementById('reset-btn'),
    calibrateToggle: document.getElementById('calibrate-toggle'),
    calX: document.getElementById('cal-x'),
    calY: document.getElementById('cal-y'),
    flipRadius: document.getElementById('flip-radius'),
    flipAngle: document.getElementById('flip-angle'),
    calReset: document.getElementById('cal-reset'),
    toSide1: document.getElementById('to-side1'),
    toSide2: document.getElementById('to-side2')
  };

  function safeNumber(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  }

  function normalize360(deg) {
    return ((deg % 360) + 360) % 360;
  }

  function normalizeSigned180(deg) {
    return ((deg + 180) % 360 + 360) % 360 - 180;
  }

  function normalizeDelta(rad) {
    if (rad > Math.PI) {
      return rad - 2 * Math.PI;
    }
    if (rad < -Math.PI) {
      return rad + 2 * Math.PI;
    }
    return rad;
  }

  function snapAngle(deg) {
    if (!state.snapEnabled) {
      return deg;
    }
    return Math.round(deg / state.snapStep) * state.snapStep;
  }

  function getActiveAngles() {
    return state.angles[state.activeSide];
  }

  function getAngle(side, ring) {
    return state.angles[side][ring];
  }

  function setAngle(side, ring, deg) {
    state.angles[side][ring] = deg;
  }

  function applyVisibleSide() {
    stage.dataset.side = state.activeSide;
    controlsRoot.dataset.side = state.activeSide;
  }

  function applyFlipPlacement() {
    const angleRad = state.flipAngleDeg * RAD_PER_DEG;
    stage.style.setProperty('--flip-cos', Math.cos(angleRad).toFixed(6));
    stage.style.setProperty('--flip-sin', Math.sin(angleRad).toFixed(6));
    stage.style.setProperty('--flip-radius', `${state.flipRadiusPct}%`);
  }

  function applyRingTransforms() {
    const s1 = state.angles.side1;
    const s2 = state.angles.side2;

    ringLayers.side1.cursor.style.setProperty('--cursor-rotate', `${s1.cursor}deg`);
    ringLayers.side1.cursor.style.setProperty('--cursor-scale', String(layerAdjustments.side1.cursor.scale));
    ringLayers.side1.outer.style.transform = `rotate(${s1.outer}deg)`;
    ringLayers.side1.middle.style.transform = `rotate(${s1.middle}deg)`;
    ringLayers.side1.inner.style.transform = `rotate(${s1.inner}deg)`;
    ringLayers.side1.innerExtension.style.transform = `rotate(${s1.inner}deg)`;

    ringLayers.side2.outer.style.transform = `rotate(${s2.outer}deg)`;
    ringLayers.side2.middle.style.setProperty('--back-middle-rotate', `${s2.middle}deg`);
    ringLayers.side2.inner.style.setProperty('--back-inner-rotate', `${s2.inner}deg`);
    ringLayers.side2.cursor.style.transform = `rotate(${s2.cursor}deg)`;
  }

  function applyLayerSizing() {
    function setSize(el, refDims, dims, adjust = { widthPx: 0, heightPx: 0 }) {
      if (!el || !refDims || !dims) {
        return;
      }
      const widthPct = ((dims.width + (adjust.widthPx || 0)) / refDims.width) * 100;
      const heightPct = ((dims.height + (adjust.heightPx || 0)) / refDims.height) * 100;
      el.style.width = `${widthPct.toFixed(4)}%`;
      el.style.height = `${heightPct.toFixed(4)}%`;
    }

    const d1 = layerDimensions.side1;
    setSize(ringLayers.side1.outer, d1.outer, d1.outer);
    setSize(ringLayers.side1.middle, d1.outer, d1.middle, layerAdjustments.side1.middle);
    setSize(ringLayers.side1.inner, d1.outer, d1.inner);
    setSize(ringLayers.side1.innerExtension, d1.outer, d1.innerExtension);
    setSize(ringLayers.side1.cursor, d1.outer, d1.cursor);

    const d2 = layerDimensions.side2;
    setSize(ringLayers.side2.outer, d2.outer, d2.outer, layerAdjustments.side2.outer);
    setSize(ringLayers.side2.middle, d2.outer, d2.middle);
    setSize(ringLayers.side2.inner, d2.outer, d2.inner);
    setSize(ringLayers.side2.cursor, d2.outer, d2.cursor);
  }

  function updateOutputs() {
    const active = getActiveAngles();
    outputs.outer.textContent = `${normalize360(active.outer).toFixed(1)}°`;
    outputs.middle.textContent = `${normalize360(active.middle).toFixed(1)}°`;

    if (state.activeSide === 'side1') {
      outputs.inner.textContent = `${normalize360(active.inner - active.middle).toFixed(1)}°`;
      outputs.cursor.textContent = `${normalize360(active.cursor - active.outer + 180).toFixed(1)}°`;
      return;
    }

    outputs.inner.textContent = `${normalize360(active.inner).toFixed(1)}°`;
    outputs.cursor.textContent = `${normalize360(active.cursor).toFixed(1)}°`;
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEYS.version, STORAGE_VERSION);
    localStorage.setItem(STORAGE_KEYS.activeSide, state.activeSide);

    localStorage.setItem(STORAGE_KEYS.side1OuterDeg, String(state.angles.side1.outer));
    localStorage.setItem(STORAGE_KEYS.side1MiddleDeg, String(state.angles.side1.middle));
    localStorage.setItem(STORAGE_KEYS.side1InnerDeg, String(state.angles.side1.inner));
    localStorage.setItem(STORAGE_KEYS.side1CursorDeg, String(state.angles.side1.cursor));

    localStorage.setItem(STORAGE_KEYS.side2OuterDeg, String(state.angles.side2.outer));
    localStorage.setItem(STORAGE_KEYS.side2MiddleDeg, String(state.angles.side2.middle));
    localStorage.setItem(STORAGE_KEYS.side2InnerDeg, String(state.angles.side2.inner));
    localStorage.setItem(STORAGE_KEYS.side2CursorDeg, String(state.angles.side2.cursor));

    localStorage.setItem(STORAGE_KEYS.lockOuter, state.lockOuter ? '1' : '0');
    localStorage.setItem(STORAGE_KEYS.lockMiddle, state.lockMiddle ? '1' : '0');
    localStorage.setItem(STORAGE_KEYS.lockBackOuter, state.lockBackOuter ? '1' : '0');
    localStorage.setItem(STORAGE_KEYS.flipRadiusPct, String(state.flipRadiusPct));
    localStorage.setItem(STORAGE_KEYS.flipAngleDeg, String(state.flipAngleDeg));

    localStorage.setItem(STORAGE_KEYS.snapEnabled, state.snapEnabled ? '1' : '0');
    localStorage.setItem(STORAGE_KEYS.snapStep, String(state.snapStep));
    localStorage.setItem(STORAGE_KEYS.calibrationX, String(state.calibrationX));
    localStorage.setItem(STORAGE_KEYS.calibrationY, String(state.calibrationY));
  }

  function loadState() {
    const side = localStorage.getItem(STORAGE_KEYS.activeSide);
    state.activeSide = side === 'side2' ? 'side2' : 'side1';

    state.angles.side1.outer = safeNumber(localStorage.getItem(STORAGE_KEYS.side1OuterDeg), 0);
    state.angles.side1.middle = safeNumber(localStorage.getItem(STORAGE_KEYS.side1MiddleDeg), 0);
    state.angles.side1.inner = safeNumber(localStorage.getItem(STORAGE_KEYS.side1InnerDeg), 0);
    state.angles.side1.cursor = safeNumber(localStorage.getItem(STORAGE_KEYS.side1CursorDeg), 0);

    state.angles.side2.outer = safeNumber(localStorage.getItem(STORAGE_KEYS.side2OuterDeg), 0);
    state.angles.side2.middle = safeNumber(localStorage.getItem(STORAGE_KEYS.side2MiddleDeg), 0);
    state.angles.side2.inner = safeNumber(localStorage.getItem(STORAGE_KEYS.side2InnerDeg), 0);
    state.angles.side2.cursor = safeNumber(localStorage.getItem(STORAGE_KEYS.side2CursorDeg), 0);

    state.lockOuter = localStorage.getItem(STORAGE_KEYS.lockOuter) !== '0';
    state.lockMiddle = localStorage.getItem(STORAGE_KEYS.lockMiddle) === '1';
    state.lockBackOuter = localStorage.getItem(STORAGE_KEYS.lockBackOuter) !== '0';

    state.snapEnabled = localStorage.getItem(STORAGE_KEYS.snapEnabled) === '1';
    state.snapStep = safeNumber(localStorage.getItem(STORAGE_KEYS.snapStep), 5);
    if (state.snapStep !== 1 && state.snapStep !== 5) {
      state.snapStep = 5;
    }

    state.calibrationX = safeNumber(localStorage.getItem(STORAGE_KEYS.calibrationX), 0);
    state.calibrationY = safeNumber(localStorage.getItem(STORAGE_KEYS.calibrationY), 0);
    const rawFlipRadius = localStorage.getItem(STORAGE_KEYS.flipRadiusPct);
    if (rawFlipRadius === null) {
      state.flipRadiusPct = DEFAULT_FLIP_RADIUS_PCT;
    } else {
      state.flipRadiusPct = safeNumber(rawFlipRadius, DEFAULT_FLIP_RADIUS_PCT);
      if (state.flipRadiusPct === 49) {
        state.flipRadiusPct = DEFAULT_FLIP_RADIUS_PCT;
      }
    }
    if (state.flipRadiusPct < MIN_FLIP_RADIUS_PCT || state.flipRadiusPct > MAX_FLIP_RADIUS_PCT) {
      state.flipRadiusPct = DEFAULT_FLIP_RADIUS_PCT;
    }

    const rawFlipAngle = localStorage.getItem(STORAGE_KEYS.flipAngleDeg);
    if (rawFlipAngle === null) {
      state.flipAngleDeg = DEFAULT_FLIP_ANGLE_DEG;
    } else {
      state.flipAngleDeg = safeNumber(rawFlipAngle, DEFAULT_FLIP_ANGLE_DEG);
    }
    if (state.flipAngleDeg < MIN_FLIP_ANGLE_DEG || state.flipAngleDeg > MAX_FLIP_ANGLE_DEG) {
      state.flipAngleDeg = DEFAULT_FLIP_ANGLE_DEG;
    }
  }

  function setCalibrationControlsEnabled(enabled) {
    controls.calX.disabled = !enabled;
    controls.calY.disabled = !enabled;
    controls.calReset.disabled = !enabled;
  }

  function updateControlValues() {
    controls.lockOuter.checked = state.lockOuter;
    controls.lockMiddle.checked = state.lockMiddle;
    controls.lockBackOuter.checked = state.lockBackOuter;
    controls.snapToggle.checked = state.snapEnabled;
    controls.snapStep.value = String(state.snapStep);
    controls.calX.value = String(state.calibrationX);
    controls.calY.value = String(state.calibrationY);
    controls.flipRadius.value = String(state.flipRadiusPct);
    controls.flipAngle.value = String(state.flipAngleDeg);
    controls.calibrateToggle.checked = state.calibrateMode;
    setCalibrationControlsEnabled(state.calibrateMode);
  }

  function pointToPolar(clientX, clientY) {
    const rect = stage.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2 + state.calibrationX;
    const centerY = rect.top + rect.height / 2 + state.calibrationY;

    const dx = clientX - centerX;
    const dy = clientY - centerY;
    return {
      angleRad: Math.atan2(dy, dx),
      r: Math.hypot(dx, dy) / (rect.width / 2)
    };
  }

  function isSide1CursorGrab(polar) {
    const cfg = sideConfig.side1.cursorGrab;
    if (polar.r > cfg.maxRadiusNorm) {
      return false;
    }
    const pointerDeg = polar.angleRad * DEG_PER_RAD;
    const cursorDeg = state.angles.side1.cursor;
    const localDeg = normalizeSigned180(pointerDeg - cursorDeg - cfg.zeroOffsetDeg);
    return Math.abs(localDeg) <= cfg.halfAngleDeg;
  }

  function ringFromPointer(polar) {
    if (state.activeSide === 'side1') {
      if (isSide1CursorGrab(polar)) {
        return 'cursor';
      }
      const bands = sideConfig.side1.rings;
      if (polar.r >= bands.outer.min && polar.r <= bands.outer.max) return 'outer';
      if (polar.r >= bands.middle.min && polar.r < bands.middle.max) return 'middle';
      if (polar.r >= bands.inner.min && polar.r < bands.inner.max) return 'inner';
      return null;
    }

    const bands = sideConfig.side2.rings;
    if (polar.r >= bands.outer.min && polar.r <= bands.outer.max) return 'outer';
    if (polar.r >= bands.middle.min && polar.r < bands.middle.max) return 'middle';
    if (polar.r >= bands.inner.min && polar.r < bands.inner.max) return 'inner';
    if (polar.r >= bands.cursor.min && polar.r <= bands.cursor.max) return 'cursor';
    return null;
  }

  function isRingLocked(ring) {
    if (state.activeSide === 'side1') {
      if (ring === 'outer' && state.lockOuter) return true;
      if (ring === 'middle' && state.lockMiddle) return true;
      return false;
    }
    return ring === 'outer' && state.lockBackOuter;
  }

  function startGesture(event) {
    if (gesture.active) {
      return;
    }

    const polar = pointToPolar(event.clientX, event.clientY);
    const ring = ringFromPointer(polar);
    if (!ring || isRingLocked(ring)) {
      return;
    }

    gesture.active = true;
    gesture.pointerId = event.pointerId;
    gesture.ring = ring;
    gesture.startPointerRad = polar.angleRad;
    gesture.startRingRad = getAngle(state.activeSide, ring) * RAD_PER_DEG;

    stage.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  function moveGesture(event) {
    if (!gesture.active || event.pointerId !== gesture.pointerId || !gesture.ring) {
      return;
    }

    const polar = pointToPolar(event.clientX, event.clientY);
    const delta = normalizeDelta(polar.angleRad - gesture.startPointerRad);
    setAngle(state.activeSide, gesture.ring, (gesture.startRingRad + delta) * DEG_PER_RAD);

    applyRingTransforms();
    updateOutputs();
    event.preventDefault();
  }

  function endGesture(event) {
    if (!gesture.active || event.pointerId !== gesture.pointerId) {
      return;
    }

    if (gesture.ring) {
      const current = getAngle(state.activeSide, gesture.ring);
      setAngle(state.activeSide, gesture.ring, snapAngle(current));
    }

    applyRingTransforms();
    updateOutputs();
    saveState();

    if (stage.hasPointerCapture(event.pointerId)) {
      stage.releasePointerCapture(event.pointerId);
    }

    gesture.active = false;
    gesture.pointerId = null;
    gesture.ring = null;
    event.preventDefault();
  }

  function resetActiveSide() {
    state.angles[state.activeSide] = { outer: 0, middle: 0, inner: 0, cursor: 0 };
    applyRingTransforms();
    updateOutputs();
    saveState();
  }

  function setActiveSide(side) {
    if (side !== 'side1' && side !== 'side2') {
      return;
    }
    state.activeSide = side;
    applyVisibleSide();
    updateOutputs();
    saveState();
  }

  function bindControls() {
    controls.toSide1.addEventListener('click', (event) => {
      event.stopPropagation();
      setActiveSide('side1');
    });
    controls.toSide2.addEventListener('click', (event) => {
      event.stopPropagation();
      setActiveSide('side2');
    });
    controls.toSide1.addEventListener('pointerdown', (event) => event.stopPropagation());
    controls.toSide2.addEventListener('pointerdown', (event) => event.stopPropagation());

    controls.lockOuter.addEventListener('change', () => {
      state.lockOuter = controls.lockOuter.checked;
      saveState();
    });

    controls.lockMiddle.addEventListener('change', () => {
      state.lockMiddle = controls.lockMiddle.checked;
      saveState();
    });

    controls.lockBackOuter.addEventListener('change', () => {
      state.lockBackOuter = controls.lockBackOuter.checked;
      saveState();
    });

    controls.snapToggle.addEventListener('change', () => {
      state.snapEnabled = controls.snapToggle.checked;
      saveState();
    });

    controls.snapStep.addEventListener('change', () => {
      const parsed = safeNumber(controls.snapStep.value, 5);
      state.snapStep = parsed === 1 ? 1 : 5;
      controls.snapStep.value = String(state.snapStep);
      saveState();
    });

    controls.resetBtn.addEventListener('click', resetActiveSide);

    controls.calibrateToggle.addEventListener('change', () => {
      state.calibrateMode = controls.calibrateToggle.checked;
      setCalibrationControlsEnabled(state.calibrateMode);
    });

    function commitCalibration() {
      state.calibrationX = safeNumber(controls.calX.value, 0);
      state.calibrationY = safeNumber(controls.calY.value, 0);
      controls.calX.value = String(state.calibrationX);
      controls.calY.value = String(state.calibrationY);
      saveState();
    }

    controls.calX.addEventListener('change', commitCalibration);
    controls.calY.addEventListener('change', commitCalibration);
    controls.flipRadius.addEventListener('change', () => {
      const parsed = safeNumber(controls.flipRadius.value, DEFAULT_FLIP_RADIUS_PCT);
      const clamped = Math.min(MAX_FLIP_RADIUS_PCT, Math.max(MIN_FLIP_RADIUS_PCT, parsed));
      state.flipRadiusPct = clamped;
      controls.flipRadius.value = String(state.flipRadiusPct);
      applyFlipPlacement();
      saveState();
    });

    controls.flipAngle.addEventListener('change', () => {
      const parsed = safeNumber(controls.flipAngle.value, DEFAULT_FLIP_ANGLE_DEG);
      const clamped = Math.min(MAX_FLIP_ANGLE_DEG, Math.max(MIN_FLIP_ANGLE_DEG, parsed));
      state.flipAngleDeg = clamped;
      controls.flipAngle.value = String(state.flipAngleDeg);
      applyFlipPlacement();
      saveState();
    });

    controls.calReset.addEventListener('click', () => {
      state.calibrationX = 0;
      state.calibrationY = 0;
      controls.calX.value = '0';
      controls.calY.value = '0';
      saveState();
    });
  }

  function bindPointerHandlers() {
    stage.addEventListener('pointerdown', startGesture);
    stage.addEventListener('pointermove', moveGesture);
    stage.addEventListener('pointerup', endGesture);
    stage.addEventListener('pointercancel', endGesture);
    stage.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) {
      return;
    }
    if (location.protocol !== 'http:' && location.protocol !== 'https:') {
      return;
    }
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./service-worker.js').catch(() => { });
    });
  }

  function init() {
    loadState();
    updateControlValues();
    applyFlipPlacement();
    applyVisibleSide();
    applyLayerSizing();
    applyRingTransforms();
    updateOutputs();
    bindControls();
    bindPointerHandlers();
    registerServiceWorker();
  }

  init();
})();
