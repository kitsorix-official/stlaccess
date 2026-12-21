import * as THREE from './three.module.js';

(() => {
  'use strict';

  const root = document.querySelector('[data-stl-inspector]');
  if (!root) return;

  const canvas = root.querySelector('[data-inspector-canvas]');
  const dropZone = root.querySelector('[data-inspector-drop]');
  const input = root.querySelector('#stl-file');
  const status = root.querySelector('[data-inspector-status]');
  const wireButton = root.querySelector('[data-toggle-wire]');
  const resetButton = root.querySelector('[data-reset-view]');

  if (!canvas || !dropZone || !input || !status) return;

  const metrics = {
    width: root.querySelector('[data-metric="width"]'),
    depth: root.querySelector('[data-metric="depth"]'),
    height: root.querySelector('[data-metric="height"]'),
    triangles: root.querySelector('[data-metric="triangles"]'),
    volume: root.querySelector('[data-metric="volume"]'),
    units: root.querySelector('[data-metric="units"]'),
  };

  let renderer;
  let scene;
  let camera;
  let mesh;
  let material;
  let radius = 60;
  let theta = 0.65;
  let phi = 1.1;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;

  function setStatus(message, isError = false) {
    status.textContent = message;
    status.classList.toggle('is-error', isError);
  }

  function setMetric(name, value) {
    const element = metrics[name];
    if (element) element.textContent = value;
  }

  function decodeAscii(text) {
    const number = '[-+]?(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][-+]?\\d+)?';
    const vertex = new RegExp(`vertex\\s+(${number})\\s+(${number})\\s+(${number})`, 'g');
    const positions = [];
    let match;
    while ((match = vertex.exec(text)) !== null) {
      positions.push(Number(match[1]), Number(match[2]), Number(match[3]));
    }
    if (positions.length < 9 || positions.length % 9 !== 0) {
      throw new Error('ASCII STL has no complete triangles.');
    }
    return { positions: new Float32Array(positions), normals: null };
  }

  function decodeBinary(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (bytes.byteLength < 84) throw new Error('Binary STL is truncated.');
    const count = view.getUint32(80, true);
    if (count < 1 || 84 + count * 50 > bytes.byteLength) {
      throw new Error('Binary STL triangle count does not match the file size.');
    }

    const positions = new Float32Array(count * 9);
    const normals = new Float32Array(count * 9);
    for (let index = 0; index < count; index += 1) {
      const base = 84 + index * 50;
      for (let axis = 0; axis < 3; axis += 1) {
        normals[index * 9 + axis] = view.getFloat32(base + axis * 4, true);
      }
      for (let vertexIndex = 0; vertexIndex < 3; vertexIndex += 1) {
        const offset = base + 12 + vertexIndex * 12;
        for (let axis = 0; axis < 3; axis += 1) {
          positions[index * 9 + vertexIndex * 3 + axis] = view.getFloat32(offset + axis * 4, true);
        }
      }
    }
    return { positions, normals };
  }

  function parseStl(buffer) {
    const bytes = new Uint8Array(buffer);
    const head = new TextDecoder().decode(bytes.subarray(0, Math.min(bytes.byteLength, 256)));
    if (head.trimStart().startsWith('solid') && !head.includes('\u0000')) {
      return decodeAscii(new TextDecoder().decode(bytes));
    }
    return decodeBinary(bytes);
  }

  function approximateVolume(positions) {
    let total = 0;
    for (let index = 0; index + 8 < positions.length; index += 9) {
      const ax = positions[index];
      const ay = positions[index + 1];
      const az = positions[index + 2];
      const bx = positions[index + 3];
      const by = positions[index + 4];
      const bz = positions[index + 5];
      const cx = positions[index + 6];
      const cy = positions[index + 7];
      const cz = positions[index + 8];
      total +=
        ax * (by * cz - bz * cy) +
        ay * (bz * cx - bx * cz) +
        az * (bx * cy - by * cx);
    }
    return Math.abs(total / 6) / 1000;
  }

  function estimateOpenEdges(positions) {
    const edges = new Map();
    const key = (index) => {
      const x = Math.round(positions[index] * 10000);
      const y = Math.round(positions[index + 1] * 10000);
      const z = Math.round(positions[index + 2] * 10000);
      return `${x},${y},${z}`;
    };
    for (let index = 0; index + 8 < positions.length; index += 9) {
      const corners = [key(index), key(index + 3), key(index + 6)];
      for (let edge = 0; edge < 3; edge += 1) {
        const a = corners[edge];
        const b = corners[(edge + 1) % 3];
        const id = a < b ? `${a}|${b}` : `${b}|${a}`;
        edges.set(id, (edges.get(id) ?? 0) + 1);
      }
    }
    let open = 0;
    for (const count of edges.values()) {
      if (count === 1) open += 1;
    }
    return open;
  }

  function unitHint(maxDimension) {
    if (maxDimension > 0 && maxDimension < 1) return 'possible inch mismatch (×25.4)';
    if (maxDimension >= 1 && maxDimension < 6) return 'possible cm mismatch (×10)';
    return 'mm assumed — verify with a known feature';
  }

  function updateCamera() {
    const sinPhi = Math.sin(phi);
    camera.position.set(
      radius * sinPhi * Math.sin(theta),
      radius * Math.cos(phi),
      radius * sinPhi * Math.cos(theta),
    );
    camera.lookAt(0, 0, 0);
  }

  function resetView() {
    theta = 0.65;
    phi = 1.1;
    radius = Math.max(20, radius);
    updateCamera();
  }

  function resize() {
    if (!renderer || !camera) return;
    const width = Math.max(1, canvas.clientWidth || canvas.parentElement.clientWidth);
    const height = Math.max(1, canvas.clientHeight || canvas.parentElement.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function animate() {
    if (!renderer || !scene || !camera) return;
    renderer.render(scene, camera);
    requestAnimationFrame(animate);
  }

  function ensureRenderer() {
    if (renderer) return true;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      scene = new THREE.Scene();
      scene.background = new THREE.Color(0x080808);
      scene.add(new THREE.HemisphereLight(0xffffff, 0x222222, 1.6));
      const keyLight = new THREE.DirectionalLight(0xffffff, 1.2);
      keyLight.position.set(40, 60, 80);
      scene.add(keyLight);
      camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100000);
      material = new THREE.MeshStandardMaterial({ color: 0xdddddd, roughness: 0.62, metalness: 0.05 });
      resize();
      updateCamera();
      animate();
      if ('ResizeObserver' in window) {
        new ResizeObserver(resize).observe(canvas.parentElement);
      }
      return true;
    } catch {
      setStatus('WebGL is unavailable in this browser, but file metrics are still shown.', true);
      return false;
    }
  }

  function loadBuffer(buffer, name) {
    let parsed;
    try {
      parsed = parseStl(buffer);
    } catch (error) {
      setStatus(`Could not read ${name}: ${error.message}`, true);
      return;
    }

    const triangleCount = parsed.positions.length / 9;
    if (triangleCount > 250000) {
      setStatus(`${name} has ${triangleCount} triangles; showing metrics only.`, true);
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(parsed.positions, 3));
    if (parsed.normals) {
      geometry.setAttribute('normal', new THREE.BufferAttribute(parsed.normals, 3));
    } else {
      geometry.computeVertexNormals();
    }
    geometry.computeBoundingBox();

    const box = geometry.boundingBox;
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    radius = Math.max(size.length() / 2, 1) * 1.6;

    setMetric('width', `${size.x.toFixed(2)} mm`);
    setMetric('depth', `${size.y.toFixed(2)} mm`);
    setMetric('height', `${size.z.toFixed(2)} mm`);
    setMetric('triangles', String(triangleCount));
    setMetric('volume', `${approximateVolume(parsed.positions).toFixed(2)} cm³`);
    setMetric('units', unitHint(Math.max(size.x, size.y, size.z)));

    const openEdges = estimateOpenEdges(parsed.positions);
    dropZone.classList.add('is-loaded');

    if (!ensureRenderer()) return;

    if (mesh) {
      scene.remove(mesh);
      mesh.geometry.dispose();
    }
    mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(center).multiplyScalar(-1);
    scene.add(mesh);
    resetView();

    const edgeNote = openEdges === 0 ? 'watertight edge summary' : `${openEdges} open edge(s)`;
    setStatus(`${name}: ${triangleCount} triangles, ${edgeNote}. Geometry stays in this tab.`);
  }

  input.addEventListener('change', () => {
    const file = input.files && input.files[0];
    if (!file) return;
    file.arrayBuffer().then((buffer) => loadBuffer(buffer, file.name)).catch(() => {
      setStatus(`Could not read ${file.name}.`, true);
    });
  });

  ['dragenter', 'dragover'].forEach((type) => {
    dropZone.addEventListener(type, (event) => {
      event.preventDefault();
      dropZone.classList.add('is-dragging');
    });
  });
  ['dragleave', 'drop'].forEach((type) => {
    dropZone.addEventListener(type, (event) => {
      event.preventDefault();
      dropZone.classList.remove('is-dragging');
    });
  });
  dropZone.addEventListener('drop', (event) => {
    const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
    if (!file) return;
    file.arrayBuffer().then((buffer) => loadBuffer(buffer, file.name)).catch(() => {
      setStatus(`Could not read ${file.name}.`, true);
    });
  });

  canvas.addEventListener('pointerdown', (event) => {
    dragging = true;
    lastX = event.clientX;
    lastY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    theta -= (event.clientX - lastX) * 0.008;
    phi = Math.min(Math.PI - 0.05, Math.max(0.05, phi - (event.clientY - lastY) * 0.008));
    lastX = event.clientX;
    lastY = event.clientY;
    updateCamera();
  });
  canvas.addEventListener('pointerup', () => {
    dragging = false;
  });
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    radius = Math.min(radius * 8, Math.max(radius / 8, radius * (event.deltaY > 0 ? 1.1 : 0.9)));
    updateCamera();
  }, { passive: false });

  resetButton?.addEventListener('click', resetView);
  wireButton?.addEventListener('click', () => {
    if (!material) return;
    material.wireframe = !material.wireframe;
    wireButton.setAttribute('aria-pressed', String(material.wireframe));
  });
})();
