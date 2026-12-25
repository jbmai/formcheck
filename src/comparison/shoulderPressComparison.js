// Results cover visible movement checks, not complete exercise form.
// Numeric thresholds are app tolerances, not universal standards.

export const SHOULDER_PRESS_CONFIG = {
  id: 'press',
  title: 'Shoulder press · visible movement checks',
  view: 'front',
  primary: 'elbow',
  support: [],

  startRange: [65, 110],
  topPass: 160,

  // Position thresholds use shoulder-width units, not degrees.
  topWristHeight: 0.60,
  topElbowHeight: 0.05,

  startHoldMs: 500,
  startSpread: 8,
  startTravel: 10,
  minimumTravel: 25,

  reversal: 10,
  confirmMs: 150,

  returnTolerance: 15,
  returnElbowHeight: 0.25,
  returnWristHeight: 0.35,

  maxGapMs: 500,
  maxRepMs: 30000,

  setup:
    'Hold the weights near shoulder level, with bent elbows and wrists above elbows.',
}

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}

const angleValid = (value) =>
  Number.isFinite(value) &&
  value >= 0 &&
  value <= 180

const positionValid = (position) =>
  position?.readable === true &&
  Number.isFinite(position.wristHeight) &&
  Number.isFinite(position.elbowHeight)

const inside = (value, range) =>
  value >= range[0] && value <= range[1]

function positionMedian(samples) {
  if (
    !samples.length ||
    !samples.every((sample) => positionValid(sample.position))
  ) {
    return null
  }

  return {
    readable: true,

    wristHeight: median(
      samples.map((sample) => sample.position.wristHeight),
    ),

    elbowHeight: median(
      samples.map((sample) => sample.position.elbowHeight),
    ),
  }
}

function startingPosition(position) {
  return (
    positionValid(position) &&
    position.wristHeight - position.elbowHeight >= 0.20 &&
    position.wristHeight >= -0.15 &&
    position.wristHeight <= 1.50 &&
    position.elbowHeight >= -0.90 &&
    position.elbowHeight <= 0.45
  )
}

// Diagnostic only. The existing depth measurement does not establish
// an exact horizontal forward elbow-flare angle.
function armPathNote(samples) {
  const readable = samples.filter(
    (sample) =>
      sample.direction?.readable === true &&
      Number.isFinite(sample.direction.planeAngle),
  )

  return (
    readable.length >= 5 &&
    readable.length >= samples.length * 0.8
  )
    ? 'Arm path not scored: estimated depth does not verify the selected scapular plane.'
    : 'Arm path not assessed: depth estimates were unavailable or inconsistent.'
}

export class ShoulderPressAnalyzer {
  constructor(config = SHOULDER_PRESS_CONFIG) {
    this.config = config
    this.reset()
  }

  reset() {
    this.records = []
    this.unassessed = 0
    this.clear(this.config.setup)
  }

  clear(message) {
    this.phase = 'wait'
    this.message = message

    this.lastTime = null
    this.filter = []
    this.startSamples = []

    this.baseline = null
    this.baselinePosition = null
    this.cycle = null

    this.turnSince = null
    this.bottomSince = null
    this.nextLiftSince = null
  }

  interrupt(
    message = 'Measurement paused. Hold your starting position again.',
  ) {
    if (
      this.cycle &&
      this.cycle.peak.elbow - this.cycle.start.elbow >=
        this.config.minimumTravel
    ) {
      this.unassessed += 1
    }

    // Previously completed results remain.
    this.clear(message)
  }

  begin(sample, actualStart = null) {
    this.phase = 'lift'

    this.cycle = {
      start: actualStart ?? {
        elbow: this.baseline,
        position: this.baselinePosition,
      },

      // Keep the original reference throughout the set.
      referenceElbow: this.baseline,
      referencePosition: this.baselinePosition,

      peak: sample,
      low: null,
      samples: [sample],
      startedAt: sample.time,
    }

    this.turnSince = null
    this.bottomSince = null
    this.nextLiftSince = null

    this.message = 'Press overhead, then lower with control.'
  }

