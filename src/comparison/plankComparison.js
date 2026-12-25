import { createExerciseSetComparison } from './exerciseSetComparison.js'

export const CONFIG = {
  id: 'plank',
  title: 'Forearm plank',
  view: 'side',
  primary: 'alignment',
  mode: 'hold',

  startRange: [170, 180],
  holdRange: [170, 180],

  setup: 'Use a side view. Take a forearm-plank position with shoulder, hip, ankle, elbow and wrist visible.',

  holdCue:
    'Bring your shoulder, hip and ankle closer to a straight line and maintain the configured forearm support.',

  successCue:
    'Maintain this steady aligned hold.',

  support: [{
    metric: 'elbow',
    startRange: [70, 110],
    allowedRange: [70, 110],
    missingCue: 'Forearm-support check unavailable.',
  }],

  limitations: 'Forearm variation only. Times refer to visible configured checks, not overall safety. Spinal curvature and breathing are not assessed.',
}

export function createPlankComparison(anchor) {
  return createExerciseSetComparison(anchor, CONFIG)
}