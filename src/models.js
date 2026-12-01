import * as THREE from '../vendor/three.module.js';
import { UP, TAU } from './physics.js';

const DARK = '#303a52';
const v = (x, y, z) => new THREE.Vector3(x, y, z);
export { v };

export function createModels() {
  const material = (color, roughness = 0.38, metalness = 0.14) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const colors = {
    copper: material('#cd7b46', 0.30, 0.35),
    copperLight: material('#e7a46b', 0.28, 0.36),
    copperDark: material('#af6b47', 0.32, 0.32),
    dark: material('#333e57'),
    darkBlue: material('#252e44'),
    silver: material('#a8aebd', 0.34, 0.24),
    insulator: new THREE.MeshBasicMaterial({ color: '#5c38a8' }),
    contactClosed: new THREE.MeshBasicMaterial({ color: '#20a46b' }),
    contactOpen: new THREE.MeshBasicMaterial({ color: '#7a50c4' }),
    pale: material('#e7ebf5', 0.4, 0.22),
    red: material('#df4755', 0.44, 0.09),
    blue: material('#4266cb', 0.45, 0.09),
    needleRed: new THREE.MeshBasicMaterial({ color: '#e64354', side: THREE.DoubleSide }),
    needleBlue: new THREE.MeshBasicMaterial({ color: '#476cce', side: THREE.DoubleSide }),
    current: material('#ff941c', 0.34, 0.07),
    field: material('#2e72ec', 0.39, 0.05),
    compassFieldShaft: new THREE.MeshBasicMaterial({ color: '#286df5', transparent: true, opacity: .44, depthWrite: false }),
    compassRim: material('#7860d4', 0.35, 0.24),
    force: material('#20a66c', 0.40, 0.06),
    cablePositive: material('#9b464b'),
    cableNegative: material('#44526b'),
  };
  const shaft = new THREE.CylinderGeometry(1, 1, 1, 12);
  const tip = new THREE.ConeGeometry(1, 1, 14);
  const textTextures = new Map();

  function plate(text, size, color = '#fff') {
    const key = `${text}-${color}`;
    if (!textTextures.has(key)) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 128;
      const ctx = canvas.getContext('2d');
      ctx.font = 'bold 92px Arial';
      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 64, 66);
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      textTextures.set(key, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
    }
    return new THREE.Mesh(new THREE.PlaneGeometry(size, size), textTextures.get(key));
  }

  function arrow(parent, color, radius, head, width, shaftColor = color) {
    const group = new THREE.Group();
    const body = new THREE.Mesh(shaft, colors[shaftColor]);
    const point = new THREE.Mesh(tip, colors[color]);
    group.add(body, point);
    parent.add(group);
    return {
      group,
      update(origin, unitDirection, length) {
        const coneLength = Math.min(head, length * 0.53);
        const shaftLength = length - coneLength;
        group.position.copy(origin);
        group.quaternion.setFromUnitVectors(UP, unitDirection);
        body.position.y = shaftLength * .5;
        body.scale.set(radius, shaftLength + 0.015, radius);
        point.position.y = shaftLength + coneLength * .5;
        point.scale.set(width, coneLength, width);
      },
    };
  }

  return { colors, plate, arrow };
}

export function cylinder(parent, material, radius, height, position, sides = 32) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, sides), material);
  mesh.position.copy(position);
  parent.add(mesh);
  return mesh;
}

export function box(parent, material, width, height, depth, position, bevel = .05) {
  const shape = new THREE.Shape();
  const x = width / 2 - bevel;
  const y = height / 2 - bevel;
  shape.moveTo(-x, -y);
  shape.lineTo(x, -y);
  shape.lineTo(x, y);
  shape.lineTo(-x, y);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: depth - 2 * bevel, bevelEnabled: true, bevelThickness: bevel,
    bevelSize: bevel, bevelSegments: 2, steps: 1,
  });
  geometry.translate(0, 0, bevel - depth / 2);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.copy(position);
  parent.add(mesh);
  return mesh;
}

export function wire(parent, material, path, radius, segments = 56) {
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(path, segments, radius, 12, false), material);
  parent.add(mesh);
  return mesh;
}

export function roundedPath(points, rounding = .19) {
  const path = new THREE.CurvePath();
  let end = points[0];
  for (let index = 1; index < points.length - 1; index++) {
    const corner = points[index];
    const next = points[index + 1];
    const length = Math.min(rounding, corner.distanceTo(points[index - 1]) * .45, corner.distanceTo(next) * .45);
    const before = corner.clone().lerp(points[index - 1], length / corner.distanceTo(points[index - 1]));
    const after = corner.clone().lerp(next, length / corner.distanceTo(next));
    path.add(new THREE.LineCurve3(end, before));
    path.add(new THREE.QuadraticBezierCurve3(before, corner, after));
    end = after;
  }
  path.add(new THREE.LineCurve3(end, points.at(-1)));
  return path;
}

export function flowingArrows(parent, models, path, count, length = .57, offset = v(0, 0, 0), margin = .018) {
  const group = new THREE.Group();
  parent.add(group);
  const arrows = Array.from({ length: count }, () => models.arrow(group, 'current', .033, length * .45, .105));
  const position = v(0, 0, 0);
  const direction = v(0, 0, 0);
  const ahead = v(0, 0, 0);
  const before = v(0, 0, 0);
  // Uniform arc-length samples avoid recomputing the path in every frame.
  const points = path.getSpacedPoints(420);
  const max = points.length - 1;
  function sample(progress, out) {
    const index = Math.min(max - 1, Math.floor(progress * max));
    return out.copy(points[index]).lerp(points[index + 1], progress * max - index);
  }
  return {
    update(phase, sense, show) {
      group.visible = show && sense !== 0;
      if (!group.visible) return;
      for (let index = 0; index < count; index++) {
        const progress = ((phase + index / count) % 1 + 1) % 1;
        const u = margin + progress * (1 - 2 * margin);
        sample(u, position).add(offset);
        sample(Math.min(1, u + .0025), ahead);
        sample(Math.max(0, u - .0025), before);
        direction.subVectors(ahead, before).normalize().multiplyScalar(sense);
        position.addScaledVector(direction, -length / 2);
        arrows[index].update(position, direction, length);
      }
    },
  };
}

