import { createExerciseSetComparison } from './exerciseSetComparison.js'

export const CONFIG = {
  id: 'hipthrust',
  title: 'Hip thrust / glute bridge',
  view: 'side',
  primary: 'hip',
  direction: 1,
  startRange: [60, 150],
  peakRange: [160, 180],

  setup: 'Use a side view. Begin with hips lowered and shoulder, hip and knee visible.',
  shortCue: 'Lift your hips toward the configured alignment without arching your back.',
  returnCue: 'Lower your hips with control to the starting position.',

  limitations: 'Hip-segment alignment only. Spinal arch, bench setup, foot pressure and muscle activation are not assessed.',
}

export function createHipThrustComparison(anchor) {
  return createExerciseSetComparison(anchor, CONFIG)
}