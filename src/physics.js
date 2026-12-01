import { Vector3 } from '../vendor/three.module.js';

export const UP = new Vector3(0, 1, 0);
export const X = new Vector3(1, 0, 0);
export const Z = new Vector3(0, 0, 1);
export const TAU = Math.PI * 2;
export const RAD = Math.PI / 180;
export const COMPASS_BACKGROUND = X;
export const MOTOR_AXIS = Z;
export const MOTOR_HALF_WIDTH = 1.40;
export const MOTOR_HALF_LENGTH = 1.24;
export const CONTACT_GAP = 0.083;
export const MOTOR_START = 18 * RAD;
export const WIRE_SWING_LIMIT = 13 * RAD;
export const wrap = (value, period = TAU) => ((value % period) + period) % period;

export function straightField(position, polarity, out = new Vector3()) {
  return out.crossVectors(UP, position).normalize().multiplyScalar(polarity);
}

export function loopField(radiusVector, tangent, polarity, out = new Vector3()) {
  return out.crossVectors(radiusVector, tangent).normalize().multiplyScalar(polarity);
}

export function wireForce(segment, field, current, out = new Vector3()) {
  return out.crossVectors(segment, field).multiplyScalar(current);
}

export function moveWireSwing(swing, forceAlongSwing, duration) {
  const magnetic = 2.55 * forceAlongSwing;
  const gravity = 14;
  const equilibrium = Math.atan2(magnetic, gravity);
  while (duration > 1e-8) {
    const dt = Math.min(duration, 1 / 240);
    duration -= dt;
    const acceleration = magnetic * Math.cos(swing.angle) - gravity * Math.sin(swing.angle) - 4.6 * swing.velocity;
    swing.velocity += acceleration * dt;
    swing.angle += swing.velocity * dt;
    if (Math.abs(swing.angle) > WIRE_SWING_LIMIT) {
      swing.angle = Math.sign(swing.angle) * WIRE_SWING_LIMIT;
      swing.velocity = 0;
    }
  }
  if (Math.abs(swing.angle - equilibrium) > .0003 || Math.abs(swing.velocity) > .001) return true;
  swing.angle = equilibrium;
  swing.velocity = 0;
  return false;
}

export function brushContact(angle) {
  const alignment = Math.cos(angle);
  return Math.abs(alignment) <= Math.sin(CONTACT_GAP) ? 0 : Math.sign(alignment);
}

export function motorCurrent(angle, settings) {
  if (!settings.power) return 0;
  return settings.polarity * (settings.commutation ? brushContact(angle) : 1);
}

export function commutatorPhase(angle, direction) {
  if (brushContact(angle) === 0) return 1;
  return (wrap(angle, Math.PI) - Math.PI / 2) * direction < 0 ? 0 : 2;
}

export function commutatorGapDegrees(angle) {
  return wrap(angle) < Math.PI ? 90 : 270;
}

export function createMotorGeometryState() {
  return {
    field: new Vector3(),
    right: new Vector3(),
    left: new Vector3(),
    forceRight: new Vector3(),
    forceLeft: new Vector3(),
    torque: new Vector3(),
    partialTorque: new Vector3(),
    current: 0,
    axisTorque: 0,
  };
}

const rightSegment = new Vector3(0, 0, 2 * MOTOR_HALF_LENGTH);

export function evaluateMotor(angle, settings, result) {
  result.current = motorCurrent(angle, settings);
  result.field.copy(X).multiplyScalar(settings.magnet);
  result.right.set(MOTOR_HALF_WIDTH, 0, 0).applyAxisAngle(MOTOR_AXIS, angle);
  result.left.copy(result.right).negate();
  wireForce(rightSegment, result.field, result.current, result.forceRight);
  result.forceLeft.copy(result.forceRight).negate();
  result.torque.crossVectors(result.right, result.forceRight);
  result.partialTorque.crossVectors(result.left, result.forceLeft);
  result.axisTorque = result.torque.add(result.partialTorque).dot(MOTOR_AXIS);
  return result;
}

export function newMotorState() {
  return { angle: MOTOR_START, velocity: 0 };
}

export function moveMotor(rotor, settings, duration, evaluation) {
  while (duration > 1e-8) {
    const dt = Math.min(duration, 1 / 240);
    duration -= dt;
    evaluateMotor(rotor.angle, settings, evaluation);
    const drive = evaluation.axisTorque * 0.69;
    const speed = rotor.velocity + (drive - 0.94 * rotor.velocity) * dt;
    rotor.velocity = Math.sign(speed) * Math.max(0, Math.abs(speed) - 0.15 * dt);
    rotor.angle = wrap(rotor.angle + rotor.velocity * dt);
  }
}
