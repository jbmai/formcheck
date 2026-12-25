import { createExerciseSetComparison } from './exerciseSetComparison.js'

export const CONFIG = {
  id: 'pulldown',
  title: 'Lat pulldown',
  view: 'front',
  primary: 'elbow',
  direction: -1,
  startRange: [150, 180],
  peakRange: [35, 100],

  setup: 'Face the camera with both arms extended toward the pulley. Keep both shoulders, elbows and wrists visible.',
  shortCue: 'Pull farther through your configured comfortable range.',
  returnCue: 'Return your arms overhead with control.',

  limitations: 'Counts are per arm. Bar-to-chest contact, grip, torso lean and shoulder rotation are not assessed.',
}

export function createLatPulldownComparison(anchor) {
  return createExerciseSetComparison(anchor, CONFIG)
}