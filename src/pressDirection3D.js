import {
  JOINT_IDS,
  isVisible,
} from './personTracker.js'

const subtract = (a, b) => ({
  x: a.x - b.x,
  y: a.y - b.y,
  z: a.z - b.z,
})

const dot = (a, b) =>
  a.x * b.x +
  a.y * b.y +
  a.z * b.z

const length = vector =>
  Math.hypot(
    vector.x,
    vector.y,
    vector.z,
  )

const scale = (vector, amount) => ({
  x: vector.x * amount,
  y: vector.y * amount,
  z: vector.z * amount,
})

const cross = (a, b) => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
})

function unit(vector) {
  const magnitude = length(vector)

  return magnitude > 0.00001
    ? scale(vector, 1 / magnitude)
    : null
}

// Pair the selected image pose with world coordinates
// from the SAME detection result.
export function worldPoseForTarget(imagePose, results) {
  const index =
    results.landmarks?.indexOf(imagePose) ?? -1

  return index >= 0
    ? results.worldLandmarks?.[index] ?? null
    : null
}

export function measurePressDirection3D(
  imagePose,
  worldPose,
  side,
) {
  const ids = JOINT_IDS[side]

  if (!ids || !worldPose) return null

  const required = [
    11,
    12,
    ids.elbow,
    ids.wrist,
  ]

  for (const id of required) {
    const world = worldPose[id]

    if (
      !isVisible(imagePose?.[id]) ||
      !world ||
      ![
        world.x,
        world.y,
        world.z,
      ].every(Number.isFinite) ||
      (
        Number.isFinite(world.visibility) &&
        world.visibility < 0.6
      ) ||
      (
        Number.isFinite(world.presence) &&
        world.presence < 0.5
      )
    ) {
      return null
    }
  }

  const left = worldPose[11]
  const right = worldPose[12]

  const shoulder = worldPose[ids.shoulder]
  const elbow = worldPose[ids.elbow]
  const wrist = worldPose[ids.wrist]

  const across = subtract(right, left)
  const span = length(across)

  if (span < 0.00001) return null

  const lateral = unit(across)

  // Assumes a front-facing person and upright camera.
  // Reject a poorly oriented reference.
  if (
    Math.abs(lateral.z) > 0.65 ||
    Math.abs(lateral.y) > 0.65
  ) {
    return null
  }

  const cameraUp = {
    x: 0,
    y: -1,
    z: 0,
  }

  const up = unit(
    subtract(
      cameraUp,
      scale(
        lateral,
        dot(cameraUp, lateral),
      ),
    ),
  )

  if (!up) return null

  const normal = unit(
    cross(lateral, up),
  )

  if (!normal) return null

  const upper = subtract(
    elbow,
    shoulder,
  )

  const forearm = subtract(
    wrist,
    elbow,
  )

  const upperRatio =
    length(upper) / span

  const forearmRatio =
    length(forearm) / span

  // Broad degeneracy checks, not form standards.
  if (
    upperRatio < 0.2 ||
    upperRatio > 2.5 ||
    forearmRatio < 0.2 ||
    forearmRatio > 2.5
  ) {
    return null
  }

  const upperUnit = unit(upper)

  if (!upperUnit) return null

  const normalComponent = dot(
    upperUnit,
    normal,
  )

  const normalFraction = Math.min(
    1,
    Math.abs(normalComponent),
  )

  return {
    readable: true,

    source: 'mediapipe-world-estimate',

    planeAngle:
      Math.asin(normalFraction) *
      180 / Math.PI,

    normalComponent,
    upperRatio,
    forearmRatio,
  }
}