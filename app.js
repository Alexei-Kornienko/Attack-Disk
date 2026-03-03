(() => {
  const STORAGE_KEYS = {
    version: 'attackDisk.version',
    outerDeg: 'attackDisk.outerDeg',
    middleDeg: 'attackDisk.middleDeg',
    innerDeg: 'attackDisk.innerDeg',
    cursorDeg: 'attackDisk.cursorDeg',
    lockOuter: 'attackDisk.lockOuter',
    lockMiddle: 'attackDisk.lockMiddle',
    snapEnabled: 'attackDisk.snapEnabled',
    snapStep: 'attackDisk.snapStep',
    calibrationX: 'attackDisk.calibrationX',
    calibrationY: 'attackDisk.calibrationY'
  };

  const STORAGE_VERSION = '1';
  const DEG_PER_RAD = 180 / Math.PI;
  const RAD_PER_DEG = Math.PI / 180;

  const ringConfig = {
    cursor: { layerId: 'layer-cursor', outputId: 'cursor-angle' },
    outer: { min: 0.70, max: 0.86, layerId: 'layer-outer', outputId: 'outer-angle' },
    middle: { min: 0.57, max: 0.70, layerId: 'layer-middle', outputId: 'middle-angle' },
    inner: { min: 0.36, max: 0.57, layerId: 'layer-inner', outputId: 'inner-angle' }
  };
  const cursorGrab = {
    halfAngleDeg: 60,
    // 80% of inner ring radius (normalized).
    maxRadiusNorm: ringConfig.inner.max * 0.8,
    // Keep at 0 unless we need to align with different artwork orientation.
    zeroOffsetDeg: -90
  };

  const layerDimensions = {
    outer: { width: 1133, height: 1132 },
    middle: { width: 873, height: 875 },
    inner: { width: 613, height: 613 },
    innerExtension: { width: 128, height: 961 },
    cursor: { width: 347, height: 458 },
    cap: { width: 70, height: 70 }
  };

  const layerAdjustments = {
    middle: { widthPx: 4, heightPx: 4 },
    cursor: { scale: 1.2 }
  };

  const state = {
    outerDeg: 0,
    middleDeg: 0,
    innerDeg: 0,
    cursorDeg: 0,
    lockOuter: true,
    lockMiddle: false,
    snapEnabled: false,
    snapStep: 5,
    calibrationX: 0,
    calibrationY: 0,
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
  const ringLayers = {
    cursor: document.getElementById(ringConfig.cursor.layerId),
    outer: document.getElementById(ringConfig.outer.layerId),
    middle: document.getElementById(ringConfig.middle.layerId),
    inner: document.getElementById(ringConfig.inner.layerId),
    innerExtension: document.getElementById('layer-inner-extension')
  };
  const staticLayers = {
    cap: document.getElementById('layer-cap')
  };

  const outputs = {
    outer: document.getElementById(ringConfig.outer.outputId),
    middle: document.getElementById(ringConfig.middle.outputId),
    inner: document.getElementById(ringConfig.inner.outputId),
    cursor: document.getElementById(ringConfig.cursor.outputId)
  };

  const controls = {
    lockOuter: document.getElementById('lock-outer'),
    lockMiddle: document.getElementById('lock-middle'),
    snapToggle: document.getElementById('snap-toggle'),
    snapStep: document.getElementById('snap-step'),
    resetBtn: document.getElementById('reset-btn'),
    calibrateToggle: document.getElementById('calibrate-toggle'),
    calX: document.getElementById('cal-x'),
    calY: document.getElementById('cal-y'),
    calReset: document.getElementById('cal-reset')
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

  function ringKey(ring) {
    if (ring === 'outer') {
      return 'outerDeg';
    }
    if (ring === 'cursor') {
      return 'cursorDeg';
    }
    if (ring === 'middle') {
      return 'middleDeg';
    }
    return 'innerDeg';
  }

  function getStateDeg(ring) {
    return state[ringKey(ring)];
  }

  function setStateDeg(ring, deg) {
    state[ringKey(ring)] = deg;
  }

  function applyRingTransforms() {
    ringLayers.cursor.style.setProperty('--cursor-rotate', `${state.cursorDeg}deg`);
    ringLayers.cursor.style.setProperty('--cursor-scale', String(layerAdjustments.cursor.scale));
    ringLayers.outer.style.transform = `rotate(${state.outerDeg}deg)`;
    ringLayers.middle.style.transform = `rotate(${state.middleDeg}deg)`;
    ringLayers.inner.style.transform = `rotate(${state.innerDeg}deg)`;
    ringLayers.innerExtension.style.transform = `rotate(${state.innerDeg}deg)`;
  }

  function applyLayerSizing() {
    const outer = layerDimensions.outer;

    function setSize(el, dims, adjust = { widthPx: 0, heightPx: 0, scale: 1 }) {
      if (!el || !dims || !outer.width || !outer.height) {
        return;
      }
      const scale = Number.isFinite(adjust.scale) ? adjust.scale : 1;
      const widthPct = (((dims.width + adjust.widthPx) * scale) / outer.width) * 100;
      const heightPct = (((dims.height + adjust.heightPx) * scale) / outer.height) * 100;
      el.style.width = `${widthPct.toFixed(4)}%`;
      el.style.height = `${heightPct.toFixed(4)}%`;
    }

    setSize(ringLayers.cursor, layerDimensions.cursor);
    setSize(ringLayers.outer, layerDimensions.outer);
    setSize(ringLayers.middle, layerDimensions.middle, layerAdjustments.middle);
    setSize(ringLayers.inner, layerDimensions.inner);
    setSize(ringLayers.innerExtension, layerDimensions.innerExtension);
    setSize(staticLayers.cap, layerDimensions.cap);
  }

  function updateOutputs() {
    outputs.outer.textContent = `${normalize360(state.outerDeg).toFixed(1)}°`;
    outputs.middle.textContent = `${normalize360(state.middleDeg).toFixed(1)}°`;
    outputs.inner.textContent = `${normalize360(state.innerDeg - state.middleDeg).toFixed(1)}°`;
    outputs.cursor.textContent = `${normalize360(state.cursorDeg - state.outerDeg + 180).toFixed(1)}°`;
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEYS.version, STORAGE_VERSION);
    localStorage.setItem(STORAGE_KEYS.outerDeg, String(state.outerDeg));
    localStorage.setItem(STORAGE_KEYS.middleDeg, String(state.middleDeg));
    localStorage.setItem(STORAGE_KEYS.innerDeg, String(state.innerDeg));
    localStorage.setItem(STORAGE_KEYS.cursorDeg, String(state.cursorDeg));
    localStorage.setItem(STORAGE_KEYS.lockOuter, state.lockOuter ? '1' : '0');
    localStorage.setItem(STORAGE_KEYS.lockMiddle, state.lockMiddle ? '1' : '0');
    localStorage.setItem(STORAGE_KEYS.snapEnabled, state.snapEnabled ? '1' : '0');
    localStorage.setItem(STORAGE_KEYS.snapStep, String(state.snapStep));
    localStorage.setItem(STORAGE_KEYS.calibrationX, String(state.calibrationX));
    localStorage.setItem(STORAGE_KEYS.calibrationY, String(state.calibrationY));
  }

  function loadState() {
    state.outerDeg = safeNumber(localStorage.getItem(STORAGE_KEYS.outerDeg), 0);
    state.middleDeg = safeNumber(localStorage.getItem(STORAGE_KEYS.middleDeg), 0);
    state.innerDeg = safeNumber(localStorage.getItem(STORAGE_KEYS.innerDeg), 0);
    state.cursorDeg = safeNumber(localStorage.getItem(STORAGE_KEYS.cursorDeg), 0);
    state.lockOuter = localStorage.getItem(STORAGE_KEYS.lockOuter) !== '0';
    state.lockMiddle = localStorage.getItem(STORAGE_KEYS.lockMiddle) === '1';

    state.snapEnabled = localStorage.getItem(STORAGE_KEYS.snapEnabled) === '1';
    state.snapStep = safeNumber(localStorage.getItem(STORAGE_KEYS.snapStep), 5);
    if (state.snapStep !== 1 && state.snapStep !== 5) {
      state.snapStep = 5;
    }

    state.calibrationX = safeNumber(localStorage.getItem(STORAGE_KEYS.calibrationX), 0);
    state.calibrationY = safeNumber(localStorage.getItem(STORAGE_KEYS.calibrationY), 0);
  }

  function updateControlValues() {
    controls.lockOuter.checked = state.lockOuter;
    controls.lockMiddle.checked = state.lockMiddle;
    controls.snapToggle.checked = state.snapEnabled;
    controls.snapStep.value = String(state.snapStep);
    controls.calX.value = String(state.calibrationX);
    controls.calY.value = String(state.calibrationY);
    controls.calibrateToggle.checked = state.calibrateMode;
    setCalibrationControlsEnabled(state.calibrateMode);
  }

  function setCalibrationControlsEnabled(enabled) {
    controls.calX.disabled = !enabled;
    controls.calY.disabled = !enabled;
    controls.calReset.disabled = !enabled;
  }

  function pointToPolar(clientX, clientY) {
    const rect = stage.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2 + state.calibrationX;
    const centerY = rect.top + rect.height / 2 + state.calibrationY;

    const dx = clientX - centerX;
    const dy = clientY - centerY;
    const radius = Math.hypot(dx, dy);
    const normalizedRadius = radius / (rect.width / 2);

    return {
      angleRad: Math.atan2(dy, dx),
      r: normalizedRadius
    };
  }

  function isCursorGrabArea(polar) {
    if (polar.r > cursorGrab.maxRadiusNorm) {
      return false;
    }
    const pointerDeg = polar.angleRad * DEG_PER_RAD;
    const localDeg = normalizeSigned180(pointerDeg - state.cursorDeg - cursorGrab.zeroOffsetDeg);
    return Math.abs(localDeg) <= cursorGrab.halfAngleDeg;
  }

  function ringFromPointer(polar) {
    if (isCursorGrabArea(polar)) {
      return 'cursor';
    }
    if (polar.r >= ringConfig.outer.min && polar.r <= ringConfig.outer.max) {
      return 'outer';
    }
    if (polar.r >= ringConfig.middle.min && polar.r < ringConfig.middle.max) {
      return 'middle';
    }
    if (polar.r >= ringConfig.inner.min && polar.r < ringConfig.inner.max) {
      return 'inner';
    }
    return null;
  }

  function startGesture(event) {
    if (gesture.active) {
      return;
    }

    const polar = pointToPolar(event.clientX, event.clientY);
    const ring = ringFromPointer(polar);

    if (!ring) {
      return;
    }
    if (ring === 'outer' && state.lockOuter) {
      return;
    }
    if (ring === 'middle' && state.lockMiddle) {
      return;
    }

    gesture.active = true;
    gesture.pointerId = event.pointerId;
    gesture.ring = ring;
    gesture.startPointerRad = polar.angleRad;
    gesture.startRingRad = getStateDeg(ring) * RAD_PER_DEG;

    stage.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  function moveGesture(event) {
    if (!gesture.active || event.pointerId !== gesture.pointerId || !gesture.ring) {
      return;
    }

    const polar = pointToPolar(event.clientX, event.clientY);
    const delta = normalizeDelta(polar.angleRad - gesture.startPointerRad);
    const newDeg = (gesture.startRingRad + delta) * DEG_PER_RAD;

    setStateDeg(gesture.ring, newDeg);
    applyRingTransforms();
    updateOutputs();

    event.preventDefault();
  }

  function endGesture(event) {
    if (!gesture.active || event.pointerId !== gesture.pointerId) {
      return;
    }

    if (gesture.ring) {
      const key = ringKey(gesture.ring);
      state[key] = snapAngle(state[key]);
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

  function resetRings() {
    state.cursorDeg = 0;
    state.outerDeg = 0;
    state.middleDeg = 0;
    state.innerDeg = 0;
    applyRingTransforms();
    updateOutputs();
    saveState();
  }

  function bindControls() {
    controls.lockOuter.addEventListener('change', () => {
      state.lockOuter = controls.lockOuter.checked;
      saveState();
    });

    controls.lockMiddle.addEventListener('change', () => {
      state.lockMiddle = controls.lockMiddle.checked;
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

    controls.resetBtn.addEventListener('click', resetRings);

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

    const isHttp = location.protocol === 'http:' || location.protocol === 'https:';
    if (!isHttp) {
      return;
    }

    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./service-worker.js').catch(() => {
        // No-op: the app is fully functional without service worker.
      });
    });
  }

  function init() {
    applyLayerSizing();
    loadState();
    updateControlValues();
    applyRingTransforms();
    updateOutputs();
    bindControls();
    bindPointerHandlers();
    registerServiceWorker();
  }

  init();
})();
