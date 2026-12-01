import * as THREE from '../vendor/three.module.js';
import { COMPASS_BEARINGS, COMPASS_RADIUS, COMPASS_RING, compassPosition } from './compasses.js';
import { box, compass, cylinder, fieldArrowSet, flowingArrows, magneticPole, roundedPath, v, wire } from './models.js';
import {
  brushContact, COMPASS_BACKGROUND, CONTACT_GAP, createMotorGeometryState, evaluateMotor,
  loopField, MOTOR_HALF_LENGTH, MOTOR_HALF_WIDTH, moveMotor, moveWireSwing, newMotorState, RAD,
  straightField, TAU, UP, wireForce, X,
} from './physics.js';

function label(text, point, side = 'right', visible = () => true) {
  return { text, point, side, visible };
}

function straight(models, root) {
  const height = 4.38;
  const radius = .133;
  const path = new THREE.LineCurve3(v(0, -height / 2, 0), v(0, height / 2, 0));
  cylinder(root, models.colors.copper, radius, height, v(0, 0, 0), 36);
  for (const sign of [-1, 1]) {
    cylinder(root, models.colors.copperDark, radius * 1.02, .046, v(0, sign * height / 2, 0));
    cylinder(root, models.colors.copperLight, radius * .93, .026, v(0, sign * (height / 2 + .026), 0));
  }
  const flow = flowingArrows(root, models, path, 4, .60, v(.106, 0, .091), .075);
  const entries = COMPASS_BEARINGS.map(() => ({ labelPoint: v(0, 0, 0) }));
  const centers = COMPASS_BEARINGS.map((bearing) => compassPosition({ bearing, distance: COMPASS_RING }, v(0, 0, 0)));
  const field = fieldArrowSet(root, models, centers, { length: .79, radius: .035, width: .112 });
  const direction = v(0, 0, 0);
  const arrowStart = v(0, 0, 0);
  let phase = .075;

  function updateDials(s, dt, reset = false) {
    let aiming = false;
    for (const [index, entry] of entries.entries()) {
      const configuration = s.compasses.find(({ id }) => id === index + 1);
      const wasPlaced = entry.placed;
      entry.placed = Boolean(configuration);
      if (!configuration) {
        if (entry.dial) entry.dial.group.visible = entry.arrow.group.visible = false;
        continue;
      }
      if (!entry.dial) {
        entry.dial = compass(root, models, COMPASS_RADIUS);
        entry.dial.caseMesh.userData.compassId = configuration.id;
        entry.arrow = models.arrow(root, 'field', .034, .22, .10, 'compassFieldShaft');
      }
      const { dial, arrow, labelPoint } = entry;
      const position = compassPosition(configuration, dial.group.position);
      dial.group.visible = s.compass;
      dial.rotateBody(configuration.rotation * RAD);
      dial.select(s.selectedCompass === configuration.id);
      labelPoint.set(position.x + .35, .10, position.z);
      straightField(position, s.polarity, direction);
      arrow.group.visible = s.field && s.power;
      if (arrow.group.visible) {
        const length = 1.22;
        arrowStart.copy(position).setY(.21).addScaledVector(direction, -length / 2);
        arrow.update(arrowStart, direction, length);
      }
      const needleDirection = s.power ? direction : COMPASS_BACKGROUND;
      if (reset || !wasPlaced) dial.reset(needleDirection);
      else aiming = dial.aim(needleDirection, dt) || aiming;
    }
    return aiming;
  }
  return {
    labels: [label('직선 도선', v(.15, 1.69, 0)), ...entries.map(({ labelPoint }, index) =>
      label(`나침반 ${index + 1}`, labelPoint, 'right', (s) => s.compass && s.selectedCompass === index + 1))],
    floor: -2.38,
    pick(raycaster) {
      const targets = entries.filter(({ dial }) => dial?.group.visible).map(({ dial }) => dial.caseMesh);
      return raycaster.intersectObjects(targets, false)[0]?.object.userData.compassId;
    },
    reset(settings) {
      phase = .075;
      updateDials(settings, 0, true);
    },
    update(dt, s) {
      if (s.power) phase = (phase + dt * s.polarity * .28) % 1;
      flow.update(phase, s.polarity, s.current && s.power);
      const aiming = updateDials(s, dt);
      field.update(s.field && s.power, (center) => straightField(center, s.polarity, direction), (center) =>
        entries.every(({ placed, dial }) => !placed || dial.group.position.distanceToSquared(center) > .58 ** 2));
      return (s.power && s.current) || aiming;
    },
  };
}

