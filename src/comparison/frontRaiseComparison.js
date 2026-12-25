import {
  createExerciseSetComparison,
} from './exerciseSetComparison.js'

// Prototype references for a conventional dumbbell front raise.
export const FRONT_RAISE_CONFIG = {
  id: 'front',
  title: 'Front raise feedback',
  view: 'side',
  primary: 'shoulder',

  startRange: [0, 20],
  peakRange: [80, 105],

  setup:
    'Use the selected side view. Start with your arm down, then raise it forward. Keep your shoulder, elbow and hip visible; the wrist enables the elbow-bend check.',

  visibilityCue:
    'Keep your shoulder, elbow and hip visible. Step farther back if any are outside the frame.',

  startCue:
    'Begin with your arm lowered beside your torso.',

  liftCue:
    'Raise your arm smoothly in front of you.',

  shortCue:
    'Raise your upper arm closer to shoulder height, within your comfortable range.',

  highCue:
    'Stop nearer shoulder height for this front-raise variation.',

  returnCue:
    'Lower your arm with control toward your side.',

  successCue:
    'Keep the same controlled forward raise and return.',

  support: [
    {
      metric: 'elbow',
      startRange: [150, 180],
      maxChange: 15,

      startCue:
        'Set a comfortable, slight elbow bend before lifting.',

      changeCue:
        'Keep your elbow bend steadier during the raise.',

      missingCue:
        'Elbow-bend check incomplete. Keep your wrist visible.',
    },
  ],

  limitations:
    'This side-view profile does not verify forward versus backward movement, sideways drift, torso sway, grip or camera orientation. Numeric tolerances are prototype settings.',
}

export function createFrontRaiseComparison(anchor) {
  return createExerciseSetComparison(
    anchor,
    FRONT_RAISE_CONFIG,
  )
}