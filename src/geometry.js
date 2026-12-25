// Shared 2D geometry.
// Convert normalized image landmarks into video pixels
// before calculating angles to account for aspect ratio.

export function toPoint(landmark, dimensions) {
  if (
    !landmark ||
    !Number.isFinite(landmark.x) ||
    !Number.isFinite(landmark.y) ||
    !Number.isFinite(landmark.visibility) ||
    landmark.visibility < 0.6 ||
    landmark.x < 0 ||
    landmark.x > 1 ||
    landmark.y < 0 ||
    landmark.y > 1 ||
    !Number.isFinite(dimensions?.width) ||
    !Number.isFinite(dimensions?.height) ||
    dimensions.width <= 0 ||
    dimensions.height <= 0
  ) {
    return null
  }

  return {
    x: landmark.x * dimensions.width,
    y: landmark.y * dimensions.height,
  }
}

export function midpoint(a, b) {
  if (!a || !b) return null

  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
  }
}

// Calculate the interior angle at b.
// Returns degrees between 0 and 180,
// or null when the angle cannot be calculated.
export function calculateAngle(a, b, c) {
  if (!a || !b || !c) return null

  const abX = a.x - b.x
  const abY = a.y - b.y
  const cbX = c.x - b.x
  const cbY = c.y - b.y

  const denominator =
    Math.hypot(abX, abY) * Math.hypot(cbX, cbY)

  if (
    !Number.isFinite(denominator) ||
    denominator < 0.000001
  ) {
    return null
  }

  const cosine =
    (abX * cbX + abY * cbY) / denominator

  const clampedCosine = Math.max(-1, Math.min(1, cosine))

  return (
    Math.acos(clampedCosine) *
    180 / Math.PI
  )
}