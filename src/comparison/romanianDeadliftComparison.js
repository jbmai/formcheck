import { createExerciseSetComparison } from './exerciseSetComparison.js'

export const CONFIG = {
  id: 'hinge',
  title: 'Romanian deadlift',
  view: 'side',
  primary: 'hip',
  direction: -1,
  startRange: [160, 180],
  peakRange: [70, 120],

  setup: 'Stand sideways in the upright starting position. Keep shoulder, hip and knee visible.',
  shortCue: 'Hinge toward your configured comfortable target.',
  highCue: 'Avoid going beyond your configured hinge range.',
  returnCue: 'Return to standing through your hips.',

  support: [{
    metric: 'knee',
    maxChange: 20,
    changeCue: 'Keep the knee bend more consistent during this hinge variation.',
    missingCue: 'Knee-bend check unavailable. Keep your ankle visible.',
  }],

  limitations: 'The target is the hinged endpoint. Hip angle does not assess spinal curvature, hamstring tolerance or bar path.',
}

export function createRomanianDeadliftComparison(anchor) {
  return createExerciseSetComparison(anchor, CONFIG)
}