  returnReached(sample) {
    const cycle = this.cycle
    const rules = this.config

    return (
      positionValid(sample.position) &&
      positionValid(cycle.referencePosition) &&

      sample.elbow <=
        cycle.referenceElbow + rules.returnTolerance &&

      sample.position.elbowHeight <=
        cycle.referencePosition.elbowHeight +
          rules.returnElbowHeight &&

      sample.position.wristHeight <=
        cycle.referencePosition.wristHeight +
          rules.returnWristHeight
    )
  }

  complete(returnSample) {
    const cycle = this.cycle
    const rules = this.config

    const top = cycle.samples.filter(
      (sample) => sample.elbow >= cycle.peak.elbow - 8,
    )

    const endpoint = positionMedian(top)

    // Missing measurements do not create a scored result.
    if (
      !endpoint ||
      !positionValid(returnSample.position)
    ) {
      this.interrupt(
        'Measurement paused. Keep both shoulders, elbows and wrists visible.',
      )

      return
    }

    const topAngle = median(
      top.map((sample) => sample.elbow),
    )

    const issues = []

    // Deterministic extension check.
    if (topAngle < rules.topPass) {
      issues.push(
        'Extend your elbows farther overhead, within your comfortable range.',
      )
    }

    // Deterministic overhead-position check.
    if (
      endpoint.wristHeight < rules.topWristHeight ||
      endpoint.elbowHeight < rules.topElbowHeight
    ) {
      issues.push('Press overhead before lowering.')
    }

    // Deterministic return check.
    const shortenedReturn =
      !this.returnReached(returnSample)

    if (shortenedReturn) {
      issues.push(
        'Lower closer to your recorded starting position.',
      )
    }

    if (
      cycle.start.elbow >
      cycle.referenceElbow + rules.returnTolerance
    ) {
      issues.push(
        'Begin the next press from your recorded lowered position.',
      )
    }

    // Exactly two possible scored outcomes.
    const status = issues.length
      ? 'adjust'
      : 'met'

    this.records.push({
      number: this.records.length + 1,
      status,

      cameraLabel:
        status === 'met'
          ? 'Correct form'
          : 'Incorrect form',

      cameraReason: '',

      cues: issues.length
        ? issues
        : ['Visible press and return checks met.'],

      armPath: armPathNote(cycle.samples),

      angles: {
        start: cycle.start.elbow,
        peak: topAngle,
        returned: returnSample.elbow,
      },

      endpoint,
      shortenedReturn,
    })

    this.phase = 'ready'
    this.cycle = null

    this.turnSince = null
    this.bottomSince = null
    this.nextLiftSince = null

    this.message = 'Ready for the next press.'
  }

  finish() {
    if (
      this.phase === 'return' &&
      this.cycle?.low &&
      this.cycle.peak.elbow - this.cycle.low.elbow >=
        this.config.minimumTravel
    ) {
      this.complete(this.cycle.low)
    } else {
      this.interrupt(
        'Set finished. An unfinished movement was not scored.',
      )
    }
  }

