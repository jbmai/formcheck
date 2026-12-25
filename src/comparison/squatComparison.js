// Side-view knee-angle checks.
//
// These are app tolerances, not a complete assessment
// of squat form or a universal depth prescription.

export const CONFIG = {
  id: 'squat',
  title: 'Squat',
  view: 'side',
  primary: 'knee',
  direction: -1,
  support: [],

  startRange: [155, 180],
  peakRange: [70, 90],

  startTravel: 10,
  minimumTravel: 15,
  reversal: 8,

  maxGapMs: 500,

  startCue:
    'Stand in the extended-knee starting position.',

  setup:
    'Use a side view. Keep the selected-side hip, knee and ankle visible.',
}

const valid = (value) =>
  Number.isFinite(value) &&
  value >= 0 &&
  value <= 180

const within = (value, range) =>
  value >= range[0] &&
  value <= range[1]

const median = (values) =>
  [...values]
    .sort((a, b) => a - b)[
      Math.floor(values.length / 2)
    ]

export class SquatAnalyzer {
  constructor(config = CONFIG) {
    this.config = config
    this.reset()
  }

  reset() {
    this.records = []
    this.unscored = 0
    this.clear(this.config.setup)
  }

  clear(message) {
    this.phase = 'wait'
    this.message = message

    this.filter = []
    this.lastTime = null

    this.start = null
    this.cycle = null
  }

  interrupt(
    message =
      'Measurement paused. Return to the starting position.',
  ) {
    if (
      this.cycle &&
      this.cycle.start - this.cycle.minimum >=
        this.config.minimumTravel
    ) {
      this.unscored += 1
    }

    // Completed results remain.
    this.clear(message)
  }

  begin(knee, start = this.start) {
    this.phase = 'descending'

    this.cycle = {
      start,
      minimum: knee,
      returned: null,
      samples: [start, knee],
    }

    this.message =
      'Bend your knees to descend, then stand back up.'
  }

  complete(returned) {
    const cycle = this.cycle
    const rules = this.config

    // Use the median of up to five lowest filtered measurements.
    // One isolated low measurement does not define scored depth.
    const bottomSamples = [...cycle.samples]
      .sort((a, b) => a - b)
      .slice(0, 5)

    const bottom = median(bottomSamples)

    const issues = []

    if (!within(cycle.start, rules.startRange)) {
      issues.push(
        'Begin with your knees extended.',
      )
    }

    // Larger knee angle means less knee bending.
    if (bottom > rules.peakRange[1]) {
      issues.push(
        'Insufficient depth for the configured target. Descend farther within your comfortable range.',
      )
    }

    if (bottom < rules.peakRange[0]) {
      issues.push(
        'Your measured depth went below the configured range for this variation.',
      )
    }

    if (!within(returned, rules.startRange)) {
      issues.push(
        'Stand back up to the starting position before the next squat.',
      )
    }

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
        : ['The measured depth and return checks were met.'],

      angles: {
        start: cycle.start,
        bottom,
        returned,
      },
    })

    this.cycle = null
    this.start = returned
    this.phase = 'ready'

    this.message = 'Ready for the next squat.'
  }

  finish() {
    if (
      this.phase === 'ascending' &&
      this.cycle?.returned !== null &&
      this.cycle.returned - this.cycle.minimum >=
        this.config.minimumTravel
    ) {
      this.complete(this.cycle.returned)
    } else {
      this.interrupt(
        'Set finished. An unfinished movement was not scored.',
      )
    }
  }

  update(values, now) {
    if (
      !Number.isFinite(now) ||
      (
        this.lastTime !== null &&
        now <= this.lastTime
      )
    ) {
      return
    }

    // Tracking continuity safeguard, not tempo scoring.
    if (
      this.lastTime !== null &&
      now - this.lastTime > this.config.maxGapMs
    ) {
      this.interrupt()
    }

    this.lastTime = now

    if (!valid(values?.knee)) {
      this.interrupt()
      return
    }

    this.filter.push(values.knee)

    if (this.filter.length > 3) {
      this.filter.shift()
    }

    if (this.filter.length < 3) return

    const knee = median(this.filter)
    const rules = this.config

    // WAIT
    if (this.phase === 'wait') {
      if (!within(knee, rules.startRange)) {
        this.message =
          'Stand with your knees extended to begin.'

        return
      }

      this.start = knee
      this.phase = 'ready'
      this.message = 'Ready. Descend to begin.'
      return
    }

    // READY
    if (this.phase === 'ready') {
      if (
        this.start - knee >=
        rules.startTravel
      ) {
        this.begin(knee)
      } else if (
        within(knee, rules.startRange)
      ) {
        this.start = knee
      }

      return
    }

    const cycle = this.cycle
    cycle.samples.push(knee)

    // Memory safeguard.
    if (cycle.samples.length > 6000) {
      this.interrupt(
        'Tracking restarted. Stand in the starting position.',
      )

      return
    }

    // DESCENDING
    if (this.phase === 'descending') {
      cycle.minimum = Math.min(
        cycle.minimum,
        knee,
      )

      const enoughTravel =
        cycle.start - cycle.minimum >=
        rules.minimumTravel

      const reversingUpward =
        knee - cycle.minimum >=
        rules.reversal

      if (enoughTravel && reversingUpward) {
        this.phase = 'ascending'
        cycle.returned = knee

        this.message =
          'Stand back up to complete the squat.'
      }

      return
    }

    // ASCENDING
    cycle.returned = Math.max(
      cycle.returned,
      knee,
    )

    if (within(knee, rules.startRange)) {
      this.complete(knee)
      return
    }

    // A new descent closes the previous cycle,
    // even if the user did not fully stand back up.
    const enoughReturn =
      cycle.returned - cycle.minimum >=
      rules.minimumTravel

    const nextDescent =
      cycle.returned - knee >=
      rules.reversal

    if (enoughReturn && nextDescent) {
      const nextStart = cycle.returned

      this.complete(nextStart)
      this.begin(knee, nextStart)
    }
  }
}

