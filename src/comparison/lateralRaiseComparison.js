// Conventional front-view dumbbell lateral raise.
// These references are PROTOTYPE settings,
// not accepted exercise-form standards.
export const LATERAL_REFERENCE = Object.freeze({
  startRange: Object.freeze([0, 30]),
  peakRange: Object.freeze([80, 110]),
  elbowStartRange: Object.freeze([150, 180]),
  elbowChangeMax: 15,
})

const D = Object.freeze({
  startHoldMs: 600,
  startSpread: 6,
  filterSize: 3,

  minimumTravel: 15,
  reversalDegrees: 8,
  reversalHoldMs: 180,
  returnHoldMs: 180,

  issueHoldMs: 180,
  shortGapMs: 250,

  maxRepMs: 30000,
  maxSamples: 12000,
})

const valid = (value) =>
  Number.isFinite(value) &&
  value >= 0 &&
  value <= 180

const within = (value, range) =>
  value >= range[0] && value <= range[1]

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}

export class LateralRaiseAnalyzer {
  constructor(reference = LATERAL_REFERENCE) {
    this.reference = reference
    this.reset()
  }

  reset() {
    this.records = []
    this.unassessed = 0

    this.clearCurrent(
      'Lower your arm beside your torso and hold briefly.',
    )
  }

  clearCurrent(message) {
    this.phase = 'wait'
    this.message = message

    this.lastInputTime = null
    this.lastPrimaryTime = null

    this.primaryAvailable = false
    this.elbowAvailable = false
    this.currentAngle = null

    this.filter = []
    this.startSamples = []
    this.samples = []

    this.start = null
    this.peak = null
    this.returnPeak = null

    this.returnSince = null
    this.reversalSince = null

    this.hasLift = false
    this.adjustStart = false
    this.primaryUncertain = false
    this.repStartedAt = null
  }

  interrupt(
    message =
      'Tracking interrupted. Return your arm to your side.',
  ) {
    if (this.hasLift || this.phase === 'end') {
      this.unassessed += 1
    }

    this.clearCurrent(message)

    return this.snapshot()
  }

  snapshot() {
    return {
      phase: this.phase,
      message: this.message,

      total: this.records.length,

      met: this.records.filter(
        (record) => record.status === 'met',
      ).length,

      needsWork: this.records.filter(
        (record) =>
          record.status === 'needs-adjustment',
      ).length,

      partial: this.records.filter(
        (record) => record.status === 'partial',
      ).length,

      unassessed: this.unassessed,
      records: this.records,

      primaryAvailable: this.primaryAvailable,
      elbowAvailable: this.elbowAvailable,

      currentAngle: this.currentAngle,
      peakAngle: this.peak?.shoulder ?? null,
    }
  }

  begin(sample) {
    this.phase = 'start'

    this.start = { ...sample }
    this.peak = { ...sample }
    this.samples = [{ ...sample }]

    this.hasLift = false
    this.adjustStart = true
    this.primaryUncertain = false
    this.repStartedAt = null

    this.returnPeak = null
    this.returnSince = null
    this.reversalSince = null

    this.message =
      'Ready. Raise your arm smoothly out to the side.'
  }

  sustained(samples, predicate) {
    let since = null
    let previous = null

    for (const sample of samples) {
      // Do not treat an unobserved gap as continuous evidence.
      if (
        previous !== null &&
        sample.time - previous > D.shortGapMs
      ) {
        since = null
      }

      if (predicate(sample)) {
        since ??= sample.time

        if (
          sample.time - since >=
          D.issueHoldMs
        ) {
          return true
        }
      } else {
        since = null
      }

      previous = sample.time
    }

    return false
  }

