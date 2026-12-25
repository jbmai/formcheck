export const JOINT_IDS = {
  left: {
    shoulder: 11,
    elbow: 13,
    wrist: 15,
    hip: 23,
    knee: 25,
    ankle: 27,
    toe: 31,
  },

  right: {
    shoulder: 12,
    elbow: 14,
    wrist: 16,
    hip: 24,
    knee: 26,
    ankle: 28,
    toe: 32,
  },
}

export const ANGLE_JOINTS = {
  elbow: ['shoulder', 'elbow', 'wrist'],
  shoulder: ['elbow', 'shoulder', 'hip'],
  knee: ['hip', 'knee', 'ankle'],
  hip: ['shoulder', 'hip', 'knee'],
  alignment: ['shoulder', 'hip', 'ankle'],
  trunkThigh: ['shoulder', 'hip', 'knee'],
  ankle: ['knee', 'ankle', 'toe'],
}

export function isVisible(point, threshold = 0.6) {
  return Boolean(
    point &&
    Number.isFinite(point.x) &&
    Number.isFinite(point.y) &&
    Number.isFinite(point.visibility) &&
    point.visibility >= threshold &&
    point.x >= 0 &&
    point.x <= 1 &&
    point.y >= 0 &&
    point.y <= 1
  )
}

export function requiredPoints(measurementIds, sides) {
  const names = [
    ...new Set(
      measurementIds.flatMap(
        (id) => ANGLE_JOINTS[id] ?? [],
      ),
    ),
  ]

  return sides.flatMap((side) =>
    names.map((name) => ({
      id: JOINT_IDS[side][name],

      label:
        `${side} ` +
        `${name === 'toe' ? 'foot' : name}`,
    })),
  )
}

function descriptorFor(landmarks, required) {
  const region = required
    .map(({ id }) => landmarks[id])
    .filter((point) => isVisible(point, 0.35))

  // Initial selection does not require the exercise's three points.
  const points = region.length >= 2
    ? region
    : landmarks.filter(
        (point) => isVisible(point, 0.35),
      )

  if (points.length < 2) return null

  return {
    box: {
      left: Math.max(
        0,
        Math.min(...points.map((point) => point.x)) - 0.06,
      ),

      right: Math.min(
        1,
        Math.max(...points.map((point) => point.x)) + 0.06,
      ),

      top: Math.max(
        0,
        Math.min(...points.map((point) => point.y)) - 0.06,
      ),

      bottom: Math.min(
        1,
        Math.max(...points.map((point) => point.y)) + 0.06,
      ),
    },
  }
}

// Single-person mode, matching main.js numPoses: 1.
// This follows the sole detected pose, not a recognized identity.
export class PersonTracker {
  constructor(getRequiredPoints) {
    this.getRequiredPoints = getRequiredPoints
    this.reset()
  }

  reset() {
    this.people = []
    this.target = null

    this.lastUpdate = null
    this.lastSeen = null

    this.phase = 'setup'
    this.pauseReason = ''
    this.currentPerson = null
  }

  select(id, now) {
    const person = this.people.find(
      (candidate) => candidate.id === id,
    )

    if (
      !person ||
      this.lastUpdate === null ||
      !Number.isFinite(now) ||
      now < this.lastUpdate ||
      now - this.lastUpdate > 500
    ) {
      return false
    }

    // Lock first, even if required exercise points are missing.
    this.target = { id: 1 }
    this.phase = 'visibility'

    this.pauseReason =
      'Target locked. Checking the required exercise joints.'

    return true
  }

  update(poses, now) {
    if (
      !Number.isFinite(now) ||
      (
        this.lastUpdate !== null &&
        now <= this.lastUpdate
      )
    ) {
      return this.snapshot(this.currentPerson)
    }

    const gap = this.lastUpdate === null
      ? 0
      : now - this.lastUpdate

    this.lastUpdate = now

    const required = this.getRequiredPoints()

    this.people = []
    this.currentPerson = null

    // Retain the target lock during temporary detection loss.
    if (
      poses.length !== 1 ||
      !Array.isArray(poses[0])
    ) {
      this.phase = this.target
        ? 'paused'
        : 'setup'

      this.pauseReason = poses.length > 1
        ? 'More than one pose was returned. This setup requires single-person detection.'
        : 'The pose model returned no person landmarks. Adjust the camera framing or lighting.'

      return this.snapshot(null)
    }

    const landmarks = poses[0]

    const descriptor =
      descriptorFor(landmarks, required)

    const missing = required.filter(
      ({ id }) => !isVisible(landmarks[id]),
    )

    const person = {
      id: 1,
      landmarks,
      descriptor,
      missing,
      nearEdge: false,

      // Ready for selection, not necessarily measurement.
      ready: Boolean(descriptor),

      visible:
        required.length > 0 &&
        missing.length === 0,
    }

    if (descriptor) {
      this.people = [person]
    }

    if (!this.target) {
      this.phase = descriptor
        ? 'select'
        : 'setup'

      this.pauseReason = descriptor
        ? ''
        : 'Waiting for at least two detected landmarks to create the selection box.'

      return this.snapshot(null)
    }

    // Continue following the sole detected pose after locking.
    this.currentPerson = person
    this.lastSeen = now

    if (
      missing.length ||
      !required.length
    ) {
      this.phase = 'visibility'

      this.pauseReason = missing.length
        ? 'Cannot measure all 3 points.'
        : 'Required tracking points are not configured.'
    } else if (gap > 500) {
      this.phase = 'visibility'

      this.pauseReason =
        'Video frames were interrupted. Tracking is resuming.'
    } else {
      this.phase = 'tracking'
      this.pauseReason = ''
    }

    return this.snapshot(person)
  }

  snapshot(person) {
    return {
      phase: this.phase,
      locked: Boolean(this.target),

      people: this.people,
      person,

      pauseReason: this.pauseReason,

      // Draw available points even when others are missing.
      displayLandmarks:
        person?.landmarks ?? null,

      // Score only when all required points are measurable.
      landmarks:
        this.phase === 'tracking'
          ? person?.landmarks ?? null
          : null,
    }
  }
}