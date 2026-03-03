(() => {
  const STORAGE_KEYS = {
    version: 'attackDisk.version',
    activeSide: 'attackDisk.activeSide',
    side1OuterDeg: 'attackDisk.outerDeg',
    side1MiddleDeg: 'attackDisk.middleDeg',
    side1InnerDeg: 'attackDisk.innerDeg',
    side1MarkerDeg: 'attackDisk.markerDeg',
    side1CursorDeg: 'attackDisk.cursorDeg',
    side2OuterDeg: 'attackDisk.backOuterDeg',
    side2MiddleDeg: 'attackDisk.backMiddleDeg',
    side2InnerDeg: 'attackDisk.backInnerDeg',
    side2CursorDeg: 'attackDisk.backCursorDeg',
    lockOuter: 'attackDisk.lockOuter',
    lockMiddle: 'attackDisk.lockMiddle',
    lockBackOuter: 'attackDisk.lockBackOuter',
    backCursorScalePct: 'attackDisk.backCursorScalePct',
    flipRadiusPct: 'attackDisk.flipRadiusPct',
    flipAngleDeg: 'attackDisk.flipAngleDeg',
    snapEnabled: 'attackDisk.snapEnabled',
    snapStep: 'attackDisk.snapStep'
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
  const DEFAULT_BACK_CURSOR_SCALE_PCT = 200;
  const MIN_BACK_CURSOR_SCALE_PCT = 50;
  const MAX_BACK_CURSOR_SCALE_PCT = 400;

  const sideConfig = {
    side1: {
      rings: {
        outer: { min: 0.70, max: 0.86 },
        middle: { min: 0.57, max: 0.70 },
        inner: { min: 0.36, max: 0.57 }
      },
      markerGrab: {
        minRadiusNorm: 0.55,
        maxRadiusNorm: 1.0,
        halfAngleDeg: 16,
        zeroOffsetDeg: -90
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
      inner: { width: 613, height: 839 },
      marker: { width: 128, height: 961 },
      cursor: { width: 347, height: 458 }
    },
    side2: {
      outer: { width: 1137, height: 1134 },
      middle: { width: 932, height: 932 },
      inner: { width: 624, height: 855 },
      cursor: { width: 70, height: 305 }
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
      side1: { outer: 0, middle: 0, inner: 0, marker: 0, cursor: 0 },
      side2: { outer: 0, middle: 0, inner: 0, cursor: 0 }
    },
    lockOuter: true,
    lockMiddle: false,
    lockBackOuter: true,
    backCursorScalePct: DEFAULT_BACK_CURSOR_SCALE_PCT,
    snapEnabled: false,
    snapStep: 5,
    flipRadiusPct: DEFAULT_FLIP_RADIUS_PCT,
    flipAngleDeg: DEFAULT_FLIP_ANGLE_DEG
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
      marker: document.getElementById('layer-marker'),
      cursor: document.getElementById('layer-cursor'),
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
    marker: document.getElementById('marker-angle'),
    cursor: document.getElementById('cursor-angle'),
    side2Cursor: document.getElementById('side2-cursor-angle'),
    side2Aob: document.getElementById('side2-aob-angle')
  };

  const controls = {
    lockOuter: document.getElementById('lock-outer'),
    lockMiddle: document.getElementById('lock-middle'),
    lockBackOuter: document.getElementById('lock-back-outer'),
    snapToggle: document.getElementById('snap-toggle'),
    snapStep: document.getElementById('snap-step'),
    resetBtn: document.getElementById('reset-btn'),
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

  function toAcute90(deg) {
    const abs = Math.abs(normalizeSigned180(deg));
    return abs > 90 ? 180 - abs : abs;
  }

  function computeAobFromSide1() {
    const src = state.angles.side1;
    const innerAngle = normalize360(src.inner - src.middle);
    const cursorAngle = normalize360(src.cursor - src.outer + 180);
    return normalizeSigned180(cursorAngle - innerAngle - 180);
  }

  function computeSide2CursorScaleDeg() {
    const s2 = state.angles.side2;
    const relativeDialDeg = normalize360(s2.cursor - s2.outer);
    const sinScale = Math.pow(10, relativeDialDeg / 360 - 1);
    return Math.asin(Math.max(0, Math.min(1, sinScale))) * DEG_PER_RAD;
  }

  function computeLeadMarkerReadingDeg() {
    const s1 = state.angles.side1;
    const subCourse = normalize360(s1.outer - s1.middle);
    const bearing = normalize360(s1.cursor - s1.outer + 180);
    const bearingProjection = normalizeSigned180(bearing - subCourse);

    const leadAngle = computeSide2CursorScaleDeg();
    const aob = computeAobFromSide1();
    const sideSign = aob < 0 ? -1 : aob > 0 ? 1 : 0;
    const signedLead = sideSign * leadAngle;

    return normalize360(bearingProjection + signedLead);
  }

  function sinScaleToActualDeg(scaleDeg) {
    const s = Math.sin(scaleDeg * RAD_PER_DEG);
    if (s <= 0) {
      return 0;
    }
    return Math.min(360, Math.max(0, 360 * (1 + Math.log10(s))));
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
    ringLayers.side1.inner.style.setProperty('--inner-rotate', `${s1.inner}deg`);
    ringLayers.side1.marker.style.transform = `rotate(${s1.marker}deg)`;

    ringLayers.side2.outer.style.transform = `rotate(${s2.outer}deg)`;
    ringLayers.side2.middle.style.setProperty('--back-middle-rotate', `${s2.middle}deg`);
    ringLayers.side2.inner.style.setProperty('--back-inner-rotate', `${s2.inner}deg`);
    ringLayers.side2.cursor.style.setProperty('--back-cursor-rotate', `${s2.cursor}deg`);
    ringLayers.side2.cursor.style.setProperty('--back-cursor-scale', `${state.backCursorScalePct / 100}`);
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
    setSize(ringLayers.side1.marker, d1.outer, d1.marker);
    setSize(ringLayers.side1.cursor, d1.outer, d1.cursor);

    const d2 = layerDimensions.side2;
    setSize(ringLayers.side2.outer, d2.outer, d2.outer, layerAdjustments.side2.outer);
    setSize(ringLayers.side2.middle, d2.outer, d2.middle);
    setSize(ringLayers.side2.inner, d2.outer, d2.inner);
    setSize(ringLayers.side2.cursor, d2.outer, d2.cursor);
  }

  function updateOutputs() {
    const active = getActiveAngles();
    const aob = computeAobFromSide1();
    const side = aob < 0 ? 'Port' : aob > 0 ? 'Starboard' : 'Ahead';

    outputs.outer.textContent = `${normalize360(active.outer).toFixed(1)}°`;
    outputs.middle.textContent = `${normalize360(active.outer - active.middle).toFixed(1)}°`;
    outputs.side2Aob.textContent = `${aob.toFixed(1)}° (${side})`;

    if (state.activeSide === 'side1') {
      outputs.inner.textContent = `${normalize360(active.inner - active.middle).toFixed(1)}°`;
      outputs.marker.textContent = `${normalize360(active.marker - active.middle).toFixed(1)}°`;
      outputs.cursor.textContent = `${normalize360(active.cursor - active.outer + 180).toFixed(1)}°`;
      outputs.side2Cursor.textContent = '-';
      return;
    }

    outputs.inner.textContent = `${normalize360(active.inner).toFixed(1)}°`;
    outputs.marker.textContent = '-';
    outputs.cursor.textContent = `${normalize360(active.cursor).toFixed(1)}°`;
    const side2CursorScaleDeg = computeSide2CursorScaleDeg();
    outputs.side2Cursor.textContent = `${side2CursorScaleDeg.toFixed(1)}°`;
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEYS.version, STORAGE_VERSION);
    localStorage.setItem(STORAGE_KEYS.activeSide, state.activeSide);

    localStorage.setItem(STORAGE_KEYS.side1OuterDeg, String(state.angles.side1.outer));
    localStorage.setItem(STORAGE_KEYS.side1MiddleDeg, String(state.angles.side1.middle));
    localStorage.setItem(STORAGE_KEYS.side1InnerDeg, String(state.angles.side1.inner));
    localStorage.setItem(STORAGE_KEYS.side1MarkerDeg, String(state.angles.side1.marker));
    localStorage.setItem(STORAGE_KEYS.side1CursorDeg, String(state.angles.side1.cursor));

    localStorage.setItem(STORAGE_KEYS.side2OuterDeg, String(state.angles.side2.outer));
    localStorage.setItem(STORAGE_KEYS.side2MiddleDeg, String(state.angles.side2.middle));
    localStorage.setItem(STORAGE_KEYS.side2InnerDeg, String(state.angles.side2.inner));
    localStorage.setItem(STORAGE_KEYS.side2CursorDeg, String(state.angles.side2.cursor));

    localStorage.setItem(STORAGE_KEYS.lockOuter, state.lockOuter ? '1' : '0');
    localStorage.setItem(STORAGE_KEYS.lockMiddle, state.lockMiddle ? '1' : '0');
    localStorage.setItem(STORAGE_KEYS.lockBackOuter, state.lockBackOuter ? '1' : '0');
    localStorage.setItem(STORAGE_KEYS.backCursorScalePct, String(state.backCursorScalePct));
    localStorage.setItem(STORAGE_KEYS.flipRadiusPct, String(state.flipRadiusPct));
    localStorage.setItem(STORAGE_KEYS.flipAngleDeg, String(state.flipAngleDeg));

    localStorage.setItem(STORAGE_KEYS.snapEnabled, state.snapEnabled ? '1' : '0');
    localStorage.setItem(STORAGE_KEYS.snapStep, String(state.snapStep));
  }

  function loadState() {
    const side = localStorage.getItem(STORAGE_KEYS.activeSide);
    state.activeSide = side === 'side2' ? 'side2' : 'side1';

    state.angles.side1.outer = safeNumber(localStorage.getItem(STORAGE_KEYS.side1OuterDeg), 0);
    state.angles.side1.middle = safeNumber(localStorage.getItem(STORAGE_KEYS.side1MiddleDeg), 0);
    state.angles.side1.inner = safeNumber(localStorage.getItem(STORAGE_KEYS.side1InnerDeg), 0);
    state.angles.side1.marker = safeNumber(localStorage.getItem(STORAGE_KEYS.side1MarkerDeg), 0);
    state.angles.side1.cursor = safeNumber(localStorage.getItem(STORAGE_KEYS.side1CursorDeg), 0);

    state.angles.side2.outer = safeNumber(localStorage.getItem(STORAGE_KEYS.side2OuterDeg), 0);
    state.angles.side2.middle = safeNumber(localStorage.getItem(STORAGE_KEYS.side2MiddleDeg), 0);
    state.angles.side2.inner = safeNumber(localStorage.getItem(STORAGE_KEYS.side2InnerDeg), 0);
    state.angles.side2.cursor = safeNumber(localStorage.getItem(STORAGE_KEYS.side2CursorDeg), 0);

    state.lockOuter = localStorage.getItem(STORAGE_KEYS.lockOuter) !== '0';
    state.lockMiddle = localStorage.getItem(STORAGE_KEYS.lockMiddle) === '1';
    state.lockBackOuter = localStorage.getItem(STORAGE_KEYS.lockBackOuter) !== '0';
    state.backCursorScalePct = safeNumber(
      localStorage.getItem(STORAGE_KEYS.backCursorScalePct),
      DEFAULT_BACK_CURSOR_SCALE_PCT
    );
    if (
      state.backCursorScalePct < MIN_BACK_CURSOR_SCALE_PCT ||
      state.backCursorScalePct > MAX_BACK_CURSOR_SCALE_PCT
    ) {
      state.backCursorScalePct = DEFAULT_BACK_CURSOR_SCALE_PCT;
    }

    state.snapEnabled = localStorage.getItem(STORAGE_KEYS.snapEnabled) === '1';
    state.snapStep = safeNumber(localStorage.getItem(STORAGE_KEYS.snapStep), 5);
    if (state.snapStep !== 1 && state.snapStep !== 5) {
      state.snapStep = 5;
    }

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

  function updateControlValues() {
    controls.lockOuter.checked = state.lockOuter;
    controls.lockMiddle.checked = state.lockMiddle;
    controls.lockBackOuter.checked = state.lockBackOuter;
    controls.snapToggle.checked = state.snapEnabled;
    controls.snapStep.value = String(state.snapStep);
  }

  function pointToPolar(clientX, clientY) {
    const rect = stage.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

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

  function isSide1MarkerGrab(polar) {
    const cfg = sideConfig.side1.markerGrab;
    if (polar.r < cfg.minRadiusNorm || polar.r > cfg.maxRadiusNorm) {
      return false;
    }
    const pointerDeg = polar.angleRad * DEG_PER_RAD;
    const markerDeg = state.angles.side1.marker;
    const localDeg = normalizeSigned180(pointerDeg - markerDeg - cfg.zeroOffsetDeg);
    return Math.abs(localDeg) <= cfg.halfAngleDeg;
  }

  function ringFromPointer(polar) {
    if (state.activeSide === 'side1') {
      if (isSide1MarkerGrab(polar)) {
        return 'marker';
      }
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
    if (state.activeSide === 'side1') {
      state.angles.side1 = { outer: 0, middle: 0, inner: 0, marker: 0, cursor: 0 };
    } else {
      state.angles.side2 = { outer: 0, middle: 0, inner: 0, cursor: 0 };
    }
    applyRingTransforms();
    updateOutputs();
    saveState();
  }

  function setActiveSide(side) {
    if (side !== 'side1' && side !== 'side2') {
      return;
    }
    const previousSide = state.activeSide;
    if (side === 'side2') {
      const aob = computeAobFromSide1();
      const wrappedSinAngle = toAcute90(aob);
      state.angles.side2.inner = sinScaleToActualDeg(wrappedSinAngle);
    }
    if (previousSide === 'side2' && side === 'side1') {
      const markerReading = computeLeadMarkerReadingDeg();
      // Marker readout on side1 is normalized(marker - middle).
      state.angles.side1.marker = normalize360(markerReading + state.angles.side1.middle);
    }
    state.activeSide = side;
    applyVisibleSide();
    applyRingTransforms();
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
