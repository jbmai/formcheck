import { createExerciseSetComparison } from './exerciseSetComparison.js'

export const CONFIG = {
  id: 'pullup',
  title: 'Pull-up',
  view: 'front',
  primary: 'elbow',
  direction: -1,
  startRange: [150, 180],
  peakRange: [40, 100],

  setup: 'Face the camera and begin in your configured extended-arm position.',
  shortCue: 'Pull farther through your configured comfortable range.',
  returnCue: 'Lower with control toward the starting position.',

  limitations: 'Counts are per arm. Chin clearance, grip, kipping and shoulder-blade control are not assessed.',
}

export function createPullUpComparison(anchor) {
  return createExerciseSetComparison(anchor, CONFIG)
}