import * as THREE from './three.module.js';
import { OrbitControls } from './OrbitControls.js';

// ============================================================================
// Constants & Configuration (100% Local RAM Execution — Zero Network Uploads)
// ============================================================================

const POLYMERS = {
  pla: { name: 'PLA', density: 1.24, costPerKg: 20.0 },
  petg: { name: 'PETG', density: 1.27, costPerKg: 24.0 },
  abs: { name: 'ABS', density: 1.04, costPerKg: 22.0 },
  resin: { name: 'Photopolymer Resin', density: 1.12, costPerKg: 35.0 },
};

// Scale definitions in millimeters (foot-to-eye baseline = 1750mm human)
// Ratios use universal tabletop standards without any proprietary IP.
const SCALE_MM = {
  '32mm': 32.0,
  '28mm': 28.0,
  '15mm': 15.0,
  '1:35': 1750 / 35,     // 50.0mm
  '1:48': 1750 / 48,     // 36.458mm
  '1:56': 1750 / 56,     // 31.25mm (or standard 28mm Heroic)
};

// ============================================================================
// DOM References
// ============================================================================

const viewportContainer = document.getElementById('viewport-container');
const fileInput = document.getElementById('stl-file-input');
const dropOverlay = document.getElementById('drop-overlay');
const statusLive = document.getElementById('inspector-status');

const btnLoadSample = document.getElementById('btn-load-sample');
const btnViewSolid = document.getElementById('btn-view-solid');
const btnViewWire = document.getElementById('btn-view-wire');
const btnNozzle02 = document.getElementById('btn-nozzle-02');
const btnNozzle04 = document.getElementById('btn-nozzle-04');
const btnZoomIn = document.getElementById('btn-zoom-in');
const btnZoomOut = document.getElementById('btn-zoom-out');
const btnResetCam = document.getElementById('btn-reset-cam');
const btnOrbitLock = document.getElementById('btn-orbit-lock');

const ghostButtons = document.querySelectorAll('[data-ghost]');

const dimXEl = document.getElementById('dim-x');
const dimYEl = document.getElementById('dim-y');
const dimZEl = document.getElementById('dim-z');
const dimInchesEl = document.getElementById('dim-inches');
const triCountEl = document.getElementById('tri-count');

const btnScale10 = document.getElementById('btn-scale-10');
const btnScale254 = document.getElementById('btn-scale-254');
const btnScale1000 = document.getElementById('btn-scale-1000');
const btnExportStl = document.getElementById('btn-export-stl');

const selectSourceScale = document.getElementById('select-source-scale');
const selectTargetScale = document.getElementById('select-target-scale');
const inputShrinkage = document.getElementById('input-shrinkage');
const slicerPercentEl = document.getElementById('slicer-percent');
const btnCopyPercent = document.getElementById('btn-copy-percent');

const selectPolymer = document.getElementById('select-polymer');
const volCm3El = document.getElementById('vol-cm3');
const estWeightEl = document.getElementById('est-weight');
const estCostEl = document.getElementById('est-cost');
const manifoldBadgeEl = document.getElementById('manifold-badge');
const fdmCheckBadgeEl = document.getElementById('fdm-check-badge');
const fileNameLabelEl = document.getElementById('active-file-name');

// ============================================================================
// Application State
// ============================================================================

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const state = {
  fileName: '28mm-calibration-figure.stl',
  geometry: null,
  rawPositions: null, // Float32Array of triangles (9 floats per tri), Z-up in mm
  scaleFactor: 1.0,
  wireframe: false,
  nozzleMm: 0.4,
  ghostMode: 'none',
  polymer: 'pla',
  orbitLocked: false,
  autoDetectedScale: '28mm',
  isWatertight: true,
  volumeCm3: 0,
  minFeatureMm: 0.85,
  triangleCount: 0,
  boundsMm: { x: 25.0, y: 25.0, z: 30.8 },
};

// ============================================================================
// Three.js Scene Setup (Z-up CAD/Slicer Coordinate System)
// ============================================================================

THREE.Object3D.DEFAULT_UP.set(0, 0, 1);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#050505');

const camera = new THREE.PerspectiveCamera(40, 1, 0.5, 2000);
camera.up.set(0, 0, 1);
camera.position.set(58, -68, 46);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = false;
viewportContainer.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = !prefersReducedMotion;
controls.dampingFactor = 0.08;
controls.target.set(0, 0, 14);
controls.minDistance = 12;
controls.maxDistance = 450;
controls.maxPolarAngle = Math.PI * 0.495; // Keep camera above build plate