  update(values, now) {
    const rules = this.config

    if (
      !Number.isFinite(now) ||
      (
        this.lastTime !== null &&
        now <= this.lastTime
      )
    ) {
      return
    }

    if (
      this.lastTime !== null &&
      now - this.lastTime > rules.maxGapMs
    ) {
      this.interrupt()
    }

    this.lastTime = now

    // Check actual required measurements, not whether the
    // measured movement meets the exercise target.
    if (
      !angleValid(values?.elbow) ||
      !positionValid(values?.pressPosition)
    ) {
      this.interrupt(
        'Measurement paused. Keep both shoulders, elbows and wrists visible.',
      )

      return
    }

    this.filter.push({
      elbow: values.elbow,
      position: values.pressPosition,
      direction: values.pressDirection,
    })

    if (this.filter.length > 3) {
      this.filter.shift()
    }

    if (this.filter.length < 3) return

    const sample = {
      elbow: median(
        this.filter.map((entry) => entry.elbow),
      ),

      position: positionMedian(this.filter),
      direction: values.pressDirection,
      time: now,
    }

    // WAIT
    if (this.phase === 'wait') {
      if (
        !inside(sample.elbow, rules.startRange) ||
        !startingPosition(sample.position)
      ) {
        this.startSamples = []
        this.message = rules.setup
        return
      }

      this.startSamples.push(sample)

      const angles = this.startSamples.map(
        (entry) => entry.elbow,
      )

      if (
        Math.max(...angles) - Math.min(...angles) >
        rules.startSpread
      ) {
        this.startSamples = [sample]
      }

      this.message = 'Hold this starting position briefly.'

      if (
        now - this.startSamples[0].time >=
        rules.startHoldMs
      ) {
        this.baseline = median(
          this.startSamples.map((entry) => entry.elbow),
        )

        this.baselinePosition =
          positionMedian(this.startSamples)

        this.startSamples = []
        this.phase = 'ready'

        this.message =
          'Starting position recorded. Press when ready.'
      }

      return
    }

    // READY
    if (this.phase === 'ready') {
      if (
        sample.elbow >=
        this.baseline + rules.startTravel
      ) {
        this.begin(sample)
      }

      return
    }

    const cycle = this.cycle
    cycle.samples.push(sample)

    if (
      now - cycle.startedAt > rules.maxRepMs ||
      cycle.samples.length > 3000
    ) {
      this.interrupt(
        'Movement timed out. Hold your starting position again.',
      )

      return
    }

    // LIFT
    if (this.phase === 'lift') {
      if (sample.elbow >= cycle.peak.elbow) {
        cycle.peak = sample
      }

      const reversing =
        cycle.peak.elbow - cycle.start.elbow >=
          rules.minimumTravel &&
        cycle.peak.elbow - sample.elbow >=
          rules.reversal

      if (reversing) {
        this.turnSince ??= now

        if (
          now - this.turnSince >=
          rules.confirmMs
        ) {
          this.phase = 'return'
          cycle.low = sample

          this.message =
            'Lower toward your recorded starting position.'
        }
      } else {
        this.turnSince = null
      }

      return
    }

    // RETURN
    if (sample.elbow <= cycle.low.elbow) {
      cycle.low = sample
    }

    if (this.returnReached(sample)) {
      this.bottomSince ??= now

      if (
        now - this.bottomSince >=
        rules.confirmMs
      ) {
        this.complete(sample)
        return
      }
    } else {
      this.bottomSince = null
    }

    // A new press after a clear descent completes the previous
    // cycle, including a shortened return.
    if (
      sample.elbow - cycle.low.elbow >=
      rules.reversal
    ) {
      this.nextLiftSince ??= now

      if (
        now - this.nextLiftSince >= rules.confirmMs &&
        cycle.peak.elbow - cycle.low.elbow >=
          rules.minimumTravel
      ) {
        const nextStart = cycle.low

        this.complete(nextStart)
        this.begin(sample, nextStart)
      }
    } else {
      this.nextLiftSince = null
    }
  }
}

