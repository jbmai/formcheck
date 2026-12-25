import {
  toPoint,
  calculateAngle,
} from './geometry.js'

const jointIds = {
  left: {
    shoulder: 11,
    elbow: 13,
    wrist: 15,
    hip: 23,
    knee: 25,
    ankle: 27,
    heel: 29,
    toe: 31,
  },

  right: {
    shoulder: 12,
    elbow: 14,
    wrist: 16,
    hip: 24,
    knee: 26,
    ankle: 28,
    heel: 30,
    toe: 32,
  },
}

function getPoint(pose, side, joint, dimensions) {
  const index = jointIds[side]?.[joint]

  if (index === undefined) return null

  return toPoint(
    pose?.[index],
    dimensions,
  )
}

function measureAngle(
  pose,
  side,
  dimensions,
  joints,
) {
  const points = joints.map(joint =>
    getPoint(
      pose,
      side,
      joint,
      dimensions,
    ),
  )

  return calculateAngle(...points)
}

export const arms = {
  elbowAngle(pose, side, dimensions) {
    return measureAngle(
      pose,
      side,
      dimensions,
      ['shoulder', 'elbow', 'wrist'],
    )
  },
}

export const shoulders = {
  upperArmAngle(pose, side, dimensions) {
    return measureAngle(
      pose,
      side,
      dimensions,
      ['elbow', 'shoulder', 'hip'],
    )
  },

  // Front-view measurements without using hips.
  pressPosition(pose, side, dimensions) {
    const left = getPoint(
      pose,
      'left',
      'shoulder',
      dimensions,
    )

    const right = getPoint(
      pose,
      'right',
      'shoulder',
      dimensions,
    )

    const shoulder = getPoint(
      pose,
      side,
      'shoulder',
      dimensions,
    )

    const elbow = getPoint(
      pose,
      side,
      'elbow',
      dimensions,
    )

    const wrist = getPoint(
      pose,
      side,
      'wrist',
      dimensions,
    )

    if (
      ![
        left,
        right,
        shoulder,
        elbow,
        wrist,
      ].every(Boolean)
    ) {
      return null
    }

    const dx = right.x - left.x
    const dy = right.y - left.y

    const span = Math.hypot(dx, dy)

    if (
      span < 24 ||
      Math.abs(dx) / span < 0.5
    ) {
      return null
    }

    let upX = dy / span
    let upY = -dx / span

    if (upY > 0) {
      upX *= -1
      upY *= -1
    }

    const upper = Math.hypot(
      elbow.x - shoulder.x,
      elbow.y - shoulder.y,
    )

    const forearm = Math.hypot(
      wrist.x - elbow.x,
      wrist.y - elbow.y,
    )

    if (
      Math.min(upper, forearm) <
      Math.max(8, span * 0.1)
    ) {
      return null
    }

    const height = point =>
      (
        (point.x - shoulder.x) * upX +
        (point.y - shoulder.y) * upY
      ) / span

    const centerX = (left.x + right.x) / 2
    const centerY = (left.y + right.y) / 2

    const shoulderDirection =
      (
        (shoulder.x - centerX) * dx +
        (shoulder.y - centerY) * dy
      ) >= 0
        ? 1
        : -1

    const outwardX =
      (dx / span) * shoulderDirection

    const outwardY =
      (dy / span) * shoulderDirection

    return {
      readable: true,

      // Visible sideways distance from the shoulder.
      // This does not measure forward/backward depth.
      elbowOutward:
        (
          (elbow.x - shoulder.x) * outwardX +
          (elbow.y - shoulder.y) * outwardY
        ) / span,

      wristHeight: height(wrist),
      elbowHeight: height(elbow),

      straightness: Math.min(
        1,
        Math.hypot(
          wrist.x - shoulder.x,
          wrist.y - shoulder.y,
        ) / (upper + forearm),
      ),
    }
  },
}

export const legs = {
  kneeAngle(pose, side, dimensions) {
    return measureAngle(
      pose,
      side,
      dimensions,
      ['hip', 'knee', 'ankle'],
    )
  },
}

export const hips = {
  hipAngle(pose, side, dimensions) {
    return measureAngle(
      pose,
      side,
      dimensions,
      ['shoulder', 'hip', 'knee'],
    )
  },
}

export const core = {
  bodyAlignmentAngle(pose, side, dimensions) {
    return measureAngle(
      pose,
      side,
      dimensions,
      ['shoulder', 'hip', 'ankle'],
    )
  },

  trunkThighAngle(pose, side, dimensions) {
    return hips.hipAngle(
      pose,
      side,
      dimensions,
    )
  },
}

export const ankles = {
  lowerLegFootAngle(pose, side, dimensions) {
    return measureAngle(
      pose,
      side,
      dimensions,
      ['knee', 'ankle', 'toe'],
    )
  },
}