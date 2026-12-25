// Movement-detection settings, not exercise-form standards.
const D = {
  hold: 600,
  spread: 6,
  size: 3,
  travel: 15,
  reversal: 8,
  confirm: 180,
  gap: 250,
  maxRep: 30000,
  maxSamples: 12000,
}

const valid = (value) =>
  Number.isFinite(value) &&
  value >= 0 &&
  value <= 180

const within = (value, range) =>
  !!range &&
  value >= range[0] &&
  value <= range[1]

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}

export class RepAnalyzer {
  constructor(config) {
    this.c = {
      direction: 1,
      mode: 'cycle',
      support: [],

      setup:
        'Follow this exercise’s camera instructions and hold its starting position.',

      visibilityCue:
        'Keep the required joints visible. Step back if they are cut off.',

      startCue:
        'Begin from the configured starting position.',

      liftCue:
        'Move smoothly toward the exercise target.',

      shortCue:
        'Move closer to the configured target, within your comfortable range.',

      highCue:
        'Stay within the configured movement range.',

      returnCue:
        'Return with control to the starting position.',

      successCue:
        'Keep the same controlled movement.',

      ...config,
    }

    this.sign =
      this.c.direction === -1 ? -1 : 1

    this.reset()
  }

  reset() {
    this.records = []
    this.unassessed = 0

    this.heldMs = 0
    this.outsideMs = 0
    this.partialMs = 0

    this.clear(this.c.setup)
  }

  clear(message) {
    this.phase = 'wait'
    this.message = message

    this.lastInput = null
    this.lastPrimary = null

    this.filter = []
    this.startSamples = []
    this.samples = []

    this.start = null
    this.peak = null
    this.returnPeak = null

    this.turnSince = null
    this.returnSince = null

    this.hasLift = false
    this.adjustStart = false
    this.uncertain = false
    this.startedAt = null

    this.previousHold = null
  }

  interrupt(
    message =
      'Tracking interrupted. Return to the starting position.',
  ) {
    if (this.hasLift || this.phase === 'return') {
      this.unassessed += 1
    }

    this.clear(message)
  }

  begin(sample) {
    this.phase = 'lift'

    this.start = { ...sample }
    this.peak = { ...sample }
    this.samples = [{ ...sample }]

    this.hasLift = false
    this.adjustStart = true
    this.uncertain = false
    this.startedAt = null

    this.turnSince = null
    this.returnSince = null

    this.message = this.c.liftCue
  }