export function createShoulderPressComparison(anchor) {
  const panel = document.createElement('section')

  panel.className = 'panel'
  panel.hidden = true

  panel.innerHTML = `
    <h2>Shoulder press · visible movement checks</h2>

    <p>
      Start near shoulder level with bent elbows and wrists
      above elbows. Press overhead, then lower to your
      recorded starting position. Keep a comfortable,
      slightly forward elbow position.
    </p>

    <p class="muted">
      Both shoulders, elbows and wrists are required;
      hips are not required.

      Results cover visible elbow movement and
      overhead/return positions only.

      Arm path, bench angle, wrist alignment and back arch
      are not scored.

      A passed result is not a complete form assessment.
    </p>

    <p class="muted">
      Camera tolerances: starting elbow 65–110°;
      top elbow ≥160° with visible overhead position.

      Every scored rep is correct or incorrect.
      Missing measurements pause tracking;
      unfinished reps are not scored.

      Do not force your joints to meet these software settings.
    </p>

    <div data-sides></div>

    <button type="button" data-finish>
      Finish set
    </button>

    <button type="button" data-reset>
      Reset / restart set
    </button>

    <details>
      <summary>Measurement details</summary>
      <p data-debug></p>
    </details>
  `

  anchor.after(panel)

  const container = panel.querySelector('[data-sides]')
  const finishButton = panel.querySelector('[data-finish]')
  const resetButton = panel.querySelector('[data-reset]')
  const debug = panel.querySelector('[data-debug]')

  let entries = []
  let ended = false

  function render() {
    finishButton.disabled =
      ended ||
      !entries.some(
        (entry) =>
          entry.analyzer.records.length ||
          entry.analyzer.cycle,
      )

    for (const entry of entries) {
      const analyzer = entry.analyzer

      entry.message.textContent = ended
        ? 'Set finished.'
        : analyzer.message

      const count = (status) =>
        analyzer.records.filter(
          (record) => record.status === status,
        ).length

      entry.counts.textContent =
        `Completed: ${analyzer.records.length} · ` +
        `Correct form: ${count('met')} · ` +
        `Incorrect form: ${count('adjust')} · ` +
        `Unscored attempts: ${analyzer.unassessed}`

      if (
        entry.records === analyzer.records &&
        entry.history.children.length ===
          analyzer.records.length
      ) {
        continue
      }

      entry.history.replaceChildren()

      for (const record of analyzer.records) {
        const item = document.createElement('li')
        const label = `${record.cameraLabel}.`

        item.dataset.cameraLabel = record.cameraLabel
        item.dataset.cameraReason = record.cameraReason

        item.textContent =
          `Rep ${record.number}: ${label} ` +
          record.cues.join(' ')

        entry.history.append(item)
      }

      entry.records = analyzer.records
    }

    debug.textContent = entries
      .map((entry) => {
        const record = entry.analyzer.records.at(-1)

        if (!record) {
          return `${entry.side}: ${entry.analyzer.phase}`
        }

        return (
          `${entry.side}: ` +
          `start ${Math.round(record.angles.start)}°, ` +
          `top ${Math.round(record.angles.peak)}°, ` +
          `return ${Math.round(record.angles.returned)}°. ` +
          record.armPath
        )
      })
      .join(' | ')
  }

  function reset() {
    ended = false

    entries.forEach((entry) =>
      entry.analyzer.reset(),
    )

    render()
  }

  function finish() {
    entries.forEach((entry) =>
      entry.analyzer.finish(),
    )

    ended = true
    render()
  }

  finishButton.addEventListener('click', finish)
  resetButton.addEventListener('click', reset)

  return {
    configure(exerciseId) {
      panel.hidden = exerciseId !== 'press'
      ended = false
      entries = []

      container.replaceChildren()

      if (panel.hidden) return

      for (const side of ['left', 'right']) {
        const box = document.createElement('section')
        box.dataset.side = side

        const heading = document.createElement('h3')
        heading.textContent =
          side === 'left' ? 'Left side' : 'Right side'

        const message = document.createElement('p')
        message.dataset.message = ''

        const counts = document.createElement('p')
        const history = document.createElement('ol')

        box.append(heading, message, counts, history)
        container.append(box)

        entries.push({
          side,
          analyzer: new ShoulderPressAnalyzer(),
          message,
          counts,
          history,
          records: null,
        })
      }

      render()
    },

    update(valuesBySide, now) {
      if (panel.hidden || ended) return

      entries.forEach((entry) =>
        entry.analyzer.update(
          valuesBySide?.[entry.side],
          now,
        ),
      )

      render()
    },

    interrupt() {
      if (panel.hidden || ended) return

      entries.forEach((entry) =>
        entry.analyzer.interrupt(),
      )

      render()
    },

    dispose() {
      finishButton.removeEventListener('click', finish)
      resetButton.removeEventListener('click', reset)
      panel.remove()
    },
  }
}