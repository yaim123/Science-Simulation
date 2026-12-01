import * as THREE from 'three';
import { OrbitControls } from '../vendor/controls/OrbitControls.js';
import { createModels } from './models.js';
import { makeExperiment } from './scenes.js';

const fixedViews = { front: [0, 0, 1], side: [1, 0, 0], top: [0, 1, .0001] };
const svgNamespace = 'http://www.w3.org/2000/svg';

function coordinatesAxis(container) {
  const svg = document.createElementNS(svgNamespace, 'svg');
  svg.setAttribute('viewBox', '0 0 64 64');
  const entries = [
    ['X', '#b75261', new THREE.Vector3(1, 0, 0)],
    ['Y', '#36815e', new THREE.Vector3(0, 1, 0)],
    ['Z', '#4c67b6', new THREE.Vector3(0, 0, 1)],
  ].map(([letter, color, vector]) => {
    const line = document.createElementNS(svgNamespace, 'line');
    const text = document.createElementNS(svgNamespace, 'text');
    line.setAttribute('x1', '32');
    line.setAttribute('y1', '32');
    line.setAttribute('stroke', color);
    line.setAttribute('stroke-width', '1.8');
    line.setAttribute('stroke-linecap', 'round');
    text.setAttribute('fill', color);
    text.setAttribute('text-anchor', 'middle');
    text.setAttribute('dominant-baseline', 'central');
    text.setAttribute('font-size', '10');
    text.setAttribute('font-weight', '800');
    text.textContent = letter;
    svg.append(line, text);
    return { line, text, vector };
  });
  const origin = document.createElementNS(svgNamespace, 'circle');
  origin.setAttribute('cx', '32');
  origin.setAttribute('cy', '32');
  origin.setAttribute('r', '2.5');
  origin.setAttribute('fill', '#555c76');
  svg.append(origin);
  container.append(svg);
  const inverted = new THREE.Quaternion();
  const projected = new THREE.Vector3();
  return (camera) => {
    inverted.copy(camera.quaternion).invert();
    for (const { line, text, vector } of entries) {
      projected.copy(vector).applyQuaternion(inverted);
      line.setAttribute('x2', (32 + 15 * projected.x).toFixed(1));
      line.setAttribute('y2', (32 - 15 * projected.y).toFixed(1));
      text.setAttribute('x', (32 + 22 * projected.x).toFixed(1));
      text.setAttribute('y', (32 - 22 * projected.y).toFixed(1));
      text.toggleAttribute('hidden', Math.hypot(projected.x, projected.y) < .16);
    }
  };
}

function referenceGrid() {
  const grid = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { focus: { value: new THREE.Vector2() } },
    vertexShader: `
      varying vec2 world;
      void main() {
        world = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec2 world;
      uniform vec2 focus;
      float line(vec2 coordinates) {
        vec2 width = max(fwidth(coordinates), vec2(0.001));
        vec2 distance = abs(fract(coordinates + 0.5) - 0.5) / width;
        return 1.0 - min(min(distance.x, distance.y), 1.0);
      }
      void main() {
        float edge = 1.0 - smoothstep(1.0, 7.8, length(world));
        float small = line(world * 2.0) * 0.22;
        float broad = line(world) * 0.19;
        float shade = exp(-dot(world - focus, world - focus) * 1.05) * 0.075;
        gl_FragColor = vec4(0.53, 0.53, 0.76, (small + broad) * edge + shade);
      }`,
  }));
  grid.rotation.x = -Math.PI / 2;
  grid.renderOrder = -1;
  return grid;
}