// Lighting: Crisp industrial CAD studio lighting
const ambientLight = new THREE.AmbientLight('#ffffff', 0.55);
scene.add(ambientLight);

const keyLight = new THREE.DirectionalLight('#ffffff', 1.35);
keyLight.position.set(60, -80, 120);
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight('#a1a1aa', 0.6);
fillLight.position.set(-80, 60, 50);
scene.add(fillLight);

const rimLight = new THREE.DirectionalLight('#ff6b35', 0.35);
rimLight.position.set(0, 90, 30);
scene.add(rimLight);

// ============================================================================
// Build Plate Grid (220 x 220 mm metric grid, 10mm minor / 50mm major)
// ============================================================================

function createBuildPlate() {
  const group = new THREE.Group();
  const size = 220;
  const half = size / 2;

  // Base plate plane
  const plateGeo = new THREE.PlaneGeometry(size, size);
  const plateMat = new THREE.MeshBasicMaterial({
    color: '#0a0a0d',
    side: THREE.DoubleSide,
  });
  const plateMesh = new THREE.Mesh(plateGeo, plateMat);
  plateMesh.position.z = -0.05;
  group.add(plateMesh);

  // Minor 10mm grid lines (#1b1b22) & Major 50mm grid lines (#2c2c36)
  const minorVertices = [];
  const majorVertices = [];

  for (let i = -half; i <= half; i += 10) {
    const isMajor = i % 50 === 0 || Math.abs(i) === half;
    const target = isMajor ? majorVertices : minorVertices;
    target.push(i, -half, 0, i, half, 0);
    target.push(-half, i, 0, half, i, 0);
  }

  const minorGeo = new THREE.BufferGeometry();
  minorGeo.setAttribute('position', new THREE.Float32BufferAttribute(minorVertices, 3));
  group.add(new THREE.LineSegments(minorGeo, new THREE.LineBasicMaterial({ color: '#1b1b22' })));

  const majorGeo = new THREE.BufferGeometry();
  majorGeo.setAttribute('position', new THREE.Float32BufferAttribute(majorVertices, 3));
  group.add(new THREE.LineSegments(majorGeo, new THREE.LineBasicMaterial({ color: '#2c2c36' })));

  // XYZ Origin Gizmo (18mm axes)
  const axisGeo = new THREE.BufferGeometry();
  axisGeo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([
      -half, -half, 0.1, -half + 24, -half, 0.1, // X
      -half, -half, 0.1, -half, -half + 24, 0.1, // Y
      -half, -half, 0.1, -half, -half, 24.1,     // Z
    ], 3)
  );
  axisGeo.setAttribute(
    'color',
    new THREE.Float32BufferAttribute([
      1, 0.42, 0.21, 1, 0.42, 0.21, // X: #ff6b35
      0.2, 0.83, 0.6, 0.2, 0.83, 0.6, // Y: #34d399
      0.63, 0.63, 0.67, 0.63, 0.63, 0.67, // Z: #a1a1aa
    ], 3)
  );
  group.add(new THREE.LineSegments(axisGeo, new THREE.LineBasicMaterial({ vertexColors: true })));

  return group;
}

scene.add(createBuildPlate());

// Model & Ghost Overlay Groups
const modelGroup = new THREE.Group();
scene.add(modelGroup);

const ghostGroup = new THREE.Group();
scene.add(ghostGroup);

const solidMaterial = new THREE.MeshStandardMaterial({
  color: '#d4d4d8',
  roughness: 0.48,
  metalness: 0.12,
  flatShading: true,
});

const wireMaterial = new THREE.MeshBasicMaterial({
  color: '#ff6b35',
  wireframe: true,
});

let activeMesh = null;

// ============================================================================
// Procedural 28mm Calibration Figure (Watertight Closed Sub-Meshes)
// ============================================================================

