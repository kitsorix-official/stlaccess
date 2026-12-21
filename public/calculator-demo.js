(() => {
  'use strict';

  const scaleToMm = {
    '28mm': 28,
    '32mm': 32,
    '15mm': 15,
    '6mm': 6,
    '8mm': 8,
    '1:48': 1750 / 48,
    '1:56': 1750 / 56,
    '1:35': 1750 / 35,
  };

  const valueOf = (form, name, fallback = 0) => {
    const field = form.elements.namedItem(name);
    const value = field ? Number(field.value) : fallback;
    return Number.isFinite(value) ? value : fallback;
  };

  const selected = (form, name) => {
    const field = form.elements.namedItem(name);
    return field ? field.value : '';
  };

  const densityFor = (form) => {
    const field = form.elements.namedItem('material');
    const option = field && field.selectedOptions ? field.selectedOptions[0] : null;
    if (option && option.dataset.density && selected(form, 'material') !== 'custom') {
      return Number(option.dataset.density);
    }
    return valueOf(form, 'density', 1.24);
  };

  function scaleResult(form) {
    const mode = selected(form, 'mode');
    const target = selected(form, 'to');
    const targetMm = scaleToMm[target] ?? 1750 / 56;

    if (mode === 'real') {
      const unit = selected(form, 'realUnit');
      const realMm = valueOf(form, 'realSize', 210) * (unit === 'cm' ? 10 : unit === 'in' ? 25.4 : 1);
      const modelMm = (realMm * targetMm) / 1750;
      const ratio = 1750 / targetMm;
      return {
        result: `${modelMm.toFixed(2)} mm at ${target}`,
        detail: `${realMm.toFixed(1)} mm real dimension with a 175 cm baseline, working ratio about 1:${Math.round(ratio)}.`,
      };
    }

    const from = selected(form, 'from');
    const fromMm = scaleToMm[from] ?? 32;
    const percent = (targetMm / fromMm) * 100;
    return {
      result: `${percent.toFixed(3)}% slicer scale`,
      detail: `${from} (${fromMm.toFixed(2)} mm) to ${target} (${targetMm.toFixed(2)} mm). Use the same reference point for both.`,
    };
  }

  function filamentResult(form) {
    const unit = selected(form, 'volumeUnit');
    const rawVolume = valueOf(form, 'volume', 0);
    const cm3 = rawVolume * (unit === 'mm3' ? 0.001 : unit === 'in3' ? 16.387064 : 1);
    const density = densityFor(form);
    const infill = Math.min(100, Math.max(0, valueOf(form, 'infill', 15))) / 100;
    const solidMass = cm3 * density;
    const mass = solidMass * infill;
    const spoolWeight = Math.max(1, valueOf(form, 'spoolWeight', 1000));
    const cost = (mass / spoolWeight) * valueOf(form, 'spoolPrice', 0);
    return {
      result: `${mass.toFixed(2)} g · ${cost.toFixed(2)} cost units`,
      detail: `${cm3.toFixed(2)} cm³ at ${density.toFixed(2)} g/cm³ and ${(infill * 100).toFixed(0)}% infill. Solid volume would weigh ${solidMass.toFixed(2)} g.`,
    };
  }

  function shrinkageResult(form) {
    const shrink = Math.min(50, Math.max(0, valueOf(form, 'shrink', 1))) / 100;
    const factor = 1 / (1 - shrink);
    const bore = valueOf(form, 'bore', 4) * factor;
    const height = valueOf(form, 'height', 32) * factor;
    return {
      result: `${factor.toFixed(4)}× compensation`,
      detail: `Model a ${bore.toFixed(3)} mm bore and ${height.toFixed(3)} mm height so the cured part lands on target.`,
    };
  }

  function layerResult(form) {
    const height = valueOf(form, 'height', 32);
    const layer = Math.max(0.01, valueOf(form, 'layer', 0.2));
    const tilt = Math.max(0, valueOf(form, 'tilt', 0));
    const layers = Math.ceil(height / layer);
    const tiltRad = (tilt * Math.PI) / 180;
    const projected = layer / Math.max(Math.sin(tiltRad), 0.01);
    return {
      result: `${layers} layers · ${layer.toFixed(2)} mm steps`,
      detail:
        tilt > 0
          ? `At ${tilt}° tilt, layer planes cross the face about ${projected.toFixed(3)} mm apart. Check support contact before printing.`
          : 'Upright prints keep layer planes parallel to the base; visible banding is most likely on curved faces.',
    };
  }

  function calibrationResult(form) {
    const base = valueOf(form, 'base', 30);
    const baseHeight = valueOf(form, 'baseHeight', 2);
    const steps = Math.max(1, Math.round(valueOf(form, 'steps', 4)));
    const rise = valueOf(form, 'rise', 5);
    const barWidth = valueOf(form, 'barWidth', 6);
    const total = baseHeight + steps * rise;
    return {
      result: `${total.toFixed(2)} mm total gauge height`,
      detail: `${steps} steps of ${rise.toFixed(2)} mm on a ${base.toFixed(1)} mm base. Download writes an ASCII STL locally.`,
      stl: () => buildCalibrationStl(base, baseHeight, steps, rise, barWidth),
    };
  }

  const calculators = {
    scale: scaleResult,
    filament: filamentResult,
    layer: layerResult,
    shrinkage: shrinkageResult,
    calibration: calibrationResult,
  };

  function facet(lines, a, b, c) {
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const length = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    lines.push(`facet normal ${nx / length} ${ny / length} ${nz / length}`);
    lines.push('  outer loop');
    lines.push(`    vertex ${a[0]} ${a[1]} ${a[2]}`);
    lines.push(`    vertex ${b[0]} ${b[1]} ${b[2]}`);
    lines.push(`    vertex ${c[0]} ${c[1]} ${c[2]}`);
    lines.push('  endloop');
    lines.push('endfacet');
  }

  function addBox(lines, x0, y0, z0, x1, y1, z1) {
    const p = [
      [x0, y0, z0],
      [x1, y0, z0],
      [x1, y1, z0],
      [x0, y1, z0],
      [x0, y0, z1],
      [x1, y0, z1],
      [x1, y1, z1],
      [x0, y1, z1],
    ];
    const quads = [
      [0, 3, 2, 1],
      [4, 5, 6, 7],
      [0, 1, 5, 4],
      [1, 2, 6, 5],
      [2, 3, 7, 6],
      [3, 0, 4, 7],
    ];
    for (const q of quads) {
      facet(lines, p[q[0]], p[q[1]], p[q[2]]);
      facet(lines, p[q[0]], p[q[2]], p[q[3]]);
    }
  }

  function addCylinder(lines, radius, height, segments) {
    const top = [];
    const bottom = [];
    for (let index = 0; index < segments; index += 1) {
      const angle = (index / segments) * Math.PI * 2;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      top.push([x, y, height]);
      bottom.push([x, y, 0]);
    }
    for (let index = 0; index < segments; index += 1) {
      const next = (index + 1) % segments;
      facet(lines, [0, 0, height], top[index], top[next]);
      facet(lines, [0, 0, 0], bottom[next], bottom[index]);
      facet(lines, bottom[index], bottom[next], top[next]);
      facet(lines, bottom[index], top[next], top[index]);
    }
  }

  function buildCalibrationStl(base, baseHeight, steps, rise, barWidth) {
    const lines = ['solid calibration_gauge'];
    addCylinder(lines, base / 2, baseHeight, 32);
    const width = Math.min(barWidth, base / 2);
    for (let step = 0; step < steps; step += 1) {
      const bottom = baseHeight + step * rise;
      const top = bottom + rise;
      addBox(lines, -width / 2, -width / 2, bottom, width / 2, width / 2, top);
    }
    lines.push('endsolid calibration_gauge');
    return lines.join('\n');
  }

  document.querySelectorAll('form[data-calc]').forEach((form) => {
    const kind = form.getAttribute('data-calc');
    const calculate = calculators[kind];
    if (!calculate) return;

    const result = form.querySelector('[data-calc-result]');
    const detail = form.querySelector('[data-calc-detail]');
    const download = form.querySelector('[data-download-stl]');
    let latest = null;

    const update = () => {
      latest = calculate(form);
      if (result) result.textContent = latest.result;
      if (detail) detail.textContent = latest.detail;
    };

    form.addEventListener('input', update);
    form.addEventListener('change', update);
    update();

    if (download && latest && typeof latest.stl === 'function') {
      download.addEventListener('click', () => {
        const blob = new Blob([latest.stl()], { type: 'model/stl' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'stlaccess-calibration.stl';
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      });
    }
  });
})();