export function createViewer(viewport, labelsLayer, axisElement, callbacks) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  } catch {
    document.getElementById('scene-error').hidden = false;
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65));
  renderer.setClearColor(0, 0);
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', '3D 실험 장치. 방향키로 회전하고 + 및 − 키로 확대 또는 축소합니다.');
  viewport.prepend(canvas);

  const scene = new THREE.Scene();
  const grid = referenceGrid();
  scene.add(grid);
  scene.add(new THREE.HemisphereLight('#fffaff', '#a8afcc', 1.8));
  for (const [color, intensity, position] of [
    ['#fff2e7', 2.55, [-4, 7, 5]], ['#dce7ff', 1.4, [5, 3, -5]], ['#ffffff', .38, [2, -4, 6]],
  ]) {
    const light = new THREE.DirectionalLight(color, intensity);
    light.position.fromArray(position);
    scene.add(light);
  }

  const camera = new THREE.OrthographicCamera(-3, 3, 3, -3, .05, 100);
  const orbit = new OrbitControls(camera, canvas);
  orbit.enablePan = false;
  orbit.rotateSpeed = .78;
  orbit.zoomSpeed = .82;
  orbit.minZoom = .58;
  orbit.maxZoom = 3.9;
  orbit.touches.TWO = THREE.TOUCH.DOLLY_PAN;

  const updateAxis = coordinatesAxis(axisElement);
  const models = createModels();
  const cached = new Map();
  const projected = new THREE.Vector3();
  const spherical = new THREE.Spherical();
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let current;
  let settings;
  let profile;
  let close = false;
  let labels = [];
  let width = 1;
  let height = 1;
  let lastTime = 0;
  let frame = 0;
  let visible = true;
  let contextAvailable = true;
  let projectionSpan = 6;
  let minimumAspect = 1.23;
  let axisDirty = true;
  let tap = null;

  function requestRender() {
    if (!frame && visible && !document.hidden && contextAvailable) frame = requestAnimationFrame(render);
  }

  function updateProjection() {
    const aspect = width / height;
    const span = projectionSpan * Math.max(1, minimumAspect / aspect);
    camera.left = -span * aspect / 2;
    camera.right = span * aspect / 2;
    camera.top = span / 2;
    camera.bottom = -span / 2;
    camera.updateProjectionMatrix();
  }

  function resize() {
    const area = viewport.getBoundingClientRect();
    width = Math.max(1, Math.round(area.width));
    height = Math.max(1, Math.round(area.height));
    renderer.setSize(width, height, false);
    updateProjection();
    requestRender();
  }

  function projectLabels() {
    const safe = width < 470 ? 4 : 8;
    const boxes = [];
    for (const entry of labels) {
      const { descriptor, element } = entry;
      projected.copy(descriptor.point).project(camera);
      const x = (projected.x * .5 + .5) * width;
      const y = (.5 - projected.y * .5) * height;
      const enabled = descriptor.visible(settings, close) && Math.abs(projected.z) < 1 && x > 0 && x < width && y > 10 && y < height - 10;
      if (!enabled) {
        element.hidden = true;
        continue;
      }
      if (!entry.width) {
        element.hidden = false;
        entry.width = element.offsetWidth;
      }
      const w = entry.width;
      const left = descriptor.side === 'left' ? x - w - 9 >= safe || x + w + 9 > width - safe : x + w + 9 > width - safe && x - w - 9 >= safe;
      const labelX = left ? x - w - 9 : x + 9;
      const collides = boxes.some((b) => Math.abs(b.y - y) < 24 && labelX < b.x + b.w + 3 && b.x < labelX + w + 3);
      element.hidden = collides;
      if (collides) continue;
      boxes.push({ x: labelX, y, w });
      element.classList.toggle('left', left);
      const pixelX = Math.round(x);
      const pixelY = Math.round(y);
      if (entry.x !== pixelX) element.style.left = `${pixelX}px`;
      if (entry.y !== pixelY) element.style.top = `${pixelY}px`;
      entry.x = pixelX;
      entry.y = pixelY;
    }
  }

  function render(time) {
    frame = 0;
    if (!current || document.hidden || !visible || !contextAvailable) {
      lastTime = 0;
      return;
    }
    const dt = lastTime ? Math.min(.05, (time - lastTime) / 1000) : 1 / 60;
    const moving = current.update(dt, settings, close);
    renderer.render(scene, camera);
    projectLabels();
    if (axisDirty) {
      updateAxis(camera);
      axisDirty = false;
    }
    callbacks.onRender(current);
    lastTime = moving ? time : 0;
    if (moving) requestRender();
  }

  function setView(view = 'default') {
    if (!current) return;
    close = view === 'close' && Boolean(current.close);
    const spec = close ? current.close : profile;
    projectionSpan = spec.span;
    minimumAspect = spec.minAspect ?? 1.23;
    updateProjection();
    camera.zoom = 1;
    orbit.target.fromArray(spec.target);
    camera.position.fromArray(fixedViews[view] || spec.direction).normalize().multiplyScalar(13).add(orbit.target);
    camera.updateProjectionMatrix();
    orbit.update();
    callbacks.onView(view);
    requestRender();
  }

  orbit.addEventListener('change', () => {
    axisDirty = true;
    requestRender();
  });
  orbit.addEventListener('start', () => { if (!close) callbacks.onView('custom'); });
  canvas.addEventListener('pointerdown', (event) => {
    tap = current?.pick && event.isPrimary && event.button === 0
      ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
  });
  const moved = (event) => Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > 7;
  canvas.addEventListener('pointermove', (event) => {
    if (tap?.id === event.pointerId && moved(event)) tap = null;
  });
  canvas.addEventListener('pointercancel', () => { tap = null; });
  canvas.addEventListener('pointerup', (event) => {
    const hitTest = tap?.id === event.pointerId && !moved(event) && current?.pick;
    tap = null;
    if (!hitTest) return;
    const area = canvas.getBoundingClientRect();
    pointer.set((event.clientX - area.left) * 2 / area.width - 1, 1 - (event.clientY - area.top) * 2 / area.height);
    camera.updateMatrixWorld();
    raycaster.setFromCamera(pointer, camera);
    const id = current.pick(raycaster);
    if (id) callbacks.onPickCompass(id);
  });
  canvas.addEventListener('keydown', (event) => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault();
      spherical.setFromVector3(projected.copy(camera.position).sub(orbit.target));
      if (event.key === 'ArrowLeft') spherical.theta -= .11;
      if (event.key === 'ArrowRight') spherical.theta += .11;
      if (event.key === 'ArrowUp') spherical.phi -= .11;
      if (event.key === 'ArrowDown') spherical.phi += .11;
      camera.position.copy(projected.setFromSpherical(spherical.makeSafe()).add(orbit.target));
      orbit.update();
    } else if (['+', '=', '-', '−'].includes(event.key)) {
      event.preventDefault();
      camera.zoom = THREE.MathUtils.clamp(camera.zoom * (['+', '='].includes(event.key) ? 1.13 : 1 / 1.13), orbit.minZoom, orbit.maxZoom);
      camera.updateProjectionMatrix();
    } else return;
    if (!close) callbacks.onView('custom');
    requestRender();
  });

  const deactivate = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    lastTime = 0;
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) deactivate(); else requestRender(); });
  new ResizeObserver(resize).observe(viewport);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) requestRender(); else deactivate();
  }).observe(viewport);
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    contextAvailable = false;
    deactivate();
    document.getElementById('scene-error').hidden = false;
  });
  canvas.addEventListener('webglcontextrestored', () => {
    contextAvailable = true;
    document.getElementById('scene-error').hidden = true;
    requestRender();
  });
  document.fonts.ready.then(() => {
    for (const entry of labels) entry.width = 0;
    requestRender();
  });

  resize();
  return {
    open(key, cameraProfile, nextSettings) {
      if (current) scene.remove(current.root);
      if (!cached.has(key)) {
        const experiment = makeExperiment(key, models);
        experiment.reset(nextSettings);
        cached.set(key, experiment);
      }
      current = cached.get(key);
      settings = nextSettings;
      profile = cameraProfile;
      scene.add(current.root);
      grid.position.y = current.floor;
      grid.material.uniforms.focus.value.set(profile.target[0], -profile.target[2]);
      labelsLayer.replaceChildren();
      labels = current.labels.map((descriptor) => {
        const element = document.createElement('span');
        element.className = 'scene-label';
        element.textContent = descriptor.text;
        labelsLayer.append(element);
        return { descriptor, element };
      });
      lastTime = 0;
      setView();
    },
    refresh: requestRender,
    setView,
    reset() {
      current.reset(settings);
      lastTime = 0;
      setView();
    },
    get experiment() { return current; },
  };
}