  complete(returnSample) {
    const r = this.reference

    const lifting = this.samples.filter(
      (sample) =>
        sample.time <= this.peak.time,
    )

    const issues = []
    const notes = []

    // Primary shoulder assessment.
    if (!this.primaryUncertain) {
      if (
        !within(
          this.start.shoulder,
          r.startRange,
        )
      ) {
        issues.push(
          'Begin with your arm lowered beside your torso.',
        )
      }

      if (
        this.peak.shoulder <
        r.peakRange[0]
      ) {
        issues.push(
          'Raise your upper arm closer to shoulder height, within your comfortable range.',
        )
      }

      const tooHigh = this.sustained(
        lifting,
        (sample) =>
          sample.shoulder >
          r.peakRange[1],
      )

      if (tooHigh) {
        issues.push(
          'Stop nearer shoulder height for this exercise variation.',
        )
      }
    } else {
      notes.push(
        'Some shoulder tracking was missing. The lifting range could not be fully assessed.',
      )
    }

    if (
      !within(
        returnSample.shoulder,
        r.startRange,
      )
    ) {
      issues.push(
        'Lower your arm closer to your side before the next raise.',
      )
    }

    // Supporting elbow assessment.
    // Missing wrist/elbow-angle data does not discard the rep.
    const elbowComplete =
      valid(this.start.elbow) &&
      lifting.every(
        (sample) => valid(sample.elbow),
      )

    if (elbowComplete) {
      if (
        !within(
          this.start.elbow,
          r.elbowStartRange,
        )
      ) {
        issues.push(
          'Set a comfortable, slight elbow bend before lifting.',
        )
      }

      const changed = this.sustained(
        lifting,
        (sample) =>
          Math.abs(
            sample.elbow - this.start.elbow,
          ) > r.elbowChangeMax,
      )

      if (changed) {
        issues.push(
          'Keep your elbow bend steadier while raising your arm.',
        )
      }
    } else {
      notes.push(
        'Elbow-bend check unavailable. Keep your wrist visible for a complete assessment.',
      )
    }

    const incomplete =
      this.primaryUncertain || !elbowComplete

    const status = issues.length
      ? 'needs-adjustment'
      : incomplete
        ? 'partial'
        : 'met'

    this.records.push({
      number: this.records.length + 1,
      status,

      cues: [
        ...issues,
        ...notes,

        ...(
          status === 'met'
            ? ['Keep the same controlled raise and return.']
            : []
        ),
      ],

      // Shown only in developer diagnostics if needed.
      angles: {
        start: this.start.shoulder,
        peak: this.peak.shoulder,
        returned: returnSample.shoulder,
      },
    })
  }

