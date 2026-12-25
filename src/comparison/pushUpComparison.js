// App scoring tolerances for a standard floor push-up.
// A side view cannot verify elbow tuck, elbow flare
// or complete spinal posture.

export const CONFIG = {
  id: 'pushup',
  title: 'Push-up · tucked-elbow instructions',
  view: 'side',
  primary: 'elbow',
  direction: -1,

  startRange: [155, 180],
  peakRange: [40, 110],

  startTravel: 10,
  minimumTravel: 15,
  reversal: 8,

  maxGapMs: 500,

  setup:
    'Use a side view. Begin with arms extended. Keep elbows travelling backward near your torso.',

  startCue:
    'Begin in the extended-arm top position.',

  support: [
    {
      metric: 'alignment',
      allowedRange: [165, 180],

      missingCue:
        'Optional body alignment was not checked throughout this rep.',
    },
  ],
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

export class PushUpAnalyzer {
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
      'Measurement paused. Keep shoulder, elbow and wrist visible.',
  ) {
    if (
      this.cycle &&
      this.cycle.start.elbow - this.cycle.bottom.elbow >=
        this.config.minimumTravel
    ) {
      this.unscored += 1
    }

    // Preserve completed results.
    this.clear(message)
  }

  begin(sample, start = this.start) {
    this.phase = 'lowering'

    this.cycle = {
      start,
      bottom: sample,
      high: null,
      samples: [start, sample],
    }

    this.message =
      'Lower by bending your elbows. Keep them travelling backward near your torso.'
  }

  complete(returnSample) {
    const cycle = this.cycle
    const rules = this.config
    const issues = []

    if (!within(cycle.start.elbow, rules.startRange)) {
      issues.push(
        'Begin with your arms extended.',
      )
    }

    // Above 110°: insufficient elbow bending.
    if (cycle.bottom.elbow > rules.peakRange[1]) {
      issues.push(
        'Lower farther through your comfortable range.',
      )
    }

    // Below 40°: outside the selected comparison range.
    if (cycle.bottom.elbow < rules.peakRange[0]) {
      issues.push(
        'Stay within the configured depth for this push-up variation.',
      )
    }

    if (!within(returnSample.elbow, rules.startRange)) {
      issues.push(
        'Push back up to the extended-arm starting position.',
      )
    }

    // Optional alignment: shoulder → hip → ankle.
    // Check both lowering and pushing upward.
    const alignmentSamples = cycle.samples.filter(
      (sample) => valid(sample.alignment),
    )

    const alignmentRange =
      rules.support[0].allowedRange

    const alignmentFailed = alignmentSamples.some(
      (sample) =>
        !within(sample.alignment, alignmentRange),
    )

    if (alignmentFailed) {
      issues.push(
        'Keep your shoulder, hip and ankle closer to a straight line.',
      )
    }

    const alignmentChecked =
      alignmentSamples.length === cycle.samples.length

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
        : ['The measured push-up checks were met.'],

      alignmentChecked,

      coverageNote: alignmentChecked
        ? ''
        : 'Optional body alignment was not checked throughout this rep.',

      angles: {
        start: cycle.start.elbow,
        bottom: cycle.bottom.elbow,
        returned: returnSample.elbow,
      },
    })

    this.cycle = null
    this.start = returnSample
    this.phase = 'ready'

    this.message = 'Ready for the next push-up.'
  }

  finish() {
    if (
      this.phase === 'rising' &&
      this.cycle?.high &&
      this.cycle.high.elbow - this.cycle.bottom.elbow >=
        this.config.minimumTravel
    ) {
      // Close a clear final upward movement.
      // A shortened return is marked incorrect.
      this.complete(this.cycle.high)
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

    // Tracking safeguard, not exercise-tempo scoring.
    if (
      this.lastTime !== null &&
      now - this.lastTime > this.config.maxGapMs
    ) {
      this.interrupt()
    }

    this.lastTime = now

    if (!valid(values?.elbow)) {
      this.interrupt()
      return
    }

    this.filter.push({
      elbow: values.elbow,

      alignment: valid(values.alignment)
        ? values.alignment
        : null,
    })

    if (this.filter.length > 3) {
      this.filter.shift()
    }

    // Reduce single-frame spikes.
    if (this.filter.length < 3) return

    const sample = {
      elbow: median(
        this.filter.map((entry) => entry.elbow),
      ),

      alignment: this.filter.every(
        (entry) => valid(entry.alignment),
      )
        ? median(
            this.filter.map(
              (entry) => entry.alignment,
            ),
          )
        : null,
    }

    const rules = this.config

    // WAIT: establish the extended-arm top position.
    if (this.phase === 'wait') {
      if (!within(sample.elbow, rules.startRange)) {
        this.message =
          'Begin at the top with your arms extended.'

        return
      }

      this.start = sample
      this.phase = 'ready'
      this.message = 'Ready. Lower to begin.'
      return
    }

    // READY: wait for meaningful elbow bending.
    if (this.phase === 'ready') {
      if (
        this.start.elbow - sample.elbow >=
        rules.startTravel
      ) {
        this.begin(sample)
      } else if (
        within(sample.elbow, rules.startRange)
      ) {
        this.start = sample
      }

      return
    }

    const cycle = this.cycle
    cycle.samples.push(sample)

    // Memory safeguard.
    if (cycle.samples.length > 6000) {
      this.interrupt(
        'Tracking restarted. Return to the top position.',
      )

      return
    }

    // LOWERING: record the smallest elbow angle.
    if (this.phase === 'lowering') {
      if (sample.elbow <= cycle.bottom.elbow) {
        cycle.bottom = sample
      }

      const enoughTravel =
        cycle.start.elbow - cycle.bottom.elbow >=
        rules.minimumTravel

      const reversingUpward =
        sample.elbow - cycle.bottom.elbow >=
        rules.reversal

      if (enoughTravel && reversingUpward) {
        this.phase = 'rising'
        cycle.high = sample

        this.message =
          'Push back to the extended-arm top position.'
      }

      return
    }

    // RISING: track the return toward extended arms.
    if (sample.elbow >= cycle.high.elbow) {
      cycle.high = sample
    }

    if (within(sample.elbow, rules.startRange)) {
      this.complete(sample)
      return
    }

    // Close a shortened-return rep when another descent begins.
    const enoughReturn =
      cycle.high.elbow - cycle.bottom.elbow >=
      rules.minimumTravel

    const nextDescent =
      cycle.high.elbow - sample.elbow >=
      rules.reversal

    if (enoughReturn && nextDescent) {
      const nextStart = cycle.high

      this.complete(nextStart)
      this.begin(sample, nextStart)
    }
  }
}