const LOOP_RADIUS = 2.12;
const LOOP_SEPARATION = .44;
const LOOP_LEAD_LENGTH = 3.08;
const LOOP_WIRE_RADIUS = .092;

class SingleTurn extends THREE.Curve {
  getPoint(t, out = v(0, 0, 0)) {
    const angle = TAU * t - Math.PI / 2;
    const rise = t * t * (3 - 2 * t);
    return out.set(LOOP_RADIUS * Math.cos(angle), LOOP_RADIUS * Math.sin(angle), (rise - .5) * LOOP_SEPARATION);
  }
}

export function createLoopPath() {
  const turn = new SingleTurn();
  const start = turn.getPoint(0);
  const end = turn.getPoint(1);
  const inlet = start.clone().add(v(-LOOP_LEAD_LENGTH, 0, 0));
  const outlet = end.clone().add(v(LOOP_LEAD_LENGTH, 0, 0));
  const path = new THREE.CurvePath();
  path.add(new THREE.LineCurve3(inlet, start));
  path.add(turn);
  path.add(new THREE.LineCurve3(end, outlet));
  return path;
}

function loop(models, root) {
  const path = createLoopPath();
  wire(root, models.colors.copper, path, LOOP_WIRE_RADIUS, 152);
  for (const point of [path.getPoint(0), path.getPoint(1)]) {
    cylinder(root, models.colors.copperLight, LOOP_WIRE_RADIUS, .040, point).rotation.z = Math.PI / 2;
  }
  const dial = compass(root, models, .53);
  const flow = flowingArrows(root, models, path, 10, .62, v(0, 0, .109), .021);
  const centers = [v(-.63, .07, 0)];
  for (const y of [-.63, .66]) {
    for (const x of [-.60, 0, .60]) centers.push(v(x, y, 0));
  }
  const field = fieldArrowSet(root, models, centers, { length: 1.18, width: .105 });
  const direction = v(0, 0, 0);
  const radial = path.curves[1].getPoint(0).setZ(0);
  const tangent = path.curves[0].getTangent(1);
  const fieldFor = (s) => loopField(radial, tangent, s.polarity, direction);
  let phase = .09;
  return {
    labels: [label('원형 도선', v(.17, LOOP_RADIUS, 0)), label('중앙 나침반', v(.47, .11, .13), 'right', (s) => s.compass), label('접선 연결부', v(2.65, -LOOP_RADIUS, LOOP_SEPARATION / 2))],
    floor: -2.45,
    reset(settings) {
      phase = .09;
      dial.reset(settings.power ? fieldFor(settings) : COMPASS_BACKGROUND);
    },
    update(dt, s) {
      if (s.power) phase = (phase + dt * s.polarity * .128) % 1;
      flow.update(phase, s.polarity, s.current && s.power);
      const fieldDirection = fieldFor(s);
      field.update(s.power && s.field, () => fieldDirection);
      dial.group.visible = s.compass;
      const aiming = dial.aim(s.power ? fieldDirection : COMPASS_BACKGROUND, dt);
      return (s.power && s.current) || aiming;
    },
  };
}

function horseshoe(root, models, x) {
  // The profile is in the z–y plane. Its extrusion runs along x.
  const shape = new THREE.Shape();
  shape.moveTo(-.15, 1.36);
  shape.lineTo(-1.02, 1.36);
  shape.bezierCurveTo(-2.86, 1.36, -2.86, -1.36, -1.02, -1.36);
  shape.lineTo(-.15, -1.36);
  shape.lineTo(-.15, -.71);
  shape.lineTo(-1.02, -.71);
  shape.bezierCurveTo(-1.97, -.71, -1.97, .71, -1.02, .71);
  shape.lineTo(-.15, .71);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 1.02, bevelThickness: .063, bevelSize: .056, bevelSegments: 2, curveSegments: 18 });
  geometry.rotateY(-Math.PI / 2);
  geometry.translate(x + .51, 0, 0);
  root.add(new THREE.Mesh(geometry, models.colors.dark));
}

