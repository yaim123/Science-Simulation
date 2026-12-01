import { RAD } from './physics.js';

export const COMPASS_BEARINGS = [-20, 160, 70, -110, 25, -155, 115, -65];
export const COMPASS_RADIUS = .49;
export const COMPASS_RING = 1.57;
export const COMPASS_MIN_DISTANCE = 1.07;
export const COMPASS_MAX_DISTANCE = 2.48;

const compassAt = (id, bearing, distance = COMPASS_RING) => ({ id, bearing, distance, rotation: 0 });

export function defaultCompassSettings() {
  return { compasses: [compassAt(1, COMPASS_BEARINGS[0]), compassAt(2, COMPASS_BEARINGS[1])], selectedCompass: 1 };
}

export function compassPosition({ bearing, distance }, out) {
  const angle = bearing * RAD;
  return out.set(distance * Math.cos(angle), 0, -distance * Math.sin(angle));
}

export function selectedCompass(settings) {
  return settings.compasses.find(({ id }) => id === settings.selectedCompass);
}

function hasSpace(compasses, candidate) {
  return compasses.every(({ id, bearing, distance }) => {
    if (id === candidate.id) return true;
    const angle = (bearing - candidate.bearing) * RAD;
    const gapSquared = distance ** 2 + candidate.distance ** 2 - 2 * distance * candidate.distance * Math.cos(angle);
    return gapSquared >= (2 * COMPASS_RADIUS + .05) ** 2;
  });
}

export function addCompass(settings) {
  const id = COMPASS_BEARINGS.findIndex((_, i) => settings.compasses.every((point) => point.id !== i + 1)) + 1;
  if (!id) return false;
  for (const distance of [COMPASS_RING, 2.04, COMPASS_MAX_DISTANCE]) {
    for (const bearing of COMPASS_BEARINGS) {
      const candidate = compassAt(id, bearing, distance);
      if (!hasSpace(settings.compasses, candidate)) continue;
      settings.compasses.push(candidate);
      settings.selectedCompass = id;
      settings.compass = true;
      return true;
    }
  }
  return false;
}

export function removeCompass(settings) {
  const index = settings.compasses.findIndex(({ id }) => id === settings.selectedCompass);
  if (index < 0) return;
  settings.compasses.splice(index, 1);
  settings.selectedCompass = settings.compasses[Math.min(index, settings.compasses.length - 1)]?.id ?? null;
}

export function adjustCompass(settings, key, value) {
  const compass = selectedCompass(settings);
  if (!compass) return false;
  if (key !== 'rotation' && !hasSpace(settings.compasses, { ...compass, [key]: value })) return false;
  compass[key] = value;
  return true;
}