export function createPushUpComparison(anchor) {
  const panel = document.createElement('section')

  panel.className = 'panel'
  panel.hidden = true

  panel.innerHTML = `
    <h2>Push-up · tucked-elbow instructions</h2>

    <details>
      <summary>Watch the push-up demonstration</summary>

      <iframe
        data-demo
        title="NASM push-up demonstration"
        loading="lazy"
        style="
          display: block;
          width: 100%;
          aspect-ratio: 16 / 9;
          border: 0;
          margin-top: 12px;
        "
        allow="encrypted-media; picture-in-picture"
        allowfullscreen
      ></iframe>

      <p>
        <a
          href="https://www.youtube.com/watch?v=WDIpL0pjun0"
          target="_blank"
          rel="noopener noreferrer"
        >
          Open demonstration on YouTube
        </a>
      </p>
    </details>

    <p>
      Use a side view. Begin with arms extended,
      lower by bending your elbows, then push back up.
      Keep your elbows travelling backward near your torso.
    </p>

    <p>
      Required: selected-side shoulder, elbow and wrist.
      Optional: hip and ankle for body alignment.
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

    <p class="muted">
      App ranges: top/return elbow 155–180°;
      bottom elbow 40–110°;
      optional shoulder–hip–ankle alignment 165–180°.

      These are software tolerances.
      Correct form means the available measured checks passed.

      Elbow tuck/flare, hand placement, chest clearance
      and full spinal posture are not verified.

      Missing optional alignment does not stop counting
      and is disclosed in the history.
    </p>
  `

  anchor.after(panel)

  const analyzer = new PushUpAnalyzer()

  const section = panel.querySelector('[data-side]')
  const heading = panel.querySelector('[data-heading]')
  const message = panel.querySelector('[data-message]')
  const count = panel.querySelector('[data-count]')
  const history = panel.querySelector('[data-history]')
  const finishButton = panel.querySelector('[data-finish]')
  const resetButton = panel.querySelector('[data-reset]')
  const demo = panel.querySelector('[data-demo]')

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

      item.textContent = (
        `Rep ${record.number}: ${record.cameraLabel}. ` +
        record.cues.join(' ') +
        ` ${record.coverageNote}`
      ).trim()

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
      panel.hidden = exerciseId !== 'pushup'

      section.dataset.side = side

      heading.textContent =
        side === 'left' ? 'Left side' : 'Right side'

      // Stop the demonstration when switching exercises.
      demo.src = panel.hidden
        ? 'about:blank'
        : 'https://www.youtube-nocookie.com/embed/WDIpL0pjun0'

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

      demo.src = 'about:blank'
      panel.remove()
    },
  }
}