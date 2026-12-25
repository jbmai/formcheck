export class PoseSmoother {
  constructor() {
    // Higher values give steadier drawing but more delay.
    this.smoothingMs = 140

    this.reset()
  }

  reset() {
    this.history = new Map()
    this.lastTime = null
  }

  median(values) {
    const sorted = [...values].sort(
      (a, b) => a - b,
    )

    const middle = Math.floor(
      sorted.length / 2,
    )

    return sorted.length % 2
      ? sorted[middle]
      : (
          sorted[middle - 1] +
          sorted[middle]
        ) / 2
  }

  update(landmarks, now) {
    if (!landmarks) return null

    const elapsed =
      this.lastTime === null
        ? 16
        : now - this.lastTime

    // Avoid blending with positions from an old interruption.
    if (
      elapsed <= 0 ||
      elapsed > 300
    ) {
      this.history.clear()
    }

    this.lastTime = now

    const dt = Math.max(
      1,
      Math.min(elapsed || 16, 300),
    )

    const alpha =
      1 - Math.exp(-dt / this.smoothingMs)

    return landmarks.map((point, index) => {
      const previous = this.history.get(index)

      // Hysteresis reduces blinking when confidence
      // fluctuates slightly.
      const visibilityThreshold = previous
        ? 0.4
        : 0.55

      const valid =
        point &&
        Number.isFinite(point.x) &&
        Number.isFinite(point.y) &&
        (point.visibility ?? 0) >= visibilityThreshold &&
        point.x >= 0 &&
        point.x <= 1 &&
        point.y >= 0 &&
        point.y <= 1

      if (!valid) {
        this.history.delete(index)

        return point
          ? {
              ...point,
              displayVisible: false,
            }
          : point
      }

      if (!previous) {
        this.history.set(index, {
          x: point.x,
          y: point.y,

          samplesX: [point.x],
          samplesY: [point.y],
        })

        return {
          ...point,
          displayVisible: true,
        }
      }

      const samplesX = [
        ...previous.samplesX,
        point.x,
      ].slice(-3)

      const samplesY = [
        ...previous.samplesY,
        point.y,
      ].slice(-3)

      // Reduce isolated detection spikes.
      const filteredX = this.median(samplesX)
      const filteredY = this.median(samplesY)

      // Smooth consistently rather than speeding up
      // in response to noisy changes.
      const x =
        previous.x +
        alpha * (filteredX - previous.x)

      const y =
        previous.y +
        alpha * (filteredY - previous.y)

      this.history.set(index, {
        x,
        y,
        samplesX,
        samplesY,
      })

      return {
        ...point,
        x,
        y,
        displayVisible: true,
      }
    })
  }
}