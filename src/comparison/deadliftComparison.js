import { createExerciseSetComparison } from './exerciseSetComparison.js'

export const CONFIG = {
  id: 'deadlift',
  title: 'Deadlift',
  view: 'side',
  primary: 'hip',
  direction: 1,
  startRange: [50, 140],
  peakRange: [160, 180],

  setup: 'Use a side view. Begin in your configured hinged lifting position, not at standing lockout.',
  shortCue: 'Stand taller through your hips without leaning backward.',
  returnCue: 'Return the weight with control to the configured hinged position.',

  limitations: 'Hip opening is assessed. Spinal curvature, bar path, grip and load safety are not assessed.',
}

export function createDeadliftComparison(anchor) {
  return createExerciseSetComparison(anchor, CONFIG)
}