import { createExerciseSetComparison } from './exerciseSetComparison.js'

export const CONFIG = {
  id: 'situp',
  title: 'Sit-up · segment-angle check',
  view: 'side',
  primary: 'trunkThigh',
  direction: -1,
  startRange: [155, 180],
  peakRange: [60, 110],

  setup: 'Use a side view. Begin lowered with shoulder, hip and knee visible.',
  shortCue: 'Move toward your configured trunk-to-thigh target within your comfortable range.',
  highCue: 'Stay within your configured trunk-to-thigh range.',
  returnCue: 'Lower your torso with control toward the starting position.',

  limitations: 'This tracks the shoulder–hip–knee segment angle, not spinal curl or abdominal muscle activation. It does not grade crunches.',
}

export function createSitUpComparison(anchor) {
  return createExerciseSetComparison(anchor, CONFIG)
}