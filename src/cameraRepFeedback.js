export function createCameraRepFeedback({
  comparisonHost,
  prompt,
  getSides,
}) {
  let mode = 'setup'
  let previousDisplay = ''
  let scheduledFrame = null
  let disposed = false

  let pauseMessage =
    'Keep the required exercise joints visible.'

  const latestBySide = new Map()
  const previousBySide = new Map()

  const style = document.createElement('style')

  style.textContent = `
    #camera-prompt {
      white-space: pre-line;
      font-size: clamp(15px, 2vw, 21px);
      line-height: 1.4;
    }

    #camera-prompt .camera-side-results {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
      text-align: left;
    }

    #camera-prompt .camera-side-result {
      display: grid;
      align-content: start;
      gap: 5px;
      min-width: 0;
    }

    #camera-prompt .camera-side-result strong {
      font-size: inherit;
      color: #fff;
    }

    #camera-prompt .camera-side-result span {
      font-size: 0.9em;
      font-weight: normal;
      color: #fff;
    }

    #camera-prompt .camera-side-result[data-result="success"] strong {
      color: #d0fa75;
    }

    #camera-prompt .camera-side-result[data-result="adjustment"] strong {
      color: #ffd27a;
    }

    #camera-prompt .camera-single-result {
      display: grid;
      gap: 5px;
    }

    #camera-prompt .camera-single-result[data-result="success"] strong {
      color: #d0fa75;
    }

    #camera-prompt .camera-single-result[data-result="adjustment"] strong {
      color: #ffd27a;
    }

    #camera-prompt .camera-single-result span {
      font-size: 0.9em;
      font-weight: normal;
    }

    @media (max-width: 480px) {
      #camera-prompt .camera-side-results {
        gap: 8px;
      }
    }
  `

  document.head.append(style)

  function activeSides() {
    const configured = getSides?.() ?? ['left']

    const valid = [
      ...new Set(
        configured.filter(
          (side) => side === 'left' || side === 'right',
        ),
      ),
    ]

    return valid.length ? valid : ['left']
  }

  function sideName(side) {
    return side === 'left' ? 'Left' : 'Right'
  }

  function showText(text, type) {
    const signature = `${type}:${text}`
    if (signature === previousDisplay) return

    previousDisplay = signature
    prompt.dataset.feedbackType = type
    prompt.textContent = text
  }

  function makeResultElement(side, result, isFront) {
    const element = document.createElement('div')

    element.className = isFront
      ? 'camera-side-result'
      : 'camera-single-result'

    element.dataset.result =
      result?.type ?? 'waiting'

    const heading = document.createElement('strong')

    heading.textContent = result
      ? `${sideName(side)} · Rep ${result.number} · ${result.label}`
      : `${sideName(side)} · Waiting for a completed rep`

    element.append(heading)

    if (
      result?.type === 'partial' &&
      result.instruction
    ) {
      const reason = document.createElement('span')
      reason.textContent = result.instruction
      element.append(reason)
    }

    return element
  }

  function render() {
    if (mode === 'paused') {
      showText(
        `Measurement paused\n${pauseMessage}`,
        'paused',
      )

      return
    }

    if (mode === 'setup') {
      showText(
        'Tap yourself to lock the target.',
        'setup',
      )

      return
    }

    const sides = activeSides()

    if (!sides.some((side) => latestBySide.has(side))) {
      showText(
        'Tracking active\nFollow the exercise instructions below.',
        'tracking',
      )

      return
    }

    const signature = JSON.stringify({
      sides,

      results: sides.map((side) => [
        side,
        latestBySide.get(side) ?? null,
      ]),
    })

    if (signature === previousDisplay) return

    previousDisplay = signature
    prompt.dataset.feedbackType = 'results'

    if (sides.length === 2) {
      const container = document.createElement('div')
      container.className = 'camera-side-results'

      for (const side of sides) {
        container.append(
          makeResultElement(
            side,
            latestBySide.get(side),
            true,
          ),
        )
      }

      prompt.replaceChildren(container)
    } else {
      prompt.replaceChildren(
        makeResultElement(
          sides[0],
          latestBySide.get(sides[0]),
          false,
        ),
      )
    }
  }

  function sideFromLabel(text) {
    const match = text.trim().match(
      /^(?:your\s+)?(left|right)(?:\s+(?:arm|side|leg)\b|$|\s*[·:—-])/i,
    )

    return match
      ? match[1].toLowerCase()
      : null
  }

  function findRowSide(row) {
    const marked = row.closest('[data-side]')

    if (
      marked &&
      comparisonHost.contains(marked)
    ) {
      const side = marked.dataset.side?.toLowerCase()

      if (side === 'left' || side === 'right') {
        return side
      }
    }

    let parent = row.parentElement

    while (
      parent &&
      parent !== comparisonHost
    ) {
      const labels = [...parent.children]
        .filter((element) =>
          element.matches('h2, h3, h4, h5, p'),
        )
        .map((element) =>
          sideFromLabel(element.textContent),
        )
        .filter(Boolean)

      const unique = [...new Set(labels)]

      if (unique.length === 1) {
        return unique[0]
      }

      parent = parent.parentElement
    }

    const labels = [
      ...comparisonHost.querySelectorAll(
        'h2, h3, h4, h5, p, [data-side-label]',
      ),
    ].filter(
      (element) =>
        !element.closest('[hidden]') &&
        sideFromLabel(element.textContent),
    )

    let precedingSide = null

    for (const element of labels) {
      const comesBeforeRow =
        element.compareDocumentPosition(row) &
        Node.DOCUMENT_POSITION_FOLLOWING

      if (comesBeforeRow) {
        precedingSide =
          sideFromLabel(element.textContent)
      }
    }

    if (precedingSide) return precedingSide

    const sides = activeSides()

    return sides.length === 1
      ? sides[0]
      : null
  }

  function parseResult(text, row) {
    const match = text.match(
      /^Rep\s+(\d+)\s*:\s*(.+)$/i,
    )

    if (!match) return null

    const number = Number(match[1])
    const feedback = match[2]
    const label = row?.dataset.cameraLabel

    if (
      [
        'Correct form',
        'Incorrect form',
        'Unable to confirm',
      ].includes(label)
    ) {
      return {
        number,
        label,

        type:
          label === 'Correct form'
            ? 'success'
            : label === 'Incorrect form'
              ? 'adjustment'
              : 'partial',

        instruction:
          row.dataset.cameraReason || '',
      }
    }

    if (/^needs adjustment\b/i.test(feedback)) {
      return {
        number,
        label: 'Incorrect form',
        type: 'adjustment',
        instruction: '',
      }
    }

    if (/^met configured checks\b/i.test(feedback)) {
      return {
        number,
        label: 'Correct form',
        type: 'success',
        instruction: '',
      }
    }

    return {
      number,
      label: 'Unable to confirm',
      type: 'partial',

      instruction: feedback
        .replace(
          /^(?:Partially assessed|Unable to confirm|Not fully assessed)[.!]?\s*/i,
          '',
        )
        .trim(),
    }
  }

  function readHistory() {
    if (
      disposed ||
      comparisonHost.closest('[hidden]')
    ) {
      return
    }

    const isRepRow = (element) =>
      /^Rep\s+\d+\s*:/i.test(
        element.textContent.trim(),
      )

    let rows = [
      ...comparisonHost.querySelectorAll('li'),
    ].filter(
      (element) =>
        !element.closest('[hidden]') &&
        isRepRow(element),
    )

    if (!rows.length) {
      rows = [
        ...comparisonHost.querySelectorAll('p'),
      ].filter(
        (element) =>
          !element.closest('[hidden]') &&
          isRepRow(element),
      )
    }

    if (!rows.length) {
      latestBySide.clear()
      previousBySide.clear()
      render()
      return
    }

    const newestBySide = new Map()
    const sides = activeSides()

    for (const row of rows) {
      const side = findRowSide(row)

      if (!side || !sides.includes(side)) continue

      const text = row.textContent
        .replace(/\s+/g, ' ')
        .trim()

      const result = parseResult(text, row)
      if (!result) continue

      const previous = newestBySide.get(side)

      if (
        !previous ||
        result.number >= previous.result.number
      ) {
        newestBySide.set(side, {
          text: JSON.stringify([text, result]),
          result,
        })
      }
    }

    for (const side of sides) {
      const newest = newestBySide.get(side)

      if (!newest) {
        latestBySide.delete(side)
        previousBySide.delete(side)
        continue
      }

      if (
        previousBySide.get(side) === newest.text
      ) {
        continue
      }

      previousBySide.set(side, newest.text)

      if (mode === 'tracking') {
        latestBySide.set(side, newest.result)
      } else {
        latestBySide.delete(side)
      }
    }

    render()
  }

  function scheduleRead() {
    if (
      disposed ||
      scheduledFrame !== null
    ) {
      return
    }

    scheduledFrame = requestAnimationFrame(() => {
      scheduledFrame = null
      readHistory()
    })
  }

  const observer =
    new MutationObserver(scheduleRead)

  observer.observe(comparisonHost, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,

    attributeFilter: [
      'hidden',
      'data-side',
      'data-camera-label',
      'data-camera-reason',
    ],
  })

  return {
    setTracking(state) {
      const previousMode = mode

      if (!state.locked) {
        mode = 'setup'
        latestBySide.clear()
        render()
        return
      }

      if (state.phase !== 'tracking') {
        mode = 'paused'
        latestBySide.clear()

        pauseMessage = state.pauseReason || (
          state.displayLandmarks
            ? 'Keep the required exercise joints visible.'
            : 'The pose model returned no person landmarks. Adjust the camera framing or lighting.'
        )

        render()
        return
      }

      mode = 'tracking'

      if (previousMode !== 'tracking') {
        latestBySide.clear()
      }

      render()
    },

    pause(message) {
      mode = 'paused'
      latestBySide.clear()

      pauseMessage =
        message ||
        'Keep the required exercise joints visible.'

      render()
    },

    reset() {
      mode = 'setup'

      latestBySide.clear()
      previousBySide.clear()

      previousDisplay = ''
      render()
    },

    dispose() {
      disposed = true
      observer.disconnect()

      if (scheduledFrame !== null) {
        cancelAnimationFrame(scheduledFrame)
      }

      style.remove()
      delete prompt.dataset.feedbackType
    },
  }
}