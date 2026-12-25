import {
  createExerciseSetComparison,
  RepAnalyzer,
} from './exerciseSetComparison.js'

// Existing configurable references.
// These are not validated exercise-form standards.
export const CURL_REFERENCE = Object.freeze({
  startRange: Object.freeze([150, 180]),
  peakRange: Object.freeze([0, 60]),

  startUpperArmMax: 20,
  upperArmChangeMax: 15,
})

export const CURL_CONFIG = {
  id: 'curl',
  title: 'Bicep curl feedback',
  view: 'side',

  primary: 'elbow',
  direction: -1,

  startRange: CURL_REFERENCE.startRange,
  peakRange: CURL_REFERENCE.peakRange,

  setup:
    'Use the selected side view. Start with your arm comfortably lowered. Keep shoulder, elbow and wrist visible. The hip is optional for the upper-arm check.',

  visibilityCue:
    'Keep your shoulder, elbow and wrist visible.',

  startCue:
    'Begin with your arm comfortably lowered.',

  liftCue:
    'Curl upward smoothly.',

  shortCue:
    'Bend your elbow farther at the top, within your comfortable range.',

  highCue:
    'Stay within your configured elbow-bend range.',

  returnCue:
    'Lower your arm with control before the next curl.',

  successCue:
    'Keep the same controlled movement.',

  support: [
    {
      metric: 'shoulder',

      startRange: [
        0,
        CURL_REFERENCE.startUpperArmMax,
      ],

      maxChange:
        CURL_REFERENCE.upperArmChangeMax,

      startCue:
        'Begin with your upper arm nearer your side.',

      changeCue:
        'Keep your upper arm steadier while lifting.',

      missingCue:
        'Optional upper-arm stability check unavailable; this rep is partially assessed.',
    },
  ],

  limitations:
    'Hip visibility is optional for counting elbow movement. Without it, upper-arm stability is not assessed and the result is partial. Grip, wrist alignment and torso swing are not fully assessed. Numeric targets are configurable test settings.',
}

export function createCurlComparison(anchor) {
  return createExerciseSetComparison(
    anchor,
    CURL_CONFIG,
  )
}

// Compatibility for code using CurlAnalyzer directly.
export class CurlAnalyzer extends RepAnalyzer {
  constructor(reference = CURL_REFERENCE) {
    super({
      ...CURL_CONFIG,

      startRange: reference.startRange,
      peakRange: reference.peakRange,

      support: [
        {
          ...CURL_CONFIG.support[0],

          startRange: [
            0,
            reference.startUpperArmMax,
          ],

          maxChange:
            reference.upperArmChangeMax,
        },
      ],
    })
  }

  update(elbow, shoulder, now) {
    super.update(
      { elbow, shoulder },
      now,
    )

    return this.snapshot()
  }

  snapshot() {
    return {
      phase: this.phase,
      message: this.message,

      total: this.records.length,

      met: this.records.filter(
        record => record.status === 'met',
      ).length,

      needsWork: this.records.filter(
        record => record.status === 'adjust',
      ).length,

      partial: this.records.filter(
        record => record.status === 'partial',
      ).length,

      unassessed: this.unassessed,
      records: this.records,
    }
  }
}