function force(models, root) {
  const planeZ = .12;
  const pivotHeight = 2.54;
  const magnetX = -.32;
  horseshoe(root, models, magnetX);
  const top = magneticPole(root, models, 1.37, .67, 1.08, v(magnetX, 1.03, .15));
  const bottom = magneticPole(root, models, 1.37, .67, 1.08, v(magnetX, -1.03, .15));
  const suspendedWire = new THREE.Group();
  suspendedWire.position.set(0, pivotHeight, planeZ);
  root.add(suspendedWire);
  const points = [v(-1.7, 0, 0), v(-1.7, -pivotHeight, 0), v(1.7, -pivotHeight, 0), v(1.7, 0, 0)];
  const path = roundedPath(points, .17);
  wire(suspendedWire, models.colors.copper, path, .084);
  for (const x of [-1.7, 1.7]) {
    cylinder(root, models.colors.copper, .084, .26, v(x, pivotHeight + .13, planeZ));
    cylinder(root, models.colors.copperLight, .084, .025, v(x, 2.80, planeZ));
    cylinder(root, models.colors.copperDark, .133, .19, v(x, pivotHeight + .06, planeZ));
    cylinder(root, models.colors.silver, .089, .31, v(x, pivotHeight, planeZ)).rotation.z = Math.PI / 2;
  }
  const flow = flowingArrows(suspendedWire, models, path, 7, .53, v(.008, 0, .079), .045);
  const centers = [];
  for (const x of [-.78, -.32, .14]) {
    for (const z of [-.23, .48]) centers.push(v(x, 0, z));
  }
  const field = fieldArrowSet(root, models, centers, { length: 1.00, radius: .027, head: .21, width: .087 });
  const forceArrow = models.arrow(root, 'force', .055, .33, .146);
  const forceLength = 1.24;
  const forceAttachment = v(-.03, -pivotHeight, 0);
  const forceStart = v(-.03, 0, planeZ);
  const forceLabel = v(-.03, 0, 1.31);
  const direction = v(0, 0, 0);
  const fieldDirection = v(0, 0, 0);
  const swing = { angle: 0, velocity: 0 };
  let phase = .11;
  return {
    labels: [label('외부 회로 연결', v(1.78, 2.59, planeZ)), label('말굽자석', v(-.39, 1.05, -1.64), 'left'), label('도선이 받는 힘', forceLabel, 'right', (s) => s.power && s.force)],
    floor: -1.61,
    reset() {
      phase = .11;
      swing.angle = swing.velocity = 0;
    },
    update(dt, s) {
      if (s.power) phase = (phase + dt * s.polarity * .20) % 1;
      flow.update(phase, s.polarity, s.current && s.power);
      top(s.magnet > 0 ? 'S' : 'N');
      bottom(s.magnet > 0 ? 'N' : 'S');
      fieldDirection.copy(UP).multiplyScalar(s.magnet);
      field.update(s.field, () => fieldDirection);
      wireForce(X, fieldDirection, s.polarity, direction);
      const settling = moveWireSwing(swing, s.power ? direction.z : 0, dt);
      suspendedWire.rotation.x = -swing.angle;
      forceArrow.group.visible = s.power && s.force;
      if (forceArrow.group.visible) {
        forceStart.copy(forceAttachment).applyAxisAngle(X, -swing.angle).add(suspendedWire.position);
        forceArrow.update(forceStart, direction, forceLength);
        forceLabel.copy(forceStart).addScaledVector(direction, forceLength - .12);
      }
      return (s.power && s.current) || settling;
    },
  };
}

const COMM_Z = 1.86;
const BRUSH_RADIUS = .40;