  update(shoulder, elbow, now) {
    if (
      !Number.isFinite(now) ||
      (
        this.lastInputTime !== null &&
        now <= this.lastInputTime
      )
    ) {
      return this.snapshot()
    }

    this.lastInputTime = now

    this.primaryAvailable = valid(shoulder)
    this.elbowAvailable = valid(elbow)

    this.currentAngle =
      this.primaryAvailable
        ? shoulder
        : null

    // A missing primary shoulder measurement pauses tracking.
    // No replacement angle is invented.
    if (!this.primaryAvailable) {
      this.filter = []
      this.returnSince = null
      this.reversalSince = null

      if (this.phase === 'wait') {
        this.startSamples = []

        this.message =
          'Shoulder measurement unavailable. Keep your elbow, shoulder and hip visible.'

        return this.snapshot()
      }

      this.primaryUncertain = true

      if (
        this.lastPrimaryTime === null ||
        now - this.lastPrimaryTime >
          D.shortGapMs
      ) {
        return this.interrupt(
          'Shoulder tracking was lost. This movement was not scored; return to the starting position.',
        )
      }

      this.message =
        'Shoulder tracking briefly unclear. Assessment paused.'

      return this.snapshot()
    }

    if (
      this.phase !== 'wait' &&
      this.lastPrimaryTime !== null &&
      now - this.lastPrimaryTime >
        D.shortGapMs
    ) {
      return this.interrupt(
        'Shoulder tracking paused too long. This movement was not scored.',
      )
    }

    this.lastPrimaryTime = now

    // Filter shoulder measurement spikes.
    this.filter.push(shoulder)

    if (this.filter.length > D.filterSize) {
      this.filter.shift()
    }

    if (this.filter.length < D.filterSize) {
      return this.snapshot()
    }

    const sample = {
      shoulder: median(this.filter),

      elbow: this.elbowAvailable
        ? elbow
        : null,

      time: now,
    }

    // WAIT
    if (this.phase === 'wait') {
      if (
        !within(
          sample.shoulder,
          this.reference.startRange,
        )
      ) {
        this.startSamples = []

        this.message =
          'Lower your arm beside your torso to start.'

        return this.snapshot()
      }

      this.startSamples.push(sample)

      const values = this.startSamples.map(
        (value) => value.shoulder,
      )

      if (
        Math.max(...values) -
          Math.min(...values) >
        D.startSpread
      ) {
        this.startSamples = [sample]
      }

      this.message = this.elbowAvailable
        ? 'Hold your arm down briefly.'
        : 'Hold your arm down. The elbow check is unavailable, but shoulder tracking can start.'

      if (
        now - this.startSamples[0].time >=
        D.startHoldMs
      ) {
        this.begin(sample)
        this.adjustStart = false
        this.startSamples = []
      }

      return this.snapshot()
    }

    const timedOut =
      this.repStartedAt !== null &&
      now - this.repStartedAt > D.maxRepMs

    if (
      timedOut ||
      this.samples.length >= D.maxSamples
    ) {
      return this.interrupt(
        'Movement timed out. Return your arm to your side.',
      )
    }

    // START: lifting.
    if (this.phase === 'start') {
      if (
        !this.hasLift &&
        this.adjustStart &&
        sample.shoulder < this.start.shoulder
      ) {
        this.start = { ...sample }
        this.peak = { ...sample }
        this.samples = [{ ...sample }]
      }

      this.samples.push(sample)

      if (
        sample.shoulder >=
        this.peak.shoulder
      ) {
        this.peak = { ...sample }
      }

      if (
        this.peak.shoulder -
          this.start.shoulder >=
        D.minimumTravel
      ) {
        if (!this.hasLift) {
          this.repStartedAt = now
        }

        this.hasLift = true
      }

      const reversing =
        this.hasLift &&
        sample.shoulder <=
          this.peak.shoulder -
          D.reversalDegrees

      if (reversing) {
        this.reversalSince ??= now

        if (
          now - this.reversalSince >=
          D.reversalHoldMs
        ) {
          this.phase = 'end'

          const returning = this.samples.filter(
            (value) =>
              value.time >= this.peak.time,
          )

          this.returnPeak = returning.reduce(
            (best, value) =>
              value.shoulder <= best.shoulder
                ? value
                : best,
            this.peak,
          )

          this.returnSince = null
          this.reversalSince = null
        }
      } else {
        this.reversalSince = null
      }

      this.message =
        this.phase === 'end'
          ? 'Lower with control to finish this rep.'
          : this.hasLift
            ? 'Raise your arm smoothly.'
            : 'Ready. Begin your next raise.'

      return this.snapshot()
    }

    // END: returning.
    this.samples.push(sample)

    if (
      sample.shoulder <=
      this.returnPeak.shoulder
    ) {
      this.returnPeak = { ...sample }
    }

    if (
      within(
        sample.shoulder,
        this.reference.startRange,
      )
    ) {
      this.returnSince ??= now

      if (
        now - this.returnSince >=
        D.returnHoldMs
      ) {
        this.complete(this.returnPeak)
        this.begin(this.returnPeak)

        return this.snapshot()
      }
    } else {
      this.returnSince = null
    }

    // Identify a shortened return when the next raise begins.
    const nextLift =
      this.peak.shoulder -
        this.returnPeak.shoulder >=
        D.minimumTravel &&
      sample.shoulder >=
        this.returnPeak.shoulder +
        D.reversalDegrees

    if (nextLift) {
      this.reversalSince ??= now

      if (
        now - this.reversalSince >=
        D.reversalHoldMs
      ) {
        const nextStart = {
          ...this.returnPeak,
        }

        const nextSamples = this.samples.filter(
          (value) =>
            value.time >= nextStart.time,
        )

        this.complete(nextStart)
        this.begin(nextStart)

        this.samples = nextSamples

        this.peak = nextSamples.reduce(
          (best, value) =>
            value.shoulder >= best.shoulder
              ? value
              : best,
          nextStart,
        )

        this.hasLift = true
        this.adjustStart = false
        this.repStartedAt = nextStart.time

        return this.snapshot()
      }
    } else {
      this.reversalSince = null
    }

    this.message =
      'Lower your arm with control to finish this rep.'

    return this.snapshot()
  }
}