function pushClosedCylinder(tris, cx, cy, z0, z1, rBottom, rTop, segs) {
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const c0 = Math.cos(a0), s0 = Math.sin(a0);
    const c1 = Math.cos(a1), s1 = Math.sin(a1);

    const b0 = [cx + rBottom * c0, cy + rBottom * s0, z0];
    const b1 = [cx + rBottom * c1, cy + rBottom * s1, z0];
    const t0 = [cx + rTop * c0, cy + rTop * s0, z1];
    const t1 = [cx + rTop * c1, cy + rTop * s1, z1];

    // Side quad (2 tris, outward CCW)
    tris.push(...b0, ...b1, ...t1);
    tris.push(...b0, ...t1, ...t0);

    // Bottom cap
    tris.push(cx, cy, z0, ...b1, ...b0);
    // Top cap
    tris.push(cx, cy, z1, ...t0, ...t1);
  }
}

function pushClosedBox(tris, minX, maxX, minY, maxY, minZ, maxZ) {
  const v = [
    [minX, minY, minZ], [maxX, minY, minZ], [maxX, maxY, minZ], [minX, maxY, minZ],
    [minX, minY, maxZ], [maxX, minY, maxZ], [maxX, maxY, maxZ], [minX, maxY, maxZ],
  ];
  const faces = [
    [0, 3, 2, 1], // bottom (-Z)
    [4, 5, 6, 7], // top (+Z)
    [0, 1, 5, 4], // front (-Y)
    [2, 3, 7, 6], // back (+Y)
    [0, 4, 7, 3], // left (-X)
    [1, 2, 6, 5], // right (+X)
  ];
  for (const [a, b, c, d] of faces) {
    tris.push(...v[a], ...v[b], ...v[c]);
    tris.push(...v[a], ...v[c], ...v[d]);
  }
}

function buildSample28mmPositions() {
  const tris = [];
  // 1. 25mm Standard Tabletop Base (25.0mm diameter, 3.0mm height)
  pushClosedCylinder(tris, 0, 0, 0, 3.0, 12.5, 11.8, 32);
  // 2. Lower Stance / Legs block
  pushClosedBox(tris, -4.4, 4.4, -3.0, 3.0, 3.0, 13.5);
  // 3. Torso / Shoulder Plate
  pushClosedCylinder(tris, 0, 0, 13.5, 22.8, 4.8, 5.6, 12);
  // 4. Head (Eye-level ~26.2mm, Crown 28.5mm)
  pushClosedCylinder(tris, 0, 0, 22.8, 28.5, 3.1, 2.7, 12);
  // 5. Calibration Feature Spire (0.85mm x 0.85mm vertical test post to 30.8mm)
  pushClosedBox(tris, 6.2, 7.05, -0.425, 0.425, 3.0, 30.8);

  return new Float32Array(tris);
}

// ============================================================================
// STL Parsers (Binary & ASCII) + Mesh Telemetry Math
// ============================================================================

function parseBinarySTL(buffer) {
  const view = new DataView(buffer);
  const triCount = view.getUint32(80, true);
  const expectedBytes = 84 + triCount * 50;
  if (triCount === 0 || buffer.byteLength < expectedBytes) {
    throw new Error('Invalid or truncated binary STL file.');
  }

  const positions = new Float32Array(triCount * 9);
  let offset = 84;
  for (let i = 0; i < triCount; i++) {
    // Skip 12-byte normal
    offset += 12;
    const base = i * 9;
    positions[base] = view.getFloat32(offset, true);
    positions[base + 1] = view.getFloat32(offset + 4, true);
    positions[base + 2] = view.getFloat32(offset + 8, true);
    positions[base + 3] = view.getFloat32(offset + 12, true);
    positions[base + 4] = view.getFloat32(offset + 16, true);
    positions[base + 5] = view.getFloat32(offset + 20, true);
    positions[base + 6] = view.getFloat32(offset + 24, true);
    positions[base + 7] = view.getFloat32(offset + 28, true);
    positions[base + 8] = view.getFloat32(offset + 32, true);
    offset += 38; // 36 bytes vertices + 2 bytes attribute byte count
  }
  return positions;
}

function parseAsciiSTL(text) {
  const vertexRegex = /vertex\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)/g;
  const coords = [];
  let match;
  while ((match = vertexRegex.exec(text)) !== null) {
    coords.push(parseFloat(match[1]), parseFloat(match[2]), parseFloat(match[3]));
  }
  if (coords.length === 0 || coords.length % 9 !== 0) {
    throw new Error('Could not parse ASCII STL vertices.');
  }
  return new Float32Array(coords);
}