function compassFace(radius) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#faf9f5';
  ctx.fillRect(0, 0, 256, 256);
  ctx.beginPath();
  ctx.arc(128, 128, 116, 0, TAU);
  ctx.strokeStyle = '#dbdbe5';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  for (let i = 0; i < 48; i++) {
    const angle = i * TAU / 48;
    const major = i % 4 === 0;
    const inner = major ? 97 : 104;
    ctx.beginPath();
    ctx.moveTo(128 + inner * Math.cos(angle), 128 + inner * Math.sin(angle));
    ctx.lineTo(128 + 112 * Math.cos(angle), 128 + 112 * Math.sin(angle));
    ctx.lineWidth = major ? 2.9 : 1.5;
    ctx.strokeStyle = major ? DARK : '#788094';
    ctx.stroke();
  }
  ctx.font = 'bold 21px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = DARK;
  ctx.fillText('E', 48, 128);
  ctx.fillText('W', 208, 128);
  ctx.fillText('S', 128, 48);
  ctx.fillStyle = '#b94753';
  ctx.fillText('N', 128, 208);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.Mesh(new THREE.CircleGeometry(radius, 48), new THREE.MeshBasicMaterial({ map: texture }));
  face.rotation.set(-Math.PI / 2, Math.PI / 2, 0, 'YXZ');
  face.position.y = .093;
  return face;
}

export function compass(parent, models, radius) {
  const group = new THREE.Group();
  const body = new THREE.Group();
  const needle = new THREE.Group();
  parent.add(group);
  group.add(body, needle);
  const caseMesh = cylinder(body, models.colors.darkBlue, radius, .145, v(0, -.02, 0), 48);
  const rim = cylinder(body, models.colors.silver, radius * 1.015, .061, v(0, .06, 0), 48);
  cylinder(body, models.colors.dark, radius * .95, .025, v(0, .08, 0), 48);
  body.add(compassFace(radius * .91));
  needle.position.y = .11;
  for (const sign of [1, -1]) {
    const shape = new THREE.Shape();
    shape.moveTo(-.19 * radius, 0);
    shape.lineTo(0, -sign * .77 * radius);
    shape.lineTo(.19 * radius, 0);
    shape.closePath();
    const pointer = new THREE.Mesh(new THREE.ShapeGeometry(shape), sign > 0 ? models.colors.needleRed : models.colors.needleBlue);
    pointer.rotation.x = -Math.PI / 2;
    needle.add(pointer);
    const marker = models.plate(sign > 0 ? 'N' : 'S', .23 * radius);
    marker.rotation.x = -Math.PI / 2;
    marker.position.set(0, .003, sign * .25 * radius);
    needle.add(marker);
  }
  cylinder(needle, models.colors.silver, .078 * radius, .036, v(0, .013, 0), 18);
  let heading = 0;
  return {
    group,
    caseMesh,
    rotateBody(angle) { body.rotation.y = angle; },
    select(selected) { rim.material = selected ? models.colors.compassRim : models.colors.silver; },
    aim(direction, dt) {
      const destination = Math.atan2(direction.x, direction.z);
      const difference = Math.atan2(Math.sin(destination - heading), Math.cos(destination - heading));
      heading = Math.abs(difference) < .006 ? destination : heading + difference * (1 - Math.exp(-9 * dt));
      needle.rotation.y = heading;
      return Math.abs(difference) > .006;
    },
    reset(direction) {
      heading = Math.atan2(direction.x, direction.z);
      needle.rotation.y = heading;
    },
  };
}

export function magneticPole(parent, models, width, height, depth, position) {
  const body = box(parent, models.colors.red, width, height, depth, position, .075);
  const labels = {};
  for (const letter of ['N', 'S']) {
    labels[letter] = [];
    for (const side of [-1, 1]) {
      const plate = models.plate(letter, Math.min(width, height) * .75);
      plate.rotation.y = side === 1 ? 0 : Math.PI;
      plate.position.copy(position);
      plate.position.z += side * (depth / 2 + .004);
      parent.add(plate);
      labels[letter].push(plate);
    }
  }
  let current;
  return (letter) => {
    if (current === letter) return;
    current = letter;
    body.material = letter === 'N' ? models.colors.red : models.colors.blue;
    for (const [key, pair] of Object.entries(labels)) {
      for (const plate of pair) plate.visible = key === letter;
    }
  };
}

export function fieldArrowSet(parent, models, centers, settings) {
  const { length = .8, radius = .035, head = .25, width = .12 } = settings;
  const group = new THREE.Group();
  const origin = v(0, 0, 0);
  const arrows = centers.map(() => models.arrow(group, 'field', radius, head, width));
  parent.add(group);
  return {
    group,
    update(visible, directionAt, showAt) {
      group.visible = visible;
      if (!visible) return;
      for (let i = 0; i < centers.length; i++) {
        const arrow = arrows[i];
        arrow.group.visible = !showAt || showAt(centers[i]);
        if (!arrow.group.visible) continue;
        const direction = directionAt(centers[i]);
        origin.copy(centers[i]).addScaledVector(direction, -length / 2);
        arrow.update(origin, direction, length);
      }
    },
  };
}
