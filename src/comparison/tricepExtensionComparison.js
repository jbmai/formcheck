import {
  createExerciseSetComparison,
} from './exerciseSetComparison.js'

// Overhead extension only.
// This tracked cycle begins with the elbow bent behind the head.
export const TRICEP_EXTENSION_CONFIG = {
  id: 'triceps',
  title: 'Overhead tricep extension feedback',
  view: 'side',
  primary: 'elbow',

  startRange: [70, 110],
  peakRange: [155, 180],

  setup:
    'Use the selected side view. Hold your upper arm overhead and begin with the elbow bent, weight behind your head. Keep shoulder, elbow and wrist visible; the hip enables the upper-arm check.',

  visibilityCue:
    'Keep your shoulder, elbow and wrist visible. Position the camera so your head does not hide the working arm.',

  startCue:
    'Return to the configured bent-elbow starting position.',

  liftCue:
    'Extend your elbow while keeping your upper arm steady overhead.',

  shortCue:
    'Extend your elbow farther through your comfortable range; do not force or hard-lock it.',

  highCue:
    'Stay within your configured elbow-extension range.',

  returnCue:
    'Bend your elbow slowly to lower the weight behind your head.',

  successCue:
    'Keep the same steady upper arm and controlled extension.',

  support: [
    {
      metric: 'shoulder',
      startRange: [145, 180],
      peakRange: [145, 180],
      maxChange: 15,

      startCue:
        'Keep your upper arm nearer the configured overhead position.',

      peakCue:
        'Keep your upper arm overhead as you extend your elbow.',

      changeCue:
        'Keep your upper arm steadier; let the elbow produce the movement.',

      missingCue:
        'Upper-arm stability check incomplete. Keep your shoulder, elbow and hip visible.',
    },
  ],

  limitations:
    'Overhead variation only. This side view does not assess elbow flaring out of the image plane, spine position, grip, wrist alignment or camera orientation. Numeric tolerances are prototype settings.',
}

export function createTricepExtensionComparison(anchor) {
  return createExerciseSetComparison(
    anchor,
    TRICEP_EXTENSION_CONFIG,
  )
}