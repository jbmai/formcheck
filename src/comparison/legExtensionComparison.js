import { createExerciseSetComparison } from './exerciseSetComparison.js'

export const CONFIG = {
  id: 'legextension',
  title: 'Leg extension',
  view: 'side',
  primary: 'knee',
  direction: 1,
  startRange: [70, 110],
  peakRange: [155, 180],

  setup: 'Use a side view of the machine. Begin with the tracked knee bent.',
  shortCue: 'Extend your knee farther through your comfortable range without forcing it.',
  returnCue: 'Bend your knee with control toward the starting position.',

  support: [{
    metric: 'hip',
    maxChange: 15,
    changeCue: 'Keep your seated body position steadier.',
    missingCue: 'Seated-position check unavailable. Keep shoulder and hip visible.',
  }],

  limitations: 'Machine alignment, pad placement and suitability of the load are not assessed.',
}

export function createLegExtensionComparison(anchor) {
  return createExerciseSetComparison(anchor, CONFIG)
}