  sustained(samples, test) {
    let since = null
    let previous = null

    for (const sample of samples) {
      if (
        previous !== null &&
        sample.time - previous > D.gap
      ) {
        since = null
      }

      if (test(sample)) {
        since ??= sample.time

        if (sample.time - since >= D.confirm) {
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
    const c = this.c
    const issues = []
    const notes = []

    const lifting = this.samples.filter(
      (sample) => sample.time <= this.peak.time,
    )

    if (!within(this.start.primary, c.startRange)) {
      issues.push(c.startCue)
    }

    if (this.uncertain) {
      notes.push(
        'Tracking was briefly unclear. Endpoint assessment is incomplete.',
      )
    } else {
      if (this.peak.primary < c.peakRange[0]) {
        issues.push(
          this.sign === 1
            ? c.shortCue
            : c.highCue,
        )
      }

      if (this.peak.primary > c.peakRange[1]) {
        if (this.sign === -1) {
          issues.push(c.shortCue)
        } else if (
          this.sustained(
            lifting,
            (sample) =>
              sample.primary > c.peakRange[1],
          )
        ) {
          issues.push(c.highCue)
        }
      }
    }

    if (!within(returnSample.primary, c.startRange)) {
      issues.push(c.returnCue)
    }

    let partial = this.uncertain

    for (const rule of c.support) {
      const first = this.start[rule.metric]
      const last = this.peak[rule.metric]

      const available =
        valid(first) &&
        valid(last) &&
        lifting.every(
          (sample) => valid(sample[rule.metric]),
        )

      if (!available) {
        partial = true

        notes.push(
          rule.missingCue ??
          'A supporting check was unavailable.',
        )

        continue
      }

      if (
        rule.startRange &&
        !within(first, rule.startRange)
      ) {
        issues.push(rule.startCue)
      }

      if (
        rule.peakRange &&
        !within(last, rule.peakRange)
      ) {
        issues.push(rule.peakCue)
      }

      if (
        rule.maxChange != null &&
        this.sustained(
          lifting,
          (sample) =>
            Math.abs(
              sample[rule.metric] - first,
            ) > rule.maxChange,
        )
      ) {
        issues.push(rule.changeCue)
      }

      if (
        rule.allowedRange &&
        this.sustained(
          lifting,
          (sample) =>
            !within(
              sample[rule.metric],
              rule.allowedRange,
            ),
        )
      ) {
        issues.push(rule.rangeCue)
      }
    }

    const status = issues.length
      ? 'adjust'
      : partial
        ? 'partial'
        : 'met'

    this.records.push({
      number: this.records.length + 1,
      status,

      cues: [
        ...new Set([
          ...issues,
          ...notes,
          ...(
            status === 'met'
              ? [c.successCue]
              : []
          ),
        ]),
      ].filter(Boolean),
    })
  }

  updateHold(sample) {
    const c = this.c

    let category =
      within(sample.primary, c.holdRange)
        ? 'met'
        : 'outside'

    for (const rule of c.support) {
      if (!valid(sample[rule.metric])) {
        category = 'partial'
        break
      }

      if (
        rule.allowedRange &&
        !within(
          sample[rule.metric],
          rule.allowedRange,
        )
      ) {
        category = 'outside'
      }
    }

    if (
      this.previousHold &&
      this.previousHold.category === category
    ) {
      const elapsed =
        sample.time - this.previousHold.time

      if (elapsed > 0 && elapsed <= D.gap) {
        if (category === 'met') {
          this.heldMs += elapsed
        }

        if (category === 'outside') {
          this.outsideMs += elapsed
        }

        if (category === 'partial') {
          this.partialMs += elapsed
        }
      }
    }

    this.previousHold = {
      category,
      time: sample.time,
    }

    this.phase = 'hold'

    this.message =
      category === 'met'
        ? c.successCue
        : category === 'partial'
          ? 'A supporting joint is unclear. Hold assessment is partial.'
          : c.holdCue
  }

  update(values, now) {
    if (
      !Number.isFinite(now) ||
      (
        this.lastInput !== null &&
        now <= this.lastInput
      )
    ) {
      return
    }

    this.lastInput = now

    const c = this.c
    const primary = values?.[c.primary]

    if (!valid(primary)) {
      this.filter = []
      this.turnSince = null
      this.returnSince = null
      this.previousHold = null

      if (this.phase === 'wait') {
        this.startSamples = []
        this.message = c.visibilityCue
        return
      }

      this.uncertain = true

      if (
        this.lastPrimary === null ||
        now - this.lastPrimary > D.gap
      ) {
        this.interrupt(
          c.visibilityCue +
          ' Unfinished movement not scored.',
        )
      } else {
        this.message =
          'Tracking briefly unclear. Assessment paused.'
      }

      return
    }

    if (
      this.phase !== 'wait' &&
      this.lastPrimary !== null &&
      now - this.lastPrimary > D.gap
    ) {
      this.interrupt(
        'Tracking paused too long. Return to the starting position.',
      )
      return
    }

    this.lastPrimary = now

    if (c.mode === 'observe') {
      this.phase = 'observe'
      this.message = c.observeCue
      return
    }

    const raw = { primary }

    for (const rule of c.support) {
      raw[rule.metric] =
        valid(values?.[rule.metric])
          ? values[rule.metric]
          : null
    }

    this.filter.push(raw)

    if (this.filter.length > D.size) {
      this.filter.shift()
    }

    if (this.filter.length < D.size) {
      return
    }

    const sample = {
      primary: median(
        this.filter.map(
          (value) => value.primary,
        ),
      ),
      time: now,
    }

    for (const rule of c.support) {
      const supportingValues = this.filter.map(
        (value) => value[rule.metric],
      )

      sample[rule.metric] =
        supportingValues.every(valid)
          ? median(supportingValues)
          : null
    }

    if (this.phase === 'wait') {
      const wrongSupport = c.support.some(
        (rule) =>
          rule.startRange &&
          valid(sample[rule.metric]) &&
          !within(
            sample[rule.metric],
            rule.startRange,
          ),
      )

      if (
        !within(sample.primary, c.startRange) ||
        wrongSupport
      ) {
        this.startSamples = []
        this.message = c.setup
        return
      }

      this.startSamples.push(sample)

      const all = this.startSamples.map(
        (value) => value.primary,
      )

      if (
        Math.max(...all) -
          Math.min(...all) >
        D.spread
      ) {
        this.startSamples = [sample]
      }

      this.message =
        'Hold the starting position briefly.'

      if (
        now - this.startSamples[0].time >=
        D.hold
      ) {
        if (c.mode === 'hold') {
          this.updateHold(sample)
        } else {
          this.begin(sample)
          this.adjustStart = false
        }

        this.startSamples = []
      }

      return
    }

    if (c.mode === 'hold') {
      this.updateHold(sample)
      return
    }

    const timedOut =
      this.startedAt !== null &&
      now - this.startedAt > D.maxRep

    if (
      timedOut ||
      this.samples.length >= D.maxSamples
    ) {
      this.interrupt(
        'Movement timed out. Return to the start.',
      )
      return
    }

    if (this.phase === 'lift') {
      if (
        !this.hasLift &&
        this.adjustStart &&
        this.sign *
          (sample.primary - this.start.primary) <
          0
      ) {
        this.start = { ...sample }
        this.peak = { ...sample }
        this.samples = [{ ...sample }]
      }

      this.samples.push(sample)

      if (
        this.sign *
          (sample.primary - this.peak.primary) >=
        0
      ) {
        this.peak = { ...sample }
      }

      if (
        this.sign *
          (this.peak.primary - this.start.primary) >=
        D.travel
      ) {
        if (!this.hasLift) {
          this.startedAt = now
        }

        this.hasLift = true
      }

      const reversing =
        this.hasLift &&
        this.sign *
          (this.peak.primary - sample.primary) >=
          D.reversal

      if (reversing) {
        this.turnSince ??= now

        if (
          now - this.turnSince >=
          D.confirm
        ) {
          this.phase = 'return'

          this.returnPeak = this.samples
            .filter(
              (value) =>
                value.time >= this.peak.time,
            )
            .reduce(
              (best, value) =>
                this.sign *
                  (value.primary - best.primary) <=
                0
                  ? value
                  : best,
              this.peak,
            )

          this.turnSince = null
          this.returnSince = null
        }
      } else {
        this.turnSince = null
      }

      this.message =
        this.phase === 'return'
          ? c.returnCue
          : c.liftCue

      return
    }

    this.samples.push(sample)

    if (
      this.sign *
        (sample.primary - this.returnPeak.primary) <=
      0
    ) {
      this.returnPeak = { ...sample }
    }

    if (within(sample.primary, c.startRange)) {
      this.returnSince ??= now

      if (
        now - this.returnSince >=
        D.confirm
      ) {
        this.complete(this.returnPeak)
        this.begin(this.returnPeak)
        return
      }
    } else {
      this.returnSince = null
    }

    const nextLift =
      this.sign *
        (this.peak.primary - this.returnPeak.primary) >=
        D.travel &&
      this.sign *
        (sample.primary - this.returnPeak.primary) >=
        D.reversal

    if (nextLift) {
      this.turnSince ??= now

      if (
        now - this.turnSince >=
        D.confirm
      ) {
        const next = {
          ...this.returnPeak,
        }

        const samples = this.samples.filter(
          (value) => value.time >= next.time,
        )

        this.complete(next)
        this.begin(next)

        this.samples = samples

        this.peak = samples.reduce(
          (best, value) =>
            this.sign *
              (value.primary - best.primary) >=
            0
              ? value
              : best,
          next,
        )

        this.hasLift = true
        this.adjustStart = false
        this.startedAt = next.time

        return
      }
    } else {
      this.turnSince = null
    }

    this.message = c.returnCue
  }
}

// Compatibility with any older imports.
export {
  RepAnalyzer as IncreasingRepAnalyzer,
}

export function createExerciseSetComparison(anchor, config) {
  const panel = document.createElement('section')
  panel.className = 'panel'
  panel.hidden = true

  panel.innerHTML = `
    <h2 data-title></h2>
    <p data-setup></p>
    <p data-session hidden></p>

    <div data-sides></div>

    <button data-finish>Finish set</button>
    <button data-reset>Reset / restart set</button>

    <p class="muted" data-limitations></p>
  `

  anchor.after(panel)

  panel.querySelector('[data-title]').textContent =
    config.title

  panel.querySelector('[data-setup]').textContent =
    config.setup ??
    'Follow this exercise’s camera instructions.'

  panel.querySelector('[data-limitations]').textContent =
    config.limitations ?? ''

  const sessionLabel =
    panel.querySelector('[data-session]')

  const container =
    panel.querySelector('[data-sides]')

  const finishButton =
    panel.querySelector('[data-finish]')

  const resetButton =
    panel.querySelector('[data-reset]')

  let entries = []
  let session = 'wait'

  function render() {
    sessionLabel.textContent =
      `Set: ${
        session === 'wait'
          ? 'WAIT'
          : session === 'perform'
            ? 'PERFORM SET'
            : 'END'
      }`

    finishButton.disabled =
      session !== 'perform'

    for (const entry of entries) {
      const a = entry.analyzer

      entry.message.textContent =
        session === 'end'
          ? 'Set finished. Review your results below.'
          : a.message

      if (a.c.mode === 'hold') {
        entry.counts.textContent =
          `Meeting configured hold checks: ${(a.heldMs / 1000).toFixed(1)}s · ` +
          `Outside checks: ${(a.outsideMs / 1000).toFixed(1)}s · ` +
          `Partial assessment: ${(a.partialMs / 1000).toFixed(1)}s`
      } else if (a.c.mode === 'observe') {
        entry.counts.textContent =
          'Measurement-only: repetitions and correct form are not assessed.'
      } else {
        const count = (status) =>
          a.records.filter(
            (record) => record.status === status,
          ).length

        entry.counts.textContent =
          `Completed: ${a.records.length} · ` +
          `Met checks: ${count('met')} · ` +
          `Needs adjustment: ${count('adjust')} · ` +
          `Partial: ${count('partial')} · ` +
          `Unassessed attempts: ${a.unassessed}`
      }

      if (
        entry.records !== a.records ||
        entry.history.children.length !==
          a.records.length
      ) {
        entry.history.replaceChildren()

        for (const record of a.records) {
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

          entry.history.append(item)
        }

        entry.records = a.records
      }
    }
  }

  function reset() {
    session = 'wait'

    entries.forEach(
      (entry) => entry.analyzer.reset(),
    )

    render()
  }

  function finish() {
    if (session !== 'perform') return

    entries.forEach(
      (entry) =>
        entry.analyzer.interrupt('Set finished.'),
    )

    session = 'end'
    render()
  }

  finishButton.addEventListener('click', finish)
  resetButton.addEventListener('click', reset)

  return {
    configure(exerciseId, selectedSide) {
      panel.hidden = exerciseId !== config.id

      entries = []
      container.replaceChildren()
      session = 'wait'

      if (panel.hidden) return

      const sides =
        config.view === 'front'
          ? ['left', 'right']
          : [selectedSide]

      for (const side of sides) {
        const box = document.createElement('section')
        const heading = document.createElement('h3')

        heading.textContent =
          side === 'left' ? 'Left side' : 'Right side'

        const message = document.createElement('p')
        const counts = document.createElement('p')
        const history = document.createElement('ol')

        box.append(
          heading,
          message,
          counts,
          history,
        )

        container.append(box)

        entries.push({
          side,
          analyzer: new RepAnalyzer(config),
          message,
          counts,
          history,
          records: null,
        })
      }

      render()
    },

    update(valuesBySide, now) {
      if (panel.hidden || session === 'end') {
        return
      }

      entries.forEach(
        (entry) =>
          entry.analyzer.update(
            valuesBySide?.[entry.side],
            now,
          ),
      )

      if (
        entries.some(
          (entry) =>
            entry.analyzer.phase !== 'wait',
        )
      ) {
        session = 'perform'
      }

      render()
    },

    interrupt() {
      if (session === 'end') return

      entries.forEach(
        (entry) =>
          entry.analyzer.interrupt(
            'Camera paused. Return to the starting position.',
          ),
      )

      session = 'wait'
      render()
    },

    dispose() {
      finishButton.removeEventListener('click', finish)
      resetButton.removeEventListener('click', reset)
      panel.remove()
    },
  }
}