export function createSquatComparison(anchor) {
  const panel = document.createElement('section')

  panel.className = 'panel'
  panel.hidden = true

  panel.innerHTML = `
    <h2>Squat feedback</h2>

    <p>
      Use a side view. Start standing, descend,
      then stand back up.

      Measured points: hip → knee → ankle
      on your selected side.
    </p>

    <p class="muted">
      This profile accepts a bottom knee angle of 70–100°
      and a standing/return angle of 155–180°.

      A bottom angle above 90° fails the depth check.

      These are software settings;
      do not force your movement to meet them.
    </p>

    <section data-side="left">
      <h3 data-heading></h3>
      <p data-message></p>
      <p data-count></p>
      <ol data-history></ol>
    </section>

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

    <p class="muted">
      Correct form means the measured knee-angle checks passed.

      Hip-crease height relative to the knee, knee tracking inward,
      spinal posture and overall squat suitability are not assessed.

      Missing tracking leaves the unfinished attempt unscored.
    </p>
  `

  anchor.after(panel)

  const analyzer = new SquatAnalyzer()

  const section = panel.querySelector('[data-side]')
  const heading = panel.querySelector('[data-heading]')
  const message = panel.querySelector('[data-message]')
  const count = panel.querySelector('[data-count]')
  const history = panel.querySelector('[data-history]')
  const debug = panel.querySelector('[data-debug]')
  const finishButton = panel.querySelector('[data-finish]')
  const resetButton = panel.querySelector('[data-reset]')

  let ended = false
  let shownRecords = null

  function render() {
    message.textContent = ended
      ? 'Set finished.'
      : analyzer.message

    const correct = analyzer.records.filter(
      (record) => record.status === 'met',
    ).length

    count.textContent =
      `Completed: ${analyzer.records.length} · ` +
      `Correct form: ${correct} · ` +
      `Incorrect form: ${analyzer.records.length - correct} · ` +
      `Unscored attempts: ${analyzer.unscored}`

    finishButton.disabled =
      ended ||
      (
        !analyzer.records.length &&
        !analyzer.cycle
      )

    const last = analyzer.records.at(-1)

    debug.textContent = last
      ? (
          `Last rep: start ${Math.round(last.angles.start)}°, ` +
          `scored bottom ${Math.round(last.angles.bottom)}°, ` +
          `return ${Math.round(last.angles.returned)}°.`
        )
      : 'No completed rep yet.'

    if (
      shownRecords === analyzer.records &&
      history.children.length === analyzer.records.length
    ) {
      return
    }

    history.replaceChildren()

    for (const record of analyzer.records) {
      const item = document.createElement('li')

      item.dataset.cameraLabel = record.cameraLabel
      item.dataset.cameraReason = ''

      item.textContent =
        `Rep ${record.number}: ${record.cameraLabel}. ` +
        record.cues.join(' ')

      history.append(item)
    }

    shownRecords = analyzer.records
  }

  function reset() {
    ended = false
    analyzer.reset()
    render()
  }

  function finish() {
    analyzer.finish()
    ended = true
    render()
  }

  resetButton.addEventListener('click', reset)
  finishButton.addEventListener('click', finish)

  return {
    configure(exerciseId, side = 'left') {
      panel.hidden = exerciseId !== 'squat'

      section.dataset.side = side

      heading.textContent =
        side === 'left' ? 'Left side' : 'Right side'

      reset()
    },

    update(valuesBySide, now) {
      if (panel.hidden || ended) return

      analyzer.update(
        valuesBySide?.[section.dataset.side],
        now,
      )

      render()
    },

    interrupt() {
      if (!panel.hidden && !ended) {
        analyzer.interrupt()
        render()
      }
    },

    dispose() {
      resetButton.removeEventListener('click', reset)
      finishButton.removeEventListener('click', finish)
      panel.remove()
    },
  }
}