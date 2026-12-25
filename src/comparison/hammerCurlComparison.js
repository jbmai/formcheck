import { createExerciseSetComparison } from './exerciseSetComparison.js'

// Configurable testing targets, not validated standards.
export const CONFIG = {
  id: 'hammer',
  title: 'Hammer curl',
  view: 'side',
  primary: 'elbow',
  direction: -1,
  startRange: [150, 180],
  peakRange: [0, 60],

  setup: 'Stand sideways with your arm lowered. Keep shoulder, elbow, wrist and hip visible.',
  shortCue: 'Curl farther through your comfortable range.',
  returnCue: 'Lower your arm with control before the next curl.',

  support: [{
    metric: 'shoulder',
    maxChange: 15,
    changeCue: 'Keep your upper arm steadier.',
    missingCue: 'Upper-arm stability check unavailable. Keep your hip visible.',
  }],

  limitations: 'Grip orientation and torso swing are not assessed. Use the hammer-curl grip intentionally.',
}

export function createHammerCurlComparison(anchor) {
  return createExerciseSetComparison(anchor, CONFIG)
}