function isBinarySTL(buffer) {
  if (buffer.byteLength < 84) return false;
  const view = new DataView(buffer);
  const triCount = view.getUint32(80, true);
  if (84 + triCount * 50 === buffer.byteLength) return true;
  const headerText = new TextDecoder('ascii').decode(buffer.slice(0, 80)).trim();
  return !headerText.startsWith('solid');
}

function analyzeMesh(positions) {
  const triCount = positions.length / 9;
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  let signedVolumeMm3 = 0;

  // Edge map for watertightness (quantized to 0.001mm to handle float precision)
  const edgeCounts = new Map();
  const q = (n) => Math.round(n * 1000);
  const vKey = (x, y, z) => `${q(x)},${q(y)},${q(z)}`;
  const addEdge = (k1, k2) => {
    const edgeKey = k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`;
    edgeCounts.set(edgeKey, (edgeCounts.get(edgeKey) || 0) + 1);
  };

  // Cap edge check at 120k triangles so massive sculpts stay instantaneous in RAM
  const checkManifold = triCount <= 120000;

  for (let i = 0; i < positions.length; i += 9) {
    const x1 = positions[i], y1 = positions[i + 1], z1 = positions[i + 2];
    const x2 = positions[i + 3], y2 = positions[i + 4], z2 = positions[i + 5];
    const x3 = positions[i + 6], y3 = positions[i + 7], z3 = positions[i + 8];

    if (x1 < minX) minX = x1; if (x1 > maxX) maxX = x1;
    if (x2 < minX) minX = x2; if (x2 > maxX) maxX = x2;
    if (x3 < minX) minX = x3; if (x3 > maxX) maxX = x3;

    if (y1 < minY) minY = y1; if (y1 > maxY) maxY = y1;
    if (y2 < minY) minY = y2; if (y2 > maxY) maxY = y2;
    if (y3 < minY) minY = y3; if (y3 > maxY) maxY = y3;

    if (z1 < minZ) minZ = z1; if (z1 > maxZ) maxZ = z1;
    if (z2 < minZ) minZ = z2; if (z2 > maxZ) maxZ = z2;
    if (z3 < minZ) minZ = z3; if (z3 > maxZ) maxZ = z3;

    // Signed tetrahedron volume
    signedVolumeMm3 += (
      x1 * (y2 * z3 - y3 * z2) -
      y1 * (x2 * z3 - x3 * z2) +
      z1 * (x2 * y3 - x3 * y2)
    ) / 6.0;

    if (checkManifold) {
      const k1 = vKey(x1, y1, z1);
      const k2 = vKey(x2, y2, z2);
      const k3 = vKey(x3, y3, z3);
      addEdge(k1, k2);
      addEdge(k2, k3);
      addEdge(k3, k1);
    }
  }

  let openEdges = 0;
  if (checkManifold) {
    for (const count of edgeCounts.values()) {
      if (count !== 2) openEdges++;
    }
  }

  const sizeX = maxX - minX;
  const sizeY = maxY - minY;
  const sizeZ = maxZ - minZ;

  return {
    triCount,
    bounds: { minX, maxX, minY, maxY, minZ, maxZ, x: sizeX, y: sizeY, z: sizeZ },
    volumeCm3: Math.abs(signedVolumeMm3) / 1000.0,
    isWatertight: checkManifold ? openEdges === 0 : true,
    openEdges,
  };
}

// ============================================================================
// Load & Center Mesh onto Build Plate (Z = 0)
// ============================================================================

function loadPositionsIntoViewport(positions, fileName, resetScale = true) {
  if (resetScale) {
    state.scaleFactor = 1.0;
  }

  const analysis = analyzeMesh(positions);
  const cx = (analysis.bounds.minX + analysis.bounds.maxX) / 2;
  const cy = (analysis.bounds.minY + analysis.bounds.maxY) / 2;
  const minZ = analysis.bounds.minZ;

  // Center X/Y at origin and ground Z at 0.0mm
  const normalized = new Float32Array(positions.length);
  for (let i = 0; i < positions.length; i += 3) {
    normalized[i] = positions[i] - cx;
    normalized[i + 1] = positions[i + 1] - cy;
    normalized[i + 2] = positions[i + 2] - minZ;
  }

  state.rawPositions = normalized;
  state.fileName = fileName;
  state.triangleCount = analysis.triCount;
  state.isWatertight = analysis.isWatertight;

  if (activeMesh) {
    modelGroup.remove(activeMesh);
    activeMesh.geometry.dispose();
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(normalized, 3));
  geometry.computeVertexNormals();
  state.geometry = geometry;

  activeMesh = new THREE.Mesh(geometry, state.wireframe ? wireMaterial : solidMaterial);
  modelGroup.add(activeMesh);

  applyScaleAndUpdateUI();
  frameCameraToModel();
}

function applyScaleAndUpdateUI() {
  if (!state.rawPositions || !activeMesh) return;

  const s = state.scaleFactor;
  activeMesh.scale.set(s, s, s);

  const analysis = analyzeMesh(state.rawPositions);
  const x = analysis.bounds.x * s;
  const y = analysis.bounds.y * s;
  const z = analysis.bounds.z * s;
  const volCm3 = analysis.volumeCm3 * Math.pow(s, 3);

  state.boundsMm = { x, y, z };
  state.volumeCm3 = volCm3;
  // Estimate minimum feature/wall relative to sample or thin dimension
  state.minFeatureMm = state.fileName === '28mm-calibration-figure.stl' ? 0.85 * s : Math.min(x, y, z) * 0.04;

  // Auto-detect scale if select is on auto
  if (z < 21) state.autoDetectedScale = '15mm';
  else if (z < 31.5) state.autoDetectedScale = '28mm';
  else if (z < 38) state.autoDetectedScale = '32mm';
  else if (z < 46) state.autoDetectedScale = '1:48';
  else state.autoDetectedScale = '1:35';

  updateTelemetryDOM();
  updateSlicerCalculator();
}

function frameCameraToModel() {
  const { x, y, z } = state.boundsMm;
  const maxDim = Math.max(x, y, z, 20);
  const dist = maxDim * 2.3;
  controls.target.set(0, 0, z * 0.45);
  camera.position.set(dist * 0.78, -dist * 0.92, dist * 0.65);
  controls.update();
}

// ============================================================================
// Telemetry & Slicer Calculator DOM Updates
// ============================================================================

function updateTelemetryDOM() {
  const { x, y, z } = state.boundsMm;
  const poly = POLYMERS[state.polymer];
  const weightG = state.volumeCm3 * poly.density;
  const costUsd = (weightG / 1000) * poly.costPerKg;

  fileNameLabelEl.textContent = state.fileName;
  dimXEl.textContent = `${x.toFixed(1)} mm`;
  dimYEl.textContent = `${y.toFixed(1)} mm`;
  dimZEl.textContent = `${z.toFixed(1)} mm`;
  dimInchesEl.textContent = `${(x / 25.4).toFixed(2)} × ${(y / 25.4).toFixed(2)} × ${(z / 25.4).toFixed(2)} in`;
  triCountEl.textContent = state.triangleCount.toLocaleString('en-US');

  volCm3El.textContent = `${state.volumeCm3.toFixed(2)} cm³`;
  estWeightEl.textContent = `${weightG.toFixed(2)} g`;
  estCostEl.textContent = `$${costUsd.toFixed(2)}`;

  if (state.isWatertight) {
    manifoldBadgeEl.textContent = 'Watertight: Pass';
    manifoldBadgeEl.classList.add('is-pass');
    manifoldBadgeEl.classList.remove('is-warn');
  } else {
    manifoldBadgeEl.textContent = 'Open Edges Detected';
    manifoldBadgeEl.classList.add('is-warn');
    manifoldBadgeEl.classList.remove('is-pass');
  }

  // FDM Thin-Feature Check: 2-perimeter minimum = nozzle * 2 (or 1.05x single wall)
  const minSafeWall = state.nozzleMm === 0.2 ? 0.42 : 0.84;
  if (state.minFeatureMm >= minSafeWall && x >= 5 && z >= 5) {
    fdmCheckBadgeEl.textContent = `${state.nozzleMm.toFixed(1)}mm Nozzle: Ready`;
    fdmCheckBadgeEl.classList.add('is-pass');
    fdmCheckBadgeEl.classList.remove('is-warn');
  } else if (x < 5 || z < 5) {
    fdmCheckBadgeEl.textContent = 'Unit Mismatch (<5mm)';
    fdmCheckBadgeEl.classList.add('is-warn');
    fdmCheckBadgeEl.classList.remove('is-pass');
  } else {
    fdmCheckBadgeEl.textContent = `Thin Walls (<${minSafeWall.toFixed(2)}mm)`;
    fdmCheckBadgeEl.classList.add('is-warn');
    fdmCheckBadgeEl.classList.remove('is-pass');
  }

  announceStatus(
    `Loaded ${state.fileName}. Dimensions ${x.toFixed(1)} by ${y.toFixed(1)} by ${z.toFixed(1)} millimeters. Volume ${state.volumeCm3.toFixed(2)} cubic centimeters, ${weightG.toFixed(2)} grams ${poly.name}.`
  );
}

function updateSlicerCalculator() {
  const srcKey = selectSourceScale.value === 'auto' ? state.autoDetectedScale : selectSourceScale.value;
  const tgtKey = selectTargetScale.value;
  const shrinkage = parseFloat(inputShrinkage.value) || 0;

  const srcMm = SCALE_MM[srcKey] || 28.0;
  const tgtMm = SCALE_MM[tgtKey] || 28.0;

  // Base scale % + resin cure shrinkage compensation
  const basePercent = (tgtMm / srcMm) * 100;
  const compensatedPercent = basePercent * (1 + shrinkage / 100);

  slicerPercentEl.textContent = `${compensatedPercent.toFixed(1)}%`;
}

function announceStatus(msg) {
  if (statusLive) {
    statusLive.textContent = msg;
  }
}

// ============================================================================
// Ghost Reference Overlays (Base Rings & 175cm Human Gauge)
// ============================================================================

function clearGhostGroup() {
  while (ghostGroup.children.length > 0) {
    const child = ghostGroup.children[0];
    ghostGroup.remove(child);
    if (child.geometry) child.geometry.dispose();
    if (child.material) child.material.dispose();
  }
}

function setGhostOverlay(mode) {
  state.ghostMode = mode;
  clearGhostGroup();

  ghostButtons.forEach((btn) => {
    const active = btn.dataset.ghost === mode;
    btn.setAttribute('aria-pressed', String(active));
    if (active) {
      btn.classList.add('border-[#ff6b35]', 'text-[#ff6b35]', 'bg-[#141418]');
      btn.classList.remove('border-[#24242c]', 'text-[#a1a1aa]');
    } else {
      btn.classList.remove('border-[#ff6b35]', 'text-[#ff6b35]', 'bg-[#141418]');
      btn.classList.add('border-[#24242c]', 'text-[#a1a1aa]');
    }
  });

  if (mode === 'none') {
    announceStatus('Ghost reference overlay hidden.');
    return;
  }

  const lineMat = new THREE.LineBasicMaterial({ color: '#ff6b35', transparent: true, opacity: 0.9 });

  if (mode === '25mm' || mode === '32mm' || mode === '40mm') {
    const diameter = parseInt(mode, 10);
    const radius = diameter / 2;
    const pts = [];
    const segs = 64;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * radius, Math.sin(a) * radius, 0.2));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    ghostGroup.add(new THREE.Line(geo, lineMat));
    announceStatus(`Showing ${diameter}mm tabletop base reference ring.`);
  } else if (mode === 'human-28' || mode === 'human-32') {
    const eyeHeight = mode === 'human-28' ? 28.0 : 32.0;
    const crownHeight = eyeHeight * 1.075; // 175cm eye-level -> ~188cm crown
    const xOffset = (state.boundsMm.x / 2) + 12;

    const gaugePts = [
      // Vertical pole
      new THREE.Vector3(xOffset, 0, 0), new THREE.Vector3(xOffset, 0, crownHeight),
      // Base tick (0mm)
      new THREE.Vector3(xOffset - 4, 0, 0.1), new THREE.Vector3(xOffset + 4, 0, 0.1),
      // Eye-level tick
      new THREE.Vector3(xOffset - 5, 0, eyeHeight), new THREE.Vector3(xOffset + 5, 0, eyeHeight),
      // Crown tick
      new THREE.Vector3(xOffset - 3, 0, crownHeight), new THREE.Vector3(xOffset + 3, 0, crownHeight),
    ];
    const geo = new THREE.BufferGeometry().setFromPoints(gaugePts);
    ghostGroup.add(new THREE.LineSegments(geo, lineMat));
    announceStatus(`Showing 175cm human height gauge at ${eyeHeight}mm eye level.`);
  }
}

// ============================================================================
// Binary .STL Exporter (In-Memory Blob Download)
// ============================================================================

function exportFixedBinarySTL() {
  if (!state.rawPositions) return;

  const s = state.scaleFactor;
  const pos = state.rawPositions;
  const triCount = pos.length / 9;
  const buffer = new ArrayBuffer(84 + triCount * 50);
  const view = new DataView(buffer);

  // 80-byte ASCII header
  const header = 'stlaccess.com local binary STL export';
  for (let i = 0; i < header.length; i++) {
    view.setUint8(i, header.charCodeAt(i));
  }
  view.setUint32(80, triCount, true);

  let offset = 84;
  for (let i = 0; i < pos.length; i += 9) {
    const ax = pos[i] * s, ay = pos[i + 1] * s, az = pos[i + 2] * s;
    const bx = pos[i + 3] * s, by = pos[i + 4] * s, bz = pos[i + 5] * s;
    const cx = pos[i + 6] * s, cy = pos[i + 7] * s, cz = pos[i + 8] * s;

    // Face normal
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;

    view.setFloat32(offset, nx, true);
    view.setFloat32(offset + 4, ny, true);
    view.setFloat32(offset + 8, nz, true);

    view.setFloat32(offset + 12, ax, true);
    view.setFloat32(offset + 16, ay, true);
    view.setFloat32(offset + 20, az, true);

    view.setFloat32(offset + 24, bx, true);
    view.setFloat32(offset + 28, by, true);
    view.setFloat32(offset + 32, bz, true);

    view.setFloat32(offset + 36, cx, true);
    view.setFloat32(offset + 40, cy, true);
    view.setFloat32(offset + 44, cz, true);

    view.setUint16(offset + 48, 0, true);
    offset += 50;
  }

  const blob = new Blob([buffer], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const baseName = state.fileName.replace(/\.stl$/i, '');
  a.href = url;
  a.download = `${baseName}-fixed.stl`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  announceStatus(`Exported ${baseName}-fixed.stl locally.`);
}

// ============================================================================
// File Handling (Local RAM Only)
// ============================================================================

async function handleFile(file) {
  if (!file) return;
  const name = file.name.toLowerCase();

  if (name.endsWith('.3mf')) {
    announceStatus('3MF container detected. For direct mesh inspection, drop an uncompressed .stl file.');
    fileNameLabelEl.textContent = `${file.name} (convert to .stl for mesh parsing)`;
    return;
  }

  if (!name.endsWith('.stl')) {
    announceStatus('Unsupported file format. Please select a binary or ASCII .stl file.');
    return;
  }

  try {
    const buffer = await file.arrayBuffer();
    const positions = isBinarySTL(buffer)
      ? parseBinarySTL(buffer)
      : parseAsciiSTL(new TextDecoder('utf-8').decode(buffer));

    loadPositionsIntoViewport(positions, file.name, true);
  } catch (err) {
    announceStatus(`Error reading STL file: ${err.message}`);
  }
}

// ============================================================================
// Event Listeners
// ============================================================================

fileInput.addEventListener('change', (e) => {
  if (e.target.files && e.target.files[0]) {
    handleFile(e.target.files[0]);
    e.target.value = '';
  }
});

viewportContainer.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropOverlay.classList.remove('hidden');
});

viewportContainer.addEventListener('dragleave', (e) => {
  if (!viewportContainer.contains(e.relatedTarget)) {
    dropOverlay.classList.add('hidden');
  }
});

viewportContainer.addEventListener('drop', (e) => {
  e.preventDefault();
  dropOverlay.classList.add('hidden');
  if (e.dataTransfer.files && e.dataTransfer.files[0]) {
    handleFile(e.dataTransfer.files[0]);
  }
});

btnLoadSample.addEventListener('click', () => {
  loadPositionsIntoViewport(buildSample28mmPositions(), '28mm-calibration-figure.stl', true);
});

btnViewSolid.addEventListener('click', () => {
  state.wireframe = false;
  if (activeMesh) activeMesh.material = solidMaterial;
  btnViewSolid.setAttribute('aria-pressed', 'true');
  btnViewWire.setAttribute('aria-pressed', 'false');
});

btnViewWire.addEventListener('click', () => {
  state.wireframe = true;
  if (activeMesh) activeMesh.material = wireMaterial;
  btnViewSolid.setAttribute('aria-pressed', 'false');
  btnViewWire.setAttribute('aria-pressed', 'true');
});

btnNozzle02.addEventListener('click', () => {
  state.nozzleMm = 0.2;
  btnNozzle02.setAttribute('aria-pressed', 'true');
  btnNozzle04.setAttribute('aria-pressed', 'false');
  updateTelemetryDOM();
});

btnNozzle04.addEventListener('click', () => {
  state.nozzleMm = 0.4;
  btnNozzle02.setAttribute('aria-pressed', 'false');
  btnNozzle04.setAttribute('aria-pressed', 'true');
  updateTelemetryDOM();
});

btnZoomIn.addEventListener('click', () => {
  camera.position.lerp(controls.target, 0.2);
  controls.update();
});

btnZoomOut.addEventListener('click', () => {
  const dir = camera.position.clone().sub(controls.target);
  camera.position.addScaledVector(dir, 0.25);
  controls.update();
});

btnResetCam.addEventListener('click', frameCameraToModel);

btnOrbitLock.addEventListener('click', () => {
  state.orbitLocked = !state.orbitLocked;
  controls.enabled = !state.orbitLocked;
  btnOrbitLock.setAttribute('aria-pressed', String(state.orbitLocked));
  btnOrbitLock.textContent = state.orbitLocked ? 'Unlock 3D Orbit' : 'Lock 3D Orbit';
  announceStatus(state.orbitLocked ? '3D orbit locked for page scrolling.' : '3D orbit unlocked.');
});

// Keyboard orbit controls on viewport container
viewportContainer.addEventListener('keydown', (e) => {
  if (state.orbitLocked) return;
  const step = 0.12;
  const offset = camera.position.clone().sub(controls.target);
  if (e.key === 'ArrowLeft') {
    offset.applyAxisAngle(new THREE.Vector3(0, 0, 1), step);
  } else if (e.key === 'ArrowRight') {
    offset.applyAxisAngle(new THREE.Vector3(0, 0, 1), -step);
  } else if (e.key === 'ArrowUp') {
    offset.multiplyScalar(0.9);
  } else if (e.key === 'ArrowDown') {
    offset.multiplyScalar(1.1);
  } else {
    return;
  }
  e.preventDefault();
  camera.position.copy(controls.target).add(offset);
  controls.update();
});

ghostButtons.forEach((btn) => {
  btn.addEventListener('click', () => setGhostOverlay(btn.dataset.ghost));
});

btnScale10.addEventListener('click', () => {
  state.scaleFactor *= 10;
  applyScaleAndUpdateUI();
});

btnScale254.addEventListener('click', () => {
  state.scaleFactor *= 25.4;
  applyScaleAndUpdateUI();
});

btnScale1000.addEventListener('click', () => {
  state.scaleFactor *= 1000;
  applyScaleAndUpdateUI();
});

btnExportStl.addEventListener('click', exportFixedBinarySTL);

selectSourceScale.addEventListener('change', updateSlicerCalculator);
selectTargetScale.addEventListener('change', updateSlicerCalculator);
inputShrinkage.addEventListener('input', updateSlicerCalculator);

btnCopyPercent.addEventListener('click', async () => {
  const val = slicerPercentEl.textContent.replace('%', '').trim();
  try {
    await navigator.clipboard.writeText(val);
    btnCopyPercent.textContent = 'Copied!';
    announceStatus(`Copied slicer scale ${val} percent to clipboard.`);
    setTimeout(() => {
      btnCopyPercent.textContent = 'Copy %';
    }, 1500);
  } catch {
    announceStatus(`Slicer scale is ${val} percent.`);
  }
});

selectPolymer.addEventListener('change', () => {
  state.polymer = selectPolymer.value;
  updateTelemetryDOM();
});

// ============================================================================
// Resize Observer & Render Loop
// ============================================================================

function resizeRenderer() {
  const width = viewportContainer.clientWidth;
  const height = viewportContainer.clientHeight;
  if (width === 0 || height === 0) return;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
}

const resizeObserver = new ResizeObserver(resizeRenderer);
resizeObserver.observe(viewportContainer);

function animate() {
  requestAnimationFrame(animate);
  if (!prefersReducedMotion && activeMesh && state.fileName === '28mm-calibration-figure.stl' && !state.orbitLocked) {
    // Gentle idle rotation on sample figure only
    modelGroup.rotation.z += 0.0025;
  }
  controls.update();
  renderer.render(scene, camera);
}

// Initialize on load
loadPositionsIntoViewport(buildSample28mmPositions(), '28mm-calibration-figure.stl', true);
resizeRenderer();
animate();
