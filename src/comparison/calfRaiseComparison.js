import { createExerciseSetComparison } from './exerciseSetComparison.js'

export const CONFIG = {
  id: 'calf',
  title: 'Calf raise · measurement only',
  view: 'side',
  primary: 'ankle',
  mode: 'observe',

  setup: 'Use a side view with knee, ankle and toes visible.',

  observeCue:
    'Foot-reference angle is available. Heel-rise height and calf-raise quality are not assessed with the current measurements.',

  limitations:
    'This module intentionally assigns no correct-form result or rep count. Heel tracking must be added before judging calf-raise height.',
}

export function createCalfRaiseComparison(anchor) {
  return createExerciseSetComparison(anchor, CONFIG)
}