function commutator(rotor, root, models) {
  const insulation = cylinder(rotor, models.colors.insulator, .397, .49, v(0, 0, COMM_Z));
  insulation.rotation.x = Math.PI / 2;
  const markers = [];
  const pads = [];
  for (const sign of [1, -1]) {
    const shape = new THREE.Shape();
    const mid = sign === 1 ? 0 : Math.PI;
    const start = mid - Math.PI / 2 + CONTACT_GAP;
    const end = mid + Math.PI / 2 - CONTACT_GAP;
    shape.absarc(0, 0, BRUSH_RADIUS, start, end, false);
    const inner = .179;
    shape.lineTo(inner * Math.cos(end), inner * Math.sin(end));
    shape.absarc(0, 0, inner, end, start, true);
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: .51, bevelEnabled: false, curveSegments: 24 });
    const segment = new THREE.Mesh(geometry, sign === 1 ? models.colors.copperLight : models.colors.copper);
    segment.position.z = COMM_Z - .255;
    rotor.add(segment);
    const marker = models.plate(sign > 0 ? 'B' : 'A', .179);
    marker.position.set(sign * .284, 0, COMM_Z + .258);
    rotor.add(marker);
    markers.push(marker);
    box(root, models.colors.silver, .39, .24, .41, v(sign * .75, 0, COMM_Z), .035);
    box(root, models.colors.dark, .139, .19, .33, v(sign * .513, 0, COMM_Z), .015);
    box(root, models.colors.dark, .092, .030, .21, v(sign * .444, 0, COMM_Z), .006);
    const pad = cylinder(root, models.colors.contactClosed, .034, .036, v(sign * .444, 0, COMM_Z + .188), 20);
    pad.rotation.x = Math.PI / 2;
    pads.push(pad);
  }
  return (angle, closed) => {
    for (const marker of markers) marker.rotation.z = -angle;
    for (const pad of pads) pad.material = closed ? models.colors.contactClosed : models.colors.contactOpen;
  };
}

function battery(root, models) {
  const y = -1.20;
  const z = 2.54;
  box(root, models.colors.darkBlue, 2.08, .57, .76, v(0, y, z), .10);
  box(root, models.colors.silver, 1.95, .12, .64, v(0, y + .275, z), .042);
  box(root, models.colors.pale, .94, .36, .10, v(0, y, z + .38), .045);
  const terminals = [];
  for (const sign of [-1, 1]) {
    const post = cylinder(root, models.colors.red, .14, .15, v(sign * .74, y + .36, z), 24);
    const markers = {};
    for (const text of ['+', '−']) {
      const marker = models.plate(text, .27);
      marker.position.set(sign * .70, y, z + .386);
      root.add(marker);
      markers[text] = marker;
    }
    terminals.push({ post, markers, sign });
  }
  return (polarity) => {
    for (const { post, markers, sign } of terminals) {
      const positive = sign * polarity < 0;
      post.material = positive ? models.colors.red : models.colors.blue;
      markers['+'].visible = positive;
      markers['−'].visible = !positive;
    }
  };
}