export function createLateralRaiseComparison(anchor) {
  const analyzers = {
    left: new LateralRaiseAnalyzer(),
    right: new LateralRaiseAnalyzer(),
  }

  const panel = document.createElement('section')
  panel.className = 'panel'
  panel.hidden = true

  panel.innerHTML = `
    <h2>Lateral raise feedback · Front view</h2>

    <p class="muted">
      Each arm is tracked independently.
      Missing wrist data no longer discards shoulder movement.
      A partial result is not a full pass.
      Feedback uses prototype references,
      not accepted exercise standards.
    </p>

    <div data-left></div>
    <div data-right></div>

    <details>
      <summary>Tracking diagnostics</summary>
      <p data-debug-left></p>
      <p data-debug-right></p>
    </details>

    <button data-discard>
      Discard current movements
    </button>

    <button data-reset>
      Reset lateral-raise set
    </button>

    <p class="muted">
      Keep both elbows, shoulders and hips visible.
      Wrists enable the supporting elbow-bend check.
      Camera direction, shrugging, torso sway and
      forward/backward movement are not assessed.
      Do not force movement to meet prototype targets.
    </p>
  `

  anchor.after(panel)

  const displays = {}

  for (const side of ['left', 'right']) {
    const box = panel.querySelector(
      `[data-${side}]`,
    )

    const heading = document.createElement('h3')
    heading.textContent =
      side === 'left' ? 'Left arm' : 'Right arm'

    const message = document.createElement('p')
    const counts = document.createElement('p')
    const history = document.createElement('ol')

    box.append(
      heading,
      message,
      counts,
      history,
    )

    displays[side] = {
      message,
      counts,
      history,

      debug: panel.querySelector(
        `[data-debug-${side}]`,
      ),

      records: null,
    }
  }

  const resetButton =
    panel.querySelector('[data-reset]')

  const discardButton =
    panel.querySelector('[data-discard]')

  function render() {
    for (const side of ['left', 'right']) {
      const state = analyzers[side].snapshot()
      const display = displays[side]

      display.message.textContent =
        state.message

      display.counts.textContent =
        `Completed: ${state.total} · ` +
        `Met checks: ${state.met} · ` +
        `Needs adjustment: ${state.needsWork} · ` +
        `Partial: ${state.partial} · ` +
        `Unassessed attempts: ${state.unassessed}`

      const angle = (value) =>
        Number.isFinite(value)
          ? `${Math.round(value)}°`
          : 'unavailable'

      display.debug.textContent =
        `${side}: primary shoulder angle ` +
        `${angle(state.currentAngle)}; ` +
        `elbow-bend check ` +
        `${state.elbowAvailable ? 'available' : 'unavailable'}; ` +
        `detected peak ${angle(state.peakAngle)}; ` +
        `phase ${state.phase}.`

      const changed =
        display.records !== state.records ||
        display.history.children.length !==
          state.records.length

      if (changed) {
        display.history.replaceChildren()

        for (const record of state.records) {
          const item = document.createElement('li')

          const label =
            record.status === 'met'
              ? 'Met configured checks.'
              : record.status === 'partial'
                ? 'Partially assessed.'
                : 'Needs adjustment.'

          item.textContent =
            `Rep ${record.number}: ${label} ` +
            record.cues.join(' ')

          display.history.append(item)
        }

        display.records = state.records
      }
    }
  }

  function reset() {
    Object.values(analyzers).forEach(
      (analyzer) => analyzer.reset(),
    )

    render()
  }

  function discard() {
    Object.values(analyzers).forEach(
      (analyzer) =>
        analyzer.interrupt(
          'Movement discarded. Return your arm to your side.',
        ),
    )

    render()
  }

  resetButton.addEventListener('click', reset)
  discardButton.addEventListener('click', discard)

  render()

  return {
    configure(exerciseId) {
      panel.hidden = exerciseId !== 'lateral'
      reset()
    },

    update(valuesBySide, now) {
      if (panel.hidden) return

      for (const side of ['left', 'right']) {
        const values = valuesBySide?.[side]

        analyzers[side].update(
          values?.shoulder,
          values?.elbow,
          now,
        )
      }

      render()
    },

    interrupt() {
      Object.values(analyzers).forEach(
        (analyzer) => analyzer.interrupt(),
      )

      render()
    },

    dispose() {
      resetButton.removeEventListener('click', reset)
      discardButton.removeEventListener('click', discard)

      panel.remove()
    },
  }
}