function motor(models, root) {
  const rotor = new THREE.Group();
  const environment = new THREE.Group();
  root.add(rotor, environment);
  const magnetLeft = magneticPole(environment, models, 1.27, 1.45, 2.88, v(-2.29, 0, -.22));
  const magnetRight = magneticPole(environment, models, 1.27, 1.45, 2.88, v(2.29, 0, -.22));
  const b = MOTOR_HALF_LENGTH;
  const a = MOTOR_HALF_WIDTH;
  const coil = roundedPath([
    v(-.347, 0, COMM_Z - .25), v(-.347, 0, b + .015), v(-a, 0, b),
    v(-a, 0, -b), v(a, 0, -b), v(a, 0, b),
    v(.347, 0, b + .015), v(.347, 0, COMM_Z - .25),
  ], .16);
  wire(rotor, models.colors.copper, coil, .083, 89);
  cylinder(rotor, models.colors.silver, .093, 4.51, v(0, 0, .15)).rotation.x = Math.PI / 2;
  cylinder(rotor, models.colors.pale, .155, .14, v(0, 0, 2.21)).rotation.x = Math.PI / 2;
  box(rotor, models.colors.darkBlue, .44, .21, .26, v(0, 0, -b), .045);
  const flow = flowingArrows(rotor, models, coil, 8, .49, v(0, .083, .025), .029);
  const contacts = commutator(rotor, root, models);
  const setBattery = battery(root, models);
  const leftCable = roundedPath([v(-.74, -.78, 2.54), v(-1.08, -.54, 2.64), v(-1.11, -.15, 2.35), v(-.94, 0, COMM_Z)], .22);
  const rightCable = roundedPath([v(.94, 0, COMM_Z), v(1.11, -.15, 2.35), v(1.08, -.54, 2.64), v(.74, -.78, 2.54)], .22);
  const cables = [leftCable, rightCable].map((path) => {
    const mesh = wire(root, models.colors.cableNegative, path, .061, 36);
    return { mesh, flow: flowingArrows(root, models, path, 1, .34, v(0, .036, .042), .16) };
  });
  const centers = [];
  for (const z of [-.95, .13, .94]) {
    for (const y of [-.69, .69]) centers.push(v(0, y, z));
  }
  const field = fieldArrowSet(environment, models, centers, { length: 1.47, radius: .035, head: .27, width: .116 });
  const rightArrow = models.arrow(environment, 'force', .049, .30, .133);
  const leftArrow = models.arrow(environment, 'force', .049, .30, .133);
  const direction = v(0, 0, 0);
  const model = newMotorState();
  const evaluation = createMotorGeometryState();
  const coilLabel = v(0, 0, 0);
  const gapLabel = v(0, 0, 0);
  let phase = .06;
  return {
    floor: -1.57,
    labels: [
      label('코일', coilLabel, 'right', (_, close) => !close),
      label('정류자', v(.01, .38, 2.14), 'right', (_, close) => !close),
      label('고정 브러시', v(-.67, .13, COMM_Z + .20), 'left', (_, close) => close),
      label('절연 틈', gapLabel, 'right', (_, close) => close),
      label('전지', v(.28, -1.22, 2.99), 'right', (_, close) => !close),
    ],
    close: { target: [0, .02, 2.06], direction: [.16, .24, 1.85], span: 1.64, minAspect: 1.5 },
    model,
    evaluation,
    reset() {
      Object.assign(model, newMotorState());
      phase = .06;
    },
    update(dt, s, close) {
      if (s.playing) moveMotor(model, s, dt * s.speed, evaluation);
      evaluateMotor(model.angle, s, evaluation);
      const current = evaluation.current;
      const contact = brushContact(model.angle);
      rotor.rotation.z = model.angle;
      environment.visible = !close;
      coilLabel.copy(evaluation.left).setZ(-.76);
      const gapAngle = model.angle + (Math.sin(model.angle) >= 0 ? -1 : 1) * Math.PI / 2;
      gapLabel.set(.33 * Math.cos(gapAngle), .33 * Math.sin(gapAngle), COMM_Z + .27);
      contacts(model.angle, contact !== 0);
      setBattery(s.polarity);
      if (s.playing && current) phase = (phase + dt * s.speed * current * .25) % 1;
      flow.update(phase, current, s.current);
      for (let i = 0; i < cables.length; i++) {
        const cable = cables[i];
        cable.mesh.material = (i === 0) === (s.polarity > 0) ? models.colors.cablePositive : models.colors.cableNegative;
        cable.flow.update(Math.abs(phase) * 4 + .2, current ? s.polarity : 0, s.current);
      }
      magnetLeft(s.magnet > 0 ? 'N' : 'S');
      magnetRight(s.magnet > 0 ? 'S' : 'N');
      field.update(s.field, () => evaluation.field);
      const forceVisible = s.force && current !== 0;
      leftArrow.group.visible = rightArrow.group.visible = forceVisible;
      if (forceVisible) {
        rightArrow.update(evaluation.right, direction.copy(evaluation.forceRight).normalize(), 1.10);
        leftArrow.update(evaluation.left, direction.copy(evaluation.forceLeft).normalize(), 1.10);
      }
      return s.playing && (Math.abs(model.velocity) > .0001 || Math.abs(evaluation.axisTorque * .69) > .15 || (current !== 0 && s.current));
    },
  };
}

const sceneFactories = { straight, loop, force, motor };

export function makeExperiment(key, models) {
  const root = new THREE.Group();
  return { root, ...sceneFactories[key](models, root) };
}
